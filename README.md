# Aarla Bundle Engine

Standalone Shopify app that makes **configurable bundles behave like products** on the storefront while **never creating separate Bundle inventory**.

> A Bundle is a marketing recipe. Shopify product/variant inventory remains the only stock source of truth.

## Architecture (V1)

| Layer | Implementation |
|-------|----------------|
| Admin configuration | App-owned metaobjects `$app:aarla_bundle` + `$app:aarla_bundle_slot` |
| Storefront | Theme App Extension `aarla-bundle-theme` |
| Fixed pricing | Discount Function `aarla-bundle-discount` (`PRODUCT` class) |
| Cart identity | Line item properties `_bundle_id`, `_bundle_instance`, `_bundle_slot`, `_bundle_price`, `_bundle_name` |
| Future option | Cart Transform can later consume the same identity — **not required in V1** |

## What merchants can do without code

1. Create Bundle → set price, image, badge, dates, sort order  
2. Add slots → quantity, required, duplicates, eligibility (products and/or collection)  
3. Publish / activate  
4. Theme Editor → add Bundle Card / Bundle Shop / Builder / Merchandising Grid  

## Storefront blocks

- **Aarla Bundle Card** — merchandisable card from a Bundle metaobject  
- **Aarla Bundle Builder** — mobile-first slot picker; adds real variants only  
- **Aarla Bundle Shop** — lists active bundles  
- **Aarla Merchandising Grid** — Product \| Bundle \| Collection \| Editorial cells (up to 8) without Dawn forks  
- **Aarla Bundle Cart Helpers** (app embed) — group + remove whole bundle instance  

## Pricing rules

1. Customer adds selected variants with a shared `_bundle_instance`  
2. Discount Function validates slots + eligible product IDs (server-synced recipes)  
3. If valid: `discount = retail − bundle_price`  
4. If incomplete / tampered / wrong products: **no bundle discount**  

Collection eligibility is expanded to product IDs at **sync time** because Functions cannot resolve collections at checkout.

## Local development

```bash
npm install
npm run setup
shopify app config link   # create/link Partner app "aarla-bundle-engine"
shopify app dev -s <dev-store>
```

Then in the embedded admin:

1. **Ensure definitions**  
2. Create bundles in Admin (test recipes only — no hardcoded festival names in code)  
3. **Sync pricing recipes**  
4. Theme Editor → enable extension blocks / cart embed  

Theme Editor details: [`docs/THEME-EDITOR.md`](docs/THEME-EDITOR.md). Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

### First recipes (Admin config only)

Create these in the app UI — do not commit names or product GIDs:

| Name | Handle (example) | Price |
|------|------------------|-------|
| Diwali bundle | merchant-chosen slug | 999 |
| Family bundle | merchant-chosen slug | 1499 |

Slots and eligible products/collections are shop catalog data.

## Tests

```bash
npm test
```

## Repository note

This project is intended to live in its own GitHub repository (`aarla-bundle-engine`).  
If you are viewing it inside another workspace, treat this app as standalone — do not merge it into shipping/upsell apps.

## Aarla OS later

Stable identifiers for future OS integration:

`bundle_id`, `bundle_name`, `bundle_instance`, `bundle_price`, `slot_id`, `product_id`, `variant_id`, `sku`, `quantity`
