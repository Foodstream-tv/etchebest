import { act, fireEvent, renderWithProviders } from '@/test-utils/render';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { Alert, BackHandler, Linking } from 'react-native';

import LiveStreamingScreen from '../live-streaming';
import { useWebRTC } from '@/hooks/useWebRTC';
import { getLiveByRoomId, updateLiveTags } from '@/services/lives';
import { getChatMessages, kickParticipant } from '@/services/streaming';
import { toast } from '@/utils/toast';
import { clearLiveDrafts, setLiveDraft } from '@/utils/liveDraft';

jest.mock('@/services/lives', () => ({
    ...jest.requireActual('@/services/lives'),
    getLiveByRoomId: jest.fn(),
    updateLiveTags: jest.fn(),
}));
jest.mock('@/services/streaming', () => ({
    ...jest.requireActual('@/services/streaming'),
    getChatMessages: jest.fn(),
    kickParticipant: jest.fn(),
}));
jest.mock('@/utils/toast', () => ({ toast: { error: jest.fn() } }));
jest.mock('@/services/storage', () => {
    const api = { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) };
    return { __esModule: true, default: api, storage: api };
});

jest.mock('@/hooks/useWebRTC', () => ({
    useWebRTC: jest.fn(),
}));

jest.mock('@/components/StreamView', () => {
    const { View } = require('react-native');
    return { __esModule: true, default: (props: { stream: { id: string } }) => <View testID={`stream-${props.stream.id}`} /> };
});

const mockedUseWebRTC = useWebRTC as jest.Mock;
const mockedGetLive = getLiveByRoomId as jest.Mock;
const mockedParams = useLocalSearchParams as jest.Mock;

function hookState(overrides: Record<string, unknown> = {}) {
    return {
        state: 'idle',
        roomId: null,
        localStream: null,
        remoteStreams: [],
        error: null,
        errorCode: null,
        isAudioMuted: false,
        isVideoMuted: false,
        isFrontCamera: true,
        startLive: jest.fn().mockResolvedValue(undefined),
        hostExistingRoom: jest.fn().mockResolvedValue(undefined),
        joinAsCoStreamer: jest.fn().mockResolvedValue(undefined),
        stopLive: jest.fn().mockResolvedValue(undefined),
        toggleAudio: jest.fn(),
        toggleVideo: jest.fn(),
        switchCamera: jest.fn(),
        removeRemoteStream: jest.fn(),
        ...overrides,
    };
}

const router = (useRouter as unknown as () => { back: jest.Mock; replace: jest.Mock; canGoBack: jest.Mock })();

beforeEach(() => {
    jest.clearAllMocks();
    router.canGoBack.mockReturnValue(true);
    mockedGetLive.mockResolvedValue({ description: '' });
    (getChatMessages as jest.Mock).mockResolvedValue([]);
    clearLiveDrafts();
});

