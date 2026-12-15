import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';

import apiService from '@/services/api';
import { ApiError } from '@/services/http';
import { renderWithProviders } from '@/test-utils/render';

import ResetPasswordScreen from '../reset-password';

const { __mockRouter: router } = jest.requireMock('expo-router');
jest.mock('@/services/api', () => ({ __esModule: true, default: { resetPassword: jest.fn() } }));
jest.mock('@/utils/toast', () => ({ toast: { success: jest.fn() } }));
const reset = apiService.resetPassword as jest.Mock;

async function submit(password: string, confirmation = password) {
    const view = renderWithProviders(<ResetPasswordScreen />);
    await act(async () => {});
    fireEvent.changeText(view.getByTestId('reset-password'), password);
    fireEvent.changeText(view.getByTestId('reset-confirmation'), confirmation);
    await act(async () => {
        fireEvent.press(view.getByTestId('reset-submit'));
    });
    return view;
}

describe('ResetPasswordScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (useLocalSearchParams as jest.Mock).mockReturnValue({ token: 'abc' });
    });

    it('sets the password with the token of the link, then goes to the sign-in', async () => {
        reset.mockResolvedValue({ message: 'ok' });
        await submit('motdepasse1');
        expect(reset).toHaveBeenCalledWith('abc', 'motdepasse1');
        await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    });

    it('refuses a short or a different password without calling the server', async () => {
        const short = await submit('court');
        expect(short.getByText('Le mot de passe doit faire au moins 8 caractères.')).toBeTruthy();
        short.unmount();
        const different = await submit('motdepasse1', 'motdepasse2');
        expect(different.getByText('Les mots de passe ne correspondent pas.')).toBeTruthy();
        expect(reset).not.toHaveBeenCalled();
    });

    it('blames the link only when the server refuses it', async () => {
        reset.mockRejectedValueOnce(new ApiError('expired', 400, { error: 'expired' }));
        const expired = await submit('motdepasse1');
        expect(expired.getByText('Le lien de réinitialisation est invalide ou a expiré.')).toBeTruthy();
        expired.unmount();

        reset.mockRejectedValueOnce(new Error('offline'));
        const offline = await submit('motdepasse1');
        expect(offline.getByText('Une erreur est survenue.')).toBeTruthy();
    });

    it('offers to ask for a new link when the token is missing', async () => {
        (useLocalSearchParams as jest.Mock).mockReturnValue({});
        const { getByTestId, queryByTestId } = renderWithProviders(<ResetPasswordScreen />);
        await act(async () => {});
        expect(queryByTestId('reset-submit')).toBeNull();
        fireEvent.press(getByTestId('reset-ask-again'));
        expect(router.replace).toHaveBeenCalledWith('/forgot-password');
    });
});
