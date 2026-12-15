import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import AuthLayout from '@/components/auth/AuthLayout';
import Button from '@/components/ui/Button';
import Chip from '@/components/ui/Chip';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { authService } from '@/services/auth';
import { AvailableTime, CookingLevel, saveOnboarding } from '@/services/onboarding';

const TOTAL_STEPS = 3;

// Same lists as the web; the values are the catalogue tags, in French in both languages.
const CUISINES = [
    'Français',
    'Italien',
    'Asiatique',
    'Japonais',
    'Coréen',
    'Chinois',
    'Indien',
    'Mexicain',
    'Africain',
    'Américain',
    'Méditerranéen',
    'Pâtisserie',
    'Street Food',
    'Healthy',
];
const NO_DIET = 'Aucune restriction';
const DIETS = ['Végétarien', 'Vegan', 'Sans gluten', 'Sans lactose', 'Halal', NO_DIET];
const TIMES: readonly AvailableTime[] = ['15', '30', '45', '60'];
const LEVELS: readonly CookingLevel[] = ['beginner', 'intermediate', 'advanced'];

const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

function OptionCard({ label, hint, active, onPress, half, testID }: Readonly<{ label: string; hint: string; active: boolean; onPress: () => void; half?: boolean; testID: string }>) {
    const styles = useStyles();
    return (
        <Pressable
            onPress={onPress}
            style={[styles.option, half && styles.half, active && styles.optionActive]}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={`${label}. ${hint}`}
            testID={testID}
        >
            <Text style={styles.optionLabel}>{label}</Text>
            <Text style={styles.optionHint}>{hint}</Text>
        </Pressable>
    );
}