describe('LiveStreamingScreen - host', () => {
    it('shows the launch button and starts the live with the Studio title, tags and description', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: '  Pasta   maison ', tags: 'Italien,Pâtisserie', description: 'Fraîche' });

        const { getByTestId, getByText } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByText('Pasta maison')).toBeTruthy();

        fireEvent.press(getByTestId('launch-live'));

        expect(hook.startLive).toHaveBeenCalledTimes(1);
        expect(hook.startLive).toHaveBeenCalledWith('Pasta maison', {
            title: 'Pasta maison',
            description: 'Fraîche',
            tags: ['Italien', 'Pâtisserie'],
        });
    });

    it('starts the live with everything the Studio collected: recipe, level, duration, thumbnail', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        const recipe = JSON.stringify({ ingredients: [{ name: 'farine', qty: '200 g' }], cookingTimer: 600 });
        mockedParams.mockReturnValue({
            mode: 'host',
            title: 'Pasta maison',
            description: `Fraîche\n\n---FOODSTREAM_RECIPE---\n${recipe}`,
            level: 'Avancé',
            durationMinutes: '90',
            thumbnailUrl: '/api/uploads/t.jpg',
        });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('launch-live'));

        expect(hook.startLive).toHaveBeenCalledWith('Pasta maison', {
            title: 'Pasta maison',
            description: `Fraîche\n\n---FOODSTREAM_RECIPE---\n${recipe}`,
            tags: [],
            level: 'Avancé',
            durationMinutes: 90,
            thumbnailUrl: '/api/uploads/t.jpg',
        });
    });

    it('takes the description and the thumbnail of the Studio from the draft, not from the route', () => {
        const recipe = JSON.stringify({ ingredients: [{ name: 'Farine', qty: '200 g' }], cookingTimer: 300 });
        const draft = setLiveDraft({ description: `Fraîche\n\n---FOODSTREAM_RECIPE---\n${recipe}`, thumbnailUrl: '/api/uploads/t.jpg' });
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Pasta maison', durationMinutes: '45', draft });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('launch-live'));

        expect(hook.startLive).toHaveBeenCalledWith('Pasta maison', {
            title: 'Pasta maison',
            description: `Fraîche\n\n---FOODSTREAM_RECIPE---\n${recipe}`,
            tags: [],
            level: undefined,
            durationMinutes: 45,
            thumbnailUrl: '/api/uploads/t.jpg',
        });
    });

    it('falls back to the route params without a draft (deep link, old navigation state)', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Pasta maison', description: 'Fraîche', draft: 'draft-unknown' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('launch-live'));
        expect(hook.startLive).toHaveBeenCalledWith('Pasta maison', expect.objectContaining({ description: 'Fraîche' }));
    });

    it('ignores tampered Studio params (bad level, duration, thumbnail, broken recipe)', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({
            mode: 'host',
            title: 'Pasta maison',
            description: 'Fraîche\n\n---FOODSTREAM_RECIPE---\n{broken',
            level: 'Dieu',
            durationMinutes: '99999',
            thumbnailUrl: 'javascript:alert(1)',
        });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('launch-live'));

        expect(hook.startLive).toHaveBeenCalledWith('Pasta maison', {
            title: 'Pasta maison',
            description: 'Fraîche',
            tags: [],
            level: undefined,
            durationMinutes: undefined,
            thumbnailUrl: undefined,
        });
    });

    it('warns the host, before going live, that the live is recorded and replayed publicly', () => {
        mockedUseWebRTC.mockReturnValue(hookState());
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByTestId('recording-notice')).toBeTruthy();
    });

    it('no longer shows the recording notice to the host once live (the button area is busy)', () => {
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' } }));
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { queryByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(queryByTestId('recording-notice')).toBeNull();
    });

    it('never uses the old hardcoded title', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('launch-live'));
        expect(hook.startLive.mock.calls[0][0]).toBe('Mon live');
        expect(JSON.stringify(hook.startLive.mock.calls)).not.toContain('Live Stream');
    });

    it('blocks the launch when the title param is missing or invalid', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'ab' });

        const { getByTestId, getByText } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByText('Le titre du live est obligatoire.')).toBeTruthy();
        fireEvent.press(getByTestId('launch-live'));
        expect(hook.startLive).not.toHaveBeenCalled();
    });

    it('hosts an existing scheduled room when a roomId is given (no title needed)', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', roomId: 'sched-1' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('launch-live'));
        expect(hook.hostExistingRoom).toHaveBeenCalledWith('sched-1');
        expect(hook.startLive).not.toHaveBeenCalled();
    });

    it('ignores a double tap on "Lancer le live"', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('launch-live'));
        fireEvent.press(getByTestId('launch-live'));
        expect(hook.startLive).toHaveBeenCalledTimes(1);
    });

    it('asks for confirmation before stopping, then stops and leaves', async () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        const hook = hookState({ state: 'live', localStream: { id: 'local' }, roomId: 'room-12345678' });
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('stop-live'));

        expect(alertSpy).toHaveBeenCalledTimes(1);
        expect(alertSpy.mock.calls[0][0]).toBe('Arrêter le live ?');
        expect(hook.stopLive).not.toHaveBeenCalled();

        const buttons = alertSpy.mock.calls[0][2] as { text: string; style?: string; onPress?: () => void }[];
        const destructive = buttons.find((b) => b.style === 'destructive');
        expect(destructive?.text).toBe('Arrêter le live');
        await act(async () => {
            destructive?.onPress?.();
        });
        expect(hook.stopLive).toHaveBeenCalledTimes(1);
        expect(router.back).toHaveBeenCalledTimes(1);
    });

    it('cancelling the confirmation keeps the live running', () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        const hook = hookState({ state: 'live', localStream: { id: 'local' } });
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('back-button'));
        expect(alertSpy).toHaveBeenCalledTimes(1);
        const buttons = alertSpy.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
        buttons.find((b) => b.style === 'cancel')?.onPress?.();
        expect(hook.stopLive).not.toHaveBeenCalled();
        expect(router.back).not.toHaveBeenCalled();
    });

    it('leaves without confirmation when nothing is running', async () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        await act(async () => {
            fireEvent.press(getByTestId('back-button'));
        });
        expect(alertSpy).not.toHaveBeenCalled();
        expect(hook.stopLive).toHaveBeenCalledTimes(1);
        expect(router.back).toHaveBeenCalledTimes(1);
    });

    it('Android hardware back asks for confirmation while live, and lets the navigator through otherwise', () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        let handler: (() => boolean) | undefined;
        const remove = jest.fn();
        jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, cb: () => boolean) => {
            handler = cb;
            return { remove };
        }) as never);

        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' } }));
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
        const view = renderWithProviders(<LiveStreamingScreen />);
        expect(handler?.()).toBe(true);
        expect(alertSpy).toHaveBeenCalledTimes(1);

        mockedUseWebRTC.mockReturnValue(hookState({ state: 'idle' }));
        view.rerender(<LiveStreamingScreen />);
        expect(handler?.()).toBe(false);

        view.unmount();
        expect(remove).toHaveBeenCalled();
    });

    describe('navigation guard (swipe-back, back gesture, header back)', () => {
        type Blocked = { data: { action: { type: string } }; repeat: () => void };
        const router = jest.requireMock('expo-router') as {
            __mockNavigation: { setOptions: jest.Mock };
            __mockRouter: { back: jest.Mock };
            usePreventRemove: jest.Mock;
        };
        const allowExit = jest.fn();
        /** Arguments of the last render: is leaving blocked, and what happens when it is. */
        const guard = () => {
            const [blocked, onBlocked] = router.usePreventRemove.mock.lastCall as [boolean, (event: Blocked) => void];
            return { blocked, onBlocked };
        };
        const event = (type: string) => ({ data: { action: { type } }, repeat: jest.fn() });

        beforeEach(() => {
            allowExit.mockClear();
            router.__mockRouter.back.mockClear();
            router.usePreventRemove.mockReset().mockReturnValue(allowExit);
        });

        it.each(['GO_BACK', 'POP', 'POP_TO_TOP'])('asks for confirmation instead of leaving while a live is running (%s)', (type) => {
            const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
            mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' } }));
            mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
            renderWithProviders(<LiveStreamingScreen />);

            expect(guard().blocked).toBe(true);
            const back = event(type);
            act(() => guard().onBlocked(back));

            expect(back.repeat).not.toHaveBeenCalled();
            expect(alertSpy).toHaveBeenCalledTimes(1);
            // still protected if the user cancels
            expect(guard().blocked).toBe(true);
            // the iOS swipe-back gesture is disabled while live
            expect(router.__mockNavigation.setOptions).toHaveBeenCalledWith({ gestureEnabled: false });
        });

        it('lets the exit through once the user confirmed (and stops the live)', async () => {
            const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
            const hook = hookState({ state: 'live', localStream: { id: 'local' } });
            mockedUseWebRTC.mockReturnValue(hook);
            mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
            renderWithProviders(<LiveStreamingScreen />);

            act(() => guard().onBlocked(event('POP')));
            const buttons = alertSpy.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
            await act(async () => {
                buttons.find((button) => button.style === 'destructive')?.onPress?.();
            });

            expect(hook.stopLive).toHaveBeenCalledTimes(1);
            expect(guard().blocked).toBe(false);
            // the guard is lifted before navigating, or the exit would be blocked again
            expect(allowExit).toHaveBeenCalledTimes(1);
            expect(router.__mockRouter.back).toHaveBeenCalledTimes(1);
            expect(allowExit.mock.invocationCallOrder[0]).toBeLessThan(router.__mockRouter.back.mock.invocationCallOrder[0]);
        });

        it('does not block anything when nothing is running', () => {
            mockedUseWebRTC.mockReturnValue(hookState({ state: 'idle' }));
            mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
            renderWithProviders(<LiveStreamingScreen />);

            expect(guard().blocked).toBe(false);
            expect(router.__mockNavigation.setOptions).toHaveBeenCalledWith({ gestureEnabled: true });
        });

        it('lets replace/reset through without asking (e.g. session expired)', () => {
            const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
            mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' } }));
            mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
            renderWithProviders(<LiveStreamingScreen />);

            const replace = event('REPLACE');
            act(() => guard().onBlocked(replace));

            expect(replace.repeat).toHaveBeenCalledTimes(1);
            expect(guard().blocked).toBe(false);
            expect(alertSpy).not.toHaveBeenCalled();
        });
    });

    it('shows the status, room and the mute / camera / flip controls while live', () => {
        const hook = hookState({ state: 'live', localStream: { id: 'local' }, roomId: 'abcdefghijkl' });
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByText, getByTestId, getByLabelText } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByText('En direct')).toBeTruthy();
        expect(getByText('Room abcdefgh…')).toBeTruthy();
        expect(getByTestId('stream-local')).toBeTruthy();

        fireEvent.press(getByLabelText('Couper le micro'));
        fireEvent.press(getByLabelText('Couper la caméra'));
        fireEvent.press(getByLabelText('Changer de caméra'));
        expect(hook.toggleAudio).toHaveBeenCalledTimes(1);
        expect(hook.toggleVideo).toHaveBeenCalledTimes(1);
        expect(hook.switchCamera).toHaveBeenCalledTimes(1);
    });

    it('keeps the preview and the leave control while reconnecting (no retry button)', () => {
        const hook = hookState({ state: 'reconnecting', localStream: { id: 'local' }, roomId: 'abcdefghijkl' });
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getAllByText, getByTestId, queryByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(getAllByText('Reconnexion…').length).toBeGreaterThan(0);
        expect(getByTestId('stream-local')).toBeTruthy();
        expect(getByTestId('stop-live')).toBeTruthy();
        expect(queryByTestId('retry-live')).toBeNull();
    });

    it('explains a lost connection and an ended live', () => {
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        mockedUseWebRTC.mockReturnValue(hookState({ state: 'error', error: 'x', errorCode: 'connection' }));
        const first = renderWithProviders(<LiveStreamingScreen />);
        expect(first.getByText(/connexion a été perdue/)).toBeTruthy();
        first.unmount();

        mockedUseWebRTC.mockReturnValue(hookState({ state: 'error', error: 'x', errorCode: 'ended' }));
        const second = renderWithProviders(<LiveStreamingScreen />);
        expect(second.getByText(/Le live est terminé/)).toBeTruthy();
    });

    it('shows a clear message and a settings link when the permission is denied', () => {
        const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'error', error: 'Permission denied', errorCode: 'permission' }));
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByText, getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByText(/accès à la caméra et au micro est refusé/)).toBeTruthy();

        fireEvent.press(getByTestId('open-settings'));
        expect(openSettings).toHaveBeenCalledTimes(1);
    });

    it('maps the other error codes to localized messages', () => {
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        mockedUseWebRTC.mockReturnValue(hookState({ state: 'error', error: 'x', errorCode: 'conflict' }));
        const first = renderWithProviders(<LiveStreamingScreen />);
        expect(first.getByText(/déjà un live actif ou planifié/)).toBeTruthy();
        first.unmount();

        mockedUseWebRTC.mockReturnValue(hookState({ state: 'error', error: 'x', errorCode: 'unsupported' }));
        const second = renderWithProviders(<LiveStreamingScreen />);
        expect(second.getByText(/Expo Go/)).toBeTruthy();
    });

    it('retry for the host restarts the live', () => {
        const hook = hookState({ state: 'error', error: 'boom', errorCode: 'generic' });
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('retry-live'));
        expect(hook.startLive).toHaveBeenCalledTimes(1);
        expect(hook.startLive.mock.calls[0][0]).toBe('Mon live');
        expect(hook.stopLive).not.toHaveBeenCalled();
    });

    it('shows everyone cooking, side by side', () => {
        mockedUseWebRTC.mockReturnValue(
            hookState({
                state: 'live',
                localStream: { id: 'local' },
                remoteStreams: [{ id: 'guest', getVideoTracks: () => [{ id: 't', readyState: 'live', muted: false }] }],
            })
        );
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByTestId('stream-local')).toBeTruthy();
        expect(getByTestId('stream-guest')).toBeTruthy();
    });
});

