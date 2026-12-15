import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CookingAssistant from '@/components/cooking/CookingAssistant';
import KeepAwake from '@/components/cooking/KeepAwake';
import ChatPanel from '@/components/live/ChatPanel';
import LiveTagsCard from '@/components/live/LiveTagsCard';
import RecordingConsentModal from '@/components/live/RecordingConsentModal';
import VideoGrid, { VideoTile } from '@/components/live/VideoGrid';
import Button from '@/components/ui/Button';
import { withAlpha } from '@/constants/theme';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { useCookingProgress } from '@/hooks/useCookingProgress';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { useSessionUser } from '@/hooks/useSessionUser';
import { StreamingState, useWebRTC, type WebRTCErrorCode } from '@/hooks/useWebRTC';
import { getLiveByRoomId, LiveStatus, parseLiveDescription, updateLiveTags } from '@/services/lives';
import { kickParticipant } from '@/services/streaming';
import { parseRecipe } from '@/utils/recipe';
import { haptics } from '@/utils/haptics';
import { getLiveDraft } from '@/utils/liveDraft';
import { confirmAction } from '@/utils/confirm';
import { toast } from '@/utils/toast';
import {
    firstParam,
    parseTags,
    parseDuration,
    parseLevel,
    parseThumbnailUrl,
    sanitizeLiveDescription,
    validTitleOrNull,
} from '@/utils/webrtcParams';

type Translate = ReturnType<typeof useI18n>['t'];

/** What is open under the video. */
type PanelName = 'recipe' | 'chat';

/** Navigation actions that mean "go back": the only ones that ask before leaving a running live. */
const BACK_ACTIONS = new Set(['GO_BACK', 'POP', 'POP_TO_TOP']);

const STATUS_LABEL_KEYS = {
    idle: 'broadcast.statusIdle',
    creating: 'broadcast.statusCreating',
    connecting: 'broadcast.statusConnecting',
    live: 'broadcast.statusLive',
    reconnecting: 'broadcast.statusReconnecting',
    error: 'broadcast.statusError',
    disconnected: 'broadcast.statusDisconnected',
} as const;

const PLACEHOLDER_KEYS = {
    idle: 'broadcast.cameraInactive',
    creating: 'broadcast.emptyStateCreating',
    connecting: 'broadcast.emptyStateConnecting',
    live: 'broadcast.emptyStateLive',
    reconnecting: 'broadcast.emptyStateReconnecting',
    error: 'broadcast.emptyStateError',
    disconnected: 'broadcast.emptyStateDisconnected',
} as const;

/** Human message for a failure code (the raw technical message is only a fallback). */
function describeBroadcastError(code: WebRTCErrorCode | null, message: string | null, t: Translate): string {
    switch (code) {
        case 'permission':
            return t('golive.error.permission');
        case 'device':
            return t('golive.error.device');
        case 'unsupported':
            return t('golive.error.unsupported');
        case 'conflict':
            return t('golive.error.conflict');
        case 'rateLimited':
            return t('auth.rateLimitedGeneric');
        case 'connection':
            return t('golive.error.connection');
        case 'ended':
            return t('golive.error.ended');
        default:
            return message || t('broadcast.emptyStateError');
    }
}

function StatusPill({ state }: Readonly<{ state: StreamingState }>) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const styles = useStyles();

    const tone =
        state === 'live' || state === 'error'
            ? colors.danger
            : state === 'creating' || state === 'connecting' || state === 'reconnecting'
              ? colors.warning
              : colors.onDark;

    return (
        <View
            style={[styles.pill, { borderColor: tone, backgroundColor: withAlpha(tone, 0.13) }]}
            accessibilityRole="text"
            accessibilityLabel={t(STATUS_LABEL_KEYS[state])}
            testID="status-pill"
        >
            <View style={[styles.pillDot, { backgroundColor: tone }]} />
            <Text style={[styles.pillText, { color: tone }]}>{t(STATUS_LABEL_KEYS[state])}</Text>
        </View>
    );
}

