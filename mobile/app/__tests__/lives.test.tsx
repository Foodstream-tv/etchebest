import { act, fireEvent, waitFor, waitForElementToBeRemoved } from '@testing-library/react-native';
import React from 'react';

import { makeLive } from '@/test-utils/fixtures';
import { renderWithProviders } from '@/test-utils/render';
import { deleteLive, getLives } from '@/services/lives';

import LivesScreen, { parseTagParams } from '../(tabs)/lives';
import ReplaysScreen from '../(tabs)/replays';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string | string[] | undefined> = {};

jest.mock('expo-router', () => ({
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    usePathname: () => '/lives',
    useFocusEffect: (effect: () => void | (() => void)) => {
        const React = require('react');
        React.useEffect(() => effect(), [effect]);
    },
}));

jest.mock('react-native-safe-area-context', () => ({
    ...jest.requireActual('react-native-safe-area-context'),
    SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('@/services/lives', () => ({
    ...jest.requireActual('@/services/lives'),
    getLives: jest.fn(),
    deleteLive: jest.fn(),
}));

jest.mock('@/services/auth', () => ({
    __esModule: true,
    default: { getUser: jest.fn(() => Promise.resolve({ id: 'me' })) },
    authService: { getUser: jest.fn(() => Promise.resolve({ id: 'me' })) },
}));

// The real dialog has its own platform rules: here the user always confirms.
jest.mock('@/utils/confirm', () => ({ confirmAction: ({ onConfirm }: { onConfirm: () => void }) => onConfirm() }));

const mockedGetLives = getLives as jest.Mock;
const mockedDeleteLive = deleteLive as jest.Mock;
const tag = (name: string, id = name.length) => ({ id, name, slug: name.toLowerCase() });
const page = (lives: ReturnType<typeof makeLive>[], total = lives.length) => ({ lives, total, page: 1, limit: 12 });
const lastQuery = () => mockedGetLives.mock.calls[mockedGetLives.mock.calls.length - 1][0];

describe('LivesScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockedGetLives.mockReset();
        mockParams = {};
    });

    it('lists lives with the web hero and filters', async () => {
        mockedGetLives.mockResolvedValue(page([makeLive({ title: 'Ramen' }), makeLive({ title: 'Tarte', status: 'scheduled' })]));
        const { getByText, getByTestId } = renderWithProviders(<LivesScreen />);

        expect(getByText('Trouve le live qui te donne faim')).toBeTruthy();
        await waitFor(() => expect(getByText('Ramen')).toBeTruthy());
        expect(getByText('Tarte')).toBeTruthy();
        expect(getByTestId('segment-live')).toBeTruthy();
        expect(lastQuery()).toMatchObject({ q: '', tag: [], status: 'all', page: 1 });
    });

    it('filters by status tab and by tag', async () => {
        mockedGetLives.mockResolvedValue(page([]));
        const { getByTestId, getByText, getByLabelText } = renderWithProviders(<LivesScreen />);
        await waitFor(() => expect(mockedGetLives).toHaveBeenCalled());

        fireEvent.press(getByTestId('segment-live'));
        await waitFor(() => expect(lastQuery()).toMatchObject({ status: 'live' }));

        fireEvent.press(getByTestId('list-filters'));
        fireEvent.press(getByTestId('filter-BBQ'));
        fireEvent.press(getByTestId('filter-Healthy'));
        fireEvent.press(getByText('Afficher les résultats'));
        await waitFor(() => expect(lastQuery()).toMatchObject({ status: 'live', tag: ['BBQ', 'Healthy'] }));
        expect(getByLabelText('Filtres, 2 filtres actifs')).toBeTruthy();

        fireEvent.press(getByTestId('list-filters'));
        fireEvent.press(getByText('Réinitialiser'));
        fireEvent.press(getByText('Afficher les résultats'));
        await waitFor(() => expect(lastQuery()).toMatchObject({ tag: [] }));
    });

    it('debounces the search text', async () => {
        jest.useFakeTimers();
        try {
            mockedGetLives.mockResolvedValue(page([]));
            const { getByTestId } = renderWithProviders(<LivesScreen />);
            await act(async () => {
                await jest.advanceTimersByTimeAsync(400);
            });
            mockedGetLives.mockClear();

            fireEvent.changeText(getByTestId('lives-search'), 'r');
            fireEvent.changeText(getByTestId('lives-search'), 'ra');
            fireEvent.changeText(getByTestId('lives-search'), 'ramen');
            await act(async () => {
                await jest.advanceTimersByTimeAsync(100);
            });
            expect(mockedGetLives).not.toHaveBeenCalled();

            await act(async () => {
                await jest.advanceTimersByTimeAsync(400);
            });
            expect(lastQuery()).toMatchObject({ q: 'ramen' });
            expect(mockedGetLives).toHaveBeenCalledTimes(1);
        } finally {
            jest.useRealTimers();
        }
    });

    it('starts from the q/tag params sent by the Home screen', async () => {
        mockParams = { q: 'ramen', tag: 'Asiatique' };
        mockedGetLives.mockResolvedValue(page([]));
        renderWithProviders(<LivesScreen />);

        await waitFor(() => expect(lastQuery()).toMatchObject({ q: 'ramen', tag: ['Asiatique'] }));
    });

    it('accepts array params (router can return string[])', async () => {
        mockParams = { tag: ['Healthy', 'BBQ'] };
        mockedGetLives.mockResolvedValue(page([]));
        renderWithProviders(<LivesScreen />);

        await waitFor(() => expect(lastQuery()).toMatchObject({ tag: ['Healthy'] }));
    });

    it('keeps every tag sent by the Home filters (tags=A|B), without duplicates', async () => {
        mockParams = { tags: 'Asiatique|Vegan', tag: 'Asiatique' };
        mockedGetLives.mockResolvedValue(page([]));
        const { getByTestId, getByText } = renderWithProviders(<LivesScreen />);

        await waitFor(() => expect(lastQuery()).toMatchObject({ tag: ['Asiatique', 'Vegan'] }));
        // they are selected in the filters, and can be removed there
        fireEvent.press(getByTestId('list-filters'));
        fireEvent.press(getByTestId('filter-Vegan'));
        fireEvent.press(getByText('Afficher les résultats'));
        await waitFor(() => expect(lastQuery()).toMatchObject({ tag: ['Asiatique'] }));
    });

    it('groups the lives by tag, a live being in each of its tags', async () => {
        mockedGetLives.mockResolvedValue(page([makeLive({ title: 'Wok', tags: [tag('Asiatique'), tag('Vegan')] }), makeLive({ title: 'Sans tag' })]));
        const { getByTestId, getAllByText, getByText } = renderWithProviders(<LivesScreen />);

        await waitFor(() => expect(getByTestId('section-Asiatique')).toBeTruthy());
        expect(getByTestId('section-Vegan')).toBeTruthy();
        expect(getByTestId('section-Autres')).toBeTruthy();
        expect(getAllByText('Wok')).toHaveLength(2);
        expect(getByText('Sans tag')).toBeTruthy();
    });

    it('gives the host their own actions, and drops a live they delete', async () => {
        mockedDeleteLive.mockResolvedValue(undefined);
        mockedGetLives.mockResolvedValue(
            page([makeLive({ title: 'Le mien', room_id: 'mine', status: 'scheduled', user: { id: 'me' } }), makeLive({ title: 'Autre', room_id: 'other' })])
        );
        const { getByTestId, queryByText, queryByTestId } = renderWithProviders(<LivesScreen />);

        await waitFor(() => expect(getByTestId('live-host-mine')).toBeTruthy());
        expect(queryByTestId('live-delete-other')).toBeNull();
        expect(getByTestId('live-join-other')).toBeTruthy();

        fireEvent.press(getByTestId('live-host-mine'));
        expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/live-streaming', params: { mode: 'host', roomId: 'mine' } });

        fireEvent.press(getByTestId('live-delete-mine'));
        await waitForElementToBeRemoved(() => queryByText('Le mien'));
        expect(mockedDeleteLive).toHaveBeenCalledWith(expect.objectContaining({ room_id: 'mine' }));
    });

    it('keeps a live that could not be deleted', async () => {
        mockedDeleteLive.mockRejectedValue(new Error('500'));
        mockedGetLives.mockResolvedValue(page([makeLive({ title: 'Le mien', room_id: 'mine', user: { id: 'me' } })]));
        const { getByTestId, getByText } = renderWithProviders(<LivesScreen />);

        await waitFor(() => expect(getByTestId('live-delete-mine')).toBeTruthy());
        await act(async () => {
            fireEvent.press(getByTestId('live-delete-mine'));
        });
        expect(getByText('Le mien')).toBeTruthy();
    });

    it('invites to go live without any filter, says "nothing found" with one, then shows an error with retry', async () => {
        mockedGetLives.mockResolvedValue(page([]));
        const first = renderWithProviders(<LivesScreen />);
        await waitFor(() => expect(first.getByTestId('go-live-incentive')).toBeTruthy());
        fireEvent.press(first.getByTestId('segment-scheduled'));
        await waitFor(() => expect(first.getByTestId('feed-empty')).toBeTruthy());
        first.unmount();

        mockedGetLives.mockRejectedValueOnce(new Error('Erreur 500'));
        const second = renderWithProviders(<LivesScreen />);
        await waitFor(() => expect(second.getByTestId('feed-error')).toBeTruthy());

        mockedGetLives.mockResolvedValue(page([makeLive({ title: 'Revenu' })]));
        await act(async () => {
            fireEvent.press(second.getByText('Réessayer'));
        });
        await waitFor(() => expect(second.getByText('Revenu')).toBeTruthy());
    });

    it('loads the next page on demand and keeps cards unique', async () => {
        const first = Array.from({ length: 2 }, (_, i) => makeLive({ title: `A${i}` }));
        mockedGetLives.mockResolvedValueOnce(page(first, 3));
        const { getByTestId, getByText, queryByTestId } = renderWithProviders(<LivesScreen />);
        await waitFor(() => expect(getByText('A0')).toBeTruthy());

        mockedGetLives.mockResolvedValueOnce(page([makeLive({ title: 'B0' })], 3));
        await act(async () => {
            fireEvent.press(getByTestId('feed-load-more'));
        });

        await waitFor(() => expect(getByText('B0')).toBeTruthy());
        expect(mockedGetLives.mock.calls.some(([query]) => query.page === 2)).toBe(true);
        expect(queryByTestId('feed-load-more')).toBeNull();
    });

    it('opens the viewer for a tapped live', async () => {
        mockedGetLives.mockResolvedValue(page([makeLive({ title: 'Cassoulet', room_id: 'r-cass' })]));
        const { getByText } = renderWithProviders(<LivesScreen />);
        await waitFor(() => expect(getByText('Cassoulet')).toBeTruthy());

        fireEvent.press(getByText('Cassoulet'));
        expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/live-viewer', params: { roomId: 'r-cass', roomName: 'Cassoulet' } });
    });
});

