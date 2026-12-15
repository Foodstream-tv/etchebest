import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/contexts/ThemeContext';

type BadgeProps = {
    label: string;
    /**
     * live / scheduled / replay: status of a live (red / blue / red, white text);
     * gradient: brand highlight; dark: overlay on thumbnails; soft: orange tinted; neutral
     */
    tone?: 'live' | 'scheduled' | 'replay' | 'gradient' | 'dark' | 'soft' | 'neutral';
    style?: StyleProp<ViewStyle>;
};

/** Status and information pills (web `LiveGridCard`, `LiveTagSection`). */
export default function Badge({ label, tone = 'neutral', style }: Readonly<BadgeProps>) {
    const styles = useStyles();
    const { gradient } = useTheme();

    if (tone === 'gradient') {
        return (
            <LinearGradient colors={gradient} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={[styles.pill, style]}>
                <Text style={[styles.text, styles.onBrand]}>{label}</Text>
            </LinearGradient>
        );
    }

    const fill = { live: styles.live, replay: styles.live, scheduled: styles.scheduled, dark: styles.dark, soft: styles.soft, neutral: styles.neutral }[tone];
    const text = tone === 'soft' ? styles.softText : tone === 'neutral' ? styles.neutralText : styles.onDark;

    return (
        <View style={[styles.pill, fill, style]}>
            <Text style={[styles.text, text]} numberOfLines={1}>
                {label}
            </Text>
        </View>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    pill: {
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radii.pill,
    },
    live: {
        backgroundColor: colors.live,
    },
    scheduled: {
        backgroundColor: colors.scheduled,
    },
    dark: {
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
    },
    soft: {
        backgroundColor: colors.orangeSoft,
    },
    neutral: {
        backgroundColor: colors.surfaceStrong,
    },
    text: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
    onBrand: {
        color: colors.onBrand,
    },
    onDark: {
        color: colors.onDark,
    },
    softText: {
        color: colors.orangeText,
    },
    neutralText: {
        color: colors.muted,
    },
}));
