import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleProp, Text, ViewStyle } from 'react-native';

import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

type Props = { count: number; onPress: () => void; style?: StyleProp<ViewStyle>; testID?: string };

/** Opens the filters; orange with the number of filters when some are on (web `HomeFiltersSelect`). */
export default function FilterButton({ count, onPress, style, testID }: Readonly<Props>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const active = count > 0;

    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [styles.button, active && styles.active, pressed && styles.pressed, style]}
            accessibilityRole="button"
            accessibilityLabel={active ? `${t('home.hero.filters')}, ${t('home.filters.activeCount', { count, plural: count > 1 ? 's' : '' })}` : t('home.hero.filters')}
            testID={testID}
        >
            <Ionicons name="options-outline" size={20} color={active ? colors.onBrand : colors.text} />
            {active ? <Text style={styles.count}>{count}</Text> : null}
        </Pressable>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    button: {
        minWidth: 52,
        minHeight: 52,
        flexDirection: 'row',
        gap: 6,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: colors.fieldBorder,
        backgroundColor: colors.field,
        paddingHorizontal: 14,
    },
    active: {
        backgroundColor: colors.orange,
        borderColor: colors.orange,
    },
    pressed: {
        opacity: 0.85,
    },
    count: {
        color: colors.onBrand,
        fontSize: 14,
        fontWeight: '700',
    },
}));
