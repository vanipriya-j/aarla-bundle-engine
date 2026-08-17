/**
 * Aarla Bundle Engine — storefront builder + analytics hooks.
 * Adds real variants only; pricing is enforced by the Discount Function.
 */
(function () {
  const ATTR = {
    instance: "_bundle_instance",
    id: "_bundle_id",
    name: "_bundle_name",
    slot: "_bundle_slot",
    price: "_bundle_price",
  };

  function moneyFromCents(cents, format) {
    const amount = (Number(cents) / 100).toFixed(2);
    if (!format) return amount;
    return format
      .replace(/\{\{\s*amount\s*\}\}/g, amount)
      .replace(/\{\{\s*amount_no_decimals\s*\}\}/g, String(Math.round(Number(cents) / 100)))
      .replace(/\{\{\s*amount_with_comma_separator\s*\}\}/g, amount.replace(".", ","));
  }

  function emit(eventName, payload) {
    try {
      window.dispatchEvent(new CustomEvent(eventName, { detail: payload }));
      if (window.dataLayer && Array.isArray(window.dataLayer)) {
        window.dataLayer.push({ event: eventName, ...payload });
      }
      if (typeof window.Shopify?.analytics?.publish === "function") {
        window.Shopify.analytics.publish(eventName, payload);
      }
    } catch (_) {
      /* analytics must never break checkout flow */
    }
  }

  function createInstanceId() {
    const rand = Math.random().toString(36).slice(2, 8);
    return `bndl_${rand}`;
  }

  function parseBundleJson(root) {
    const node = root.querySelector("[data-aarla-bundle-json]");
    if (!node) return null;
    try {
      return JSON.parse(node.textContent);
    } catch {
      return null;
    }
  }

  function dedupeProducts(products) {
    const seen = new Set();
    return (products || []).filter((p) => {
      if (!p?.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }

  class BundleBuilder {
    constructor(root) {
      this.root = root;
      this.data = parseBundleJson(root);
      this.selections = {};
      this.statusEl = root.querySelector("[data-aarla-status]");
      this.summaryList = root.querySelector("[data-aarla-summary-list]");
      this.retailEl = root.querySelector("[data-aarla-retail]");
      this.savingsEl = root.querySelector("[data-aarla-savings]");
      this.cta = root.querySelector("[data-aarla-add-bundle]");
      this.slotsMount = root.querySelector("[data-aarla-slots]");
      if (!this.data || !this.slotsMount) return;

      this.data.slots.forEach((slot) => {
        this.selections[slot.id] = [];
      });

      this.render();
      this.bind();
      emit("bundle_viewed", this.analyticsBase());
    }

    analyticsBase() {
      return {
        bundle_id: this.data.id,
        bundle_name: this.data.name,
        bundle_price: this.data.price,
      };
    }

    bind() {
      this.cta?.addEventListener("click", () => this.addToCart());
      this.root.addEventListener("click", (event) => {
        const productBtn = event.target.closest("[data-aarla-product]");
        if (productBtn) {
          this.onProductSelect(productBtn);
          return;
        }
        const variantBtn = event.target.closest("[data-aarla-variant]");
        if (variantBtn) {
          this.onVariantSelect(variantBtn);
        }
      });
    }

    render() {
      this.slotsMount.innerHTML = this.data.slots
        .map((slot, index) => this.renderSlot(slot, index))
        .join("");
      this.syncSummary();
    }

    renderSlot(slot, index) {
      const products = dedupeProducts(slot.products).filter((p) =>
        (p.variants || []).some((v) => v.available),
      );
      const selected = this.selections[slot.id] || [];
      const selectedCount = selected.length;

      return `
        <section class="aarla-slot" data-slot-id="${escapeHtml(slot.id)}" aria-labelledby="slot-${escapeHtml(slot.id)}-title">
          <div class="aarla-slot__header">
            <h2 id="slot-${escapeHtml(slot.id)}-title" class="aarla-slot__title">
              <span class="aarla-slot__index">${index + 1}.</span>
              ${escapeHtml(slot.label || slot.name)}
            </h2>
            <p class="aarla-slot__progress" aria-live="polite">
              Selected ${selectedCount} / ${slot.quantity}
            </p>
          </div>
          <div class="aarla-slot__products" role="list">
            ${products
              .map((product) => this.renderProduct(slot, product, selected))
              .join("")}
          </div>
        </section>
      `;
    }

    renderProduct(slot, product, selected) {
      const selectedEntry = selected.find((s) => s.productId === product.id);
      const isSelected = Boolean(selectedEntry);
      const sellableVariants = (product.variants || []).filter((v) => v.available);
      const singleVariant =
        sellableVariants.length === 1 &&
        (sellableVariants[0].title === "Default Title" || product.variants.length === 1);

      return `
        <div class="aarla-product ${isSelected ? "is-selected" : ""}" role="listitem">
          <button
            type="button"
            class="aarla-product__button"
            data-aarla-product
            data-slot-id="${escapeHtml(slot.id)}"
            data-product-id="${product.id}"
            aria-pressed="${isSelected}"
            ${sellableVariants.length ? "" : "disabled"}
          >
            ${
              product.image
                ? `<img class="aarla-product__image" src="${escapeHtml(product.image)}" alt="" loading="lazy" width="320" height="320" />`
                : `<span class="aarla-product__image aarla-product__image--empty"></span>`
            }
            <span class="aarla-product__title">${escapeHtml(product.title)}</span>
            ${isSelected ? `<span class="aarla-product__check" aria-hidden="true">✓</span>` : ""}
            ${
              !sellableVariants.length
                ? `<span class="aarla-product__soldout">${escapeHtml("Sold out")}</span>`
                : ""
            }
          </button>
          ${
            isSelected && !singleVariant
              ? `<div class="aarla-product__variants" role="group" aria-label="Choose size">
                  ${sellableVariants
                    .map((variant) => {
                      const active = selectedEntry?.variantId === variant.id;
                      return `<button
                        type="button"
                        class="aarla-variant ${active ? "is-selected" : ""}"
                        data-aarla-variant
                        data-slot-id="${escapeHtml(slot.id)}"
                        data-product-id="${product.id}"
                        data-variant-id="${variant.id}"
                        aria-pressed="${active}"
                      >${escapeHtml(variant.title)}</button>`;
                    })
                    .join("")}
                </div>`
              : ""
          }
        </div>
      `;
    }

    onProductSelect(button) {
      const slotId = button.getAttribute("data-slot-id");
      const productId = Number(button.getAttribute("data-product-id"));
      const slot = this.data.slots.find((s) => s.id === slotId);
      const product = dedupeProducts(slot.products).find((p) => p.id === productId);
      if (!slot || !product) return;

      emit("bundle_started", this.analyticsBase());

      const sellable = (product.variants || []).filter((v) => v.available);
      if (!sellable.length) return;

      let selected = this.selections[slotId] || [];
      const existingIndex = selected.findIndex((s) => s.productId === productId);

      if (existingIndex >= 0) {
        selected.splice(existingIndex, 1);
      } else {
        const autoVariant =
          sellable.length === 1 ||
          (product.variants.length === 1 && sellable[0].title === "Default Title")
            ? sellable[0]
            : null;

        const entry = {
          productId,
          productTitle: product.title,
          variantId: autoVariant ? autoVariant.id : null,
          variantTitle: autoVariant ? autoVariant.title : null,
          price: autoVariant ? autoVariant.price : sellable[0].price,
          sku: autoVariant ? autoVariant.sku : null,
        };

        if (!slot.allowDuplicates) {
          selected = selected.filter((s) => s.productId !== productId);
        }
        if (selected.length >= slot.quantity) {
          selected.shift();
        }
        selected.push(entry);
      }

      this.selections[slotId] = selected;
      this.render();
      emit("bundle_slot_selected", {
        ...this.analyticsBase(),
        slot_id: slotId,
        selected_product_ids: selected.map((s) => s.productId),
        selected_variant_ids: selected.map((s) => s.variantId).filter(Boolean),
      });
    }

    onVariantSelect(button) {
      const slotId = button.getAttribute("data-slot-id");
      const productId = Number(button.getAttribute("data-product-id"));
      const variantId = Number(button.getAttribute("data-variant-id"));
      const slot = this.data.slots.find((s) => s.id === slotId);
      const product = dedupeProducts(slot.products).find((p) => p.id === productId);
      const variant = product?.variants?.find((v) => v.id === variantId && v.available);
      if (!variant) return;

      const selected = this.selections[slotId] || [];
      const entry = selected.find((s) => s.productId === productId);
      if (!entry) return;
      entry.variantId = variant.id;
      entry.variantTitle = variant.title;
      entry.price = variant.price;
      entry.sku = variant.sku;
      this.selections[slotId] = selected;
      this.render();
      emit("bundle_slot_selected", {
        ...this.analyticsBase(),
        slot_id: slotId,
        selected_variant_ids: selected.map((s) => s.variantId).filter(Boolean),
      });
    }

    isComplete() {
      return this.data.slots.every((slot) => {
        const selected = this.selections[slot.id] || [];
        if (!slot.required) return selected.length === 0 || selected.length === slot.quantity;
        return (
          selected.length === slot.quantity &&
          selected.every((s) => s.variantId)
        );
      });
    }

    retailCents() {
      let total = 0;
      for (const slot of this.data.slots) {
        for (const item of this.selections[slot.id] || []) {
          total += Number(item.price || 0);
        }
      }
      return total;
    }

    syncSummary() {
      const items = [];
      for (const slot of this.data.slots) {
        for (const item of this.selections[slot.id] || []) {
          items.push(
            `<li>✓ ${escapeHtml(item.productTitle)}${
              item.variantTitle && item.variantTitle !== "Default Title"
                ? ` · ${escapeHtml(item.variantTitle)}`
                : ""
            }</li>`,
          );
        }
      }
      if (this.summaryList) {
        this.summaryList.innerHTML = items.join("") || "<li>No selections yet</li>";
      }

      const retail = this.retailCents();
      const bundlePrice = Math.round(Number(this.data.price) * 100);
      const savings = Math.max(0, retail - bundlePrice);
      if (this.retailEl) {
        this.retailEl.textContent = retail
          ? moneyFromCents(retail, this.data.moneyFormat)
          : "—";
      }
      if (this.savingsEl) {
        this.savingsEl.textContent = savings
          ? moneyFromCents(savings, this.data.moneyFormat)
          : "—";
      }
      if (this.cta) {
        this.cta.disabled = !this.isComplete();
      }
      if (this.isComplete()) {
        emit("bundle_completed", {
          ...this.analyticsBase(),
          selected_product_ids: this.selectedProductIds(),
          selected_variant_ids: this.selectedVariantIds(),
        });
      }
    }

    selectedProductIds() {
      return this.data.slots.flatMap((slot) =>
        (this.selections[slot.id] || []).map((s) => s.productId),
      );
    }

    selectedVariantIds() {
      return this.data.slots.flatMap((slot) =>
        (this.selections[slot.id] || []).map((s) => s.variantId).filter(Boolean),
      );
    }

    async addToCart() {
      if (!this.isComplete() || !this.cta) return;
      this.cta.disabled = true;
      this.setStatus("Adding bundle…");

      const instance = createInstanceId();
      const items = [];
      for (const slot of this.data.slots) {
        for (const item of this.selections[slot.id] || []) {
          items.push({
            id: item.variantId,
            quantity: 1,
            properties: {
              [ATTR.instance]: instance,
              [ATTR.id]: this.data.id,
              [ATTR.name]: this.data.name,
              [ATTR.slot]: slot.id,
              [ATTR.price]: String(this.data.price),
            },
          });
        }
      }

      try {
        const response = await fetch(
          window.Shopify?.routes?.root
            ? `${window.Shopify.routes.root}cart/add.js`
            : "/cart/add.js",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ items }),
          },
        );

        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(error.description || error.message || "Could not add bundle");
        }

        emit("bundle_added_to_cart", {
          ...this.analyticsBase(),
          bundle_instance: instance,
          selected_product_ids: this.selectedProductIds(),
          selected_variant_ids: this.selectedVariantIds(),
        });

        this.setStatus("Bundle added");
        document.dispatchEvent(new CustomEvent("aarla:bundle-added", { detail: { instance } }));

        // Prefer opening Dawn cart drawer when available; otherwise go to cart.
        if (typeof window.Shopify !== "undefined") {
          const drawer =
            document.querySelector("cart-drawer") ||
            document.querySelector("cart-notification");
          if (drawer && typeof drawer.open === "function") {
            fetch("/cart.js")
              .then((r) => r.json())
              .then((cart) => {
                document.dispatchEvent(new CustomEvent("cart:refresh"));
                drawer.open(cart);
              })
              .catch(() => {
                window.location.href = "/cart";
              });
            return;
          }
        }
        window.location.href = "/cart";
      } catch (error) {
        this.setStatus(
          error instanceof Error
            ? `${error.message}. Please replace the affected selection.`
            : "Could not add bundle. Please try again.",
        );
        this.cta.disabled = !this.isComplete();
      }
    }

    setStatus(message) {
      if (this.statusEl) this.statusEl.textContent = message;
    }
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function init() {
    document.querySelectorAll("[data-aarla-bundle-builder]").forEach((root) => {
      if (root.__aarlaBundleBuilder) return;
      root.__aarlaBundleBuilder = new BundleBuilder(root);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  document.addEventListener("shopify:section:load", init);
})();
