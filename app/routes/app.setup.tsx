import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return {};
};

export default function SetupGuide() {
  return (
    <s-page heading="Setup & storefront">
      <s-button slot="primary-action" href="/app">
        Back
      </s-button>

      <s-section heading="1. Admin data model">
        <s-paragraph>
          From Home, click <strong>Ensure definitions</strong> then create
          Bundles and Slots. No code deploy is required for new festival
          bundles — only Shopify Admin / this app UI.
        </s-paragraph>
      </s-section>

      <s-section heading="2. Pricing (Discount Function)">
        <s-paragraph>
          After saving a Bundle, click <strong>Sync pricing recipes</strong>.
          This expands collection eligibility to product IDs and updates the
          automatic PRODUCT discount powered by <code>aarla-bundle-discount</code>.
          Incomplete or tampered bundle instances lose the discount.
        </s-paragraph>
      </s-section>

      <s-section heading="3. Theme App Extension">
        <s-unordered-list>
          <s-list-item>
            Online Store → Themes → Customize → <strong>App embeds</strong> →
            enable <strong>Aarla Bundle Cart Helpers</strong>
          </s-list-item>
          <s-list-item>
            Add <strong>Aarla Bundle Shop</strong> to a page (e.g. /pages/bundles)
          </s-list-item>
          <s-list-item>
            Add <strong>Aarla Bundle Builder</strong> to the Aarla Bundle
            metaobject template (<code>/bundles/&#123;handle&#125;</code>), or
            pick a specific bundle in the block settings
          </s-list-item>
          <s-list-item>
            Add <strong>Aarla Bundle Card</strong> anywhere app blocks are
            supported
          </s-list-item>
          <s-list-item>
            Add <strong>Aarla Merchandising Grid</strong> for Product | Bundle |
            Collection | Editorial cells (up to 8) without a Dawn fork
          </s-list-item>
        </s-unordered-list>
        <s-paragraph>
          Full Theme Editor walkthrough: repo file{" "}
          <code>docs/THEME-EDITOR.md</code>.
        </s-paragraph>
      </s-section>

      <s-section heading="4. Inventory rule">
        <s-paragraph>
          Bundles never create stock. Availability is derived from eligible
          sellable variants only.
        </s-paragraph>
      </s-section>

      <s-section heading="5. Future Cart Transform">
        <s-paragraph>
          Line properties (<code>_bundle_id</code>,{" "}
          <code>_bundle_instance</code>, <code>_bundle_slot</code>,{" "}
          <code>_bundle_price</code>) are stable identifiers for a later Cart
          Transform merge if desired. V1 does not require Cart Transform.
        </s-paragraph>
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
