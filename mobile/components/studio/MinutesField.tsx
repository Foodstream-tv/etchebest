import React from 'react';
import { Text } from 'react-native';

import { Panel, StudioInput } from '@/components/studio/primitives';
import StepperShell from '@/components/studio/StepperShell';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles } from '@/contexts/ThemeContext';
import { MINUTES_MAX, parseMinutes } from '@/utils/studioRecipe';

const MINUTES_STEP = 5;

/** "- [ 15 min ] +": the field and the two buttons share the same height; typing still works. */
export default function MinutesField({
    label,
    value,
    onChange,
    max = MINUTES_MAX,
    testID,
}: Readonly<{ label: string; value: number; onChange: (minutes: number) => void; max?: number; testID: string }>) {
    const { t } = useI18n();
    const styles = useStyles();
    const clamp = (minutes: number) => Math.min(max, Math.max(0, minutes));
    return (
        <Panel>
            <StepperShell
                value={value}
                bumpOnChange={false}
                onDecrement={() => onChange(clamp(value - MINUTES_STEP))}
                onIncrement={() => onChange(clamp(value + MINUTES_STEP))}
                decrementDisabled={value <= 0}
                incrementDisabled={value >= max}
                decrementLabel={`${t('common.decrease')} – ${label}`}
                incrementLabel={`${t('common.increase')} – ${label}`}
                decrementTestID={`${testID}-minus`}
                incrementTestID={`${testID}-plus`}
            >
                <StudioInput
                    style={styles.minutesInput}
                    value={value === 0 ? '' : String(value)}
                    onChangeText={(text) => onChange(parseMinutes(text, max))}
                    placeholder="0"
                    accessibilityLabel={label}
                    keyboardType="number-pad"
                    maxLength={3}
                    textAlign="center"
                    testID={testID}
                />
                <Text style={styles.unit}>min</Text>
            </StepperShell>
        </Panel>
    );
}

/** Step 2: description, then the recipe the viewers will follow (ingredients, steps, times, utensils, plating). */

const useStyles = makeStyles(({ colors }) => ({
    minutesInput: {
        // sits inside the stepper field: no border of its own, the number is the star
        minWidth: 56,
        minHeight: 48,
        borderWidth: 0,
        backgroundColor: 'transparent',
        fontSize: 20,
        fontWeight: '800',
    },
    unit: {
        color: colors.muted,
        fontSize: 14,
        fontWeight: '600',
    },
}));
