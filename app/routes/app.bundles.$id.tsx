import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import {
  Form,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
  useRouteError,
} from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { ensureBundleMetaobjectDefinitions } from "../models/metaobjects.server";
import { getBundle, saveBundle, type SlotInput } from "../models/bundles.server";
import { syncBundleDiscount } from "../services/bundle-discount.server";

function emptySlot(index: number): SlotInput {
  return {
    slotId: `slot_${index + 1}`,
    name: `Slot ${index + 1}`,
    label: `Choose item ${index + 1}`,
    quantity: 1,
    minSelections: 1,
    maxSelections: 1,
    required: true,
    allowDuplicates: false,
    sortOrder: index,
    eligibilityMode: "products",
    productIds: [],
    collectionId: null,
  };
}

function parseSlots(form: FormData): SlotInput[] {
  const count = Number(form.get("slot_count") || 0);
  const slots: SlotInput[] = [];
  for (let i = 0; i < count; i++) {
    const productIdsRaw = String(form.get(`slot_${i}_product_ids`) || "").trim();
    slots.push({
      id: String(form.get(`slot_${i}_id`) || "") || undefined,
      slotId: String(form.get(`slot_${i}_slot_id`) || `slot_${i + 1}`),
      name: String(form.get(`slot_${i}_name`) || `Slot ${i + 1}`),
      label: String(form.get(`slot_${i}_label`) || ""),
      quantity: Number(form.get(`slot_${i}_quantity`) || 1),
      minSelections: Number(form.get(`slot_${i}_min`) || 1),
      maxSelections: Number(form.get(`slot_${i}_max`) || 1),
      required: form.get(`slot_${i}_required`) === "on",
      allowDuplicates: form.get(`slot_${i}_allow_duplicates`) === "on",
      sortOrder: i,
      eligibilityMode: String(
        form.get(`slot_${i}_eligibility_mode`) || "products",
      ) as SlotInput["eligibilityMode"],
      productIds: productIdsRaw
        ? productIdsRaw
            .split(/[\s,]+/)
            .map((v) => v.trim())
            .filter(Boolean)
        : [],
      collectionId: String(form.get(`slot_${i}_collection_id`) || "") || null,
    });
  }
  return slots;
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  await ensureBundleMetaobjectDefinitions(admin);

  const isNew = !params.id || params.id === "new";
  if (isNew) {
    return {
      isNew: true,
      bundle: {
        id: null,
        name: "",
        handle: "",
        shortDescription: "",
        longDescription: "",
        price: "999",
        compareAtPrice: "",
        badge: "",
        active: true,
        startsAt: "",
        endsAt: "",
        sortOrder: 0,
        slots: [emptySlot(0), emptySlot(1), emptySlot(2)],
      },
    };
  }

  const bundle = await getBundle(admin, decodeURIComponent(params.id!));
  if (!bundle) throw new Response("Bundle not found", { status: 404 });
  return { isNew: false, bundle };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "save");

  if (intent === "add_slot") {
    // Client-side slot add uses form re-render; keep save path only.
  }

  try {
    const isNew = !params.id || params.id === "new";
    const saved = await saveBundle(admin, {
      id: isNew ? undefined : decodeURIComponent(params.id!),
      name: String(form.get("name") || ""),
      handle: String(form.get("handle") || ""),
      shortDescription: String(form.get("shortDescription") || ""),
      longDescription: String(form.get("longDescription") || ""),
      price: String(form.get("price") || "0"),
      compareAtPrice: String(form.get("compareAtPrice") || ""),
      badge: String(form.get("badge") || ""),
      active: form.get("active") === "on",
      startsAt: String(form.get("startsAt") || "") || null,
      endsAt: String(form.get("endsAt") || "") || null,
      sortOrder: Number(form.get("sortOrder") || 0),
      slots: parseSlots(form),
    });

    await syncBundleDiscount(admin, session.shop);

    if (isNew) {
      return redirect(`/app/bundles/${encodeURIComponent(saved.id)}`);
    }
    return { ok: true, message: "Bundle saved and pricing recipes synced." };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
};

