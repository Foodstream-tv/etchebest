import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { pageGlow } from '@/constants/theme';
import { useTheme } from '@/contexts/ThemeContext';

/**
 * Page background of the web (AppBackground.tsx): one calm warm tint coming from the top left.
 * The web uses a radial gradient, which React Native cannot draw without an extra native module:
 * a diagonal linear one gives the same soft falloff on a phone-sized screen.
 */
export default function BrandBackdrop() {
    const { scheme, colors } = useTheme();

    return (
        <View style={styles.overlay} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <LinearGradient
                colors={[pageGlow[scheme], colors.bg]}
                start={{ x: 0.25, y: 0 }}
                end={{ x: 0.6, y: 0.65 }}
                style={styles.fill}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFill,
    },
    fill: {
        flex: 1,
    },
});
