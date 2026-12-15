import { useCallback, useMemo, useState } from 'react';

import { type PickedImage } from '@/services/studio';
import { appendHint, EMPTY_RECIPE, type RecipeForm } from '@/utils/studioRecipe';
import { defaultSchedule, isSchedulable } from '@/utils/studioSchedule';
import { validateTitle, type TitleError } from '@/utils/webrtcParams';

export type StudioStep = 1 | 2 | 3;
/** Stored French, like the web Studio (the backend receives it as-is). */
export type Level = 'Débutant' | 'Intermédiaire' | 'Avancé';
export const LEVELS: readonly Level[] = ['Débutant', 'Intermédiaire', 'Avancé'];

export const DURATION_MIN = 10;
export const DURATION_MAX = 180;
export const DURATION_STEP = 5;
export const DURATION_PRESETS = [30, 45, 60, 90] as const;

export type StudioForm = {
    title: string;
    description: string;
    level: Level;
    recipe: RecipeForm;
    date: string;
    time: string;
    durationMinutes: number;
    /** Picture chosen on the device (uploaded on submit). Mutually exclusive with `imageUrl`. */
    image: PickedImage | null;
    imageUrl: string;
    /** Keep a replay once the live is over. Off: the recording is deleted at the end. */
    recordReplay: boolean;
};

function initialForm(now?: Date): StudioForm {
    const { date, time } = defaultSchedule(now);
    return {
        title: '',
        description: '',
        level: 'Débutant',
        recipe: EMPTY_RECIPE,
        date,
        time,
        durationMinutes: 60,
        image: null,
        imageUrl: '',
        recordReplay: true,
    };
}

const clampDuration = (value: number) => Math.min(DURATION_MAX, Math.max(DURATION_MIN, Math.round(value / DURATION_STEP) * DURATION_STEP));

/** State and edit actions of the 3-step Studio wizard (no I/O: the screen submits it). */
export function useStudioForm() {
    const [step, setStep] = useState<StudioStep>(1);
    const [form, setForm] = useState<StudioForm>(() => initialForm());

    const update = useCallback((patch: Partial<StudioForm>) => setForm((prev) => ({ ...prev, ...patch })), []);
    const updateRecipe = useCallback(
        (patch: Partial<RecipeForm>) => setForm((prev) => ({ ...prev, recipe: { ...prev.recipe, ...patch } })),
        []
    );

    const addHint = useCallback((hint: string) => setForm((prev) => ({ ...prev, description: appendHint(prev.description, hint) })), []);

    const setDuration = useCallback((minutes: number) => update({ durationMinutes: clampDuration(minutes) }), [update]);

    const reset = useCallback(() => {
        setForm(initialForm());
        setStep(1);
    }, []);

    const titleError: TitleError = useMemo(() => validateTitle(form.title), [form.title]);
    const hasValidSchedule = isSchedulable(form.date, form.time);

    return {
        step,
        setStep,
        form,
        update,
        updateRecipe,
        addHint,
        setDuration,
        reset,
        titleError,
        canStart: titleError === null,
        hasValidSchedule,
    };
}
