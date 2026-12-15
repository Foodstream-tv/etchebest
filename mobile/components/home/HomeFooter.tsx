import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles } from '@/contexts/ThemeContext';
import { WEB_BASE_URL } from '@/lib/calendar';

/**
 * End of the home page (web `HomeFooter`). The site map of the web is left out: the tab bar already does it.
 * The legal texts are opened on the website, their only source.
 */
export default function HomeFooter() {
    const styles = useStyles();
    const { t } = useI18n();
    const links = [
        { label: t('footer.terms'), path: '/cgu' },
        { label: t('footer.privacy'), path: '/confidentialite' },
    ];

    return (
        <View style={styles.footer}>
            <Text style={styles.brand}>Foodstream</Text>
            <Text style={styles.tagline}>{t('footer.tagline')}</Text>
            {links.map(({ label, path }) => (
                <Pressable key={path} onPress={() => void Linking.openURL(`${WEB_BASE_URL}${path}`)} style={styles.link} accessibilityRole="link" testID={`footer-${path.slice(1)}`}>
                    <Text style={styles.linkText}>{label}</Text>
                </Pressable>
            ))}
            <Text style={styles.copyright}>{t('footer.copyright')}</Text>
        </View>
    );
}

const useStyles = makeStyles(({ colors, fonts }) => ({
    footer: {
        marginTop: 40,
        marginHorizontal: 20,
        paddingTop: 24,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    brand: {
        color: colors.text,
        fontSize: 18,
        fontFamily: fonts.display,
    },
    tagline: {
        marginTop: 6,
        marginBottom: 6,
        color: colors.muted,
        fontSize: 14,
        lineHeight: 21,
    },
    link: {
        minHeight: 44,
        justifyContent: 'center',
    },
    linkText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
    },
    copyright: {
        marginTop: 10,
        color: colors.muted,
        fontSize: 12,
    },
}));
