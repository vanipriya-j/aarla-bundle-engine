import {
  DiscountClass,
  ProductDiscountSelectionStrategy,
} from "../generated/api";

/**
 * @typedef {{
 *   name?: string,
 *   price: string,
 *   slots: Array<{
 *     id: string,
 *     quantity: number,
 *     required?: boolean,
 *     allowDuplicates?: boolean,
 *     productIds: string[],
 *   }>
 * }} BundleRecipe
 *
 * @typedef {{ bundles: Record<string, BundleRecipe> }} BundleRecipesConfig
 */

/**
 * Fixed bundle pricing via PRODUCT discount class.
 * Groups cart lines by `_bundle_instance`, validates against server-synced recipes,
 * and discounts each valid instance down to its configured bundle price.
 *
 * @param {import("../generated/api").CartInput} input
 */
export function cartLinesDiscountsGenerateRun(input) {
  const hasProductDiscountClass = input.discount.discountClasses.includes(
    DiscountClass.Product,
  );

  if (!hasProductDiscountClass || !input.cart.lines.length) {
    return { operations: [] };
  }

  /** @type {BundleRecipesConfig} */
  let config = { bundles: {} };
  try {
    config = JSON.parse(input.discount.metafield?.value ?? '{"bundles":{}}');
  } catch {
    return { operations: [] };
  }

  const recipes = config.bundles || {};
  const groups = groupBundleLines(input.cart.lines);
  /** @type {Array<object>} */
  const candidates = [];

  for (const [instanceId, lines] of Object.entries(groups)) {
    const bundleId = lines[0]?.bundleId?.value;
    if (!bundleId || !recipes[bundleId]) continue;

    const recipe = recipes[bundleId];
    if (!isValidBundleInstance(lines, recipe)) continue;

    const retail = lines.reduce(
      (sum, line) => sum + Number(line.cost.subtotalAmount.amount),
      0,
    );
    const bundlePrice = Number(recipe.price);
    if (!(bundlePrice >= 0) || retail <= bundlePrice) continue;

    const discountTotal = roundMoney(retail - bundlePrice);
    if (discountTotal <= 0) continue;

    // Allocate proportionally so checkout shows a coherent line-level breakdown.
    const allocations = allocateProportionally(lines, discountTotal);
    for (const { lineId, amount } of allocations) {
      if (amount <= 0) continue;
      candidates.push({
        message: recipe.name
          ? `${recipe.name}`
          : `Bundle ${bundleId}`,
        targets: [{ cartLine: { id: lineId } }],
        value: {
          fixedAmount: {
            amount: amount.toFixed(2),
          },
        },
      });
    }

    void instanceId;
  }

  if (!candidates.length) {
    return { operations: [] };
  }

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates,
          selectionStrategy: ProductDiscountSelectionStrategy.All,
        },
      },
    ],
  };
}

/**
 * @param {import("../generated/api").CartInput['cart']['lines']} lines
 */
function groupBundleLines(lines) {
  /** @type {Record<string, typeof lines>} */
  const groups = {};
  for (const line of lines) {
    const instanceId = line.bundleInstance?.value;
    if (!instanceId) continue;
    if (line.merchandise?.__typename !== "ProductVariant") continue;
    if (!groups[instanceId]) groups[instanceId] = [];
    groups[instanceId].push(line);
  }
  return groups;
}

/**
 * @param {import("../generated/api").CartInput['cart']['lines']} lines
 * @param {BundleRecipe} recipe
 */
function isValidBundleInstance(lines, recipe) {
  if (!recipe?.slots?.length) return false;

  /** @type {Record<string, typeof lines>} */
  const bySlot = {};
  for (const line of lines) {
    const slotId = line.bundleSlot?.value;
    if (!slotId) return false;
    if (!bySlot[slotId]) bySlot[slotId] = [];
    bySlot[slotId].push(line);
  }

  for (const slot of recipe.slots) {
    const required = slot.required !== false;
    const slotLines = bySlot[slot.id] || [];
    const selectedQty = slotLines.reduce((sum, line) => sum + line.quantity, 0);

    if (required && selectedQty < slot.quantity) return false;
    if (selectedQty > slot.quantity) return false;
    if (!required && selectedQty === 0) continue;

    const eligible = new Set(slot.productIds || []);
    /** @type {Set<string>} */
    const seenProducts = new Set();

    for (const line of slotLines) {
      const productId = line.merchandise?.product?.id;
      if (!productId || !eligible.has(productId)) return false;

      if (slot.allowDuplicates === false) {
        if (seenProducts.has(productId)) return false;
        seenProducts.add(productId);
      }
    }
  }

  // Reject unknown slots that claim to be part of this instance.
  const knownSlots = new Set(recipe.slots.map((s) => s.id));
  for (const slotId of Object.keys(bySlot)) {
    if (!knownSlots.has(slotId)) return false;
  }

  return true;
}

/**
 * @param {import("../generated/api").CartInput['cart']['lines']} lines
 * @param {number} discountTotal
 */
function allocateProportionally(lines, discountTotal) {
  const retail = lines.reduce(
    (sum, line) => sum + Number(line.cost.subtotalAmount.amount),
    0,
  );
  if (retail <= 0) return [];

  /** @type {Array<{lineId: string, amount: number}>} */
  const parts = [];
  let allocated = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineRetail = Number(line.cost.subtotalAmount.amount);
    let amount;
    if (i === lines.length - 1) {
      amount = roundMoney(discountTotal - allocated);
    } else {
      amount = roundMoney((lineRetail / retail) * discountTotal);
      allocated = roundMoney(allocated + amount);
    }
    parts.push({ lineId: line.id, amount: Math.max(0, amount) });
  }

  return parts;
}

/** @param {number} n */
function roundMoney(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
