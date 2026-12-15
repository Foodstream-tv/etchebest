// Mobile-only keys of the shop; everything else (`shop.*`) comes from shared.{fr,en}.ts.
export const fr = {
    'shop.checkoutSoon': 'La commande arrive bientôt : ton panier est gardé sur cet appareil.',
} as const;

export const en: Record<keyof typeof fr, string> = {
    'shop.checkoutSoon': 'Checkout is coming soon: your cart is kept on this device.',
};
