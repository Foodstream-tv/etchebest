"use client";

import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import { useI18n } from "@/i18n/LanguageContext";

export default function HomePopularCreators() {
  const { t } = useI18n();
  return (
    <section
      aria-labelledby="popular-creators-title"
      className="mt-14 pb-10"
    >
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2
            id="popular-creators-title"
            className="font-display text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-50"
          >
            {t("home.popularCreators.title")}
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("home.popularCreators.subtitle")}
          </p>
        </div>

        <Link
          href="/watch"
          className="hidden items-center gap-2 text-sm font-semibold text-orange-600 hover:text-orange-500 sm:inline-flex"
        >
          {t("home.popularCreators.more")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="rounded-[28px] border border-black/8 bg-white/72 p-8 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-white/[0.04] flex flex-col items-center justify-center text-center py-10">
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-300" aria-hidden="true">
          <Users className="h-7 w-7" />
        </div>
        <h3 className="text-sm font-bold text-gray-950 dark:text-white">
          {t("home.popularCreators.emptyTitle")}
        </h3>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 max-w-sm">
          {t("home.popularCreators.emptyDesc")}
        </p>
      </div>
    </section>
  );
}