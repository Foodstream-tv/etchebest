import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleProp, ViewStyle } from 'react-native';

import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

/** Size of the button, and the room a page keeps at its end so that nothing stays hidden under it. */
export const THEME_TOGGLE_SIZE = 44;
export const THEME_TOGGLE_CLEARANCE = THEME_TOGGLE_SIZE + 24;

/**
 * Round button switching between the light and the dark theme (web `ThemeToggleButton`).
 * The caller places it; "follow the system" stays available in the settings.
 */
export default function ThemeToggleButton({ style }: Readonly<{ style?: StyleProp<ViewStyle> }>) {
    const styles = useStyles();
    const { scheme, colors, setPreference } = useTheme();
    const { t } = useI18n();
    const dark = scheme === 'dark';

    return (
        <Pressable
            onPress={() => void setPreference(dark ? 'light' : 'dark')}
            style={({ pressed }) => [styles.button, pressed && styles.pressed, style]}
            accessibilityRole="button"
            accessibilityLabel={dark ? t('theme.switchToLight') : t('theme.switchToDark')}
            testID="theme-toggle"
        >
            <Ionicons name={dark ? 'sunny-outline' : 'moon-outline'} size={20} color={dark ? colors.warning : colors.text} />
        </Pressable>
    );
}

const useStyles = makeStyles(({ colors }) => ({
    button: {
        position: 'absolute',
        width: THEME_TOGGLE_SIZE,
        height: THEME_TOGGLE_SIZE,
        borderRadius: THEME_TOGGLE_SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.cardSolid,
        borderWidth: 1,
        borderColor: colors.border,
        boxShadow: '0px 6px 16px rgba(0, 0, 0, 0.18)',
        elevation: 4,
    },
    pressed: {
        transform: [{ scale: 0.94 }],
    },
}));
