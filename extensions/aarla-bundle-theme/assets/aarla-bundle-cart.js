/**
 * Lightweight cart helpers for Dawn cart page / drawer.
 * Groups lines by _bundle_instance and supports Remove Bundle.
 * Theme-specific: observes cart DOM; does not replace Dawn cart.
 */
(function () {
  const INSTANCE_KEY = "_bundle_instance";
  const NAME_KEY = "_bundle_name";

  function getProp(item, key) {
    return item?.properties?.[key] || item?.properties?.[key.replace(/^_/, "")] || null;
  }

  async function fetchCart() {
    const response = await fetch("/cart.js", { headers: { Accept: "application/json" } });
    return response.json();
  }

  function groupBundleItems(items) {
    const groups = {};
    for (const item of items) {
      const instance = getProp(item, INSTANCE_KEY);
      if (!instance) continue;
      if (!groups[instance]) {
        groups[instance] = {
          instance,
          name: getProp(item, NAME_KEY) || "Bundle",
          keys: [],
          items: [],
        };
      }
      groups[instance].keys.push(item.key);
      groups[instance].items.push(item);
    }
    return groups;
  }

  async function removeBundle(instance) {
    const cart = await fetchCart();
    const groups = groupBundleItems(cart.items || []);
    const group = groups[instance];
    if (!group) return;

    const updates = {};
    for (const key of group.keys) updates[key] = 0;

    await fetch("/cart/update.js", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ updates }),
    });

    document.dispatchEvent(new CustomEvent("cart:refresh"));
    window.location.reload();
  }

  function enhanceCartDom(cart) {
    const groups = groupBundleItems(cart.items || []);
    if (!Object.keys(groups).length) return;

    // Annotate line items when Dawn exposes data-variant-id / data-key attributes.
    document.querySelectorAll("[data-aarla-bundle-remove]").forEach((el) => el.remove());

    Object.values(groups).forEach((group) => {
      const firstKey = group.keys[0];
      const lineEl =
        document.querySelector(`[data-key="${CSS.escape(firstKey)}"]`) ||
        document.querySelector(`a[href*="/products/"]`) ||
        null;

      const bar = document.createElement("div");
      bar.className = "aarla-cart-bundle-bar";
      bar.setAttribute("data-aarla-bundle-remove", group.instance);
      bar.innerHTML = `
        <div class="aarla-cart-bundle-bar__label">
          <strong>${escapeHtml(group.name)}</strong>
          <span>${group.items.length} items</span>
        </div>
        <button type="button" class="aarla-cart-bundle-bar__remove" data-instance="${escapeHtml(group.instance)}">
          Remove bundle
        </button>
      `;

      const cartItems =
        document.querySelector("cart-items") ||
        document.querySelector("#main-cart-items") ||
        document.querySelector(".cart-items") ||
        document.querySelector("form[action='/cart']");

      if (cartItems && !cartItems.querySelector(`[data-aarla-bundle-remove="${CSS.escape(group.instance)}"]`)) {
        cartItems.prepend(bar);
      } else if (lineEl?.parentElement) {
        lineEl.parentElement.prepend(bar);
      }

      bar.querySelector("button")?.addEventListener("click", () => {
        removeBundle(group.instance);
      });
    });
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function init() {
    try {
      const cart = await fetchCart();
      enhanceCartDom(cart);
      window.__aarlaBundleCart = { groups: groupBundleItems(cart.items || []), removeBundle };
    } catch (_) {
      /* cart page may not be present */
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  document.addEventListener("cart:refresh", init);
  document.addEventListener("aarla:bundle-added", init);
})();