describe('LiveStreamingScreen - join', () => {
    it('joins automatically, exactly once, even across re-renders', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'join', roomId: 'room-9' });

        const view = renderWithProviders(<LiveStreamingScreen />);
        expect(hook.joinAsCoStreamer).toHaveBeenCalledTimes(1);
        expect(hook.joinAsCoStreamer).toHaveBeenCalledWith('room-9');

        mockedUseWebRTC.mockReturnValue({ ...hook, state: 'creating' });
        view.rerender(<LiveStreamingScreen />);
        expect(hook.joinAsCoStreamer).toHaveBeenCalledTimes(1);
        expect(hook.startLive).not.toHaveBeenCalled();
    });

    it('retry re-joins explicitly and does not re-trigger the auto-join loop', () => {
        const hook = hookState({ state: 'error', error: 'room full', errorCode: 'generic' });
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'join', roomId: 'room-9' });

        const view = renderWithProviders(<LiveStreamingScreen />);
        expect(hook.joinAsCoStreamer).toHaveBeenCalledTimes(1);

        fireEvent.press(view.getByTestId('retry-live'));
        expect(hook.joinAsCoStreamer).toHaveBeenCalledTimes(2);
        expect(hook.stopLive).not.toHaveBeenCalled();

        view.rerender(<LiveStreamingScreen />);
        view.rerender(<LiveStreamingScreen />);
        expect(hook.joinAsCoStreamer).toHaveBeenCalledTimes(2);
    });

    it('keeps telling a co-streamer that the live is recorded while connected', () => {
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' } }));
        mockedParams.mockReturnValue({ mode: 'join', roomId: 'room-12345678' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByTestId('recording-notice')).toBeTruthy();
    });

    it('asks to confirm leaving a co-stream with the co-op wording', () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' } }));
        mockedParams.mockReturnValue({ mode: 'join', roomId: 'room-9' });

        const { getByTestId } = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(getByTestId('stop-live'));
        expect(alertSpy.mock.calls[0][0]).toBe('Quitter le live ?');
    });

    it('shows an error and does not try to join without a room id', () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'join' });

        const { getByText } = renderWithProviders(<LiveStreamingScreen />);
        expect(getByText(/Live introuvable/)).toBeTruthy();
        expect(hook.joinAsCoStreamer).not.toHaveBeenCalled();
    });
});

