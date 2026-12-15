import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import Sheet from '@/components/profile/Sheet';
import TagPicker from '@/components/studio/TagPicker';
import Button from '@/components/ui/Button';
import { withAlpha } from '@/constants/theme';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

/** Number of tags after which a live counts as well described (same as the web). */
export const TAG_TARGET = 3;

type Props = {
    /** Tags the live already has */
    tags: readonly string[];
    /** Saves the new list; rejects when it could not be saved */
    onSave: (tags: string[]) => Promise<void>;
};

/**
 * Optional nudge for the host before going live (web `LiveDetailsCard`): a gauge filling up with the tags,
 * and a sheet to choose them. It never blocks the launch, and shrinks to a small button once closed.
 */
export default function LiveTagsCard({ tags, onSave }: Readonly<Props>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const [closed, setClosed] = useState(false);
    const [draft, setDraft] = useState<string[] | null>(null);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);

    const count = Math.min(tags.length, TAG_TARGET);
    const complete = tags.length >= TAG_TARGET;
    const progress = t('liveRoom.details.progress', { count, total: TAG_TARGET });

    const open = () => {
        setFailed(false);
        setDraft([...tags]);
    };

    const save = async () => {
        if (!draft) return;
        setSaving(true);
        setFailed(false);
        try {
            await onSave(draft);
            setDraft(null);
        } catch {
            setFailed(true);
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            {closed ? (
                <Pressable onPress={open} accessibilityRole="button" style={styles.chip} testID="live-tags-chip">
                    <Ionicons name="pricetags-outline" size={16} color={colors.orange} />
                    <Text style={styles.chipText}>{t('liveRoom.details.chip', { count, total: TAG_TARGET })}</Text>
                </Pressable>
            ) : (
                <View style={styles.card} testID="live-tags-card">
                    <View style={styles.head}>
                        <Text style={styles.title}>{t(complete ? 'liveRoom.details.complete' : 'liveRoom.details.title')}</Text>
                        <Pressable
                            onPress={() => setClosed(true)}
                            accessibilityRole="button"
                            accessibilityLabel={t('liveRoom.details.dismiss')}
                            style={styles.close}
                            testID="live-tags-close"
                        >
                            <Ionicons name="close" size={20} color={withAlpha(colors.onDark, 0.8)} />
                        </Pressable>
                    </View>
                    {complete ? null : <Text style={styles.hint}>{`${t('liveRoom.details.optional')} · ${t('liveRoom.details.hint')}`}</Text>}
                    <View style={styles.row}>
                        <View
                            style={styles.track}
                            accessibilityRole="progressbar"
                            accessibilityLabel={progress}
                            accessibilityValue={{ min: 0, max: TAG_TARGET, now: count }}
                        >
                            <View style={[styles.fill, { width: `${Math.round((count / TAG_TARGET) * 100)}%` }]} />
                        </View>
                        <Text style={styles.count}>{progress}</Text>
                        <Button
                            label={t(tags.length > 0 ? 'liveRoom.details.edit' : 'liveRoom.details.add')}
                            size="sm"
                            onPress={open}
                            testID="live-tags-open"
                        />
                    </View>
                </View>
            )}

            <Sheet visible={draft !== null} title={t('liveRoom.details.dialogTitle')} onClose={() => setDraft(null)} locked={saving} testID="live-tags-sheet">
                <Text style={styles.sheetHint}>{t('liveRoom.details.dialogHint', { total: TAG_TARGET })}</Text>
                <TagPicker tags={draft ?? []} onChange={setDraft} />
                {failed ? (
                    <Text style={styles.error} accessibilityRole="alert" testID="live-tags-error">
                        {t('liveRoom.details.saveError')}
                    </Text>
                ) : null}
                <Button
                    label={t(saving ? 'liveRoom.details.saving' : 'liveRoom.details.save')}
                    onPress={() => void save()}
                    loading={saving}
                    disabled={saving}
                    testID="live-tags-save"
                />
            </Sheet>
        </>
    );
}

// The card lies on the broadcast screen, black in both themes; the sheet follows the theme.
const useStyles = makeStyles(({ colors, radii }) => ({
    card: {
        marginHorizontal: 16,
        marginBottom: 12,
        padding: 14,
        paddingTop: 4,
        gap: 6,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: withAlpha(colors.orange, 0.35),
        backgroundColor: withAlpha(colors.orange, 0.12),
    },
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: -10,
    },
    title: {
        flex: 1,
        color: colors.onDark,
        fontSize: 14,
        fontWeight: '700',
    },
    close: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hint: {
        color: withAlpha(colors.onDark, 0.75),
        fontSize: 12,
        lineHeight: 17,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    track: {
        flex: 1,
        height: 8,
        borderRadius: 4,
        overflow: 'hidden',
        backgroundColor: withAlpha(colors.onDark, 0.16),
    },
    fill: {
        height: '100%',
        borderRadius: 4,
        backgroundColor: colors.orange,
    },
    count: {
        color: colors.onDark,
        fontSize: 12,
        fontWeight: '600',
    },
    chip: {
        alignSelf: 'center',
        minHeight: 44,
        marginBottom: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        borderRadius: radii.pill,
        backgroundColor: withAlpha(colors.onDark, 0.14),
    },
    chipText: {
        color: colors.onDark,
        fontSize: 13,
        fontWeight: '600',
    },
    sheetHint: {
        color: colors.muted,
        fontSize: 13,
        lineHeight: 18,
        marginBottom: 6,
    },
    error: {
        color: colors.danger,
        fontSize: 13,
        fontWeight: '600',
    },
}));
