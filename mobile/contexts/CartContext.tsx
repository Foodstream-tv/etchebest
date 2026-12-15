import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { findProduct, Product } from '@/constants/shop';
import { storage } from '@/services/storage';

export const CART_STORAGE_KEY = 'foodstream-cart';
const MAX_QUANTITY = 99;

/** What is kept on the device: SecureStore holds small values only, the product itself comes from the catalogue. */
type CartLine = { id: string; quantity: number };
export type CartItem = Product & { quantity: number };

type CartContextValue = {
    items: CartItem[];
    totalItems: number;
    totalPrice: number;
    isOpen: boolean;
    openCart: () => void;
    closeCart: () => void;
    addToCart: (id: string) => void;
    decreaseQuantity: (id: string) => void;
    removeFromCart: (id: string) => void;
    clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

/** Drops anything that is not a known product with a valid quantity. */
export function parseCart(raw: string | null): CartLine[] {
    if (!raw) return [];
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .filter((line): line is CartLine => typeof line?.id === 'string' && Number.isInteger(line?.quantity) && line.quantity > 0 && Boolean(findProduct(line.id)))
            .map(({ id, quantity }) => ({ id, quantity: Math.min(quantity, MAX_QUANTITY) }));
    } catch {
        return [];
    }
}

export function CartProvider({ children }: Readonly<{ children: React.ReactNode }>) {
    const [lines, setLines] = useState<CartLine[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const linesRef = useRef<CartLine[]>([]);
    /** A product added before the stored cart was read must not be overwritten by it. */
    const touched = useRef(false);

    useEffect(() => {
        let active = true;
        void storage.getItem(CART_STORAGE_KEY).then((raw) => {
            if (!active || touched.current) return;
            linesRef.current = parseCart(raw);
            setLines(linesRef.current);
        });
        return () => {
            active = false;
        };
    }, []);

    const update = useCallback((change: (current: CartLine[]) => CartLine[]) => {
        touched.current = true;
        linesRef.current = change(linesRef.current);
        setLines(linesRef.current);
        void storage.setItem(CART_STORAGE_KEY, JSON.stringify(linesRef.current));
    }, []);

    const openCart = useCallback(() => setIsOpen(true), []);
    const closeCart = useCallback(() => setIsOpen(false), []);

    const addToCart = useCallback(
        (id: string) => {
            if (!findProduct(id)) return;
            update((current) =>
                current.some((line) => line.id === id)
                    ? current.map((line) => (line.id === id ? { ...line, quantity: Math.min(line.quantity + 1, MAX_QUANTITY) } : line))
                    : [...current, { id, quantity: 1 }]
            );
            setIsOpen(true);
        },
        [update]
    );
    const decreaseQuantity = useCallback(
        (id: string) =>
            update((current) => current.map((line) => (line.id === id ? { ...line, quantity: line.quantity - 1 } : line)).filter((line) => line.quantity > 0)),
        [update]
    );
    const removeFromCart = useCallback((id: string) => update((current) => current.filter((line) => line.id !== id)), [update]);
    const clearCart = useCallback(() => update(() => []), [update]);

    const value = useMemo<CartContextValue>(() => {
        const items = lines.flatMap(({ id, quantity }) => {
            const product = findProduct(id);
            return product ? [{ ...product, quantity }] : [];
        });
        return {
            items,
            totalItems: items.reduce((sum, item) => sum + item.quantity, 0),
            totalPrice: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
            isOpen,
            openCart,
            closeCart,
            addToCart,
            decreaseQuantity,
            removeFromCart,
            clearCart,
        };
    }, [lines, isOpen, openCart, closeCart, addToCart, decreaseQuantity, removeFromCart, clearCart]);

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
    const context = useContext(CartContext);
    if (!context) throw new Error('useCart must be used within CartProvider');
    return context;
}
