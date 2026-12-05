"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";

import GoLiveIncentive from "@/components/home/GoLiveIncentive";
import LiveGridCard from "@/components/home/live/LiveGridCard";
import { apiFetch } from "@/lib/api";
import { useI18n } from "@/i18n";

type LiveItem = {
  id: number;
  room_id?: string;
  title: string;
  thumbnail_url?: string;
  current_viewers?: number;
  status: string;
  user?: {
    username?: string;
  };
  tags?: {
    name: string;
  }[];
};

type Props = Readonly<{
  query?: string;
  tags?: readonly string[];
}>;

export default function HomeFeaturedLives({ query, tags = [] }: Props) {
  const { t } = useI18n();
  // Stable dependency so a new array with the same tags doesn't refetch.
  const tagsKey = tags.join("\n");
  const [lives, setLives] = useState<LiveItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const loadLives = async () => {
      try {
        setLoading(true);

        const params = new URLSearchParams();
        params.set("status", "live");

        if (query?.trim()) {
          params.set("q", query.trim());
        }

        for (const tag of tagsKey ? tagsKey.split("\n") : []) {
          params.append("tag", tag);
        }

        const data = await apiFetch<{
          lives: LiveItem[];
          total: number;
          page: number;
          limit: number;
        }>(`/lives?${params.toString()}`);

        if (!mounted) return;

        setLives(Array.isArray(data.lives) ? data.lives : []);
      } catch (error) {
        console.error("Impossible de charger les lives tendance :", error);

        if (mounted) {
          setLives([]);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadLives();

    return () => {
      mounted = false;
    };
  }, [query, tagsKey]);

  const displayedLives = useMemo(() => {
    return lives.slice(0, 4);
  }, [lives]);

  const isFiltered = Boolean(query?.trim()) || tagsKey !== "";

  // No live at all: skip the "trending" section and only invite to create one.
  if (!loading && displayedLives.length === 0 && !isFiltered) {
    return (
      <div className="mt-10">
        <GoLiveIncentive />
      </div>
    );
  }

  return (
    <section
      className="mt-10"
      aria-labelledby="featured-lives-title"
      aria-busy={loading}
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <h2
            id="featured-lives-title"
            className="font-display text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-50"
          >
            {t("home.featured.title")}
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("home.featured.desc")}
          </p>
        </div>

        <Link
          href="/watch"
          className="inline-flex items-center gap-2 rounded-2xl border border-black/15 bg-white shadow-sm px-4 py-2 text-sm font-semibold text-gray-900 transition hover:bg-[#fffaf2] dark:hover:bg-[#f5ede0]/[0.18] dark:border-[#f5ede0]/25 dark:bg-[#f5ede0]/[0.10] dark:text-[#f5ede0] dark:shadow-none"
        >
          {t("home.featured.viewAll")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <div
          role="status"
          aria-label={t("home.featured.loadingAria")}
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4"
        >
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-[28px] border border-black/8 bg-white/70 dark:border-white/10 dark:bg-white/[0.04]"
            >
              <div className="aspect-[16/9] animate-pulse bg-black/5 dark:bg-white/10" />

              <div className="space-y-3 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded bg-black/5 dark:bg-white/10" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-black/5 dark:bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedLives.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {displayedLives.map((live) => (
            <LiveGridCard
              key={live.id}
              item={{
                id: live.room_id || String(live.id),
                badge: "Live",
                title: live.title,
                author: live.user?.username || "Foodstream",
                viewers: live.current_viewers ?? 0,
                isLive: true,
                imageUrl: live.thumbnail_url,
              }}
            />
          ))}
        </div>
      ) : (
        <p role="status" className="text-sm text-gray-500 dark:text-gray-400">
          {t("home.featured.empty")}
        </p>
      )}
    </section>
  );
}