function Placeholder({ state }: Readonly<{ state: StreamingState }>) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const styles = useStyles();
    const loading = state === 'creating' || state === 'connecting' || state === 'reconnecting';

    return (
        <View style={styles.placeholder}>
            {loading ? (
                <ActivityIndicator size="large" color={colors.orange} />
            ) : (
                <Ionicons name="videocam-outline" size={64} color={withAlpha(colors.onDark, 0.7)} />
            )}
            <Text style={styles.placeholderText}>{t(PLACEHOLDER_KEYS[state])}</Text>
        </View>
    );
}

function RoundControl({
    icon,
    label,
    onPress,
    active = false,
    accent = false,
    badge = false,
    disabled = false,
    testID,
}: Readonly<{
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    onPress: () => void;
    active?: boolean;
    /** Highlighted in the brand color (a toggle that is on, as opposed to a muted mic/camera). */
    accent?: boolean;
    /** Dot: something new behind this button */
    badge?: boolean;
    disabled?: boolean;
    testID?: string;
}>) {
    const styles = useStyles();
    const { colors } = useTheme();
    return (
        <Pressable
            onPress={disabled ? undefined : onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: active, disabled }}
            testID={testID}
            style={[styles.roundControl, active && styles.roundControlActive, accent && styles.roundControlAccent, disabled && { opacity: 0.4 }]}
        >
            <Ionicons name={icon} size={22} color={accent ? colors.orange : active ? colors.danger : colors.onDark} />
            {badge ? <View style={styles.roundBadge} testID={`${testID}-badge`} /> : null}
        </Pressable>
    );
}

