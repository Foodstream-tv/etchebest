"use client";

import Hls, { type ErrorData } from "hls.js";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useCallback, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Eye,
  Heart,
  MessageCircle,
  Radio,
  RefreshCcw,
  Share2,
  Users,
  ChefHat,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
} from "lucide-react";
import {
  getHLSUrl,
  getChatMessages,
  postChatMessage,
  getRooms,
  getRoom,
  reserveRoom,
  isRecordingConsentRequired,
  cancelReserveRoom,
  ChatMessage,
  RoomInfo,
} from "@/services/streaming";
import { getGoogleCalendarUrl, downloadIcsFile } from "@/lib/calendar";
import { useAuth } from "@/lib/useAuth";
import HomeFooter from "@/components/home/HomeFooter";
import { ORANGE_GRADIENT_CSS } from "@/lib/ui/colors";
import CookingAssistant from "@/components/watch/CookingAssistant";
import RecordingConsentDialog from "@/components/watch/RecordingConsentDialog";
import LiveKitchenPanel from "@/components/watch/LiveKitchenPanel";
import { getLiveByRoomId, type LiveDTO } from "@/lib/lives";
import { useI18n } from "@/i18n/LanguageContext";
import { usePolling } from "@/lib/usePolling";
import { mergeChatMessages } from "@/lib/chatMessages";
import { rateLimitedMessage } from "@/lib/rateLimit";

type PlayerMode = "native" | "hlsjs" | "unsupported";

// A running live is joined (cook with the chef), not watched: the live player stays in the code behind
// this switch, off by default. NEXT_PUBLIC_LIVE_VIEWER=true (at build time) brings it back.
const LIVE_VIEWER_ENABLED = process.env.NEXT_PUBLIC_LIVE_VIEWER === "true";

const MAX_MSG = 500;

const noop = () => {};
const subscribeNothing = () => () => {};

// How this browser plays HLS: hls.js (MSE), natively (Safari) or not at all. Fixed for the page's life.
function detectPlayerMode(): PlayerMode {
  const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
  if (!isSafari && Hls.isSupported()) return "hlsjs";
  if (document.createElement("video").canPlayType("application/vnd.apple.mpegurl")) return "native";
  return "unsupported";
}


