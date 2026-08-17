/**
 * Metaobject types for the Aarla Bundle Engine.
 * App-owned definitions ($app:...) keep ownership with this app while remaining
 * selectable from Theme App Extension settings via reserved prefixes.
 */
export const BUNDLE_TYPE = "$app:aarla_bundle";
export const SLOT_TYPE = "$app:aarla_bundle_slot";

export const BUNDLE_FIELDS = [
  { key: "name", name: "Name", type: "single_line_text_field", required: true },
  { key: "handle", name: "Handle", type: "single_line_text_field", required: true },
  {
    key: "short_description",
    name: "Short description",
    type: "single_line_text_field",
    required: false,
  },
  {
    key: "long_description",
    name: "Long description",
    type: "multi_line_text_field",
    required: false,
  },
  { key: "image", name: "Image", type: "file_reference", required: false },
  { key: "price", name: "Bundle price", type: "number_decimal", required: true },
  {
    key: "compare_at_price",
    name: "Compare-at / retail value",
    type: "number_decimal",
    required: false,
  },
  { key: "badge", name: "Badge", type: "single_line_text_field", required: false },
  { key: "active", name: "Active", type: "boolean", required: true },
  { key: "starts_at", name: "Starts at", type: "date_time", required: false },
  { key: "ends_at", name: "Ends at", type: "date_time", required: false },
  { key: "sort_order", name: "Sort order", type: "number_integer", required: false },
  {
    key: "slots",
    name: "Slots",
    type: "list.metaobject_reference",
    required: false,
    validations: [{ name: "metaobject_definition_type", value: SLOT_TYPE }],
  },
] as const;

export const SLOT_FIELDS = [
  { key: "slot_id", name: "Slot ID", type: "single_line_text_field", required: true },
  { key: "name", name: "Internal name", type: "single_line_text_field", required: true },
  { key: "label", name: "Customer label", type: "single_line_text_field", required: true },
  { key: "quantity", name: "Quantity required", type: "number_integer", required: true },
  { key: "min_selections", name: "Min selections", type: "number_integer", required: false },
  { key: "max_selections", name: "Max selections", type: "number_integer", required: false },
  { key: "required", name: "Required", type: "boolean", required: true },
  {
    key: "allow_duplicates",
    name: "Allow duplicate selections",
    type: "boolean",
    required: true,
  },
  { key: "sort_order", name: "Sort order", type: "number_integer", required: false },
  {
    key: "eligibility_mode",
    name: "Eligibility mode",
    type: "single_line_text_field",
    required: true,
  },
  {
    key: "eligible_products",
    name: "Eligible products",
    type: "list.product_reference",
    required: false,
  },
  {
    key: "eligible_collection",
    name: "Eligible collection",
    type: "collection_reference",
    required: false,
  },
] as const;

const CREATE_DEFINITION = `#graphql
  mutation CreateMetaobjectDefinition($definition: MetaobjectDefinitionCreateInput!) {
    metaobjectDefinitionCreate(definition: $definition) {
      metaobjectDefinition { id type name }
      userErrors { field message code }
    }
  }
`;

const GET_DEFINITION = `#graphql
  query GetMetaobjectDefinition($type: String!) {
    metaobjectDefinitionByType(type: $type) {
      id
      type
      name
      fieldDefinitions { key name type { name } }
    }
  }
`;

function fieldInputs(
  fields: readonly {
    key: string;
    name: string;
    type: string;
    required: boolean;
    validations?: { name: string; value: string }[];
  }[],
) {
  return fields.map((field) => ({
    key: field.key,
    name: field.name,
    type: field.type,
    required: field.required,
    validations: field.validations ?? [],
  }));
}

async function ensureDefinition(
  admin: { graphql: Function },
  type: string,
  name: string,
  fields: readonly {
    key: string;
    name: string;
    type: string;
    required: boolean;
    validations?: { name: string; value: string }[];
  }[],
  capabilities?: Record<string, unknown>,
) {
  const existing = await admin.graphql(GET_DEFINITION, { variables: { type } });
  const existingJson = await existing.json();
  if (existingJson.data?.metaobjectDefinitionByType?.id) {
    return existingJson.data.metaobjectDefinitionByType;
  }

  const response = await admin.graphql(CREATE_DEFINITION, {
    variables: {
      definition: {
        type,
        name,
        access: {
          admin: "MERCHANT_READ_WRITE",
          storefront: "PUBLIC_READ",
        },
        capabilities: capabilities ?? undefined,
        fieldDefinitions: fieldInputs(fields),
      },
    },
  });
  const json = await response.json();
  const errors = json.data?.metaobjectDefinitionCreate?.userErrors;
  if (errors?.length) {
    throw new Error(
      `Failed creating ${type}: ${errors.map((e: { message: string }) => e.message).join(", ")}`,
    );
  }
  return json.data.metaobjectDefinitionCreate.metaobjectDefinition;
}

/**
 * Ensure Bundle + Slot metaobject definitions exist for this shop.
 * Slot must be created first so Bundle.slots can reference it.
 */
export async function ensureBundleMetaobjectDefinitions(admin: { graphql: Function }) {
  const slot = await ensureDefinition(admin, SLOT_TYPE, "Aarla Bundle Slot", SLOT_FIELDS);
  const bundle = await ensureDefinition(
    admin,
    BUNDLE_TYPE,
    "Aarla Bundle",
    BUNDLE_FIELDS,
    {
      onlineStore: {
        enabled: true,
        data: {
          urlHandle: "bundles",
          createRedirects: true,
        },
      },
      renderable: {
        enabled: true,
        data: {
          metaTitleKey: "name",
          metaDescriptionKey: "short_description",
        },
      },
      publishable: { enabled: true },
    },
  );
  return { slot, bundle };
}