export default function LiveStreamingScreen() {
    const router = useRouter();
    const { t } = useI18n();
    const { colors } = useTheme();
    const styles = useStyles();
    const params = useLocalSearchParams<{
        roomId?: string | string[];
        mode?: string | string[];
        title?: string | string[];
        description?: string | string[];
        tags?: string | string[];
        level?: string | string[];
        durationMinutes?: string | string[];
        thumbnailUrl?: string | string[];
        draft?: string | string[];
    }>();

    const isHost = firstParam(params.mode) !== 'join';
    const targetRoomId = firstParam(params.roomId);
    // Params can be tampered with (deep links): validate again, never trust them.
    const liveTitle = validTitleOrNull(firstParam(params.title));
    // The Studio's description and thumbnail come from memory (see liveDraft); route params stay as a fallback.
    const draft = getLiveDraft(firstParam(params.draft));
    const liveDescription = sanitizeLiveDescription(draft?.description ?? firstParam(params.description));
    const liveLevel = parseLevel(firstParam(params.level));
    const liveDuration = parseDuration(firstParam(params.durationMinutes));
    const liveThumbnail = parseThumbnailUrl(draft?.thumbnailUrl ?? firstParam(params.thumbnailUrl));
    const hostsExistingRoom = isHost && !!targetRoomId;
    const canStartHost = hostsExistingRoom || liveTitle !== null;

    const {
        state,
        roomId,
        localStream,
        remoteStreams,
        error,
        errorCode,
        isAudioMuted,
        isVideoMuted,
        isFrontCamera,
        startLive,
        hostExistingRoom,
        joinAsCoStreamer,
        consentRequired,
        stopLive,
        toggleAudio,
        toggleVideo,
        switchCamera,
        removeRemoteStream,
    } = useWebRTC();

    const [hasStarted, setHasStarted] = useState(false);
    const autoJoinedRef = useRef<string | null>(null);

    // The recipe to follow while cooking: typed in the Studio for a live we create, read from the live otherwise.
    const [fetchedDescription, setFetchedDescription] = useState<string | undefined>();
    // Whether the host keeps a replay of this live (known from the live itself, or from the Studio's choice).
    const [fetchedReplayEnabled, setFetchedReplayEnabled] = useState<boolean | undefined>();
    // Tags of the live: kept here until it is created, saved at once on a live that exists.
    const [liveTags, setLiveTags] = useState<string[]>(() => parseTags(firstParam(params.tags)));
    const [fetchedStatus, setFetchedStatus] = useState<LiveStatus | undefined>();
    const [openPanel, setOpenPanel] = useState<PanelName | null>(null);
    const [chatCount, setChatCount] = useState(0);
    const [seenChatCount, setSeenChatCount] = useState(0);
    const user = useSessionUser();
    const keyboardVisible = useKeyboardVisible();
    const { height: windowHeight } = useWindowDimensions();
    useEffect(() => {
        if (!targetRoomId) return;
        let cancelled = false;
        getLiveByRoomId(targetRoomId)
            .then((live) => {
                if (cancelled) return;
                setFetchedDescription(live.description);
                setFetchedReplayEnabled(live.replay_enabled);
                setFetchedStatus(live.status);
                if (live.tags) setLiveTags(live.tags.map((tag) => tag.name));
            })
            .catch(() => {
                // The recipe is a bonus: the broadcast works without it.
            });
        return () => {
            cancelled = true;
        };
    }, [targetRoomId]);
    const recipe = useMemo(
        () => parseRecipe(parseLiveDescription(targetRoomId ? fetchedDescription : liveDescription).recipe),
        [targetRoomId, fetchedDescription, liveDescription]
    );
    const cooking = useCookingProgress(roomId ?? targetRoomId ?? 'new-live', recipe);

    const active = state === 'creating' || state === 'connecting' || state === 'live' || state === 'reconnecting';
    const failed = state === 'error' || state === 'disconnected';
    const liveRoomId = roomId ?? targetRoomId;
    // The recipe and the chat open under the video (which shrinks to the top) instead of covering the live.
    const recipeOpen = openPanel === 'recipe' && active && !!recipe && cooking.ready;
    const chatOpen = openPanel === 'chat' && active && !!liveRoomId;
    const split = recipeOpen || chatOpen;
    const typing = chatOpen && keyboardVisible;
    const hasUnreadChat = !chatOpen && chatCount > seenChatCount;

    const togglePanel = (name: PanelName) => {
        // What arrived while the chat was open has been read.
        if (chatOpen) setSeenChatCount(chatCount);
        setOpenPanel((open) => (open === name ? null : name));
    };

    const saveTags = async (tags: string[]) => {
        if (targetRoomId) {
            const updated = await updateLiveTags(targetRoomId, tags);
            setLiveTags(updated.tags?.map((tag) => tag.name) ?? tags);
        } else {
            setLiveTags(tags);
        }
    };

    const kick = (stream: MediaStream) =>
        confirmAction({
            title: t('broadcast.kickParticipant'),
            message: t('broadcast.kickConfirm'),
            confirmLabel: t('broadcast.kickParticipant'),
            cancelLabel: t('common.cancel'),
            destructive: true,
            onConfirm: async () => {
                if (!liveRoomId) return;
                try {
                    await kickParticipant(liveRoomId, stream.id);
                    removeRemoteStream(stream.id);
                } catch {
                    toast.error(t('golive.kickError'), { force: true });
                }
            },
        });

    const leaveScreen = useCallback(() => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/');
        }
    }, [router]);

    // Joining a recorded live: the co-streamer appears in the replay, so the hook stops until they agree.
    const acceptRecording = useCallback(() => {
        if (targetRoomId) void joinAsCoStreamer(targetRoomId, { consentToRecording: true });
    }, [joinAsCoStreamer, targetRoomId]);

    const reportedLiveRef = useRef(false);
    useEffect(() => {
        if (state === 'live' && !reportedLiveRef.current) haptics.success();
        reportedLiveRef.current = state === 'live';
    }, [state]);

    // Auto-join once per room (the retry button re-joins explicitly, it never re-arms this effect).
    useEffect(() => {
        if (isHost || !targetRoomId || autoJoinedRef.current === targetRoomId) return;
        autoJoinedRef.current = targetRoomId;
        setHasStarted(true);
        void joinAsCoStreamer(targetRoomId);
    }, [isHost, targetRoomId, joinAsCoStreamer]);

    const handleStartLive = useCallback(async () => {
        haptics.tap();
        // The hook ignores a second start while one is running; the button is disabled as well.
        setHasStarted(true);
        if (hostsExistingRoom && targetRoomId) {
            await hostExistingRoom(targetRoomId);
            return;
        }
        if (!liveTitle) return;
        await startLive(liveTitle, {
            title: liveTitle,
            description: liveDescription || undefined,
            tags: liveTags,
            level: liveLevel,
            durationMinutes: liveDuration,
            thumbnailUrl: liveThumbnail,
            recordReplay: draft?.recordReplay,
        });
    }, [draft?.recordReplay, hostExistingRoom, hostsExistingRoom, liveDescription, liveDuration, liveLevel, liveTags, liveThumbnail, liveTitle, startLive, targetRoomId]);

    const handleRetry = useCallback(() => {
        if (isHost) {
            void handleStartLive();
        } else if (targetRoomId) {
            void joinAsCoStreamer(targetRoomId);
        }
    }, [handleStartLive, isHost, joinAsCoStreamer, targetRoomId]);

    // Any "go back" while live (iOS swipe-back, Android back gesture, header back, hardware back):
    // same confirmation as the on-screen controls. Replace/reset (e.g. session expired) pass through,
    // the hook releases the camera and the room on unmount anyway.
    const [leaving, setLeaving] = useState(false);
    const requestLeaveRef = useRef<() => void>(() => undefined);
    const allowExit = usePreventRemove(active && !leaving, ({ data, repeat }) => {
        if (BACK_ACTIONS.has(data.action.type)) {
            requestLeaveRef.current();
            return;
        }
        setLeaving(true);
        repeat();
    });

    const endAndLeave = useCallback(async () => {
        setLeaving(true);
        await stopLive();
        allowExit();
        leaveScreen();
    }, [allowExit, leaveScreen, stopLive]);

    /** Stopping a host live ends it for everybody: always ask while something is running. */
    const requestLeave = useCallback(() => {
        if (!active) {
            void endAndLeave();
            return;
        }
        haptics.warning();
        confirmAction({
            title: t(isHost ? 'golive.stopConfirmTitle' : 'golive.leaveConfirmTitle'),
            message: t(isHost ? 'golive.stopConfirmHost' : 'golive.leaveConfirmJoin'),
            confirmLabel: t(isHost ? 'golive.stopConfirmAction' : 'broadcast.leave'),
            cancelLabel: t('common.cancel'),
            destructive: true,
            onConfirm: () => {
                void endAndLeave();
            },
        });
    }, [active, endAndLeave, isHost, t]);

    useEffect(() => {
        requestLeaveRef.current = requestLeave;
    });

    const navigation = useNavigation();
    useEffect(() => {
        navigation.setOptions({ gestureEnabled: !active });
    }, [active, navigation]);

    // Android hardware back: same confirmation as the on-screen controls.
    useEffect(() => {
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            if (!active) return false; // let the navigator go back; the hook releases everything on unmount
            requestLeave();
            return true;
        });
        return () => subscription.remove();
    }, [active, requestLeave]);

    const tiles: VideoTile[] = remoteStreams.map((stream, index) => ({
        id: stream.id,
        stream,
        label: t('broadcast.participantLabel', { index: index + 1 }),
        onKick: isHost ? () => kick(stream) : undefined,
    }));
    if (localStream) {
        tiles.unshift({
            id: 'local',
            stream: localStream,
            label: t('liveRoom.you'),
            mirror: isFrontCamera,
            cameraOff: isVideoMuted,
            micOff: isAudioMuted,
        });
    }

    const missingRoom = !isHost && !targetRoomId;
    let errorMessage: string | null = null;
    if (missingRoom) {
        errorMessage = t('golive.missingRoom');
    } else if (isHost && !canStartHost && !hasStarted) {
        errorMessage = t('studio.error.titleRequired');
    } else if (error) {
        errorMessage = describeBroadcastError(errorCode, error, t);
    }

    const roomLabel = roomId ? `${t('broadcast.roomLabel')} ${roomId.slice(0, 8)}…` : null;
    const headerTitle = isHost ? t('broadcast.modeHost') : t('golive.title.join');
    // The live is recorded and published as a public replay: say so before the host goes live,
    // and keep saying it to a co-streamer while connected (joining starts on its own).
    const replayKept = (targetRoomId ? fetchedReplayEnabled : draft?.recordReplay) !== false;
    const showRecordingNotice = (isHost && !hasStarted && state === 'idle') || (!isHost && active);

    let controls: React.ReactNode = null;
    if (isHost && !hasStarted && state === 'idle') {
        controls = (
            <Button
                label={t('broadcast.launchLive')}
                onPress={handleStartLive}
                disabled={!canStartHost}
                icon={<Ionicons name="radio-outline" size={20} color={colors.onBrand} />}
                style={styles.mainButton}
                testID="launch-live"
            />
        );
    } else if (active) {
        controls = (
            <View style={styles.controlsColumn}>
                {localStream || recipe || liveRoomId ? (
                    <View style={styles.roundRow}>
                        {localStream ? (
                            <>
                                <RoundControl
                                    icon={isAudioMuted ? 'mic-off-outline' : 'mic-outline'}
                                    label={t(isAudioMuted ? 'broadcast.unmuteMic' : 'broadcast.muteMic')}
                                    active={isAudioMuted}
                                    onPress={toggleAudio}
                                    testID="toggle-audio"
                                />
                                <RoundControl
                                    icon={isVideoMuted ? 'videocam-off-outline' : 'videocam-outline'}
                                    label={t(isVideoMuted ? 'broadcast.enableCam' : 'broadcast.disableCam')}
                                    active={isVideoMuted}
                                    onPress={toggleVideo}
                                    testID="toggle-video"
                                />
                                <RoundControl
                                    icon="camera-reverse-outline"
                                    label={t('golive.switchCamera')}
                                    onPress={switchCamera}
                                    // the native camera is stopped while the video is off
                                    disabled={isVideoMuted}
                                    testID="switch-camera"
                                />
                            </>
                        ) : null}
                        {recipe && cooking.ready ? (
                            <RoundControl
                                icon="restaurant-outline"
                                label={t(recipeOpen ? 'live.recipe.close' : 'live.recipe.open')}
                                accent={recipeOpen}
                                onPress={() => togglePanel('recipe')}
                                testID="open-recipe"
                            />
                        ) : null}
                        {liveRoomId ? (
                            <RoundControl
                                icon="chatbubble-outline"
                                label={t(chatOpen ? 'golive.chat.close' : hasUnreadChat ? 'golive.chat.unread' : 'golive.chat.open')}
                                accent={chatOpen}
                                badge={hasUnreadChat}
                                onPress={() => togglePanel('chat')}
                                testID="open-chat"
                            />
                        ) : null}
                    </View>
                ) : null}
                <Button
                    label={t(isHost ? 'broadcast.stopLive' : 'broadcast.leaveLive')}
                    variant="danger"
                    onPress={requestLeave}
                    icon={<Ionicons name="stop-circle-outline" size={20} color={colors.onDark} />}
                    style={styles.mainButton}
                    testID="stop-live"
                />
            </View>
        );
    } else if (failed) {
        controls = (
            <Button
                label={t('common.retry')}
                variant="secondary"
                onPress={handleRetry}
                disabled={!isHost && !targetRoomId}
                icon={<Ionicons name="refresh-outline" size={20} color={colors.text} />}
                style={styles.mainButton}
                testID="retry-live"
            />
        );
    } else if (hasStarted) {
        // started but the hook did not report "creating" yet: keep the button inert, no double start
        controls = (
            <Button label={t('broadcast.launchLive')} loading disabled style={styles.mainButton} testID="launch-live" />
        );
    }

    return (
        <View style={styles.root}>
            <RecordingConsentModal visible={consentRequired} onAccept={acceptRecording} onCancel={leaveScreen} />
            {/* This screen is black in both themes. */}
            <StatusBar style="light" />
            <SafeAreaView style={styles.safe}>
                <View style={styles.header}>
                    <Pressable
                        onPress={requestLeave}
                        accessibilityRole="button"
                        accessibilityLabel={t('broadcast.backAria')}
                        style={styles.backButton}
                        testID="back-button"
                    >
                        <Ionicons name="arrow-back" size={24} color={colors.onDark} />
                    </Pressable>
                    <StatusPill state={state} />
                    <View style={styles.headerInfo}>
                        <Text style={styles.headerTitle} numberOfLines={1}>
                            {headerTitle}
                        </Text>
                        {roomLabel ? (
                            <Text style={styles.roomText} numberOfLines={1}>
                                {roomLabel}
                            </Text>
                        ) : null}
                    </View>
                </View>

                {isHost && liveTitle && !split ? (
                    <Text style={styles.liveTitle} numberOfLines={2} testID="live-title">
                        {liveTitle}
                    </Text>
                ) : null}

                <View style={[styles.videoContainer, split && { flex: 0, height: Math.round(windowHeight * (typing ? 0.16 : 0.3)) }]}>
                    {tiles.length > 0 ? <VideoGrid tiles={tiles} /> : <Placeholder state={state} />}

                    {__DEV__ ? (
                        <View style={styles.debugOverlay} pointerEvents="none">
                            <Text style={styles.debugText}>
                                {`remoteStreams=${remoteStreams.length} state=${state}`}
                            </Text>
                        </View>
                    ) : null}
                </View>

                {errorMessage ? (
                    <View style={styles.errorBox} accessibilityRole="alert" testID="error-box">
                        <Ionicons name="warning-outline" size={18} color={colors.danger} />
                        <View style={styles.errorBody}>
                            <Text style={styles.errorText}>{errorMessage}</Text>
                            {errorCode === 'permission' ? (
                                <Pressable
                                    onPress={() => {
                                        void Linking.openSettings();
                                    }}
                                    accessibilityRole="link"
                                    accessibilityLabel={t('golive.openSettings')}
                                    style={styles.settingsLink}
                                    testID="open-settings"
                                >
                                    <Text style={styles.settingsLinkText}>{t('golive.openSettings')}</Text>
                                </Pressable>
                            ) : null}
                        </View>
                    </View>
                ) : null}

                {showRecordingNotice ? (
                    <Text style={styles.recordingNotice} testID="recording-notice">
                        {t(replayKept ? 'broadcast.recordingNotice' : 'broadcast.noReplayNotice')}
                    </Text>
                ) : null}

                {isHost && !hasStarted && state === 'idle' && canStartHost && (!targetRoomId || (fetchedStatus && fetchedStatus !== 'ended')) ? (
                    <LiveTagsCard tags={liveTags} onSave={saveTags} />
                ) : null}

                {/* Typing a message: the chat gets the room of the controls, which come back with the keyboard closed. */}
                {typing ? null : <View style={[styles.controls, split && styles.controlsCompact]}>{controls}</View>}

                {/* Mounted for the whole live, hidden while closed: it keeps the messages and counts the new ones. */}
                {active && liveRoomId ? (
                    <View style={chatOpen ? styles.chatPanel : styles.hidden} testID="chat-drawer">
                        <ChatPanel
                            roomId={liveRoomId}
                            signedIn
                            username={user?.username}
                            onSignIn={() => router.push('/login')}
                            onCountChange={setChatCount}
                        />
                    </View>
                ) : null}

                {recipeOpen && recipe ? (
                    <View style={styles.recipePanel} testID="recipe-panel">
                        <View style={styles.recipePanelHeader}>
                            <Text style={styles.recipePanelTitle} accessibilityRole="header">
                                {t('live.tab.recipe')}
                            </Text>
                            <Pressable
                                onPress={() => setOpenPanel(null)}
                                accessibilityRole="button"
                                accessibilityLabel={t('live.recipe.close')}
                                hitSlop={8}
                                style={styles.recipeClose}
                                testID="recipe-close"
                            >
                                <Ionicons name="chevron-down" size={22} color={colors.onDark} />
                            </Pressable>
                        </View>
                        <ScrollView contentContainerStyle={styles.recipePanelContent}>
                            <KeepAwake />
                            <CookingAssistant recipe={recipe} progress={cooking} />
                        </ScrollView>
                    </View>
                ) : null}
            </SafeAreaView>
        </View>
    );
}

