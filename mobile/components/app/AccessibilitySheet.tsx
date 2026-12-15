import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import Sheet from '@/components/profile/Sheet';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { COLOR_BLIND_MODES, DEFAULT_A11Y, swatchPreview, TEXT_SIZES } from '@/constants/accessibility';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

type Props = { visible: boolean; onClose: () => void };

/**
 * Display settings of the web (`AccessibilityButton`): text size, reinforced contrast and
 * colour-vision palettes. Every choice applies at once, behind and inside the panel.
 */
export default function AccessibilitySheet({ visible, onClose }: Readonly<Props>) {
    const styles = useStyles();
    const { colors, accessibility, accessibilityCustomized, updateAccessibility } = useTheme();
    const { t } = useI18n();
    const update = (patch: Parameters<typeof updateAccessibility>[0]) => void updateAccessibility(patch);

    return (
        <Sheet visible={visible} title={t('a11y.title')} onClose={onClose} testID="accessibility-sheet">
            <Text style={styles.description}>{t('a11y.description')}</Text>

            <Text style={styles.heading} accessibilityRole="header">
                {t('a11y.textSize.title')}
            </Text>
            <View style={styles.sizes} accessibilityRole="radiogroup" accessibilityLabel={t('a11y.textSize.title')}>
                {TEXT_SIZES.map((size, index) => {
                    const selected = accessibility.textSize === size;
                    const label = `${t(`a11y.textSize.${size}`)} · ${size} %`;
                    return (
                        <Pressable
                            key={size}
                            onPress={() => update({ textSize: size })}
                            style={[styles.option, styles.size, selected && styles.selected]}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={label}
                            testID={`a11y-text-${size}`}
                        >
                            {/* Sample of the size itself: it must not follow the current setting. */}
                            <Text style={[styles.sample, { fontSize: 16 + index * 6 }]}>Aa</Text>
                            <Text style={styles.sizeLabel}>{label}</Text>
                        </Pressable>
                    );
                })}
            </View>

            <View style={styles.contrastRow}>
                <View style={styles.flex}>
                    <Text style={[styles.heading, styles.headingInline]}>{t('a11y.contrast.title')}</Text>
                    <Text style={styles.hint}>{t('a11y.contrast.desc')}</Text>
                </View>
                <Switch
                    value={accessibility.contrast === 'high'}
                    onValueChange={(on) => update({ contrast: on ? 'high' : 'normal' })}
                    trackColor={{ false: colors.placeholder, true: colors.orange }}
                    thumbColor={colors.onDark}
                    accessibilityLabel={t('a11y.contrast.title')}
                    testID="a11y-contrast"
                />
            </View>

            <Text style={styles.heading} accessibilityRole="header">
                {t('a11y.cb.title')}
            </Text>
            <Text style={styles.hint}>{t('a11y.cb.desc')}</Text>
            <View style={styles.modes} accessibilityRole="radiogroup" accessibilityLabel={t('a11y.cb.title')}>
                {COLOR_BLIND_MODES.map((mode) => {
                    const selected = accessibility.colorBlind === mode;
                    return (
                        <Pressable
                            key={mode}
                            onPress={() => update({ colorBlind: mode })}
                            style={[styles.option, styles.mode, selected && styles.selected]}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: selected }}
                            accessibilityLabel={`${t(`a11y.cb.${mode}`)}. ${t(`a11y.cb.${mode}.hint`)}`}
                            testID={`a11y-cb-${mode}`}
                        >
                            <Ionicons
                                name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                                size={22}
                                color={selected ? colors.orange : colors.muted}
                            />
                            <View style={styles.flex}>
                                <Text style={styles.modeLabel}>{t(`a11y.cb.${mode}`)}</Text>
                                <Text style={styles.hint}>{t(`a11y.cb.${mode}.hint`)}</Text>
                            </View>
                            <View style={styles.swatches}>
                                {swatchPreview(mode).map((color, index) => (
                                    <View key={color} style={[styles.swatch, { backgroundColor: color }, index > 0 && styles.swatchOverlap]} />
                                ))}
                            </View>
                        </Pressable>
                    );
                })}
            </View>

            <Text style={styles.heading} accessibilityRole="header">
                {t('a11y.preview.title')}
            </Text>
            <View style={[styles.option, styles.preview]}>
                <Badge label={t('a11y.preview.live')} tone="live" />
                <Badge label={t('a11y.preview.scheduled')} tone="scheduled" />
                <Badge label={t('a11y.preview.brand')} tone="gradient" />
                <Text style={[styles.previewStatus, { color: colors.success }]}>{t('a11y.preview.done')}</Text>
                <Text style={[styles.previewStatus, { color: colors.warning }]}>{t('a11y.preview.warning')}</Text>
                <Text style={styles.previewText}>{t('a11y.preview.text')}</Text>
            </View>

            <View style={styles.footer}>
                <Button
                    label={t('a11y.reset')}
                    variant="secondary"
                    disabled={!accessibilityCustomized}
                    onPress={() => update(DEFAULT_A11Y)}
                    style={styles.flex}
                    testID="a11y-reset"
                />
                <Button label={t('a11y.done')} onPress={onClose} style={styles.flex} testID="a11y-done" />
            </View>
        </Sheet>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    flex: {
        flex: 1,
    },
    description: {
        color: colors.muted,
        fontSize: 14,
        lineHeight: 20,
    },
    heading: {
        marginTop: 20,
        color: colors.text,
        fontSize: 15,
        fontWeight: '700',
    },
    headingInline: {
        marginTop: 0,
    },
    hint: {
        color: colors.muted,
        fontSize: 13,
        lineHeight: 18,
    },
    sizes: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
    },
    option: {
        borderWidth: 1,
        borderColor: colors.fieldBorder,
        borderRadius: radii.lg,
        backgroundColor: colors.field,
    },
    selected: {
        borderColor: colors.orange,
        backgroundColor: colors.orangeSoft,
    },
    size: {
        flex: 1,
        minHeight: 76,
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 6,
        paddingHorizontal: 4,
        paddingVertical: 10,
    },
    sample: {
        color: colors.text,
        fontWeight: '600',
    },
    sizeLabel: {
        color: colors.text,
        fontSize: 11,
        fontWeight: '600',
        textAlign: 'center',
    },
    contrastRow: {
        marginTop: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    modes: {
        gap: 8,
        marginTop: 10,
    },
    mode: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 60,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    modeLabel: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
    },
    swatches: {
        flexDirection: 'row',
    },
    swatch: {
        width: 18,
        height: 18,
        borderRadius: 9,
        borderWidth: 2,
        borderColor: colors.cardSolid,
    },
    swatchOverlap: {
        marginLeft: -5,
    },
    preview: {
        marginTop: 10,
        padding: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
    },
    previewStatus: {
        fontSize: 12,
        fontWeight: '700',
    },
    previewText: {
        width: '100%',
        color: colors.text,
        fontSize: 14,
        lineHeight: 20,
    },
    footer: {
        marginTop: 22,
        flexDirection: 'row',
        gap: 10,
    },
}));
