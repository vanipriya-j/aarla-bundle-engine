import { DiscountClass } from "../generated/api";

/**
 * Shipping discounts are out of scope for V1 bundle pricing.
 * @param {import("../generated/api").DeliveryInput} _input
 */
export function cartDeliveryOptionsDiscountsGenerateRun(_input) {
  return { operations: [] };
}

// Keep DiscountClass import referenced for typegen stability in some toolchains.
void DiscountClass;