// The whole screen is a video surface: it stays black in both themes, text on it is white.
const useStyles = makeStyles(({ colors, radii }) => ({
    root: {
        flex: 1,
        backgroundColor: colors.video,
    },
    safe: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8,
        gap: 12,
    },
    backButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: withAlpha(colors.onDark, 0.15),
        justifyContent: 'center',
        alignItems: 'center',
    },
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: radii.pill,
        borderWidth: 1,
    },
    pillDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    pillText: {
        fontSize: 12,
        fontWeight: '700',
    },
    headerInfo: {
        flex: 1,
        alignItems: 'flex-end',
    },
    headerTitle: {
        color: colors.onDark,
        fontSize: 13,
        fontWeight: '700',
    },
    roomText: {
        color: withAlpha(colors.onDark, 0.6),
        fontSize: 11,
    },
    liveTitle: {
        color: colors.onDark,
        fontSize: 18,
        fontWeight: '800',
        paddingHorizontal: 16,
        paddingBottom: 4,
    },
    videoContainer: {
        flex: 1,
        borderRadius: radii.lg,
        overflow: 'hidden',
        margin: 12,
        backgroundColor: colors.video,
    },
    placeholder: {
        flex: 1,
        backgroundColor: withAlpha(colors.onDark, 0.08),
        borderRadius: radii.lg,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
        padding: 16,
    },
    placeholderText: {
        color: withAlpha(colors.onDark, 0.7),
        fontSize: 14,
        textAlign: 'center',
    },
    debugOverlay: {
        position: 'absolute',
        left: 8,
        right: 8,
        bottom: 8,
        backgroundColor: withAlpha(colors.video, 0.6),
        borderRadius: radii.sm,
        paddingVertical: 6,
        paddingHorizontal: 8,
    },
    debugText: {
        color: colors.success,
        fontSize: 10,
    },
    errorBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        marginHorizontal: 16,
        marginBottom: 8,
        padding: 12,
        backgroundColor: withAlpha(colors.danger, 0.16),
        borderRadius: radii.md,
    },
    errorBody: {
        flex: 1,
        gap: 4,
    },
    errorText: {
        color: colors.onDark,
        fontSize: 13,
        lineHeight: 18,
    },
    settingsLink: {
        minHeight: 44,
        justifyContent: 'center',
    },
    settingsLinkText: {
        color: colors.orange,
        fontSize: 14,
        fontWeight: '700',
        textDecorationLine: 'underline',
    },
    controls: {
        paddingHorizontal: 16,
        paddingBottom: 24,
        alignItems: 'stretch',
    },
    controlsCompact: {
        paddingBottom: 8,
    },
    recipePanel: {
        flex: 1,
        marginHorizontal: 12,
        marginBottom: 12,
        borderRadius: radii.card,
        overflow: 'hidden',
        backgroundColor: colors.bg,
    },
    recipePanelHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingLeft: 16,
        paddingRight: 8,
        paddingTop: 8,
    },
    recipePanelTitle: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
    },
    recipeClose: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radii.lg,
    },
    recipePanelContent: {
        padding: 16,
        paddingTop: 4,
        paddingBottom: 24,
    },
    chatPanel: {
        flex: 1,
        marginHorizontal: 12,
        marginBottom: 12,
        borderRadius: radii.card,
        backgroundColor: colors.bg,
    },
    hidden: {
        display: 'none',
    },
    controlsColumn: {
        gap: 14,
    },
    roundRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 12,
    },
    roundBadge: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: colors.live,
    },
    roundControl: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: withAlpha(colors.onDark, 0.16),
        alignItems: 'center',
        justifyContent: 'center',
    },
    roundControlActive: {
        backgroundColor: withAlpha(colors.onDark, 0.3),
    },
    roundControlAccent: {
        backgroundColor: withAlpha(colors.orange, 0.22),
        borderWidth: 2,
        borderColor: colors.orange,
    },
    mainButton: {
        alignSelf: 'stretch',
    },
    recordingNotice: {
        color: withAlpha(colors.onDark, 0.75),
        fontSize: 12,
        lineHeight: 17,
        textAlign: 'center',
        paddingHorizontal: 20,
        marginBottom: 8,
    },
}));
