import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { useCart } from '@/contexts/CartContext';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

export const CART_BUTTON_SIZE = 56;

/** Floating cart button of the shop, with the number of articles (web `CartButton`). */
export default function CartButton() {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const { totalItems, openCart } = useCart();

    return (
        <Pressable
            onPress={openCart}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={
                totalItems > 0 ? t('shop.cart.openWithCountAria', { count: totalItems, plural: totalItems > 1 ? 's' : '' }) : t('shop.cart.openAria')
            }
            testID="cart-open"
        >
            <Ionicons name="cart-outline" size={26} color={colors.onBrand} />
            {totalItems > 0 ? (
                <View style={styles.count}>
                    <Text style={styles.countText}>{totalItems}</Text>
                </View>
            ) : null}
        </Pressable>
    );
}

const useStyles = makeStyles(({ colors }) => ({
    button: {
        position: 'absolute',
        right: 14,
        bottom: 14,
        width: CART_BUTTON_SIZE,
        height: CART_BUTTON_SIZE,
        borderRadius: CART_BUTTON_SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.orange,
        boxShadow: `0px 8px 20px ${colors.orangeGlow}`,
        elevation: 6,
    },
    pressed: {
        transform: [{ scale: 0.95 }],
    },
    count: {
        position: 'absolute',
        top: -4,
        right: -4,
        minWidth: 24,
        height: 24,
        paddingHorizontal: 5,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.cardSolid,
        borderWidth: 1,
        borderColor: colors.border,
    },
    countText: {
        color: colors.orangeText,
        fontSize: 12,
        fontWeight: '700',
    },
}));
