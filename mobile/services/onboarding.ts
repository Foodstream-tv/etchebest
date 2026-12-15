import { storage } from './storage';

// Answers collected right after sign-up. As on the web (front-web/src/lib/onboarding.ts) the backend has no field
// for them yet: they stay on the device, per user.

export type CookingLevel = 'beginner' | 'intermediate' | 'advanced';
export type AvailableTime = '15' | '30' | '45' | '60';

export type OnboardingPreferences = {
    cuisines: string[];
    availableTime: AvailableTime | null;
    level: CookingLevel | null;
    diets: string[];
    completedAt: string;
    skipped?: boolean;
};

/** SecureStore refuses the `:` of the web key. */
export const onboardingKey = (userId: string) => `fs_onboarding_${userId.replaceAll(/[^\w.-]/g, '_')}`;

export async function saveOnboarding(userId: string, preferences: Omit<OnboardingPreferences, 'completedAt'>): Promise<void> {
    await storage.setItem(onboardingKey(userId), JSON.stringify({ ...preferences, completedAt: new Date().toISOString() }));
}

export async function readOnboarding(userId: string): Promise<OnboardingPreferences | null> {
    const raw = await storage.getItem(onboardingKey(userId));
    if (!raw) return null;
    try {
        return JSON.parse(raw) as OnboardingPreferences;
    } catch {
        return null;
    }
}
