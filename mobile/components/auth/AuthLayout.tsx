import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import AccessibilityButton from '@/components/app/AccessibilityButton';
import ThemeToggleButton from '@/components/app/ThemeToggleButton';
import Card from '@/components/ui/Card';
import Screen from '@/components/ui/Screen';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { useI18n } from '@/contexts/LanguageContext';

type AuthLayoutProps = React.PropsWithChildren<{
    title: string;
    subtitle?: string;
    /** Optional "back" link above the brand row */
    back?: { label: string; onPress: () => void; testID?: string };
    /** "No account yet? Sign up" row under the form */
    bottomText?: string;
    bottomLinkLabel?: string;
    onBottomLinkPress?: () => void;
    testID?: string;
}>;

/**
 * Shared frame of the auth screens, equivalent of the web `AuthCard`: themed page,
 * keyboard avoidance, brand row, then a rounded card with title / subtitle. The theme and
 * accessibility buttons float in the corner, as on the web.
 */
export default function AuthLayout({
    title,
    subtitle,
    back,
    bottomText,
    bottomLinkLabel,
    onBottomLinkPress,
    children,
    testID,
}: Readonly<AuthLayoutProps>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();

    return (
        <Screen edges={['top', 'bottom']} testID={testID}>
            <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                    showsVerticalScrollIndicator={false}
                >
                    {back ? (
                        <Pressable
                            onPress={back.onPress}
                            testID={back.testID}
                            accessibilityRole="button"
                            accessibilityLabel={back.label}
                            hitSlop={8}
                            style={styles.back}
                        >
                            <Ionicons name="arrow-back" size={20} color={colors.text} />
                            <Text style={styles.backText}>{back.label}</Text>
                        </Pressable>
                    ) : null}

                    <View style={styles.brandRow}>
                        <Image
                            source={require('@/assets/images/logo-cloche.png')}
                            style={styles.logo}
                            resizeMode="contain"
                            accessibilityLabel={t('auth.brand.logoAlt')}
                        />
                        <Text style={styles.brand} accessibilityRole="header">
                            Foodstream
                        </Text>
                    </View>

                    <Card style={styles.card}>
                        <Text style={styles.title} accessibilityRole="header">
                            {title}
                        </Text>
                        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

                        <View style={styles.body}>{children}</View>
                    </Card>

                    {bottomText && bottomLinkLabel ? (
                        <View style={styles.bottomRow}>
                            <Text style={styles.bottomText}>{bottomText}</Text>
                            <Pressable
                                onPress={onBottomLinkPress}
                                accessibilityRole="link"
                                accessibilityLabel={bottomLinkLabel}
                                hitSlop={8}
                                style={styles.bottomLinkWrap}
                            >
                                <Text style={styles.bottomLink}>{bottomLinkLabel}</Text>
                            </Pressable>
                        </View>
                    ) : null}
                </ScrollView>
            </KeyboardAvoidingView>
            <AccessibilityButton style={styles.accessibility} />
            <ThemeToggleButton style={styles.themeToggle} />
        </Screen>
    );
}

const useStyles = makeStyles(({ colors, fonts }) => ({
    flex: {
        flex: 1,
    },
    content: {
        flexGrow: 1,
        paddingHorizontal: 20,
        paddingTop: 16,
        // Keeps the end of the form clear of the two floating buttons.
        paddingBottom: 140,
        justifyContent: 'center',
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
    },
    back: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 44,
    },
    backText: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '600',
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 18,
    },
    logo: {
        width: 52,
        height: 40,
    },
    brand: {
        color: colors.text,
        fontSize: 20,
        fontFamily: fonts.display,
        letterSpacing: -0.2,
    },
    card: {
        padding: 24,
        backgroundColor: colors.cardSolid,
    },
    title: {
        color: colors.text,
        fontSize: 34,
        lineHeight: 38,
        // Android cuts the descenders of the last line when the line height is tighter than the font's.
        paddingBottom: 8,
        fontFamily: fonts.display,
        letterSpacing: -0.8,
    },
    subtitle: {
        marginTop: 10,
        color: colors.muted,
        fontSize: 14,
        lineHeight: 22,
    },
    body: {
        marginTop: 22,
    },
    bottomRow: {
        marginTop: 20,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    bottomText: {
        color: colors.muted,
        fontSize: 14,
    },
    bottomLinkWrap: {
        minHeight: 44,
        justifyContent: 'center',
    },
    bottomLink: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '700',
        textDecorationLine: 'underline',
        textDecorationColor: colors.orange,
    },
    accessibility: {
        position: 'absolute',
        right: 16,
        bottom: 20,
        backgroundColor: colors.cardSolid,
        borderWidth: 1,
        borderColor: colors.border,
        boxShadow: '0px 6px 16px rgba(0, 0, 0, 0.18)',
        elevation: 4,
    },
    themeToggle: {
        right: 16,
        bottom: 76,
    },
}));