describe('ReplaysScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockedGetLives.mockReset();
        mockParams = {};
    });

    it('lists ended lives only and shows the count', async () => {
        mockedGetLives.mockResolvedValue(page([makeLive({ status: 'ended', title: 'Hier', has_replay: true })], 1));
        const { getByText } = renderWithProviders(<ReplaysScreen />);

        await waitFor(() => expect(getByText('Hier')).toBeTruthy());
        expect(lastQuery()).toMatchObject({ status: 'ended' });
        expect(getByText(/1 rediffusion disponible/)).toBeTruthy();
    });

    it('hides ended lives that have no recording', async () => {
        mockedGetLives.mockResolvedValue(
            page([makeLive({ status: 'ended', title: 'Avec replay', has_replay: true }), makeLive({ status: 'ended', title: 'Sans replay', has_replay: false })], 2)
        );
        const { getByText, queryByText } = renderWithProviders(<ReplaysScreen />);

        await waitFor(() => expect(getByText('Avec replay')).toBeTruthy());
        expect(queryByText('Sans replay')).toBeNull();
        expect(getByText(/1 rediffusion disponible/)).toBeTruthy();
    });

    it('shows the empty state wording of the web', async () => {
        mockedGetLives.mockResolvedValue(page([]));
        const { getByText } = renderWithProviders(<ReplaysScreen />);

        await waitFor(() => expect(getByText('Aucune rediffusion disponible')).toBeTruthy());
    });

    it('adds a "recently added" row only when there is more than one row', async () => {
        const ended = { status: 'ended' as const, has_replay: true };
        mockedGetLives.mockResolvedValue(page([makeLive({ ...ended, tags: [tag('BBQ')] })]));
        const single = renderWithProviders(<ReplaysScreen />);
        await waitFor(() => expect(single.getByTestId('section-BBQ')).toBeTruthy());
        expect(single.queryByTestId('section-recent')).toBeNull();
        single.unmount();

        mockedGetLives.mockResolvedValue(page([makeLive({ ...ended, tags: [tag('BBQ')] }), makeLive({ ...ended, tags: [tag('Vegan')] })]));
        const several = renderWithProviders(<ReplaysScreen />);
        await waitFor(() => expect(several.getByTestId('section-recent')).toBeTruthy());
    });

    it('offers to delete a replay to its host only', async () => {
        mockedDeleteLive.mockResolvedValue(undefined);
        mockedGetLives.mockResolvedValue(
            page([
                makeLive({ status: 'ended', title: 'Mon replay', room_id: 'mine', has_replay: true, user: { id: 'me' } }),
                makeLive({ status: 'ended', title: 'Autre', room_id: 'other', has_replay: true }),
            ])
        );
        const { getByTestId, queryByTestId, queryByText, getByText } = renderWithProviders(<ReplaysScreen />);
        await waitFor(() => expect(getByText('Mon replay')).toBeTruthy());

        fireEvent.press(getByTestId('replay-menu-other'));
        expect(getByTestId('replay-share')).toBeTruthy();
        expect(queryByTestId('replay-delete')).toBeNull();
        fireEvent.press(getByTestId('replay-share'));

        fireEvent.press(getByTestId('replay-menu-mine'));
        fireEvent.press(getByTestId('replay-delete'));
        await waitForElementToBeRemoved(() => queryByText('Mon replay'));
        expect(mockedDeleteLive).toHaveBeenCalledWith(expect.objectContaining({ room_id: 'mine' }));
    });

    it('opens the replay in the viewer', async () => {
        mockedGetLives.mockResolvedValue(page([makeLive({ status: 'ended', title: 'Replay', room_id: 'r-end', replay_url: '/replays-storage/r-end/master.m3u8' })]));
        const { getByText } = renderWithProviders(<ReplaysScreen />);
        await waitFor(() => expect(getByText('Replay')).toBeTruthy());

        fireEvent.press(getByText('Replay'));
        expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/live-viewer', params: { roomId: 'r-end', roomName: 'Replay' } });
    });
});

describe('parseTagParams', () => {
    it('merges, trims, de-duplicates and drops the "all" tag', () => {
        expect(parseTagParams(undefined, undefined)).toEqual([]);
        expect(parseTagParams('Tout', undefined)).toEqual([]);
        expect(parseTagParams('BBQ', 'Healthy| BBQ |')).toEqual(['Healthy', 'BBQ']);
        expect(parseTagParams(['A', 'B'], ['C|D'])).toEqual(['C', 'D', 'A']);
    });
});