describe('LiveStreamingScreen - recipe while broadcasting', () => {
    const MARKER = '---FOODSTREAM_RECIPE---';
    const recipeText = (extra = '') =>
        `Une tarte\n\n${MARKER}\n${JSON.stringify({ ingredients: [{ name: 'Pommes', qty: '4' }], cookingTimer: 600, ...(extra ? JSON.parse(extra) : {}) })}`;
    const flush = async () => {
        await act(async () => {
            await Promise.resolve();
        });
    };

    it('opens the recipe under the video without leaving the live, and closes it again', async () => {
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' }, roomId: 'room-9' }));
        mockedParams.mockReturnValue({ mode: 'host', title: 'Tarte aux pommes', description: recipeText() });

        const { findByTestId, getByTestId, queryByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(queryByTestId('recipe-panel')).toBeNull();

        fireEvent.press(await findByTestId('open-recipe'));
        expect(getByTestId('recipe-panel')).toBeTruthy();
        expect(getByTestId('cooking-assistant')).toBeTruthy();
        // the live stays on screen: the camera preview and the controls are still there
        expect(getByTestId('stream-local')).toBeTruthy();
        expect(getByTestId('stop-live')).toBeTruthy();
        expect(getByTestId('toggle-audio')).toBeTruthy();
        // the toggle says what it will do now
        expect(getByTestId('open-recipe').props.accessibilityLabel).toBe('Fermer la recette');

        fireEvent.press(getByTestId('ingredient-0'));
        fireEvent.press(getByTestId('recipe-close'));
        expect(queryByTestId('recipe-panel')).toBeNull();
        expect(getByTestId('open-recipe').props.accessibilityLabel).toBe('Ouvrir la recette');

        // the same button toggles it back, and the tick is still there
        fireEvent.press(getByTestId('open-recipe'));
        expect(getByTestId('ingredient-0').props.accessibilityState.checked).toBe(true);
        fireEvent.press(getByTestId('open-recipe'));
        expect(queryByTestId('recipe-panel')).toBeNull();
        expect(mockedGetLive).not.toHaveBeenCalled(); // the host's own recipe is not fetched
    });

    it('drops the recipe panel when the live is no longer active (error, disconnected)', async () => {
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' }, roomId: 'room-9' }));
        mockedParams.mockReturnValue({ mode: 'host', title: 'Tarte aux pommes', description: recipeText() });
        const view = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(await view.findByTestId('open-recipe'));
        expect(view.getByTestId('recipe-panel')).toBeTruthy();

        mockedUseWebRTC.mockReturnValue(hookState({ state: 'error', error: 'boom', errorCode: 'generic', roomId: 'room-9' }));
        view.rerender(<LiveStreamingScreen />);
        expect(view.queryByTestId('recipe-panel')).toBeNull();
    });

    it('reads the recipe of the live a co-streamer joins', async () => {
        mockedGetLive.mockResolvedValue({ description: recipeText() });
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' }, roomId: 'room-5' }));
        mockedParams.mockReturnValue({ mode: 'join', roomId: 'room-5' });

        const { findByTestId } = renderWithProviders(<LiveStreamingScreen />);
        expect(await findByTestId('open-recipe')).toBeTruthy();
        expect(mockedGetLive).toHaveBeenCalledWith('room-5');
    });

    it('has no recipe button for a live without recipe, or when the live cannot be read', async () => {
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', localStream: { id: 'local' }, roomId: 'room-5' }));
        mockedParams.mockReturnValue({ mode: 'join', roomId: 'room-5' });

        const first = renderWithProviders(<LiveStreamingScreen />);
        await flush();
        expect(first.queryByTestId('open-recipe')).toBeNull();
        first.unmount();

        mockedGetLive.mockRejectedValue(new Error('network'));
        const second = renderWithProviders(<LiveStreamingScreen />);
        await flush();
        expect(second.queryByTestId('open-recipe')).toBeNull();
        expect(second.getByTestId('stop-live')).toBeTruthy(); // the broadcast itself is unaffected
    });
});

const guest = (id: string) => ({ id, getVideoTracks: () => [{ id: `t-${id}`, readyState: 'live', muted: false }] });

describe('LiveStreamingScreen - participants', () => {
    const live = (overrides: Record<string, unknown> = {}) =>
        hookState({ state: 'live', roomId: 'room-9', localStream: { id: 'local' }, remoteStreams: [guest('a'), guest('b')], ...overrides });

    it('names each person and lets only the host remove them', () => {
        mockedUseWebRTC.mockReturnValue(live());
        mockedParams.mockReturnValue({ mode: 'join', roomId: 'room-9' });
        const view = renderWithProviders(<LiveStreamingScreen />);
        ['Toi', 'Participant 1', 'Participant 2'].forEach((name) => expect(view.getByText(name)).toBeTruthy());
        expect(view.queryByTestId('kick-a')).toBeNull();
    });

    it('removes a participant after confirmation', async () => {
        const hook = live();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', roomId: 'room-9' });
        (kickParticipant as jest.Mock).mockResolvedValue(undefined);
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

        const view = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(view.getByTestId('kick-b'));
        expect(kickParticipant).not.toHaveBeenCalled();
        await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());
        expect(kickParticipant).toHaveBeenCalledWith('room-9', 'b');
        expect(hook.removeRemoteStream).toHaveBeenCalledWith('b');
    });

    it('keeps the participant on screen, and says so, when removing them fails', async () => {
        const hook = live();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', roomId: 'room-9' });
        (kickParticipant as jest.Mock).mockRejectedValue(new Error('403'));
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

        const view = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(view.getByTestId('kick-a'));
        await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());
        expect(hook.removeRemoteStream).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalled();
    });
});

