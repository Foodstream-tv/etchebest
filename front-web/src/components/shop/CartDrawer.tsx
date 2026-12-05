"use client";

import Image from "next/image";
import { Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";

import { useCart } from "@/components/shop/CartContext";
import { useI18n } from "@/i18n/LanguageContext";

export default function CartDrawer() {
  const {
    items,
    isOpen,
    closeCart,
    addToCart,
    decreaseQuantity,
    removeFromCart,
    clearCart,
    totalPrice,
    totalItems,
  } = useCart();
  const { t } = useI18n();

  return (
    <>
      <button
        type="button"
        onClick={closeCart}
        aria-label={t("shop.cart.close")}
        inert={!isOpen}
        className={`fixed inset-0 z-40 border-0 bg-black/40 transition outline-none cursor-default ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        aria-labelledby="cart-drawer-title"
        aria-modal={isOpen}
        inert={!isOpen}
        role="dialog"
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-gray-200 bg-white shadow-2xl transition-transform dark:border-white/10 dark:bg-[#1f1712] ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div
              className="rounded-full bg-orange-100 p-2 dark:bg-orange-500/10"
              aria-hidden="true"
            >
              <ShoppingCart className="h-5 w-5 text-orange-600 dark:text-orange-300" />
            </div>

            <div>
              <h2
                id="cart-drawer-title"
                className="font-display text-xl font-semibold text-gray-900 dark:text-white"
              >
                {t("shop.cart.title")}
              </h2>

              <p className="text-sm text-gray-500 dark:text-gray-400">
                {t("shop.cart.items", {
                  count: totalItems,
                  plural: totalItems > 1 ? "s" : "",
                })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeCart}
            aria-label={t("shop.cart.close")}
            className="rounded-full p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div
                className="rounded-full bg-gray-100 p-4 dark:bg-neutral-900"
                aria-hidden="true"
              >
                <ShoppingCart className="h-8 w-8 text-gray-400" />
              </div>

              <h3 className="mt-4 text-lg font-bold text-gray-900 dark:text-white">
                {t("shop.cart.empty")}
              </h3>

              <p className="mt-2 max-w-xs text-sm text-gray-500 dark:text-gray-400">
                {t("shop.cart.emptyDesc")}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-gray-200 p-3 dark:border-white/10"
                >
                  <div className="flex gap-3">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl">
                      <Image
                        src={item.image}
                        alt={`Image du produit ${item.name}`}
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium uppercase tracking-wide text-orange-600 dark:text-orange-300">
                        {item.category}
                      </p>

                      <h3 className="truncate text-sm font-bold text-gray-900 dark:text-white">
                        {item.name}
                      </h3>

                      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                        {item.price.toFixed(2)} €
                      </p>

                      <div className="mt-3 flex items-center justify-between">
                        <div
                          className="flex items-center gap-2"
                          aria-label={t("shop.cart.quantityAria", { name: item.name })}
                        >
                          <button
                            type="button"
                            onClick={() => decreaseQuantity(item.id)}
                            aria-label={t("shop.cart.decreaseQty", { name: item.name })}
                            className="rounded-full border border-gray-200 p-1.5 transition hover:bg-gray-100 dark:border-white/15 dark:hover:bg-white/10"
                          >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <span
                            className="min-w-[24px] text-center text-sm font-semibold"
                            aria-live="polite"
                          >
                            {item.quantity}
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              addToCart({
                                id: item.id,
                                name: item.name,
                                price: item.price,
                                image: item.image,
                                category: item.category,
                              })
                            }
                            aria-label={t("shop.cart.increaseQty", { name: item.name })}
                            className="rounded-full border border-gray-200 p-1.5 transition hover:bg-gray-100 dark:border-white/15 dark:hover:bg-white/10"
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={t("shop.cart.removeItem", { name: item.name })}
                          className="rounded-full p-2 text-red-500 transition hover:bg-red-50 dark:hover:bg-red-500/10"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-gray-200 px-5 py-4 dark:border-white/10">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm text-gray-500 dark:text-gray-400">
              {t("shop.cart.total")}
            </span>

            <span className="text-xl font-extrabold text-gray-900 dark:text-white">
              {totalPrice.toFixed(2)} €
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={clearCart}
              disabled={items.length === 0}
              className="rounded-xl border border-gray-300 px-4 py-3 text-sm font-semibold transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/15 dark:hover:bg-white/10"
            >
              {t("shop.cart.clear")}
            </button>

            <button
              type="button"
              disabled={items.length === 0}
              className="rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-[#1a0f05] transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t("shop.cart.checkout")}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}