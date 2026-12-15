import { act, fireEvent, waitFor } from '@testing-library/react-native';
import React from 'react';

import authService from '@/services/auth';
import { renderWithProviders } from '@/test-utils/render';

import AppHeader from '../AppHeader';

const { __mockRouter: router } = jest.requireMock('expo-router');
router.navigate = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
    ...jest.requireActual('react-native-safe-area-context'),
    useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@/services/auth', () => {
    const service = {
        getUser: jest.fn(() => Promise.resolve({ id: 'me', email: 'me@x.fr', username: 'moi', firstName: 'Ana', lastName: 'Li' })),
        logout: jest.fn(() => Promise.resolve()),
    };
    return { __esModule: true, default: service, authService: service };
});

describe('AppHeader', () => {
    beforeEach(() => jest.clearAllMocks());

    it('opens the search', async () => {
        const { getByTestId } = renderWithProviders(<AppHeader />);
        await act(async () => {});
        fireEvent.press(getByTestId('header-search'));
        expect(router.push).toHaveBeenCalledWith('/search');
    });

    it('shows who is signed in and leads to the profile', async () => {
        const { getByTestId, getByText } = renderWithProviders(<AppHeader />);
        await act(async () => {});

        fireEvent.press(getByTestId('header-account'));
        expect(getByText('Ana Li')).toBeTruthy();
        expect(getByText('me@x.fr')).toBeTruthy();
        fireEvent.press(getByTestId('account-profile'));
        expect(router.push).toHaveBeenCalledWith('/(tabs)/profil');
    });

    it('switches the language from the menu', async () => {
        const { getByTestId, getByText } = renderWithProviders(<AppHeader />);
        await act(async () => {});
        fireEvent.press(getByTestId('header-account'));
        await act(async () => {
            fireEvent.press(getByTestId('account-locale-en'));
        });
        expect(getByText('My profile')).toBeTruthy();
    });

    it('signs out', async () => {
        const { getByTestId } = renderWithProviders(<AppHeader />);
        await act(async () => {});
        fireEvent.press(getByTestId('header-account'));
        fireEvent.press(getByTestId('account-signout'));
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
        expect(authService.logout).toHaveBeenCalledTimes(1);
    });

    it('applies the accessibility settings at once, flags them and resets them', async () => {
        const { getByTestId, queryByTestId } = renderWithProviders(<AppHeader />);
        await act(async () => {});
        expect(queryByTestId('accessibility-dot')).toBeNull();

        fireEvent.press(getByTestId('accessibility-open'));
        await act(async () => {
            fireEvent.press(getByTestId('a11y-text-130'));
        });
        await act(async () => {
            fireEvent.press(getByTestId('a11y-cb-tritanopia'));
        });
        expect(getByTestId('a11y-text-130').props.accessibilityState.checked).toBe(true);
        expect(getByTestId('a11y-cb-tritanopia').props.accessibilityState.checked).toBe(true);
        expect(getByTestId('accessibility-dot')).toBeTruthy();

        await act(async () => {
            fireEvent.press(getByTestId('a11y-reset'));
        });
        expect(queryByTestId('accessibility-dot')).toBeNull();
    });
});
