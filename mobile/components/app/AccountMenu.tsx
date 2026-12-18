import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Avatar from '@/components/ui/Avatar';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { authService, StoredUser } from '@/services/auth';
import { forgetGoogleAccount } from '@/utils/googleSession';

import { HEADER_HEIGHT } from './metrics';

// Each language is named in itself, so that it is found whatever the current one.
const LANGUAGES = [
    { code: 'fr', name: 'Français' },
    { code: 'en', name: 'English' },
] as const;

/** The avatar of the top bar and the account panel it opens (web `AccountMenu`). */
export default function AccountMenu({ user }: Readonly<{ user: StoredUser | null }>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t, locale, setLocale } = useI18n();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const [open, setOpen] = useState(false);
    const [signingOut, setSigningOut] = useState(false);

    const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.username || user?.email || t('nav.profile');
    const close = () => setOpen(false);

    const openProfile = () => {
        close();
        router.push('/(tabs)/profil' as never);
    };

    const signOut = async () => {
        if (signingOut) return;
        setSigningOut(true);
        try {
            await authService.logout();
        } finally {
            await forgetGoogleAccount();
            close();
            setSigningOut(false);
            router.replace('/login');
        }
    };

    return (
        <>
            <Pressable
                onPress={() => setOpen(true)}
                style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={t('nav.accountMenuAria')}
                accessibilityState={{ expanded: open }}
                testID="header-account"
            >
                <Avatar uri={user?.profileImageUrl} name={user?.username || user?.email} size={36} />
                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
            </Pressable>

            <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
                <Pressable style={styles.scrim} onPress={close} accessibilityRole="button" accessibilityLabel={t('common.close')} testID="account-menu-scrim" />
                <View style={[styles.panel, { top: insets.top + HEADER_HEIGHT }]} accessibilityViewIsModal testID="account-menu">
                    <View style={styles.identity}>
                        <Text style={styles.name} numberOfLines={1}>
                            {displayName}
                        </Text>
                        {user?.email && user.email !== displayName ? (
                            <Text style={styles.email} numberOfLines={1}>
                                {user.email}
                            </Text>
                        ) : null}
                    </View>

                    <Pressable onPress={openProfile} style={({ pressed }) => [styles.item, pressed && styles.pressed]} accessibilityRole="link" testID="account-profile">
                        <Ionicons name="person-outline" size={18} color={colors.muted} />
                        <Text style={styles.itemText}>{t('nav.myProfile')}</Text>
                    </Pressable>

                    <View style={[styles.item, styles.languageRow]}>
                        <Ionicons name="language-outline" size={18} color={colors.muted} />
                        <Text style={styles.itemText}>{t('profile.preferences.language')}</Text>
                        <View style={styles.languages} accessibilityRole="radiogroup" accessibilityLabel={t('profile.preferences.language')}>
                            {LANGUAGES.map(({ code, name }) => {
                                const active = locale === code;
                                return (
                                    <Pressable
                                        key={code}
                                        onPress={() => void setLocale(code)}
                                        style={[styles.language, active && styles.languageActive]}
                                        hitSlop={{ top: 4, bottom: 4 }}
                                        accessibilityRole="radio"
                                        accessibilityState={{ checked: active }}
                                        accessibilityLabel={name}
                                        testID={`account-locale-${code}`}
                                    >
                                        <Text style={[styles.languageText, active && styles.languageTextActive]}>{name}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>

                    <View style={styles.separator} />

                    <Pressable
                        onPress={() => void signOut()}
                        disabled={signingOut}
                        style={({ pressed }) => [styles.item, (pressed || signingOut) && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityState={{ busy: signingOut, disabled: signingOut }}
                        testID="account-signout"
                    >
                        <Ionicons name="log-out-outline" size={18} color={colors.muted} />
                        <Text style={styles.itemText}>{signingOut ? t('nav.signingOut') : t('profile.signout')}</Text>
                    </Pressable>
                </View>
            </Modal>
        </>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    trigger: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        minHeight: 44,
        paddingLeft: 4,
        paddingRight: 6,
        borderRadius: radii.pill,
    },
    pressed: {
        backgroundColor: colors.surfaceStrong,
    },
    scrim: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    panel: {
        position: 'absolute',
        right: 12,
        width: 300,
        maxWidth: '92%',
        padding: 8,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.cardSolid,
        boxShadow: '0px 12px 32px rgba(0, 0, 0, 0.22)',
        elevation: 12,
    },
    identity: {
        paddingHorizontal: 12,
        paddingTop: 8,
        paddingBottom: 12,
        marginBottom: 6,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    name: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '700',
    },
    email: {
        color: colors.muted,
        fontSize: 13,
        marginTop: 2,
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 48,
        paddingHorizontal: 12,
        borderRadius: radii.md,
    },
    itemText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
    },
    languageRow: {
        flexWrap: 'wrap',
        rowGap: 4,
        paddingVertical: 4,
    },
    languages: {
        flexDirection: 'row',
        gap: 4,
        marginLeft: 'auto',
    },
    language: {
        minHeight: 36,
        justifyContent: 'center',
        paddingHorizontal: 12,
        borderRadius: radii.pill,
        backgroundColor: colors.surfaceStrong,
    },
    languageActive: {
        backgroundColor: colors.orange,
    },
    languageText: {
        color: colors.text,
        fontSize: 12,
        fontWeight: '600',
    },
    languageTextActive: {
        color: colors.onBrand,
    },
    separator: {
        height: 1,
        marginVertical: 6,
        backgroundColor: colors.border,
    },
}));
