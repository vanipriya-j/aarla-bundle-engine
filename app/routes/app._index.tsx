import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, Link, useLoaderData, useNavigation, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { ensureBundleMetaobjectDefinitions } from "../models/metaobjects.server";
import { listBundles } from "../models/bundles.server";
import { syncBundleDiscount } from "../services/bundle-discount.server";
import prisma from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const settings = await prisma.bundleEngineSettings.findUnique({
    where: { shop: session.shop },
  });

  let bundles: Awaited<ReturnType<typeof listBundles>> = [];
  let definitionsReady = false;
  let definitionError: string | null = null;

  try {
    await ensureBundleMetaobjectDefinitions(admin);
    definitionsReady = true;
    bundles = await listBundles(admin);
  } catch (error) {
    definitionError = error instanceof Error ? error.message : String(error);
  }

  return {
    shop: session.shop,
    bundles,
    definitionsReady,
    definitionError,
    discountId: settings?.discountId || null,
    lastSyncedAt: settings?.lastSyncedAt?.toISOString() || null,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");

  if (intent === "setup") {
    await ensureBundleMetaobjectDefinitions(admin);
    return { ok: true, message: "Metaobject definitions ready." };
  }

  if (intent === "sync") {
    const result = await syncBundleDiscount(admin, session.shop);
    return {
      ok: true,
      message: `Synced ${Object.keys(result.recipes.bundles).length} active bundle recipe(s) to Discount Function.`,
      discountId: result.discountId,
    };
  }

  return { ok: false, message: "Unknown action" };
};

export default function BundleEngineHome() {
  const data = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";

  return (
    <s-page heading="Aarla Bundle Engine">
      <s-button slot="primary-action" href="/app/bundles/new">
        Create bundle
      </s-button>

      <s-section heading="Status">
        <s-paragraph>
          Bundles are marketing recipes made of real Shopify products. There is
          never separate Bundle inventory — only underlying variant stock.
        </s-paragraph>
        <s-stack direction="block" gap="base">
          <s-text>
            Metaobject definitions:{" "}
            {data.definitionsReady ? "Ready" : "Needs setup"}
          </s-text>
          <s-text>
            Automatic discount: {data.discountId ? data.discountId : "Not created"}
          </s-text>
          <s-text>
            Last recipe sync: {data.lastSyncedAt || "Never"}
          </s-text>
          {data.definitionError ? (
            <s-banner tone="critical">{data.definitionError}</s-banner>
          ) : null}
        </s-stack>
        <s-stack direction="inline" gap="base">
          <Form method="post">
            <input type="hidden" name="intent" value="setup" />
            <s-button type="submit" disabled={busy}>
              Ensure definitions
            </s-button>
          </Form>
          <Form method="post">
            <input type="hidden" name="intent" value="sync" />
            <s-button type="submit" variant="primary" disabled={busy}>
              Sync pricing recipes
            </s-button>
          </Form>
        </s-stack>
      </s-section>

      <s-section heading="Bundles">
        {data.bundles.length === 0 ? (
          <s-paragraph>
            No bundles yet. Create a configurable bundle, then sync pricing so
            the Discount Function can enforce the fixed Bundle price at checkout.
          </s-paragraph>
        ) : (
          <s-stack direction="block" gap="base">
            {data.bundles.map((bundle: any) => (
              <s-box
                key={bundle.id}
                padding="base"
                borderWidth="base"
                borderRadius="base"
              >
                <s-stack direction="inline" gap="base">
                  <s-stack direction="block" gap="none">
                    <s-heading>{bundle.name}</s-heading>
                    <s-text>
                      {bundle.handle} · ₹{bundle.price} ·{" "}
                      {bundle.active ? "Active" : "Inactive"} ·{" "}
                      {bundle.slots.length} slot(s)
                    </s-text>
                  </s-stack>
                  <s-button href={`/app/bundles/${encodeURIComponent(bundle.id)}`}>
                    Edit
                  </s-button>
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        )}
        <s-stack direction="inline" gap="base">
          <Link to="/app/bundles/new">Create bundle</Link>
          <Link to="/app/setup">Setup & storefront guide</Link>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