export default function BundleEditor() {
  const { isNew, bundle } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";

  return (
    <s-page heading={isNew ? "Create bundle" : `Edit ${bundle.name}`}>
      <s-button slot="primary-action" href="/app">
        Back
      </s-button>

      {actionData?.message ? (
        <s-banner tone={actionData.ok ? "success" : "critical"}>
          {actionData.message}
        </s-banner>
      ) : null}

      <Form method="post">
        <s-section heading="Bundle">
          <s-stack direction="block" gap="base">
            <s-text-field
              label="Name"
              name="name"
              value={bundle.name}
              required
            />
            <s-text-field
              label="Handle / slug"
              name="handle"
              value={bundle.handle}
              details="Used in URLs and _bundle_id line properties. Example: festival-bundle"
              required
            />
            <s-text-field
              label="Short description"
              name="shortDescription"
              value={bundle.shortDescription}
            />
            <s-text-area
              label="Long description"
              name="longDescription"
              value={bundle.longDescription}
            />
            <s-text-field
              label="Bundle price"
              name="price"
              value={bundle.price}
              details="Actual charged price enforced by the Discount Function."
              required
            />
            <s-text-field
              label="Compare-at / retail display value"
              name="compareAtPrice"
              value={bundle.compareAtPrice}
            />
            <s-text-field label="Badge" name="badge" value={bundle.badge} />
            <s-text-field
              label="Sort order"
              name="sortOrder"
              value={String(bundle.sortOrder || 0)}
            />
            <s-text-field
              label="Starts at (ISO)"
              name="startsAt"
              value={bundle.startsAt || ""}
            />
            <s-text-field
              label="Ends at (ISO)"
              name="endsAt"
              value={bundle.endsAt || ""}
            />
            <s-checkbox
              label="Active"
              name="active"
              checked={bundle.active}
            />
          </s-stack>
        </s-section>

        <s-section heading="Slots">
          <input type="hidden" name="slot_count" value={bundle.slots.length} />
          <s-paragraph>
            Each slot is category-agnostic. Use products and/or a collection for
            eligibility. Quantity &gt; 1 is supported (e.g. Magnet ×2).
          </s-paragraph>
          <s-stack direction="block" gap="base">
            {bundle.slots.map((slot: any, index: number) => (
              <s-box
                key={slot.id || index}
                padding="base"
                borderWidth="base"
                borderRadius="base"
              >
                <s-heading>
                  Slot {index + 1}
                </s-heading>
                <input type="hidden" name={`slot_${index}_id`} value={slot.id || ""} />
                <s-stack direction="block" gap="base">
                  <s-text-field
                    label="Slot ID"
                    name={`slot_${index}_slot_id`}
                    value={slot.slotId}
                    details="Stable id stored as _bundle_slot"
                  />
                  <s-text-field
                    label="Internal name"
                    name={`slot_${index}_name`}
                    value={slot.name}
                  />
                  <s-text-field
                    label="Customer label"
                    name={`slot_${index}_label`}
                    value={slot.label}
                  />
                  <s-text-field
                    label="Quantity"
                    name={`slot_${index}_quantity`}
                    value={String(slot.quantity)}
                  />
                  <s-text-field
                    label="Min selections"
                    name={`slot_${index}_min`}
                    value={String(slot.minSelections ?? slot.quantity)}
                  />
                  <s-text-field
                    label="Max selections"
                    name={`slot_${index}_max`}
                    value={String(slot.maxSelections ?? slot.quantity)}
                  />
                  <label>
                    Eligibility mode
                    <select name={`slot_${index}_eligibility_mode`} defaultValue={slot.eligibilityMode}>
                      <option value="products">Specific products</option>
                      <option value="collection">Collection</option>
                      <option value="both">Products + collection</option>
                    </select>
                  </label>
                  <s-text-area
                    label="Eligible product GIDs"
                    name={`slot_${index}_product_ids`}
                    value={(slot.productIds || []).join("\n")}
                    details="One gid://shopify/Product/... per line. Theme builder resolves sellable variants."
                  />
                  <s-text-field
                    label="Eligible collection GID"
                    name={`slot_${index}_collection_id`}
                    value={slot.collectionId || ""}
                  />
                  <s-checkbox
                    label="Required"
                    name={`slot_${index}_required`}
                    checked={slot.required}
                  />
                  <s-checkbox
                    label="Allow duplicate selections"
                    name={`slot_${index}_allow_duplicates`}
                    checked={slot.allowDuplicates}
                  />
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        </s-section>

        <s-stack direction="inline" gap="base">
          <s-button type="submit" variant="primary" disabled={busy}>
            {isNew ? "Create bundle" : "Save & sync pricing"}
          </s-button>
        </s-stack>
      </Form>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