describe('LiveStreamingScreen - chat', () => {
    it('flags the new messages while the chat is closed, and opens it under the video', async () => {
        (getChatMessages as jest.Mock).mockResolvedValue([{ id: '1', username: 'alice', message: 'Salut chef' }]);
        mockedUseWebRTC.mockReturnValue(hookState({ state: 'live', roomId: 'room-9', localStream: { id: 'local' } }));
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });

        const view = renderWithProviders(<LiveStreamingScreen />);
        expect(await view.findByTestId('open-chat-badge')).toBeTruthy();
        fireEvent.press(view.getByTestId('open-chat'));
        expect(view.getByTestId('chat-input')).toBeTruthy();
        expect(view.getByTestId('stream-local')).toBeTruthy();
        expect(view.queryByTestId('open-chat-badge')).toBeNull();

        // read once closed again
        fireEvent.press(view.getByTestId('open-chat'));
        expect(view.queryByTestId('open-chat-badge')).toBeNull();
    });

    it('has no chat before the live exists', () => {
        mockedUseWebRTC.mockReturnValue(hookState());
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
        const view = renderWithProviders(<LiveStreamingScreen />);
        expect(view.queryByTestId('chat-drawer')).toBeNull();
    });
});

describe('LiveStreamingScreen - tags', () => {
    const pick = (view: ReturnType<typeof renderWithProviders>, ...tags: string[]) => {
        fireEvent.press(view.getByTestId('live-tags-open'));
        tags.forEach((tag) => fireEvent.press(view.getByTestId(`tag-${tag}`)));
    };

    it('sends the tags chosen before the launch with the new live', async () => {
        const hook = hookState();
        mockedUseWebRTC.mockReturnValue(hook);
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
        const view = renderWithProviders(<LiveStreamingScreen />);

        pick(view, 'Italien', 'Français', 'Chinois');
        await act(async () => fireEvent.press(view.getByTestId('live-tags-save')));
        expect(view.getByText('Votre live est prêt à être découvert')).toBeTruthy();
        expect(updateLiveTags).not.toHaveBeenCalled();

        fireEvent.press(view.getByTestId('launch-live'));
        expect(hook.startLive).toHaveBeenCalledWith('Mon live', expect.objectContaining({ tags: ['Italien', 'Français', 'Chinois'] }));
    });

    it('saves the tags of a scheduled live, and keeps the sheet open when that fails', async () => {
        mockedUseWebRTC.mockReturnValue(hookState());
        mockedParams.mockReturnValue({ mode: 'host', roomId: 'room-9' });
        mockedGetLive.mockResolvedValue({ description: '', status: 'scheduled', tags: [{ id: 1, name: 'Dessert', slug: 'dessert' }] });
        (updateLiveTags as jest.Mock).mockRejectedValueOnce(new Error('offline'));
        const view = renderWithProviders(<LiveStreamingScreen />);

        await view.findByText('1/3 tags');
        pick(view, 'Italien');
        await act(async () => fireEvent.press(view.getByTestId('live-tags-save')));
        expect(view.getByTestId('live-tags-error')).toBeTruthy();

        (updateLiveTags as jest.Mock).mockResolvedValueOnce({ tags: [{ id: 1, name: 'Dessert' }, { id: 2, name: 'Italien' }] });
        await act(async () => fireEvent.press(view.getByTestId('live-tags-save')));
        expect(updateLiveTags).toHaveBeenLastCalledWith('room-9', ['Dessert', 'Italien']);
        expect(view.getByText('2/3 tags')).toBeTruthy();
    });

    it('shrinks to a button once closed', () => {
        mockedUseWebRTC.mockReturnValue(hookState());
        mockedParams.mockReturnValue({ mode: 'host', title: 'Mon live' });
        const view = renderWithProviders(<LiveStreamingScreen />);
        fireEvent.press(view.getByTestId('live-tags-close'));
        expect(view.queryByTestId('live-tags-card')).toBeNull();
        expect(view.getByTestId('live-tags-chip')).toBeTruthy();
    });
});
