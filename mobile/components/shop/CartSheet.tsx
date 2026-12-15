import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Button from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { formatPrice } from '@/constants/shop';
import { CartItem, useCart } from '@/contexts/CartContext';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

import ProductImage from './ProductImage';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function RoundButton({ icon, label, onPress, testID }: Readonly<{ icon: IconName; label: string; onPress: () => void; testID: string }>) {
    const styles = useStyles();
    const { colors } = useTheme();
    return (
        <Pressable
            onPress={onPress}
            hitSlop={4}
            style={({ pressed }) => [styles.round, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={label}
            testID={testID}
        >
            <Ionicons name={icon} size={18} color={icon === 'trash-outline' ? colors.danger : colors.text} />
        </Pressable>
    );
}

function CartRow({ item }: Readonly<{ item: CartItem }>) {
    const styles = useStyles();
    const { t } = useI18n();
    const { addToCart, decreaseQuantity, removeFromCart } = useCart();
    const { id, name } = item;

    return (
        <View style={styles.row} testID={`cart-item-${id}`}>
            <ProductImage uri={item.image} style={styles.thumbnail} />
            <View style={styles.rowTexts}>
                <Text style={styles.category}>{item.category}</Text>
                <Text style={styles.name} numberOfLines={2}>
                    {name}
                </Text>
                <Text style={styles.price}>{formatPrice(item.price)}</Text>
                <View style={styles.quantityRow}>
                    <RoundButton icon="remove" label={t('shop.cart.decreaseQty', { name })} onPress={() => decreaseQuantity(id)} testID={`cart-decrease-${id}`} />
                    <Text style={styles.quantity} accessibilityLiveRegion="polite" accessibilityLabel={`${t('shop.cart.quantityAria', { name })} : ${item.quantity}`}>
                        {item.quantity}
                    </Text>
                    <RoundButton icon="add" label={t('shop.cart.increaseQty', { name })} onPress={() => addToCart(id)} testID={`cart-increase-${id}`} />
                    <View style={styles.spacer} />
                    <RoundButton icon="trash-outline" label={t('shop.cart.removeItem', { name })} onPress={() => removeFromCart(id)} testID={`cart-remove-${id}`} />
                </View>
            </View>
        </View>
    );
}

/** The cart (web `CartDrawer`), as a bottom sheet on a phone. */
export default function CartSheet() {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const insets = useSafeAreaInsets();
    const { items, isOpen, closeCart, clearCart, totalItems, totalPrice } = useCart();
    const empty = items.length === 0;

    return (
        <Modal visible={isOpen} transparent animationType="slide" onRequestClose={closeCart} statusBarTranslucent>
            <Pressable style={styles.scrim} onPress={closeCart} accessibilityRole="button" accessibilityLabel={t('shop.cart.close')} />
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} accessibilityViewIsModal testID="cart-sheet">
                <View style={styles.header}>
                    <View style={styles.headerIcon}>
                        <Ionicons name="cart-outline" size={20} color={colors.orangeText} />
                    </View>
                    <View style={styles.headerTexts}>
                        <Text style={styles.title} accessibilityRole="header">
                            {t('shop.cart.title')}
                        </Text>
                        <Text style={styles.count}>{t('shop.cart.items', { count: totalItems, plural: totalItems > 1 ? 's' : '' })}</Text>
                    </View>
                    <Pressable onPress={closeCart} style={styles.close} accessibilityRole="button" accessibilityLabel={t('shop.cart.close')} testID="cart-close">
                        <Ionicons name="close" size={22} color={colors.text} />
                    </Pressable>
                </View>

                {empty ? (
                    <EmptyState icon="cart-outline" title={t('shop.cart.empty')} description={t('shop.cart.emptyDesc')} testID="cart-empty" />
                ) : (
                    <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                        {items.map((item) => (
                            <CartRow key={item.id} item={item} />
                        ))}
                    </ScrollView>
                )}

                <View style={styles.footer}>
                    <View style={styles.totalRow}>
                        <Text style={styles.totalLabel}>{t('shop.cart.total')}</Text>
                        <Text style={styles.total} testID="cart-total">
                            {formatPrice(totalPrice)}
                        </Text>
                    </View>
                    <View style={styles.actions}>
                        <Button label={t('shop.cart.clear')} variant="secondary" disabled={empty} onPress={clearCart} style={styles.action} testID="cart-clear" />
                        {/* The web has no checkout yet either: its button does nothing. Disabled here rather than silently dead. */}
                        <Button label={t('shop.cart.checkout')} disabled style={styles.action} testID="cart-checkout" />
                    </View>
                    <Text style={styles.soon}>{t('shop.checkoutSoon')}</Text>
                </View>
            </View>
        </Modal>
    );
}

const useStyles = makeStyles(({ colors, radii, fonts }) => ({
    scrim: {
        flex: 1,
        backgroundColor: colors.overlay,
    },
    sheet: {
        maxHeight: '85%',
        backgroundColor: colors.cardSolid,
        borderTopLeftRadius: radii.card,
        borderTopRightRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingLeft: 20,
        paddingRight: 12,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.orangeSoft,
    },
    headerTexts: {
        flex: 1,
    },
    title: {
        color: colors.text,
        fontSize: 20,
        fontFamily: fonts.display,
    },
    count: {
        color: colors.muted,
        fontSize: 13,
    },
    close: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    list: {
        flexGrow: 0,
    },
    listContent: {
        padding: 16,
        gap: 12,
    },
    row: {
        flexDirection: 'row',
        gap: 12,
        padding: 12,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: colors.border,
    },
    thumbnail: {
        width: 80,
        height: 80,
        borderRadius: radii.md,
    },
    rowTexts: {
        flex: 1,
    },
    category: {
        color: colors.orangeText,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.5,
        textTransform: 'uppercase',
    },
    name: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
    },
    price: {
        color: colors.muted,
        fontSize: 13,
        marginTop: 2,
    },
    quantityRow: {
        marginTop: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    round: {
        width: 40,
        height: 40,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        backgroundColor: colors.surfaceStrong,
    },
    quantity: {
        minWidth: 24,
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
        textAlign: 'center',
    },
    spacer: {
        flex: 1,
    },
    footer: {
        paddingHorizontal: 20,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    totalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    totalLabel: {
        color: colors.muted,
        fontSize: 14,
    },
    total: {
        color: colors.text,
        fontSize: 20,
        fontWeight: '800',
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
    },
    action: {
        flex: 1,
    },
    soon: {
        marginTop: 10,
        color: colors.muted,
        fontSize: 12,
        textAlign: 'center',
    },
}));