function formatScheduledDate(value?: string | null, locale = "fr", fallback = "Date à venir") {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default function WatchRoomPage() {
  const { t, locale } = useI18n();
  const routeParams = useParams<{ roomId: string }>();
  const roomId = routeParams?.roomId;
  const { user, token } = useAuth();
  const [sidebarTab, setSidebarTab] = useState<"chat" | "cook">("chat");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const retryAttemptsRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [roomLoading, setRoomLoading] = useState(true);
  const [liveInfo, setLiveInfo] = useState<LiveDTO | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const playerMode = useSyncExternalStore(subscribeNothing, detectPlayerMode, () => "hlsjs" as PlayerMode);

  const stickToBottomRef = useRef(true);

  const [isLiked, setIsLiked] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  // Why the last message was not sent, under the chat input.
  const [sendError, setSendError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const isHost = useMemo(() => {
    if (!user?.id || !liveInfo?.user?.id) return false;
    return String(user.id) === String(liveInfo.user.id);
  }, [user?.id, liveInfo?.user?.id]);

  const isScheduled = liveInfo?.status === "scheduled";
  const isLive = liveInfo?.status === "live";
  const showLivePlayer = LIVE_VIEWER_ENABLED && isLive && !isHost;

  const hlsUrl = useMemo(() => {
    return roomId ? getHLSUrl(roomId) : "";
  }, [roomId]);

  const liveTitle = room?.name || liveInfo?.title || "Archive FoodStream";
  const viewers = room?.viewers ?? null;
  // Co-streamers: those connected while the live runs, the reservations before it starts.
  const participants =
    room == null
      ? null
      : liveInfo?.status === "live" && room.connectedCount !== undefined
        ? room.connectedCount
        : room.participants.length;
  const maxParticipants = room?.maxParticipants ?? null;

  const [parsedRecipe, liveDescription] = useMemo(() => {
    const archiveText = "Cette archive est accessible en replay pour revisualiser la recette et les échanges.";
    const rawDesc = liveInfo?.description || (liveInfo?.status === "ended" ? archiveText : "");
    const marker = "---FOODSTREAM_RECIPE---";
    if (rawDesc.includes(marker)) {
      const parts = rawDesc.split(marker);
      const descriptionText = parts[0].trim();
      try {
        const recipeData = JSON.parse(parts[1].trim());
        return [recipeData, descriptionText];
      } catch (e) {
        console.error("Failed to parse recipe JSON:", e);
        return [null, descriptionText];
      }
    }
    return [null, rawDesc];
  }, [liveInfo?.description, liveInfo?.status]);

  const fetchRoom = useCallback(async () => {
    if (!roomId || !token) return;

    try {
      try {
        const singleRoom = await getRoom(roomId, token);
        if (singleRoom) setRoom(singleRoom);
      } catch {
        const rooms = await getRooms(token);
        const currentRoom = rooms?.find((item) => item.id === roomId) ?? null;
        setRoom(currentRoom);
      }

      try {
        const liveData = await getLiveByRoomId(roomId, token);
        setLiveInfo(liveData);
      } catch (err) {
        console.warn("Failed to fetch live info details:", err);
      }
    } catch (err) {
      console.error("Fetch room error:", err);
      setRoom(null);
    } finally {
      setRoomLoading(false);
    }
  }, [roomId, token]);

  // Names of the co-streamers cooking along (never the raw ids of the room).
  const connectedCoStreamers = useMemo(
    () =>
      (room?.participantsInfo ?? [])
        .filter((p) => p.connected && p.role !== "host" && p.username && p.username !== user?.username)
        .map((p) => ({ username: p.username })),
    [room?.participantsInfo, user?.username]
  );

  // Reservations, host excluded.
  const hostId = room?.host || liveInfo?.user?.id;
  const registeredCount = room?.participants
    ? room.participants.filter((p) => String(p) !== String(hostId)).length
    : 0;

  const isReserved = Boolean(
    user?.id &&
      room?.participants &&
      String(user.id) !== String(hostId) &&
      room.participants.some((p) => String(p) === String(user.id))
  );

  const maxPlaces = room?.maxParticipants || 5;
  const isFull = registeredCount >= maxPlaces;
  // Co-streamers appear in the recording: ask for their agreement before they take a place.
  const isRecorded = room?.recordReplay !== false;
  const [consentOpen, setConsentOpen] = useState(false);

  const [reserving, setReserving] = useState(false);
  const [reservationMsg, setReservationMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  const onReserve = async (consentToRecording = false) => {
    if (!roomId) return;
    if (!token) {
      setReservationMsg({ text: t("watch.room.loginToReserve"), isError: true });
      return;
    }
    if (isRecorded && !consentToRecording) {
      setConsentOpen(true);
      return;
    }
    setReserving(true);
    setReservationMsg(null);
    try {
      await reserveRoom(roomId, token, { consentToRecording });
      setConsentOpen(false);
      setReservationMsg({ text: t("watch.room.reservationSuccess") });
      await fetchRoom();
    } catch (err) {
      if (isRecordingConsentRequired(err)) {
        setConsentOpen(true); // the backend knows better than our cached room: ask
      } else {
        setConsentOpen(false);
        setReservationMsg({ text: (err instanceof Error && err.message) || "Erreur de réservation", isError: true });
      }
    } finally {
      setReserving(false);
    }
  };

  const onCancelReserve = async () => {
    if (!roomId || !token) return;
    setReserving(true);
    setReservationMsg(null);
    try {
      await cancelReserveRoom(roomId, token);
      setReservationMsg({ text: t("watch.room.cancelSuccess") });
      await fetchRoom();
    } catch (err) {
      setReservationMsg({ text: (err instanceof Error && err.message) || "Erreur d'annulation", isError: true });
    } finally {
      setReserving(false);
    }
  };

  const calendarOptions = useMemo(() => {
    const liveUrl = typeof window !== "undefined" ? window.location.href : `https://foodstream.live/watch/${roomId}`;
    return {
      title: liveTitle,
      description: liveDescription,
      scheduledAt: liveInfo?.scheduled_at || new Date().toISOString(),
      durationMinutes: 60,
      liveUrl,
    };
  }, [liveTitle, liveDescription, liveInfo?.scheduled_at, roomId]);

  const onGoogleCalendar = () => {
    const url = getGoogleCalendarUrl(calendarOptions);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const onDownloadIcs = () => {
    downloadIcsFile(calendarOptions);
  };

  const handleManifestParsed = useCallback(() => {
    const hls = hlsRef.current;
    const video = videoRef.current;
    if (!hls || !video) return;

    const playVideo = () => {
      setError(null);
      video.play().catch(noop);
    };

    setTimeout(playVideo, 1200);

    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  // The room right away, then every 10 s; starts over on another room.
  usePolling(fetchRoom, 10_000, Boolean(roomId && token), { immediate: true, key: roomId });

  // A new source (another room, a retry, a scheduled live that starts) starts without the old error.
  // Reset while rendering, not in the player effect.
  const playerSource = `${hlsUrl}|${reloadKey}|${isScheduled}`;
  const [errorSource, setErrorSource] = useState(playerSource);
  const [playing, setPlaying] = useState(false);
  if (playerSource !== errorSource) {
    setErrorSource(playerSource);
    setError(null);
    setPlaying(false);
  }
  const playerError =
    showLivePlayer && playerMode === "unsupported" ? "Navigateur non supporté." : error;

  useEffect(() => {
    const video = videoRef.current;
    if (!showLivePlayer || !roomId || !hlsUrl || !video) return;

    // Nothing to play before the live starts: the effect runs again when it does.
    if (isScheduled) return;

    retryAttemptsRef.current = 0;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {}
      hlsRef.current = null;
    }

    video.pause();
    video.removeAttribute("src");
    video.load();

    if (playerMode === "hlsjs") {
      const maxRetries = 10;

      const handleHlsError = (_event: unknown, data: ErrorData) => {
        if (!data?.fatal) return;

        const hls = hlsRef.current;
        if (!hls) return;

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (retryAttemptsRef.current < maxRetries) {
            retryAttemptsRef.current += 1;
            const delay = Math.min(500 * retryAttemptsRef.current, 5000);

            setError(
              `En attente du stream... (${retryAttemptsRef.current}/${maxRetries})`
            );

            try {
              hls.destroy();
            } catch {}

            hlsRef.current = null;
            retryTimerRef.current = setTimeout(loadHLS, delay);
            return;
          }

          setError("Stream indisponible.");

          try {
            hls.destroy();
          } catch {}

          hlsRef.current = null;
          return;
        }

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          setError("Erreur média.");
          return;
        }

        setError("Erreur lecture stream.");

        try {
          hls.destroy();
        } catch {}

        hlsRef.current = null;
      };

      const loadHLS = () => {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          // A live is watched forward: keep one minute behind the playhead, not fifteen.
          backBufferLength: 60,
          maxBufferLength: 30,
          maxMaxBufferLength: 90,
        });

        hlsRef.current = hls;
        hls.loadSource(hlsUrl);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, handleManifestParsed);
        hls.on(Hls.Events.ERROR, handleHlsError);
      };

      loadHLS();

      return () => {
        if (retryTimerRef.current) {
          clearTimeout(retryTimerRef.current);
          retryTimerRef.current = null;
        }

        try {
          hlsRef.current?.destroy();
        } catch {}

        hlsRef.current = null;
      };
    }

    if (playerMode === "native") {
      video.src = hlsUrl;

      const onLoaded = () => {
        video.play().catch(noop);
      };

      const onVideoError = () => {
        setError("Impossible de charger le stream.");
      };

      video.addEventListener("loadedmetadata", onLoaded);
      video.addEventListener("error", onVideoError);

      return () => {
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onVideoError);
      };
    }

    // Unsupported browser: playerError says so.
  }, [showLivePlayer, roomId, hlsUrl, reloadKey, isScheduled, playerMode, handleManifestParsed]);

  const fetchChat = useCallback(async () => {
    if (!roomId || !token) return;

    try {
      const msgs = await getChatMessages(roomId, token);
      setChatMessages((previous) => mergeChatMessages(previous, msgs ?? []));
    } catch (err) {
      console.error("Fetch chat error:", err);
    }
  }, [roomId, token]);

  // The chat right away, then every 5 s; starts over on another room.
  usePolling(fetchChat, 5000, Boolean(roomId && token), { immediate: true, key: roomId });

  // Follow new messages only while the reader is at the bottom (do not yank them away from older ones).
  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [chatMessages]);

  const onRetry = () => {
    setReloadKey((key) => key + 1);
    fetchRoom();
    fetchChat();
  };

  const onLike = () => {
    setIsLiked((prev) => !prev);
  };

  const onSendMessage = async () => {
    const trimmed = message.trim();

    if (!trimmed || !token || !roomId || sending) return;

    setMessage("");
    setSending(true);
    setSendError(null);
    stickToBottomRef.current = true;

    try {
      await postChatMessage(roomId, trimmed, token);
      await fetchChat();
    } catch (err) {
      setSendError(rateLimitedMessage(err, t) ?? t("watch.room.chatSendError"));
      setMessage(trimmed);
    } finally {
      setSending(false);
    }
  };

  const onShare = async () => {
    const shareUrl =
      globalThis.window === undefined ? hlsUrl || "" : globalThis.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: liveTitle,
          text: "Voir cette rediffusion",
          url: shareUrl,
        });

        return;
      }

      await navigator.clipboard.writeText(shareUrl);
    } catch {}
  };

  let statusLabel = t("watch.room.archiveLabel");
  if (isScheduled) {
    statusLabel = t("watch.room.scheduledFor", {
      date: formatScheduledDate(liveInfo?.scheduled_at, locale, t("watch.upcomingDate")),
    });
  } else if (isLive) {
    statusLabel = t("watch.room.liveLabel");
  }

  const kitchenPanel = (variant: "overlay" | "bar") => (
    <LiveKitchenPanel
      roomId={roomId || ""}
      isHost={isHost}
      chef={liveInfo?.user?.username}
      cooks={room ? registeredCount : null}
      maxCooks={room ? maxPlaces : null}
      full={isFull && !isReserved}
      variant={variant}
    />
  );

  const liveFrame = showLivePlayer ? (
    <>
      <video
        key={`${roomId ?? "no-room"}-${reloadKey}`}
        ref={videoRef}
        controls
        muted
        autoPlay
        playsInline
        onPlaying={() => setPlaying(true)}
        className="h-full w-full bg-black object-contain"
      >
        <track kind="captions" />
      </video>
      {playing ? null : (
        <div role="status" aria-live="polite" className="pointer-events-none absolute inset-0 grid place-items-center bg-black/40">
          <div className="rounded-2xl bg-black/50 px-4 py-3 text-sm font-semibold text-white backdrop-blur">
            {t("watch.room.liveStarting")}
          </div>
        </div>
      )}
    </>
  ) : (
    kitchenPanel("overlay")
  );

  return (
    <main id="main-content" className="min-h-screen">
      {consentOpen ? (
        <RecordingConsentDialog
          busy={reserving}
          onAccept={() => onReserve(true)}
          onCancel={() => setConsentOpen(false)}
        />
      ) : null}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/watch"
              className="inline-flex items-center gap-2 rounded-2xl border border-black/8 bg-white/72 px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.05)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg active:translate-y-0 active:scale-[0.98] dark:border-white/10 dark:bg-[#1f1712]/60 dark:text-white"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t("common.back")}
            </Link>

            {liveInfo?.status === "live" ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-bold text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                <span>{t("common.live")}</span>
              </div>
            ) : isScheduled ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-bold text-blue-700 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-300">
                <CalendarDays className="h-4 w-4 text-blue-500" />
                <span>{t("watch.room.statusScheduled")}</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-sm font-bold text-orange-700 dark:border-orange-500/20 dark:bg-orange-500/10 dark:text-orange-300">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
                <span>{t("watch.room.statusReplay")}</span>
              </div>
            )}

            {viewers !== null && (
              <div className="text-sm text-gray-500 dark:text-gray-400">
                {t("watch.viewersCount", { count: viewers, plural: viewers > 1 ? "s" : "" })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-black/8 bg-white/72 px-3 py-2 text-xs text-gray-500 shadow-[0_16px_40px_rgba(0,0,0,0.05)] backdrop-blur-md dark:border-white/10 dark:bg-[#1f1712]/60 dark:text-gray-400">
              Room: {roomId ? `${roomId.slice(0, 8)}…` : "—"}
            </div>

            <button
              onClick={onRetry}
              className="inline-flex items-center gap-2 rounded-2xl border border-black/8 bg-white/72 px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-[0_16px_40px_rgba(0,0,0,0.05)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg active:translate-y-0 active:scale-[0.98] dark:border-white/10 dark:bg-[#1f1712]/60 dark:text-white"
              type="button"
            >
              <RefreshCcw className="h-4 w-4" aria-hidden="true" />
              {t("watch.room.retry")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="space-y-6">
            <div className="overflow-hidden rounded-[28px] border border-black/8 bg-white/72 shadow-[0_16px_40px_rgba(0,0,0,0.05)] backdrop-blur-md dark:border-white/10 dark:bg-[#1f1712]/60 dark:shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
              {/* On a phone a 16:9 frame is ~200 px high: the panels shown over it need more. */}
              <div className={`relative bg-black ${showLivePlayer ? "aspect-video" : "min-h-[26rem] sm:aspect-video sm:min-h-0"}`}>
                {isScheduled ? (
                  isHost ? (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-orange-950 via-neutral-900 to-black text-white">
                      <div className="mb-3 grid h-16 w-16 place-items-center rounded-2xl bg-orange-500 text-[#1a0f05] ">
                        <Radio className="h-8 w-8 animate-pulse" />
                      </div>
                      <h2 className="text-xl font-bold">{t("watch.room.hostScheduledTitle")}</h2>
                      <p className="mt-2 max-w-md text-sm text-gray-300">
                        {t("watch.room.hostScheduledDesc", {
                          date: formatScheduledDate(liveInfo?.scheduled_at, locale, t("watch.upcomingDate")),
                        })}
                      </p>
                      <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-orange-300 backdrop-blur-md">
                        <Users className="h-3.5 w-3.5" />
                        <span>{t("watch.room.spotsLeft", { count: registeredCount, max: maxPlaces })}</span>
                      </div>
                      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                        <Link
                          href={`/broadcast/${encodeURIComponent(roomId || "")}?mode=host`}
                          className="inline-flex items-center gap-2 rounded-2xl bg-orange-500 px-6 py-3.5 text-sm font-bold text-[#1a0f05] shadow-sm transition hover:bg-orange-400 hover:scale-105 active:scale-95"
                        >
                          <Radio className="h-4 w-4" />
                          {t("watch.room.hostScheduledBtn")}
                        </Link>
                        <button
                          type="button"
                          onClick={onGoogleCalendar}
                          className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
                        >
                          <CalendarPlus className="h-4 w-4" />
                          {t("watch.room.googleCalendar")}
                        </button>
                        <button
                          type="button"
                          onClick={onDownloadIcs}
                          className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
                        >
                          <CalendarDays className="h-4 w-4" />
                          {t("watch.room.downloadIcs")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-blue-950 via-neutral-900 to-black text-white">
                      <div className="mb-3 grid h-16 w-16 place-items-center rounded-2xl bg-blue-500/20 border border-blue-400/30 text-blue-400 shadow-lg">
                        <CalendarClock className="h-8 w-8" />
                      </div>
                      <h2 className="text-xl font-bold">{t("watch.room.viewerScheduledTitle")}</h2>
                      <p className="mt-2 max-w-md text-sm text-gray-300">
                        {t("watch.room.viewerScheduledDesc", {
                          date: formatScheduledDate(liveInfo?.scheduled_at, locale, t("watch.upcomingDate")),
                          creator: liveInfo?.user?.username ? ` ${t("common.by", { name: liveInfo.user.username })}` : "",
                        })}
                      </p>

                      {/* Jauge des places réservées */}
                      <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/15 px-4 py-1.5 text-xs font-semibold text-blue-200">
                        <Users className="h-3.5 w-3.5" />
                        <span>{isFull ? t("watch.room.full") : t("watch.room.spotsLeft", { count: registeredCount, max: maxPlaces })}</span>
                      </div>

                      {reservationMsg ? (
                        <p className={`mt-3 text-xs font-medium ${reservationMsg.isError ? "text-red-400" : "text-green-400"}`}>
                          {reservationMsg.text}
                        </p>
                      ) : null}

                      {/* Boutons d'action pour le spectateur */}
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                        {isReserved ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 rounded-2xl bg-green-500/20 border border-green-400/40 px-4 py-3 text-sm font-bold text-green-300">
                              <Check className="h-4 w-4" />
                              {t("watch.room.reserved")}
                            </span>
                            <button
                              type="button"
                              onClick={onGoogleCalendar}
                              className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-blue-500 active:scale-95"
                            >
                              <CalendarPlus className="h-4 w-4" />
                              {t("watch.room.googleCalendar")}
                            </button>
                            <button
                              type="button"
                              onClick={onDownloadIcs}
                              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95"
                            >
                              <CalendarDays className="h-4 w-4" />
                              {t("watch.room.downloadIcs")}
                            </button>
                            <button
                              type="button"
                              disabled={reserving}
                              onClick={onCancelReserve}
                              className="inline-flex items-center gap-1.5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                            >
                              {reserving ? t("watch.room.cancelling") : t("watch.room.cancelReservation")}
                            </button>
                          </>
                        ) : isFull ? (
                          <div className="rounded-2xl border border-white/15 bg-white/5 px-6 py-3 text-sm font-semibold text-gray-400">
                            {t("watch.room.full")}
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={reserving}
                              onClick={() => onReserve()}
                              className="inline-flex items-center gap-2 rounded-2xl bg-[#ff7a1a] px-6 py-3.5 text-sm font-bold text-[#1a0f05] shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-50"
                            >
                              <Users className="h-4 w-4" />
                              {reserving ? t("watch.room.reserving") : t("watch.room.reserve")}
                            </button>
                            <button
                              type="button"
                              onClick={onGoogleCalendar}
                              className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
                            >
                              <CalendarPlus className="h-4 w-4" />
                              {t("watch.room.googleCalendar")}
                            </button>
                          </>
                        )}
                      </div>

                      <p className="mt-4 text-xs text-gray-400 max-w-sm">
                        {t("watch.room.viewerScheduledNote")}
                      </p>
                    </div>
                  )
                ) : isLive ? (
                  liveFrame
                ) : (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-neutral-900 text-white">
                    <p className="text-base font-semibold text-gray-300">{t("watch.room.offlineOrEnded")}</p>
                  </div>
                )}
              </div>

              {showLivePlayer ? kitchenPanel("bar") : null}

              <div className="space-y-5 p-5 sm:p-6">
                {isHost && isScheduled && (
                  <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <h3 className="font-bold text-orange-600 dark:text-orange-400 text-sm flex items-center gap-2">
                        <Radio className="h-4 w-4" />
                        {t("watch.room.creatorAccessTitle")}
                      </h3>
                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                        {t("watch.room.creatorAccessDesc")}
                      </p>
                    </div>
                    <Link
                      href={`/broadcast/${encodeURIComponent(roomId || "")}?mode=host`}
                      className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-bold max-md:min-h-11 text-[#1a0f05] shrink-0 hover:bg-orange-400 transition shadow-md"
                    >
                      <Radio className="h-4 w-4" />
                      {t("watch.room.startLiveBtn")}
                    </Link>
                  </div>
                )}

                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h1 className="font-display text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-50 sm:text-3xl">
                      {roomLoading ? t("common.loading") : liveTitle}
                    </h1>

                    <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                      {statusLabel}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={onLike}
                      aria-pressed={isLiked}
                      aria-label={isLiked ? t("watch.room.unlikeAria") : t("watch.room.likeAria")}
                      className="inline-flex items-center gap-2 rounded-2xl border border-black/15 bg-white shadow-sm px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-sm backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-md active:translate-y-0 active:scale-[0.98] dark:border-[#f5ede0]/25 dark:bg-[#f5ede0]/[0.10] dark:shadow-none dark:text-white"
                      type="button"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          isLiked ? "fill-red-500 text-red-500" : ""
                        }`}
                      />
                      {isLiked ? t("watch.room.liked") : t("watch.room.like")}
                    </button>

                    <button
                      onClick={onShare}
                      aria-label={t("watch.room.shareAria")}
                      className="inline-flex items-center gap-2 rounded-2xl border border-black/15 bg-white shadow-sm px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-sm backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-md active:translate-y-0 active:scale-[0.98] dark:border-[#f5ede0]/25 dark:bg-[#f5ede0]/[0.10] dark:shadow-none dark:text-white"
                      type="button"
                    >
                      <Share2 className="h-4 w-4" />
                      {t("watch.room.share")}
                    </button>
                  </div>
                </div>

                {liveDescription ? (
                  <p className="text-sm leading-7 text-gray-600 dark:text-gray-300">{liveDescription}</p>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  {isLive || isScheduled ? null : (
                    <InfoPill icon={<Eye className="h-4 w-4" />}>{t("watch.room.streamerArchive")}</InfoPill>
                  )}

                  {showLivePlayer ? (
                    <>
                      <InfoPill icon={<Radio className="h-4 w-4" />}>
                        {t("watch.room.playbackMode", { mode: playerMode })}
                      </InfoPill>
                      <InfoPill icon={<Radio className="h-4 w-4" />}>
                        {t("watch.room.quality", { quality: t("watch.room.auto") })}
                      </InfoPill>
                    </>
                  ) : null}

                  {participants !== null && maxParticipants !== null && (
                    <InfoPill icon={<Users className="h-4 w-4" />}>
                      {t("watch.room.streamersCount", { count: participants, max: maxParticipants })}
                    </InfoPill>
                  )}
                </div>

                {playerError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300"
                  >
                    {playerError}
                  </div>
                )}
              </div>
            </div>
          </section>

          <aside className="min-w-0">
            <div className="flex h-full max-h-[760px] flex-col overflow-hidden rounded-[28px] border border-black/8 bg-white/72 shadow-[0_16px_40px_rgba(0,0,0,0.05)] backdrop-blur-md dark:border-white/10 dark:bg-[#1f1712]/60 dark:shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
              {/* Tab Selector Header */}
              <div className="flex border-b border-black/8 dark:border-white/10 bg-white/20 dark:bg-black/30">
                <button
                  type="button"
                  onClick={() => setSidebarTab("chat")}
                  className={`flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2 border-b-2 transition ${
                    sidebarTab === "chat"
                      ? "border-orange-500 text-orange-600 dark:text-orange-400"
                      : "border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                  }`}
                >
                  <MessageCircle className="h-4 w-4" />
                  {t("watch.room.tabChat")}
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab("cook")}
                  className={`flex-1 py-3 text-sm font-semibold flex items-center justify-center gap-2 border-b-2 transition ${
                    sidebarTab === "cook"
                      ? "border-orange-500 text-orange-600 dark:text-orange-400"
                      : "border-transparent text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                  }`}
                >
                  <ChefHat className="h-4 w-4" />
                  {t("watch.room.tabCook")}
                </button>
              </div>

              {sidebarTab === "chat" ? (
                <>
                  <div className="flex items-center justify-between border-b border-black/8 px-4 py-2 dark:border-white/10 bg-black/[0.01] dark:bg-black/[0.1] text-xs text-gray-500 dark:text-gray-400">
                    <span>{t("watch.room.chatHeading")}</span>
                    <span>{t("watch.room.chatCount", { count: chatMessages.length, plural: chatMessages.length > 1 ? "s" : "" })}</span>
                  </div>

                  <div
                    ref={chatScrollRef}
                    onScroll={(event) => {
                      const el = event.currentTarget;
                      stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                    }}
                    aria-live="polite"
                    aria-label={t("watch.room.chatHeading")}
                    className="flex h-[360px] flex-1 flex-col gap-3 overflow-y-auto bg-black/[0.02] px-4 py-4 dark:bg-white/[0.03]"
                  >
                    {chatMessages.length === 0 && (
                      <div className="grid flex-1 place-items-center text-center">
                        <div>
                          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-black/[0.04] dark:bg-white/[0.06]">
                            <MessageCircle className="h-5 w-5 text-gray-400" />
                          </div>

                          <p className="text-sm text-gray-500 dark:text-gray-400">
                            {t("watch.room.chatNoMessages")}
                          </p>
                        </div>
                      </div>
                    )}

                    {chatMessages.map((msg) => (
                      <div key={msg.id} className="text-sm leading-6">
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                          {msg.username}
                        </span>

                        <span className="text-gray-400"> : </span>

                        <span className="text-gray-600 dark:text-gray-300">
                          {msg.message}
                        </span>
                      </div>
                    ))}
                  </div>

                  {token ? (
                    <div className="border-t border-black/8 bg-white/70 p-4 dark:border-white/10 dark:bg-white/[0.02]">
                      <div className="space-y-3">
                        <input
                          value={message}
                          aria-label={t("watch.room.chatInputAria")}
                          onChange={(e) =>
                            setMessage(e.target.value.slice(0, MAX_MSG))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") onSendMessage();
                          }}
                          placeholder={t("watch.room.chatPlaceholderShort")}
                          className="w-full rounded-2xl border border-black/8 bg-white px-4 py-3 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-500/10 dark:border-white/10 dark:bg-[#1f1712] dark:text-white dark:placeholder:text-gray-500"
                          disabled={sending}
                          maxLength={MAX_MSG}
                        />

                        {sendError ? (
                          <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-300">
                            {sendError}
                          </p>
                        ) : null}

                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs text-gray-400">
                            {message.length}/{MAX_MSG}
                          </span>

                          <button
                            onClick={onSendMessage}
                            style={{ background: ORANGE_GRADIENT_CSS }}
                            className="inline-flex items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-semibold text-[#1a0f05] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 hover:shadow-sm active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                            type="button"
                            disabled={sending}
                          >
                            {sending ? t("watch.room.chatSending") : t("watch.room.chatSend")}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border-t border-black/8 px-4 py-4 text-center dark:border-white/10">
                      <Link
                        href="/signin"
                        className="text-sm font-semibold text-orange-600 underline underline-offset-4 transition-colors duration-200 hover:text-orange-700 dark:text-orange-300 dark:hover:text-orange-200"
                      >
                        {t("watch.room.chatSignIn")}
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 overflow-hidden">
                  <CookingAssistant
                    dishName={liveInfo?.dish_name}
                    roomTitle={liveTitle}
                    roomParticipants={connectedCoStreamers}
                    recipeData={parsedRecipe}
                  />
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      <HomeFooter />
    </main>
  );
}

function InfoPill({
  children,
  icon,
}: Readonly<{
  children: React.ReactNode;
  icon: React.ReactNode;
}>) {
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-black/8 bg-black/[0.03] px-3 py-1.5 text-xs font-semibold text-gray-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-200">
      {icon}
      {children}
    </div>
  );
}