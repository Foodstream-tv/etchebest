import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AddRow } from '@/components/studio/ListEditors';
import { FieldLabel, Notice, Panel } from '@/components/studio/primitives';
import Chip from '@/components/ui/Chip';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { TAG_GROUPS } from '@/utils/studioTags';
import { LIVE_TAGS_MAX, TAG_MAX_LENGTH } from '@/utils/webrtcParams';

type Props = {
    tags: readonly string[];
    onChange: (tags: string[]) => void;
};

/** Tag chooser (web `LiveTagPicker`): the chosen ones, one category open at a time, and a free field. */
export default function TagPicker({ tags, onChange }: Readonly<Props>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const [openGroup, setOpenGroup] = useState<string>(TAG_GROUPS[0].key);
    const [customTag, setCustomTag] = useState('');
    const [limitReached, setLimitReached] = useState(false);

    /** False when the list is already full. */
    const add = (tag: string): boolean => {
        const full = tags.length >= LIVE_TAGS_MAX;
        setLimitReached(full);
        if (!full) onChange([...tags, tag]);
        return !full;
    };

    const toggle = (tag: string) => {
        if (!tags.includes(tag)) {
            add(tag);
            return;
        }
        setLimitReached(false);
        onChange(tags.filter((item) => item !== tag));
    };

    const addCustom = () => {
        const tag = customTag.replace(/\s+/g, ' ').trim().slice(0, TAG_MAX_LENGTH);
        if (!tag) return;
        const exists = tags.some((item) => item.toLowerCase() === tag.toLowerCase());
        if (exists || add(tag)) setCustomTag('');
    };

    return (
        <View style={styles.root}>
            <FieldLabel label={t('studio.info.tags')} hint={t('studio.go.tagsCount', { count: tags.length, max: LIVE_TAGS_MAX })} />
            <Panel>
                {tags.length > 0 ? (
                    <View style={styles.chips}>
                        {tags.map((tag) => (
                            <Chip key={tag} label={tag} active onPress={() => toggle(tag)} style={styles.chip} testID={`selected-tag-${tag}`} />
                        ))}
                    </View>
                ) : null}
                {limitReached ? <Notice tone="warning">{t('studio.go.tagsLimit', { max: LIVE_TAGS_MAX })}</Notice> : null}

                {TAG_GROUPS.map((group) => {
                    const open = openGroup === group.key;
                    return (
                        <View key={group.key} style={styles.group}>
                            <Pressable
                                onPress={() => setOpenGroup(open ? '' : group.key)}
                                accessibilityRole="button"
                                accessibilityState={{ expanded: open }}
                                style={styles.groupHeader}
                                testID={`tag-group-${group.key}`}
                            >
                                <Text style={styles.groupTitle}>{t(group.key)}</Text>
                                <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
                            </Pressable>
                            {open ? (
                                <View style={[styles.chips, styles.groupBody]}>
                                    {group.tags.map((tag) => (
                                        <Chip key={tag} label={tag} active={tags.includes(tag)} onPress={() => toggle(tag)} style={styles.chip} testID={`tag-${tag}`} />
                                    ))}
                                </View>
                            ) : null}
                        </View>
                    );
                })}

                <AddRow
                    value={customTag}
                    onChangeText={setCustomTag}
                    onAdd={addCustom}
                    placeholder={t('studio.info.addTag')}
                    addLabel={t('studio.info.addTagBtn')}
                    testID="custom-tag"
                    maxLength={TAG_MAX_LENGTH}
                />
            </Panel>
        </View>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    root: {
        gap: 8,
    },
    chips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        minHeight: 44,
    },
    group: {
        borderRadius: radii.md,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
    },
    groupHeader: {
        minHeight: 44,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    groupTitle: {
        color: colors.muted,
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 1.2,
        textTransform: 'uppercase',
    },
    groupBody: {
        paddingHorizontal: 12,
        paddingBottom: 12,
    },
}));