/** Three quick questions after the account is verified (web `onboarding`); can be skipped. */
export default function OnboardingScreen() {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const router = useRouter();

    const [step, setStep] = useState(1);
    const [cuisines, setCuisines] = useState<string[]>([]);
    const [availableTime, setAvailableTime] = useState<AvailableTime | null>(null);
    const [level, setLevel] = useState<CookingLevel | null>(null);
    const [diets, setDiets] = useState<string[]>([]);
    const isLast = step === TOTAL_STEPS;

    const finish = async (skipped: boolean) => {
        try {
            const user = await authService.getUser();
            if (user?.id) {
                await saveOnboarding(
                    user.id,
                    skipped
                        ? { cuisines: [], availableTime: null, level: null, diets: [], skipped }
                        : { cuisines, availableTime, level, diets: diets.filter((item) => item !== NO_DIET), skipped }
                );
            }
        } finally {
            // The answers are a nicety: whatever happens to them, the app opens.
            router.replace('/');
        }
    };

    // "No restriction" and the diets exclude each other.
    const toggleDiet = (value: string) =>
        setDiets((current) => (value === NO_DIET ? (current.includes(NO_DIET) ? [] : [NO_DIET]) : toggle(current.filter((item) => item !== NO_DIET), value)));

    const chips = (items: readonly string[], selected: readonly string[], onToggle: (item: string) => void) => (
        <View style={styles.chips}>
            {items.map((item) => {
                const active = selected.includes(item);
                return (
                    <Chip
                        key={item}
                        label={item}
                        active={active}
                        onPress={() => onToggle(item)}
                        icon={active ? <Ionicons name="checkmark" size={14} color={colors.onBrand} /> : undefined}
                        testID={`onboarding-${item}`}
                    />
                );
            })}
        </View>
    );

    const stepLabel = t('onboarding.stepOf', { current: step, total: TOTAL_STEPS });

    return (
        <AuthLayout testID="onboarding-screen" title={t('onboarding.title')} subtitle={t('onboarding.subtitle')}>
            <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel={stepLabel} accessibilityValue={{ min: 1, max: TOTAL_STEPS, now: step }}>
                <View style={[styles.progress, { width: `${(step / TOTAL_STEPS) * 100}%` }]} />
            </View>
            <Text style={styles.step}>{stepLabel}</Text>

            {step === 1 ? (
                <View>
                    <Text style={styles.question}>{t('onboarding.cuisine.title')}</Text>
                    <Text style={styles.hint}>{t('onboarding.cuisine.hint')}</Text>
                    {chips(CUISINES, cuisines, (item) => setCuisines((current) => toggle(current, item)))}
                </View>
            ) : null}

            {step === 2 ? (
                <View>
                    <Text style={styles.question}>{t('onboarding.time.title')}</Text>
                    <View style={styles.options} accessibilityRole="radiogroup">
                        {TIMES.map((value) => (
                            <OptionCard
                                key={value}
                                half
                                label={t(`onboarding.time.${value}`)}
                                hint={t(`onboarding.time.${value}hint`)}
                                active={availableTime === value}
                                onPress={() => setAvailableTime(value)}
                                testID={`onboarding-time-${value}`}
                            />
                        ))}
                    </View>
                    <Text style={[styles.question, styles.secondQuestion]}>{t('onboarding.level.title')}</Text>
                    <View style={styles.options} accessibilityRole="radiogroup">
                        {LEVELS.map((value) => (
                            <OptionCard
                                key={value}
                                label={t(`onboarding.level.${value}`)}
                                hint={t(`onboarding.level.${value}Hint`)}
                                active={level === value}
                                onPress={() => setLevel(value)}
                                testID={`onboarding-level-${value}`}
                            />
                        ))}
                    </View>
                </View>
            ) : null}

            {step === 3 ? (
                <View>
                    <Text style={styles.question}>{t('onboarding.diet.title')}</Text>
                    <Text style={styles.hint}>{t('onboarding.diet.hint')}</Text>
                    {chips(DIETS, diets, toggleDiet)}
                </View>
            ) : null}

            <View style={styles.actions}>
                {step > 1 ? <Button label={t('onboarding.back')} variant="secondary" onPress={() => setStep(step - 1)} style={styles.action} testID="onboarding-back" /> : null}
                <Button
                    label={isLast ? t('onboarding.finish') : t('onboarding.next')}
                    onPress={() => (isLast ? void finish(false) : setStep(step + 1))}
                    style={styles.action}
                    testID="onboarding-next"
                />
            </View>
            <Pressable onPress={() => void finish(true)} style={styles.skip} accessibilityRole="button" testID="onboarding-skip">
                <Text style={styles.skipText}>{t('onboarding.skip')}</Text>
            </Pressable>
        </AuthLayout>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    track: {
        height: 6,
        borderRadius: 3,
        overflow: 'hidden',
        backgroundColor: colors.surfaceStrong,
    },
    progress: {
        height: '100%',
        borderRadius: 3,
        backgroundColor: colors.orange,
    },
    step: {
        marginTop: 8,
        marginBottom: 20,
        color: colors.muted,
        fontSize: 12,
        fontWeight: '600',
    },
    question: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '600',
    },
    secondQuestion: {
        marginTop: 22,
    },
    hint: {
        marginTop: 4,
        color: colors.muted,
        fontSize: 14,
        lineHeight: 20,
    },
    chips: {
        marginTop: 14,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    options: {
        marginTop: 12,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    option: {
        width: '100%',
        minHeight: 60,
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: colors.fieldBorder,
        backgroundColor: colors.field,
    },
    half: {
        width: '48%',
        flexGrow: 1,
    },
    optionActive: {
        borderColor: colors.orange,
        backgroundColor: colors.orangeSoft,
    },
    optionLabel: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
    },
    optionHint: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 12,
    },
    actions: {
        marginTop: 26,
        flexDirection: 'row',
        gap: 10,
    },
    action: {
        flex: 1,
    },
    skip: {
        alignSelf: 'center',
        minHeight: 44,
        marginTop: 8,
        justifyContent: 'center',
        paddingHorizontal: 12,
    },
    skipText: {
        color: colors.muted,
        fontSize: 14,
        fontWeight: '500',
    },
}));
