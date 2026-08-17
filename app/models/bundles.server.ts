import { BUNDLE_TYPE } from "./metaobjects.server";

const LIST_BUNDLES = `#graphql
  query ListAarlaBundles($type: String!, $first: Int!) {
    metaobjects(type: $type, first: $first, sortKey: "updated_at") {
      nodes {
        id
        handle
        type
        updatedAt
        fields {
          key
          value
          type
          reference {
            ... on MediaImage {
              image { url altText }
            }
            ... on Collection {
              id
              handle
              title
            }
            ... on Product {
              id
              handle
              title
            }
            ... on Metaobject {
              id
              handle
              type
              fields { key value type }
            }
          }
          references(first: 50) {
            nodes {
              ... on Product {
                id
                handle
                title
                featuredImage { url altText }
              }
              ... on Metaobject {
                id
                handle
                type
                fields {
                  key
                  value
                  type
                  reference {
                    ... on Collection {
                      id
                      handle
                      title
                    }
                    ... on Product {
                      id
                      handle
                      title
                    }
                  }
                  references(first: 50) {
                    nodes {
                      ... on Product {
                        id
                        handle
                        title
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

const GET_BUNDLE = `#graphql
  query GetAarlaBundle($id: ID!) {
    metaobject(id: $id) {
      id
      handle
      type
      fields {
        key
        value
        type
        reference {
          ... on MediaImage {
            image { url altText }
          }
        }
        references(first: 50) {
          nodes {
            ... on Metaobject {
              id
              handle
              fields {
                key
                value
                type
                reference {
                  ... on Collection { id handle title }
                  ... on Product { id handle title }
                }
                references(first: 50) {
                  nodes {
                    ... on Product { id handle title }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

const CREATE_METAOBJECT = `#graphql
  mutation CreateMetaobject($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
      metaobject { id handle }
      userErrors { field message code }
    }
  }
`;

const UPDATE_METAOBJECT = `#graphql
  mutation UpdateMetaobject($id: ID!, $metaobject: MetaobjectUpdateInput!) {
    metaobjectUpdate(id: $id, metaobject: $metaobject) {
      metaobject { id handle }
      userErrors { field message code }
    }
  }
`;

const DELETE_METAOBJECT = `#graphql
  mutation DeleteMetaobject($id: ID!) {
    metaobjectDelete(id: $id) {
      deletedId
      userErrors { field message code }
    }
  }
`;

export type SlotInput = {
  id?: string;
  slotId: string;
  name: string;
  label: string;
  quantity: number;
  minSelections?: number | null;
  maxSelections?: number | null;
  required: boolean;
  allowDuplicates: boolean;
  sortOrder?: number | null;
  eligibilityMode: "products" | "collection" | "both";
  productIds: string[];
  collectionId?: string | null;
};

export type BundleInput = {
  id?: string;
  name: string;
  handle: string;
  shortDescription?: string;
  longDescription?: string;
  price: string;
  compareAtPrice?: string;
  badge?: string;
  active: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  sortOrder?: number | null;
  imageFileId?: string | null;
  slots: SlotInput[];
};

function fieldMap(fields: Array<{ key: string; value?: string | null; references?: any; reference?: any }>) {
  const map: Record<string, any> = {};
  for (const field of fields || []) {
    map[field.key] = field;
  }
  return map;
}

export function normalizeBundle(node: any) {
  if (!node) return null;
  const fields = fieldMap(node.fields);
  const slots = (fields.slots?.references?.nodes || []).map((slotNode: any) => {
    const sf = fieldMap(slotNode.fields);
    return {
      id: slotNode.id,
      handle: slotNode.handle,
      slotId: sf.slot_id?.value || "",
      name: sf.name?.value || "",
      label: sf.label?.value || "",
      quantity: Number(sf.quantity?.value || 1),
      minSelections: sf.min_selections?.value ? Number(sf.min_selections.value) : null,
      maxSelections: sf.max_selections?.value ? Number(sf.max_selections.value) : null,
      required: sf.required?.value === "true",
      allowDuplicates: sf.allow_duplicates?.value === "true",
      sortOrder: sf.sort_order?.value ? Number(sf.sort_order.value) : 0,
      eligibilityMode: (sf.eligibility_mode?.value || "products") as SlotInput["eligibilityMode"],
      productIds: (sf.eligible_products?.references?.nodes || []).map((p: any) => p.id),
      products: sf.eligible_products?.references?.nodes || [],
      collectionId: sf.eligible_collection?.reference?.id || null,
      collection: sf.eligible_collection?.reference || null,
    };
  });

  slots.sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0));

  return {
    id: node.id,
    handle: fields.handle?.value || node.handle,
    name: fields.name?.value || "",
    shortDescription: fields.short_description?.value || "",
    longDescription: fields.long_description?.value || "",
    price: fields.price?.value || "0",
    compareAtPrice: fields.compare_at_price?.value || "",
    badge: fields.badge?.value || "",
    active: fields.active?.value === "true",
    startsAt: fields.starts_at?.value || null,
    endsAt: fields.ends_at?.value || null,
    sortOrder: fields.sort_order?.value ? Number(fields.sort_order.value) : 0,
    image: fields.image?.reference?.image || null,
    slots,
    updatedAt: node.updatedAt,
  };
}

export async function listBundles(admin: { graphql: Function }) {
  const response = await admin.graphql(LIST_BUNDLES, {
    variables: { type: BUNDLE_TYPE, first: 50 },
  });
  const json = await response.json();
  const nodes = json.data?.metaobjects?.nodes || [];
  return nodes
    .map(normalizeBundle)
    .filter(Boolean)
    .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export async function getBundle(admin: { graphql: Function }, id: string) {
  const response = await admin.graphql(GET_BUNDLE, { variables: { id } });
  const json = await response.json();
  return normalizeBundle(json.data?.metaobject);
}

async function upsertSlot(admin: { graphql: Function }, slot: SlotInput) {
  const fields = [
    { key: "slot_id", value: slot.slotId },
    { key: "name", value: slot.name },
    { key: "label", value: slot.label },
    { key: "quantity", value: String(slot.quantity) },
    { key: "min_selections", value: slot.minSelections != null ? String(slot.minSelections) : null },
    { key: "max_selections", value: slot.maxSelections != null ? String(slot.maxSelections) : null },
    { key: "required", value: slot.required ? "true" : "false" },
    { key: "allow_duplicates", value: slot.allowDuplicates ? "true" : "false" },
    { key: "sort_order", value: slot.sortOrder != null ? String(slot.sortOrder) : "0" },
    { key: "eligibility_mode", value: slot.eligibilityMode },
    {
      key: "eligible_products",
      value: slot.productIds.length ? JSON.stringify(slot.productIds) : null,
    },
    {
      key: "eligible_collection",
      value: slot.collectionId || null,
    },
  ].filter((f) => f.value !== null);

  if (slot.id) {
    const response = await admin.graphql(UPDATE_METAOBJECT, {
      variables: { id: slot.id, metaobject: { fields } },
    });
    const json = await response.json();
    const errors = json.data?.metaobjectUpdate?.userErrors;
    if (errors?.length) throw new Error(errors.map((e: any) => e.message).join(", "));
    return json.data.metaobjectUpdate.metaobject.id as string;
  }

  const response = await admin.graphql(CREATE_METAOBJECT, {
    variables: {
      metaobject: {
        type: "$app:aarla_bundle_slot",
        fields,
        capabilities: { publishable: { status: "ACTIVE" } },
      },
    },
  });
  const json = await response.json();
  const errors = json.data?.metaobjectCreate?.userErrors;
  if (errors?.length) throw new Error(errors.map((e: any) => e.message).join(", "));
  return json.data.metaobjectCreate.metaobject.id as string;
}

export async function saveBundle(admin: { graphql: Function }, input: BundleInput) {
  const slotIds: string[] = [];
  for (const [index, slot] of input.slots.entries()) {
    const id = await upsertSlot(admin, {
      ...slot,
      sortOrder: slot.sortOrder ?? index,
    });
    slotIds.push(id);
  }

  const fields = [
    { key: "name", value: input.name },
    { key: "handle", value: input.handle },
    { key: "short_description", value: input.shortDescription || null },
    { key: "long_description", value: input.longDescription || null },
    { key: "price", value: input.price },
    { key: "compare_at_price", value: input.compareAtPrice || null },
    { key: "badge", value: input.badge || null },
    { key: "active", value: input.active ? "true" : "false" },
    { key: "starts_at", value: input.startsAt || null },
    { key: "ends_at", value: input.endsAt || null },
    { key: "sort_order", value: input.sortOrder != null ? String(input.sortOrder) : "0" },
    { key: "image", value: input.imageFileId || null },
    { key: "slots", value: slotIds.length ? JSON.stringify(slotIds) : null },
  ].filter((f) => f.value !== null);

  if (input.id) {
    const response = await admin.graphql(UPDATE_METAOBJECT, {
      variables: {
        id: input.id,
        metaobject: {
          handle: input.handle,
          fields,
          capabilities: { publishable: { status: input.active ? "ACTIVE" : "DRAFT" } },
        },
      },
    });
    const json = await response.json();
    const errors = json.data?.metaobjectUpdate?.userErrors;
    if (errors?.length) throw new Error(errors.map((e: any) => e.message).join(", "));
    return json.data.metaobjectUpdate.metaobject;
  }

  const response = await admin.graphql(CREATE_METAOBJECT, {
    variables: {
      metaobject: {
        type: BUNDLE_TYPE,
        handle: input.handle,
        fields,
        capabilities: { publishable: { status: input.active ? "ACTIVE" : "DRAFT" } },
      },
    },
  });
  const json = await response.json();
  const errors = json.data?.metaobjectCreate?.userErrors;
  if (errors?.length) throw new Error(errors.map((e: any) => e.message).join(", "));
  return json.data.metaobjectCreate.metaobject;
}

export async function deleteBundle(admin: { graphql: Function }, id: string) {
  const response = await admin.graphql(DELETE_METAOBJECT, { variables: { id } });
  const json = await response.json();
  const errors = json.data?.metaobjectDelete?.userErrors;
  if (errors?.length) throw new Error(errors.map((e: any) => e.message).join(", "));
  return json.data.metaobjectDelete.deletedId;
}
