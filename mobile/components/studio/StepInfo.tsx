import React, { useState } from 'react';
import { Text, View } from 'react-native';

import FloatingLabelInput from '@/components/FloatingLabelInput';
import MarmitonImport from '@/components/studio/MarmitonImport';
import MinutesField from '@/components/studio/MinutesField';
import { FieldLabel } from '@/components/studio/primitives';
import Chip from '@/components/ui/Chip';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles } from '@/contexts/ThemeContext';
import { LEVELS, type Level, type StudioForm } from '@/hooks/useStudioForm';
import { COOK_TIMER_MAX_MINUTES, sourceNameFor, type MarmitonRecipe, type RecipeForm } from '@/utils/studioRecipe';
import { LIVE_TITLE_MAX, LIVE_TITLE_MIN, type TitleError } from '@/utils/webrtcParams';

const LEVEL_KEYS = {
    Débutant: 'studio.info.levelBeginner',
    Intermédiaire: 'studio.info.levelIntermediate',
    Avancé: 'studio.info.levelAdvanced',
} as const satisfies Record<Level, string>;

type Props = {
    form: StudioForm;
    titleError: TitleError;
    /** The title error only shows once the user tried to submit. */
    showTitleError: boolean;
    onChange: (patch: Partial<StudioForm>) => void;
    onRecipeChange: (patch: Partial<RecipeForm>) => void;
    onImported: (recipe: MarmitonRecipe, sourceUrl: string) => void;
    onSourceChange: (url: string, name: string) => void;
};

/** Step 1: Marmiton import, recipe source, title, level and times (the tags are chosen once in the live, see LiveTagsCard). */
export default function StepInfo({ form, titleError, showTitleError, onChange, onRecipeChange, onImported, onSourceChange }: Readonly<Props>) {
    const { t } = useI18n();
    const styles = useStyles();
    const [focused, setFocused] = useState<'title' | 'source' | null>(null);

    const titleErrorText = !showTitleError
        ? null
        : titleError === 'tooShort'
          ? t('studio.go.titleTooShort', { min: LIVE_TITLE_MIN })
          : titleError === 'tooLong'
            ? t('studio.go.titleTooLong', { max: LIVE_TITLE_MAX })
            : titleError === 'required'
              ? t('studio.error.titleRequired')
              : null;

    return (
        <View style={styles.stack}>
            <MarmitonImport onImported={onImported} />

            <View style={styles.field}>
                <FieldLabel label={t('studio.source.label')} />
                <Text style={styles.help}>{t('studio.source.citationNotice')}</Text>
                <FloatingLabelInput
                    label={t('studio.source.placeholder')}
                    iconName="link-outline"
                    value={form.recipe.sourceUrl}
                    onChangeText={(value) => onSourceChange(value, sourceNameFor(value))}
                    focused={focused === 'source'}
                    onFocus={() => setFocused('source')}
                    onBlur={() => setFocused(null)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    testID="studio-source"
                />
            </View>

            <View style={styles.field}>
                <FieldLabel label={t('studio.info.liveTitle')} hint={`${form.title.length}/${LIVE_TITLE_MAX}`} />
                <FloatingLabelInput
                    label={t('studio.info.liveTitlePlaceholder')}
                    iconName="restaurant-outline"
                    value={form.title}
                    onChangeText={(value) => onChange({ title: value })}
                    focused={focused === 'title'}
                    onFocus={() => setFocused('title')}
                    onBlur={() => setFocused(null)}
                    maxLength={LIVE_TITLE_MAX}
                    returnKeyType="next"
                    error={titleErrorText}
                    accessibilityHint={t('studio.info.liveTitle')}
                    testID="studio-title"
                />
            </View>

            <View style={styles.field}>
                <FieldLabel label={t('studio.info.level')} />
                <View style={styles.chips}>
                    {LEVELS.map((level) => (
                        <Chip key={level} label={t(LEVEL_KEYS[level])} active={form.level === level} onPress={() => onChange({ level })} style={styles.chip} testID={`level-${level}`} />
                    ))}
                </View>
            </View>

            <View style={styles.field}>
                <FieldLabel label={t('studio.recipe.prepTime')} />
                <MinutesField label={t('studio.recipe.prepTime')} value={form.recipe.prepTimeMins} onChange={(prepTimeMins) => onRecipeChange({ prepTimeMins })} testID="prep-time" />
            </View>

            <View style={styles.field}>
                <FieldLabel label={t('studio.recipe.restTime')} />
                <MinutesField label={t('studio.recipe.restTime')} value={form.recipe.restTimeMins} onChange={(restTimeMins) => onRecipeChange({ restTimeMins })} testID="rest-time" />
            </View>

            <View style={styles.field}>
                <FieldLabel label={t('studio.recipe.cookTime')} />
                <MinutesField
                    label={t('studio.recipe.cookTime')}
                    value={form.recipe.cookTimeMins}
                    onChange={(cookTimeMins) => onRecipeChange({ cookTimeMins })}
                    max={COOK_TIMER_MAX_MINUTES}
                    testID="cook-time"
                />
            </View>
        </View>
    );
}

const useStyles = makeStyles(({ colors }) => ({
    stack: {
        gap: 18,
    },
    field: {
        gap: 8,
    },
    help: {
        color: colors.muted,
        fontSize: 12,
        lineHeight: 17,
    },
    chips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        minHeight: 44,
    },
}));
