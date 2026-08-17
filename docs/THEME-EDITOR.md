# Theme Editor setup — Aarla Bundle Engine

Primary storefront delivery is the **Aarla Bundle Engine** Theme App Extension (`extensions/aarla-bundle-theme`). No Dawn fork is required.

Festival / campaign names (for example a ₹999 or ₹1499 recipe) live in **Admin metaobjects**, not in theme code.

## Before Theme Editor

1. Install this app on the dev store.
2. Open the embedded admin → **Ensure definitions**.
3. Create bundles (name, handle, price, slots, eligibility) and set them **Active**.
4. Click **Sync pricing recipes** so the Discount Function has expanded product IDs.

## Enable the theme extension

1. Shopify Admin → **Online Store → Themes → Customize** (active theme, usually Dawn).
2. Confirm the theme can load **App embeds** and **App blocks**.
3. Save after each step below.

## App embed — cart grouping

**Theme settings → App embeds → Aarla Bundle Cart Helpers → enable**

This embed:

- Groups cart lines that share `_bundle_instance`
- Adds **Remove bundle** for the whole instance
- Does **not** replace Dawn cart drawer/page

Without this embed, checkout pricing still works (Discount Function). Cart UX grouping will not.

## Bundle Shop (`/pages/bundles` or any page)

Use this for a merchandisable list of **active** bundles.

1. Create a page (example handle: `bundles`) if you do not already have one.
2. Theme Editor → open that page.
3. **Add section → Apps → Aarla Bundle Shop**.
4. Optional settings:
   - Heading (default: “Build your Aarla bundle”)
   - Subheading
   - Max bundles
5. Save.

The shop lists published `$app:aarla_bundle` metaobjects with `active = true`. Empty in the editor usually means definitions/bundles are missing or inactive.

## Bundle Builder (PDP for a bundle)

Use this for the slot picker. It adds **real variants only** via Ajax cart, with line properties:

`_bundle_id`, `_bundle_instance`, `_bundle_slot`, `_bundle_price`, `_bundle_name`

### Option A — metaobject template (preferred)

Bundle definitions enable Online Store URLs under `/bundles/{handle}`.

1. Theme Editor → **Templates** (or the metaobject template for **Aarla Bundle**).
2. Add section → Apps → **Aarla Bundle Builder**.
3. Leave the Bundle picker blank so the block uses the current metaobject.
4. Save.

### Option B — any page, specific bundle

1. Add **Aarla Bundle Builder** to a page or product template.
2. In the block settings, pick one **Bundle** metaobject.
3. Save.

In the editor, a placeholder (“Select a Bundle…”) means no metaobject is in context and no bundle is selected.

## Bundle Card

**Aarla Bundle Card** is a single merchandisable card (image, name, price, badge, link to builder).

Add it anywhere app blocks are supported (collection template, homepage, custom section). Pick a Bundle in the block settings.

## Merchandising Grid (mixed Product | Bundle | Collection | Editorial)

**Aarla Merchandising Grid** is an app section with up to **8 cells**. No theme section fork.

1. Theme Editor → homepage (or any template) → **Add section → Apps → Aarla Merchandising Grid**.
2. Set columns (typically 2 on mobile-first layouts).
3. For each cell `1…8`:
   - Type: Product / Bundle / Collection / Editorial / None
   - Fill the matching picker (product, bundle, collection) or editorial image/heading/copy/URL
4. Save.

Use this to mix a bundle recipe next to ordinary products without changing Dawn.

## Smoke check

1. Open Bundle Shop → a card links to the builder.
2. Complete required slots → **Add bundle**.
3. Cart shows grouped lines and one shared instance id.
4. Discount Function reduces retail to the configured bundle price (after **Sync pricing recipes**).
5. Incomplete / wrong products → no bundle discount.

## What not to do

- Do not install a third-party bundle app.
- Do not add Cart Transform for V1 pricing.
- Do not hardcode campaign names or product GIDs in theme files — pick them in Admin / Theme Editor.
