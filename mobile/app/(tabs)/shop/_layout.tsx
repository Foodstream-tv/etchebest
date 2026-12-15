import { Stack } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import CartButton from '@/components/shop/CartButton';
import CartSheet from '@/components/shop/CartSheet';
import { CartProvider } from '@/contexts/CartContext';
import { useTheme } from '@/contexts/ThemeContext';

// Opening a category from a link still lets the back gesture reach the shop.
export const unstable_settings = { initialRouteName: 'index' };

/** Shop pages with their cart (web `ShopShell`); the tab bar stays visible in the categories. */
export default function ShopLayout() {
    const { colors } = useTheme();
    return (
        <CartProvider>
            <View style={{ flex: 1 }}>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
                <CartButton />
            </View>
            <CartSheet />
        </CartProvider>
    );
}
