import prisma from "../db.server";
import { listBundles } from "../models/bundles.server";

const COLLECTION_PRODUCTS = `#graphql
  query CollectionProducts($id: ID!, $cursor: String) {
    collection(id: $id) {
      id
      products(first: 100, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes { id }
      }
    }
  }
`;

const DISCOUNT_CREATE = `#graphql
  mutation CreateBundleDiscount($discount: DiscountAutomaticAppInput!) {
    discountAutomaticAppCreate(automaticAppDiscount: $discount) {
      automaticAppDiscount { discountId }
      userErrors { field message code }
    }
  }
`;

const DISCOUNT_UPDATE = `#graphql
  mutation UpdateBundleDiscount($id: ID!, $discount: DiscountAutomaticAppInput!) {
    discountAutomaticAppUpdate(id: $id, automaticAppDiscount: $discount) {
      automaticAppDiscount { discountId }
      userErrors { field message code }
    }
  }
`;

export type RecipeSlot = {
  id: string;
  quantity: number;
  required: boolean;
  allowDuplicates: boolean;
  productIds: string[];
};

export type RecipeBundle = {
  name: string;
  price: string;
  slots: RecipeSlot[];
};

async function expandCollectionProductIds(
  admin: { graphql: Function },
  collectionId: string,
): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;
  let guard = 0;
  do {
    const response = await admin.graphql(COLLECTION_PRODUCTS, {
      variables: { id: collectionId, cursor },
    });
    const json = await response.json();
    const connection = json.data?.collection?.products;
    for (const node of connection?.nodes || []) ids.push(node.id);
    cursor = connection?.pageInfo?.hasNextPage ? connection.pageInfo.endCursor : null;
    guard += 1;
  } while (cursor && guard < 20);
  return ids;
}

/**
 * Expand active bundles into a Discount Function–safe recipe map.
 * Collection eligibility is flattened to product IDs at sync time because
 * Functions cannot reliably resolve collection membership at checkout.
 */
export async function buildBundleRecipes(admin: { graphql: Function }) {
  const bundles = await listBundles(admin);
  const now = Date.now();
  /** @type {Record<string, RecipeBundle>} */
  const recipes: Record<string, RecipeBundle> = {};

  for (const bundle of bundles) {
    if (!bundle.active) continue;
    if (bundle.startsAt && Date.parse(bundle.startsAt) > now) continue;
    if (bundle.endsAt && Date.parse(bundle.endsAt) < now) continue;

    const slots: RecipeSlot[] = [];
    for (const slot of bundle.slots) {
      const productIds = new Set<string>(slot.productIds || []);
      if (
        (slot.eligibilityMode === "collection" || slot.eligibilityMode === "both") &&
        slot.collectionId
      ) {
        const fromCollection = await expandCollectionProductIds(admin, slot.collectionId);
        for (const id of fromCollection) productIds.add(id);
      }
      slots.push({
        id: slot.slotId,
        quantity: slot.quantity,
        required: slot.required,
        allowDuplicates: slot.allowDuplicates,
        productIds: [...productIds],
      });
    }

    recipes[bundle.handle] = {
      name: bundle.name,
      price: Number(bundle.price).toFixed(2),
      slots,
    };
  }

  return { bundles: recipes };
}

export async function syncBundleDiscount(
  admin: { graphql: Function },
  shop: string,
  functionHandle = "aarla-bundle-discount",
) {
  const recipes = await buildBundleRecipes(admin);
  const metafield = {
    namespace: "$app",
    key: "bundle_recipes",
    type: "json",
    value: JSON.stringify(recipes),
  };

  const existing = await prisma.bundleEngineSettings.findUnique({ where: { shop } });

  if (existing?.discountId) {
    const response = await admin.graphql(DISCOUNT_UPDATE, {
      variables: {
        id: existing.discountId,
        discount: {
          title: "Aarla Bundle Pricing",
          functionHandle,
          discountClasses: ["PRODUCT"],
          combinesWith: {
            orderDiscounts: true,
            productDiscounts: true,
            shippingDiscounts: true,
          },
          startsAt: new Date().toISOString(),
          metafields: [metafield],
        },
      },
    });
    const json = await response.json();
    const errors = json.data?.discountAutomaticAppUpdate?.userErrors;
    if (errors?.length) {
      // If the discount was deleted in admin, recreate below.
      if (!errors.some((e: any) => String(e.message).toLowerCase().includes("not found"))) {
        throw new Error(errors.map((e: any) => e.message).join(", "));
      }
    } else {
      await prisma.bundleEngineSettings.update({
        where: { shop },
        data: {
          recipesJson: metafield.value,
          lastSyncedAt: new Date(),
        },
      });
      return { discountId: existing.discountId, recipes };
    }
  }

  const response = await admin.graphql(DISCOUNT_CREATE, {
    variables: {
      discount: {
        title: "Aarla Bundle Pricing",
        functionHandle,
        discountClasses: ["PRODUCT"],
        combinesWith: {
          orderDiscounts: true,
          productDiscounts: true,
          shippingDiscounts: true,
        },
        startsAt: new Date().toISOString(),
        metafields: [metafield],
      },
    },
  });
  const json = await response.json();
  const errors = json.data?.discountAutomaticAppCreate?.userErrors;
  if (errors?.length) throw new Error(errors.map((e: any) => e.message).join(", "));
  const discountId = json.data.discountAutomaticAppCreate.automaticAppDiscount.discountId;

  await prisma.bundleEngineSettings.upsert({
    where: { shop },
    create: {
      shop,
      discountId,
      functionHandle,
      recipesJson: metafield.value,
      lastSyncedAt: new Date(),
    },
    update: {
      discountId,
      functionHandle,
      recipesJson: metafield.value,
      lastSyncedAt: new Date(),
    },
  });

  return { discountId, recipes };
}
