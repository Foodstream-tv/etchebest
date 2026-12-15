import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';

import { THEME_TOGGLE_CLEARANCE } from '@/components/app/ThemeToggleButton';
import { CART_BUTTON_SIZE } from '@/components/shop/CartButton';
import ProductImage from '@/components/shop/ProductImage';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Screen from '@/components/ui/Screen';
import { EmptyState } from '@/components/ui/States';
import { findCategory, formatPrice } from '@/constants/shop';
import { useCart } from '@/contexts/CartContext';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

/** Products of one category (web `/shop/ustensiles`, `/shop/live`, `/shop/food`). */
export default function ShopCategoryScreen() {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const router = useRouter();
    const { addToCart } = useCart();
    const { width } = useWindowDimensions();
    const params = useLocalSearchParams<{ category?: string | string[] }>();
    const category = findCategory(Array.isArray(params.category) ? params.category[0] : params.category);
    const columns = width >= 600 ? 2 : 1;

    const goBack = () => {
        if (router.canGoBack()) router.back();
        else router.replace('/shop' as never);
    };

    if (!category) {
        return (
            <Screen edges={[]} testID="shop-category-unknown">
                <EmptyState
                    icon="bag-handle-outline"
                    title={t('common.notFoundTitle')}
                    actionLabel={t('shop.food.back')}
                    onAction={() => router.replace('/shop' as never)}
                />
            </Screen>
        );
    }

    return (
        <Screen edges={[]} testID={`shop-${category.key}`}>
            <FlatList
                // The number of columns cannot change on a mounted list (rotation, tablet split view).
                key={columns}
                numColumns={columns}
                data={category.products}
                keyExtractor={(product) => product.id}
                contentContainerStyle={styles.content}
                columnWrapperStyle={columns > 1 ? styles.columns : undefined}
                showsVerticalScrollIndicator={false}
                ListHeaderComponent={
                    <View style={styles.header}>
                        <Pressable onPress={goBack} style={styles.back} accessibilityRole="link" accessibilityLabel={t('shop.food.back')} testID="shop-back">
                            <Ionicons name="arrow-back" size={18} color={colors.muted} />
                            <Text style={styles.backText}>{t('shop.food.back')}</Text>
                        </Pressable>
                        <Text style={styles.title} accessibilityRole="header">
                            {t(category.titleKey)}
                        </Text>
                        <Text style={styles.description}>{t(category.descKey)}</Text>
                    </View>
                }
                renderItem={({ item }) => (
                    <Card style={styles.product} testID={`product-${item.id}`}>
                        <ProductImage uri={item.image} style={styles.picture} />
                        <View style={styles.productBody}>
                            <Text style={styles.name}>{item.name}</Text>
                            <Text style={styles.price}>{formatPrice(item.price)}</Text>
                            <Button
                                label={t('shop.food.addToCart')}
                                accessibilityLabel={`${t('shop.food.addToCart')} : ${item.name}`}
                                size="sm"
                                onPress={() => addToCart(item.id)}
                                style={styles.add}
                                testID={`add-${item.id}`}
                            />
                        </View>
                    </Card>
                )}
            />
        </Screen>
    );
}

const useStyles = makeStyles(({ colors, fonts }) => ({
    content: {
        paddingHorizontal: 20,
        paddingTop: 8,
        gap: 18,
        paddingBottom: CART_BUTTON_SIZE + THEME_TOGGLE_CLEARANCE,
    },
    columns: {
        gap: 18,
    },
    header: {
        marginBottom: 2,
    },
    back: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 44,
    },
    backText: {
        color: colors.muted,
        fontSize: 14,
        fontWeight: '600',
    },
    title: {
        marginTop: 4,
        color: colors.text,
        fontSize: 28,
        lineHeight: 34,
        fontFamily: fonts.display,
        letterSpacing: -0.5,
    },
    description: {
        marginTop: 8,
        color: colors.muted,
        fontSize: 14,
        lineHeight: 21,
    },
    product: {
        flex: 1,
        borderRadius: 20,
    },
    picture: {
        height: 200,
        width: '100%',
    },
    productBody: {
        padding: 16,
    },
    name: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '700',
    },
    price: {
        marginTop: 4,
        color: colors.muted,
        fontSize: 14,
    },
    add: {
        marginTop: 14,
    },
}));
