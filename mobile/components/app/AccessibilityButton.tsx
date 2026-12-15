import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';

import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

import AccessibilitySheet from './AccessibilitySheet';

/** Opens the accessibility panel; an orange dot says that a setting is on (web `AccessibilityButton`). */
export default function AccessibilityButton({ style }: Readonly<{ style?: StyleProp<ViewStyle> }>) {
    const styles = useStyles();
    const { colors, accessibilityCustomized } = useTheme();
    const { t } = useI18n();
    const [open, setOpen] = useState(false);

    return (
        <>
            <Pressable
                onPress={() => setOpen(true)}
                style={({ pressed }) => [styles.button, pressed && styles.pressed, style]}
                accessibilityRole="button"
                accessibilityLabel={t('a11y.open')}
                testID="accessibility-open"
            >
                <Ionicons name="glasses-outline" size={22} color={colors.text} />
                {accessibilityCustomized ? <View style={styles.dot} testID="accessibility-dot" /> : null}
            </Pressable>
            <AccessibilitySheet visible={open} onClose={() => setOpen(false)} />
        </>
    );
}

const useStyles = makeStyles(({ colors }) => ({
    button: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        backgroundColor: colors.surfaceStrong,
    },
    dot: {
        position: 'absolute',
        top: 6,
        right: 6,
        width: 10,
        height: 10,
        borderRadius: 5,
        borderWidth: 2,
        borderColor: colors.bg,
        backgroundColor: colors.orange,
    },
}));
