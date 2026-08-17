import { describe, expect, it } from "vitest";
import { cartLinesDiscountsGenerateRun } from "./cart_lines_discounts_generate_run";
import {
  DiscountClass,
  ProductDiscountSelectionStrategy,
} from "../generated/api";

const recipeConfig = JSON.stringify({
  bundles: {
    "festival-999": {
      name: "Festival Bundle",
      price: "999.00",
      slots: [
        {
          id: "bottle",
          quantity: 1,
          required: true,
          allowDuplicates: false,
          productIds: ["gid://shopify/Product/1"],
        },
        {
          id: "tote",
          quantity: 1,
          required: true,
          allowDuplicates: false,
          productIds: ["gid://shopify/Product/2"],
        },
        {
          id: "magnet",
          quantity: 1,
          required: true,
          allowDuplicates: false,
          productIds: ["gid://shopify/Product/3"],
        },
      ],
    },
  },
});

function line({ id, qty, amount, instance, bundleId, slot, productId }) {
  return {
    id,
    quantity: qty,
    cost: { subtotalAmount: { amount: String(amount) } },
    bundleInstance: { value: instance },
    bundleId: { value: bundleId },
    bundleSlot: { value: slot },
    bundlePrice: { value: "999.00" },
    merchandise: {
      __typename: "ProductVariant",
      id: `gid://shopify/ProductVariant/${id}`,
      product: { id: productId },
    },
  };
}

describe("aarla bundle discount", () => {
  it("discounts 1397 -> 999 by 398", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        lines: [
          line({
            id: "1",
            qty: 1,
            amount: 699,
            instance: "bndl_b",
            bundleId: "festival-999",
            slot: "bottle",
            productId: "gid://shopify/Product/1",
          }),
          line({
            id: "2",
            qty: 1,
            amount: 499,
            instance: "bndl_b",
            bundleId: "festival-999",
            slot: "tote",
            productId: "gid://shopify/Product/2",
          }),
          line({
            id: "3",
            qty: 1,
            amount: 199,
            instance: "bndl_b",
            bundleId: "festival-999",
            slot: "magnet",
            productId: "gid://shopify/Product/3",
          }),
        ],
      },
      discount: {
        discountClasses: [DiscountClass.Product],
        metafield: { value: recipeConfig },
      },
    });

    const total = result.operations[0].productDiscountsAdd.candidates.reduce(
      (sum, c) => sum + Number(c.value.fixedAmount.amount),
      0,
    );
    expect(total).toBeCloseTo(398, 2);
  });

  it("rejects incomplete bundle instances", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        lines: [
          line({
            id: "1",
            qty: 1,
            amount: 699,
            instance: "bndl_c",
            bundleId: "festival-999",
            slot: "bottle",
            productId: "gid://shopify/Product/1",
          }),
        ],
      },
      discount: {
        discountClasses: [DiscountClass.Product],
        metafield: { value: recipeConfig },
      },
    });

    expect(result.operations).toEqual([]);
  });

  it("rejects ineligible products even with correct slot labels", () => {
    const result = cartLinesDiscountsGenerateRun({
      cart: {
        lines: [
          line({
            id: "1",
            qty: 1,
            amount: 699,
            instance: "bndl_d",
            bundleId: "festival-999",
            slot: "bottle",
            productId: "gid://shopify/Product/999",
          }),
          line({
            id: "2",
            qty: 1,
            amount: 499,
            instance: "bndl_d",
            bundleId: "festival-999",
            slot: "tote",
            productId: "gid://shopify/Product/2",
          }),
          line({
            id: "3",
            qty: 1,
            amount: 199,
            instance: "bndl_d",
            bundleId: "festival-999",
            slot: "magnet",
            productId: "gid://shopify/Product/3",
          }),
        ],
      },
      discount: {
        discountClasses: [DiscountClass.Product],
        metafield: { value: recipeConfig },
      },
    });

    expect(result.operations).toEqual([]);
  });
});
