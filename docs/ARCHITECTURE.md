# Aarla Bundle Engine — Architecture

## Principle

Bundles are **not** inventory items. They are configurable recipes over real Shopify variants.

```
Storefront merchandising  →  Theme App Extension
Bundle recipes            →  Metaobjects ($app:aarla_bundle / $app:aarla_bundle_slot)
Fixed price enforcement   →  Discount Function (PRODUCT)
Fulfilment / stock        →  Underlying product variants only
```

## Identity contract (Cart Transform–ready)

Every constituent cart line carries:

| Property | Purpose |
|----------|---------|
| `_bundle_id` | Bundle handle / recipe key |
| `_bundle_name` | Display name |
| `_bundle_instance` | Unique per Add Bundle click |
| `_bundle_slot` | Slot id within recipe |
| `_bundle_price` | Configured selling price (display / analytics) |

V1 pricing does **not** trust these properties alone. The Function validates product IDs against synced recipes.

## Pricing flow

1. Builder adds variants via Ajax Cart (`/cart/add.js`) with shared `_bundle_instance`
2. Admin **Sync pricing recipes** expands collection eligibility → product ID lists into discount metafield `$app.bundle_recipes`
3. Function groups by instance, validates required slots + eligibility, applies fixed amount so retail − discount = bundle price
4. Invalid instances receive no discount

## Theme integration

Primary delivery is Theme App Extension (Dawn-agnostic). See [`THEME-EDITOR.md`](THEME-EDITOR.md) for Bundle Shop / Builder / Card / Merchandising Grid / cart embed.

Smallest optional Dawn-specific surface: cart helpers app embed observes Dawn cart DOM for Remove Bundle. It does not replace cart drawer/page.

## Mixed merchandising

`Aarla Merchandising Grid` app block supports Product / Bundle / Collection / Editorial cells without requiring a theme section fork. If a future theme ships a native section with `@app` blocks + nested blocks, cards remain reusable.
