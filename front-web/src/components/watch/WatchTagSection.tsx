"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Eye,
  PlayCircle,
  Radio,
  Ticket,
  Trash2,
  Users,
} from "lucide-react";

import ThumbnailFallback from "@/components/ui/ThumbnailFallback";
import type { LiveDTO } from "@/lib/lives";
import { deleteLive } from "@/services/streaming";
import { useAuth } from "@/lib/useAuth";
import { useI18n } from "@/i18n/LanguageContext";

type Props = {
  tagName: string;
  lives: LiveDTO[];
  mode?: "live" | "replay";
  /** Called after the host deleted one of their own lives, so the parent can drop it from its list. */
  onDeleted?: (live: LiveDTO) => void;
};

export default function WatchTagSection({
  tagName,
  lives,
  mode = "live",
  onDeleted,
}: Props) {
  const { user, token } = useAuth();
  const { t, locale } = useI18n();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // A host can always remove their own live that has not ended (e.g. one stuck on "live" after a crash).
  const handleDelete = async (live: LiveDTO) => {
    if (!token || deletingId !== null) return;
    if (!window.confirm(t("watch.deleteLiveConfirm"))) return;

    setDeletingId(live.id);
    try {
      await deleteLive(live.room_id || live.id, token);
      onDeleted?.(live);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : t("watch.deleteLiveError"));
    } finally {
      setDeletingId(null);
    }
  };

  const formatScheduledDate = (value?: string) => {
    if (!value) return t("watch.upcomingDate");

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return t("watch.upcomingDate");
    }

    return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-US", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  };

  const displayedLives = useMemo(() => {
    return Array.isArray(lives) ? lives : [];
  }, [lives]);

  const scroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;

    // One step is a whole number of cards (the cards snap into place): a fixed distance would stop between two.
    const row = scrollRef.current;
    const card = row.firstElementChild as HTMLElement | null;
    if (!card) return;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const step = card.offsetWidth + gap;
    const cardsPerStep = Math.max(1, Math.floor(row.clientWidth / step));
    row.scrollBy({
      left: (direction === "left" ? -1 : 1) * cardsPerStep * step,
      behavior: "smooth",
    });
  };

  if (displayedLives.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4" aria-labelledby={`tag-${tagName}`}>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2
            id={`tag-${tagName}`}
            className="font-display text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-50"
          >
            {tagName}
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("watch.contentCount", {
              count: displayedLives.length,
              plural: displayedLives.length > 1 ? "s" : "",
            })}
          </p>
        </div>

        {displayedLives.length > 3 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scroll("left")}
              aria-label={t("watch.scrollLeftAria", { tagName })}
              className="grid h-10 w-10 place-items-center rounded-2xl border border-black/15 bg-white shadow-sm/80 text-gray-900 transition hover:bg-white dark:border-[#f5ede0]/25 dark:bg-[#f5ede0]/[0.10] dark:shadow-none dark:text-white dark:hover:bg-white/[0.08]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => scroll("right")}
              aria-label={t("watch.scrollRightAria", { tagName })}
              className="grid h-10 w-10 place-items-center rounded-2xl border border-black/15 bg-white shadow-sm/80 text-gray-900 transition hover:bg-white dark:border-[#f5ede0]/25 dark:bg-[#f5ede0]/[0.10] dark:shadow-none dark:text-white dark:hover:bg-white/[0.08]"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <div
        ref={scrollRef}
        className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-2 scrollbar-hide"
      >
        {displayedLives.map((live) => {
          const rid = encodeURIComponent(live.room_id || String(live.id));
          const isScheduled = live.status === "scheduled";
          const isHost = Boolean(user?.id && live.user?.id && String(user.id) === String(live.user.id));

          return (
            <article
              key={live.id}
              className="group w-[min(430px,85%)] shrink-0 snap-start overflow-hidden rounded-[30px] border border-black/8 bg-white/72 shadow-[0_16px_40px_rgba(0,0,0,0.05)] backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:shadow-[0_22px_50px_rgba(0,0,0,0.08)] dark:border-white/10 dark:bg-[#1f1712]/60 dark:hover:shadow-[0_22px_50px_rgba(0,0,0,0.45)]"
            >
              <div className="relative h-56 overflow-hidden bg-black">
                {live.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={live.thumbnail_url}
                    alt={t("watch.thumbnailAlt", { title: live.title })}
                    className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105"
                  />
                ) : (
                  <ThumbnailFallback />
                )}

                <div
                  className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
                  aria-hidden="true"
                />

                <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                  <span
                    className={[
                      "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold shadow-sm",
                      live.status === "live"
                        ? "bg-red-500 text-white"
                        : live.status === "scheduled"
                        ? "bg-blue-500 text-white"
                        : "bg-gray-900 text-white dark:bg-white dark:text-neutral-900",
                    ].join(" ")}
                  >
                    {live.status === "live" ? (
                      <span
                        className="h-2 w-2 animate-pulse rounded-full bg-white"
                        aria-hidden="true"
                      />
                    ) : live.status === "ended" ? (
                      <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    )}

                    {live.status === "live"
                      ? t("watch.badge.live")
                      : live.status === "scheduled"
                      ? t("watch.badge.scheduled")
                      : t("watch.badge.replay")}
                  </span>
                </div>

                <div className="absolute bottom-4 left-4 right-4">
                  <h3 className="line-clamp-2 text-xl font-bold tracking-tight text-white">
                    {live.title}
                  </h3>

                  <p className="mt-1 text-sm text-white/75">
                    {live.user?.username
                      ? t("common.by", { name: live.user.username })
                      : t("nav.chefRole")}
                  </p>
                </div>
              </div>

              <div className="space-y-4 p-5">
                <div className="flex flex-wrap gap-2" aria-label={t("watch.liveTagsAria")}>
                  {live.tags?.slice(0, 3).map((tag) => (
                    <span
                      key={tag.id}
                      className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-700 dark:bg-orange-500/10 dark:text-orange-300"
                    >
                      {tag.name}
                    </span>
                  ))}
                </div>

                {isScheduled ? (
                  <div className="rounded-2xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 dark:bg-blue-500/10 dark:text-blue-200">
                    <CalendarDays
                      className="mb-1 h-4 w-4"
                      aria-hidden="true"
                    />
                    {t("watch.scheduledFor", { date: formatScheduledDate(live.scheduled_at) })}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-black/[0.03] px-3 py-2 text-sm text-gray-600 dark:bg-white/[0.04] dark:text-gray-300">
                    <Eye className="mb-1 h-4 w-4" aria-hidden="true" />
                    {t("watch.viewersCount", {
                      count: live.current_viewers ?? 0,
                      plural: (live.current_viewers ?? 0) > 1 ? "s" : "",
                    })}
                  </div>

                  <div className="rounded-2xl bg-black/[0.03] px-3 py-2 text-sm text-gray-600 dark:bg-white/[0.04] dark:text-gray-300">
                    <Users className="mb-1 h-4 w-4" aria-hidden="true" />
                    {t("watch.creator")}
                  </div>
                </div>

                {mode === "replay" || live.status === "ended" ? (
                  <Link
                    href={`/replays/${rid}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gray-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-black dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                  >
                    {t("watch.replay")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : live.status === "live" ? (
                  isHost ? (
                    <div className="grid grid-cols-2 gap-3">
                      <Link
                        href={`/watch/${rid}`}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-black/8 bg-white px-4 py-3 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                      >
                        {t("watch.sheet")}
                      </Link>
                      <Link
                        href={`/broadcast/${rid}?mode=host`}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-orange-500 px-4 py-3 text-sm font-bold text-[#1a0f05] shadow-md transition hover:bg-orange-400"
                      >
                        <Radio className="h-4 w-4" />
                        {t("watch.myStudio")}
                      </Link>
                    </div>
                  ) : (
                    <Link
                      href={`/broadcast/${rid}?mode=join`}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 px-4 py-3 text-sm font-bold text-[#1a0f05] shadow-sm transition hover:bg-orange-400"
                    >
                      <Radio className="h-4 w-4" />
                      {t("watch.joinLive")}
                    </Link>
                  )
                ) : isScheduled ? (
                  isHost ? (
                    <div className="grid grid-cols-2 gap-3">
                      <Link
                        href={`/watch/${rid}`}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-black/8 bg-white px-4 py-3 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                      >
                        {t("watch.details")}
                      </Link>
                      <Link
                        href={`/broadcast/${rid}?mode=host`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-orange-500 px-4 py-3 text-sm font-bold text-[#1a0f05] shadow-md transition hover:bg-orange-400"
                      >
                        <Radio className="h-4 w-4" />
                        {t("watch.startLive")}
                      </Link>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <Link
                        href={`/watch/${rid}`}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl border border-black/8 bg-white px-4 py-3 text-sm font-semibold text-gray-800 transition hover:bg-gray-50 dark:border-white/10 dark:bg-white/5 dark:text-white"
                      >
                        {t("watch.details")}
                      </Link>
                      <Link
                        href={`/watch/${rid}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-md transition hover:bg-blue-500"
                      >
                        <Ticket className="h-4 w-4" />
                        {t("watch.room.reserve")}
                      </Link>
                    </div>
                  )
                ) : (
                  <div className="inline-flex w-full items-center justify-center rounded-2xl border border-black/8 bg-black/[0.04] px-4 py-3 text-sm font-semibold text-gray-500 dark:border-white/10 dark:bg-white/5 dark:text-white/35">
                    {t("watch.offline")}
                  </div>
                )}

                {isHost && mode !== "replay" && live.status !== "ended" ? (
                  <button
                    type="button"
                    onClick={() => void handleDelete(live)}
                    disabled={deletingId === live.id}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-semibold max-md:min-h-11 text-red-600 transition hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    {t("watch.deleteLive")}
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}