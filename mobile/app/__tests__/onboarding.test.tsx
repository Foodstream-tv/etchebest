import { act, fireEvent, waitFor } from '@testing-library/react-native';
import React from 'react';

import { onboardingKey, readOnboarding } from '@/services/onboarding';
import { storage } from '@/services/storage';
import { renderWithProviders } from '@/test-utils/render';

import OnboardingScreen from '../onboarding';

const { __mockRouter: router } = jest.requireMock('expo-router');

jest.mock('@/services/auth', () => {
    const service = { getUser: jest.fn(() => Promise.resolve({ id: 'me' })) };
    return { __esModule: true, default: service, authService: service };
});
jest.mock('@/services/storage', () => {
    const service = { getItem: jest.fn(() => Promise.resolve(null)), setItem: jest.fn(() => Promise.resolve()), removeItem: jest.fn() };
    return { __esModule: true, default: service, storage: service };
});
const store = storage as unknown as { getItem: jest.Mock; setItem: jest.Mock };
const saved = () => JSON.parse(store.setItem.mock.calls.find(([key]) => key === onboardingKey('me'))?.[1] ?? 'null');

describe('OnboardingScreen', () => {
    beforeEach(() => jest.clearAllMocks());

    it('goes through the three steps and keeps the answers for the user', async () => {
        const { getByTestId, getByText } = renderWithProviders(<OnboardingScreen />);
        await act(async () => {});
        fireEvent.press(getByTestId('onboarding-Italien'));
        fireEvent.press(getByTestId('onboarding-next'));
        fireEvent.press(getByTestId('onboarding-time-30'));
        fireEvent.press(getByTestId('onboarding-level-beginner'));
        fireEvent.press(getByTestId('onboarding-next'));
        expect(getByText('Étape 3 sur 3')).toBeTruthy();
        // "no restriction" and the diets exclude each other
        fireEvent.press(getByTestId('onboarding-Aucune restriction'));
        fireEvent.press(getByTestId('onboarding-Vegan'));
        expect(getByTestId('onboarding-Aucune restriction').props.accessibilityState.selected).toBe(false);
        fireEvent.press(getByTestId('onboarding-next'));

        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
        expect(saved()).toMatchObject({ cuisines: ['Italien'], availableTime: '30', level: 'beginner', diets: ['Vegan'], skipped: false });
        expect(saved().completedAt).toBeTruthy();
    });

    it('can be skipped, forgetting what was ticked', async () => {
        const { getByTestId } = renderWithProviders(<OnboardingScreen />);
        await act(async () => {});
        fireEvent.press(getByTestId('onboarding-Italien'));
        fireEvent.press(getByTestId('onboarding-skip'));
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
        expect(saved()).toMatchObject({ cuisines: [], skipped: true });
    });

    it('uses a key SecureStore accepts, and survives a damaged value', async () => {
        expect(onboardingKey('a:b/c')).toMatch(/^[\w.-]+$/);
        store.getItem.mockResolvedValueOnce('{broken');
        expect(await readOnboarding('me')).toBeNull();
    });
});
