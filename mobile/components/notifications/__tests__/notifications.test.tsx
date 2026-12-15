import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { usePathname } from 'expo-router';
import React from 'react';

import { getMyActivities, getMyScheduledLive } from '@/services/social';
import { storage } from '@/services/storage';
import { renderWithProviders } from '@/test-utils/render';
import { toast } from '@/utils/toast';

import ActivityNotifier, { lastActivityKey } from '../ActivityNotifier';
import ScheduledLiveReminder, { getUrgency } from '../ScheduledLiveReminder';

const { __mockRouter: router } = jest.requireMock('expo-router');
const mockSession = { token: 'tok' as string | null };

jest.mock('@/services/auth', () => {
    const service = { getToken: jest.fn(() => Promise.resolve(mockSession.token)), getUser: jest.fn(() => Promise.resolve({ id: 'me' })) };
    return { __esModule: true, default: service, authService: service };
});
jest.mock('@/services/social', () => ({ getMyScheduledLive: jest.fn(), getMyActivities: jest.fn() }));
jest.mock('@/utils/toast', () => ({ toast: { info: jest.fn() } }));
jest.mock('@/services/storage', () => {
    const service = { getItem: jest.fn(), setItem: jest.fn(() => Promise.resolve()), removeItem: jest.fn() };
    return { __esModule: true, default: service, storage: service };
});

const scheduled = getMyScheduledLive as jest.Mock;
const activities = getMyActivities as jest.Mock;
const store = storage as unknown as { getItem: jest.Mock; setItem: jest.Mock };
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

beforeEach(() => {
    jest.clearAllMocks();
    mockSession.token = 'tok';
    store.getItem.mockResolvedValue(null);
    (usePathname as jest.Mock).mockReturnValue('/');
});

describe('ScheduledLiveReminder', () => {
    it('computes the urgency, even without a usable date', () => {
        const now = Date.parse('2030-01-01T12:00:00Z');
        expect(getUrgency('2030-01-01T13:00:00Z', now)).toBe('upcoming');
        expect(getUrgency('2030-01-01T12:10:00Z', now)).toBe('imminent');
        expect(getUrgency('2030-01-01T12:00:00Z', now)).toBe('overdue');
        expect(getUrgency('soon', now)).toBe('upcoming');
        expect(getUrgency(null, now)).toBe('upcoming');
    });

    it('opens the broadcast of the scheduled live, and stays hidden once dismissed', async () => {
        scheduled.mockResolvedValue({ room_id: 'r1', title: 'Tarte', scheduled_at: inMinutes(5) });
        const { getByTestId, queryByTestId } = renderWithProviders(<ScheduledLiveReminder />);

        await waitFor(() => expect(getByTestId('scheduled-reminder-imminent')).toBeTruthy());
        fireEvent.press(getByTestId('scheduled-reminder-imminent'));
        expect(router.push).toHaveBeenCalledWith({ pathname: '/live-streaming', params: { mode: 'host', roomId: 'r1' } });

        fireEvent.press(getByTestId('scheduled-reminder-dismiss'));
        expect(queryByTestId('scheduled-reminder-imminent')).toBeNull();
    });

    it('asks nothing when signed out, and stays silent on a failure', async () => {
        mockSession.token = null;
        const signedOut = renderWithProviders(<ScheduledLiveReminder />);
        await act(async () => {});
        expect(scheduled).not.toHaveBeenCalled();
        signedOut.unmount();

        mockSession.token = 'tok';
        scheduled.mockRejectedValue(new Error('offline'));
        const { queryByTestId } = renderWithProviders(<ScheduledLiveReminder />);
        await act(async () => {});
        expect(queryByTestId('scheduled-reminder-dismiss')).toBeNull();
    });
});

describe('ActivityNotifier', () => {
    const activity = (text: string, created_at: string) => ({ id: text, text, created_at });
    const withLastSeen = (value: string | null) => store.getItem.mockImplementation((key: string) => Promise.resolve(key === lastActivityKey('me') ? value : null));

    it('stays silent on the first check of a device but remembers where it is', async () => {
        withLastSeen(null);
        activities.mockResolvedValue([activity('Anna te suit', '2030-01-01T10:00:00Z')]);
        renderWithProviders(<ActivityNotifier />);
        await waitFor(() => expect(store.setItem).toHaveBeenCalledWith(lastActivityKey('me'), String(Date.parse('2030-01-01T10:00:00Z'))));
        expect(toast.info).not.toHaveBeenCalled();
    });

    it('announces the latest new activity once, with the number of others', async () => {
        withLastSeen(String(Date.parse('2030-01-01T10:00:00Z')));
        activities.mockResolvedValue([
            activity('Ancien', '2030-01-01T09:00:00Z'),
            activity('Anna te suit', '2030-01-01T11:00:00Z'),
            activity('Léo te suit', '2030-01-01T12:00:00Z'),
        ]);
        renderWithProviders(<ActivityNotifier />);
        await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Nouvelle activité (+1) — Léo te suit', { position: 'top' }));
        expect(toast.info).toHaveBeenCalledTimes(1);
    });

    it('does not announce on the profile, which lists the activity', async () => {
        (usePathname as jest.Mock).mockReturnValue('/profil');
        withLastSeen('0');
        activities.mockResolvedValue([activity('Anna te suit', '2030-01-01T11:00:00Z')]);
        renderWithProviders(<ActivityNotifier />);
        await waitFor(() => expect(store.setItem).toHaveBeenCalled());
        expect(toast.info).not.toHaveBeenCalled();
    });
});
