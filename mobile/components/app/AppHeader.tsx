import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { useSessionUser } from '@/hooks/useSessionUser';

import AccessibilityButton from './AccessibilityButton';
import AccountMenu from './AccountMenu';
import { HEADER_HEIGHT } from './metrics';

/**
 * Top bar of every tab screen (web `AppTopNav`): logo, search, accessibility panel and account menu.
 * Search opens the dedicated `/search` screen instead of the web's inline dropdown.
 */
export default function AppHeader() {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const user = useSessionUser();

    return (
        <View style={[styles.bar, { paddingTop: insets.top }]}>
            <View style={styles.row}>
                <Pressable
                    onPress={() => router.navigate('/(tabs)' as never)}
                    style={styles.brand}
                    accessibilityRole="link"
                    accessibilityLabel={t('nav.homeAria')}
                    testID="header-home"
                >
                    <Image source={require('@/assets/images/logo-cloche.png')} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
                    <Text style={styles.wordmark} numberOfLines={1}>
                        Foodstream
                    </Text>
                </Pressable>
                <View style={styles.actions}>
                    <Pressable
                        onPress={() => router.push('/search' as never)}
                        style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel={t('search.openAria')}
                        testID="header-search"
                    >
                        <Ionicons name="search" size={21} color={colors.text} />
                    </Pressable>
                    <AccessibilityButton />
                    <AccountMenu user={user} />
                </View>
            </View>
        </View>
    );
}

const useStyles = makeStyles(({ colors, fonts }) => ({
    bar: {
        backgroundColor: colors.tabBar,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    row: {
        height: HEADER_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingLeft: 16,
        paddingRight: 10,
    },
    brand: {
        flexShrink: 1,
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    logo: {
        width: 42,
        height: 32,
    },
    wordmark: {
        flexShrink: 1,
        color: colors.text,
        fontSize: 20,
        fontFamily: fonts.display,
        letterSpacing: -0.3,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        backgroundColor: colors.surfaceStrong,
    },
}));
