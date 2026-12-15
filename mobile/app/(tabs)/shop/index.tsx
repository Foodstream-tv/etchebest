import { useRouter } from 'expo-router';
import React, { useRef } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, Text, View } from 'react-native';

import { THEME_TOGGLE_CLEARANCE } from '@/components/app/ThemeToggleButton';
import { CART_BUTTON_SIZE } from '@/components/shop/CartButton';
import ProductImage from '@/components/shop/ProductImage';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Screen from '@/components/ui/Screen';
import { SHOP_CATEGORIES } from '@/constants/shop';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles } from '@/contexts/ThemeContext';

/** Shop home (web `/shop`): presentation, then one picture card per category. */
export default function ShopScreen() {
    const styles = useStyles();
    const { t } = useI18n();
    const router = useRouter();
    const scrollRef = useRef<ScrollViewInstance>(null);
    const categoriesY = useRef(0);

    // Both buttons do nothing on the web: here they go to the categories, the only content there is.
    const showCategories = () => scrollRef.current?.scrollTo({ y: categoriesY.current, animated: true });

    return (
        <Screen edges={[]} testID="shop-screen">
            <ScrollView ref={scrollRef} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Card style={styles.hero}>
                    <Text style={styles.eyebrow}>{t('shop.title')}</Text>
                    <Text style={styles.title} accessibilityRole="header">
                        {t('shop.heroTitle')}
                    </Text>
                    <Text style={styles.description}>{t('shop.heroDesc')}</Text>
                    <View style={styles.actions}>
                        <Button label={t('shop.trends')} size="sm" onPress={showCategories} testID="shop-trends" />
                        <Button label={t('shop.popular')} size="sm" variant="secondary" onPress={showCategories} testID="shop-popular" />
                    </View>
                </Card>

                <View
                    style={styles.categories}
                    onLayout={(event) => {
                        categoriesY.current = event.nativeEvent.layout.y - 12;
                    }}
                >
                    {SHOP_CATEGORIES.map((category) => (
                        <Pressable
                            key={category.key}
                            onPress={() => router.push(`/shop/${category.key}` as never)}
                            style={({ pressed }) => [styles.category, pressed && styles.pressed]}
                            accessibilityRole="link"
                            accessibilityLabel={`${t(category.cardTitleKey)}. ${t(category.cardDescKey)}`}
                            testID={`shop-category-${category.key}`}
                        >
                            <ProductImage uri={category.image} style={styles.picture} />
                            <View style={styles.shade} />
                            <View style={styles.categoryTexts}>
                                <Text style={styles.categoryTitle}>{t(category.cardTitleKey)}</Text>
                                <Text style={styles.categoryDesc}>{t(category.cardDescKey)}</Text>
                                <View style={styles.explore}>
                                    <Text style={styles.exploreText}>{t('shop.explore')}</Text>
                                </View>
                            </View>
                        </Pressable>
                    ))}
                </View>
            </ScrollView>
        </Screen>
    );
}

const useStyles = makeStyles(({ colors, radii, fonts }) => ({
    content: {
        padding: 20,
        gap: 24,
        // The cart and theme buttons are stacked in the corner: the end of the page stays clear of them.
        paddingBottom: CART_BUTTON_SIZE + THEME_TOGGLE_CLEARANCE,
    },
    hero: {
        padding: 22,
        backgroundColor: colors.field,
    },
    eyebrow: {
        color: colors.orangeText,
        fontSize: 12,
        fontWeight: '600',
        letterSpacing: 1.6,
        textTransform: 'uppercase',
    },
    title: {
        marginTop: 10,
        color: colors.text,
        fontSize: 30,
        lineHeight: 36,
        fontFamily: fonts.display,
        letterSpacing: -0.5,
    },
    description: {
        marginTop: 10,
        color: colors.muted,
        fontSize: 15,
        lineHeight: 22,
    },
    actions: {
        marginTop: 18,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    categories: {
        gap: 18,
    },
    category: {
        height: 280,
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: colors.video,
    },
    pressed: {
        opacity: 0.9,
    },
    picture: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    shade: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.42)',
    },
    categoryTexts: {
        marginTop: 'auto',
        padding: 22,
    },
    categoryTitle: {
        color: colors.onDark,
        fontSize: 24,
        fontFamily: fonts.display,
    },
    categoryDesc: {
        marginTop: 6,
        color: colors.onDark,
        fontSize: 14,
    },
    explore: {
        marginTop: 14,
        alignSelf: 'flex-start',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: radii.pill,
        backgroundColor: 'rgba(0, 0, 0, 0.45)',
    },
    exploreText: {
        color: colors.onDark,
        fontSize: 14,
        fontWeight: '600',
    },
}));
