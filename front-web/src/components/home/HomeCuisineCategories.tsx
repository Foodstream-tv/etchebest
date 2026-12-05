"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/LanguageContext";

export default function HomeCuisineCategories() {
  const { t } = useI18n();

  const categories = [
    {
      label: t("home.categories.asian"),
      description: t("home.categories.asianDesc"),
      emoji: "🍜",
      href: "/watch?tag=Asiatique",
    },
    {
      label: t("home.categories.pastry"),
      description: t("home.categories.pastryDesc"),
      emoji: "🧁",
      href: "/watch?tag=Pâtisserie",
    },
    {
      label: t("home.categories.bbq"),
      description: t("home.categories.bbqDesc"),
      emoji: "🔥",
      href: "/watch?tag=BBQ",
    },
    {
      label: t("home.categories.healthy"),
      description: t("home.categories.healthyDesc"),
      emoji: "🥗",
      href: "/watch?tag=Healthy",
    },
  ];

  return (
    <section
      className="mt-14"
      aria-labelledby="cuisine-categories-title"
    >
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2
            id="cuisine-categories-title"
            className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-gray-50"
          >
            {t("home.categories.title")}
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {t("home.categories.subtitle")}
          </p>
        </div>

        <Link
          href="/watch"
          className="hidden items-center gap-2 text-sm font-semibold text-orange-600 hover:text-orange-500 sm:inline-flex"
        >
          {t("home.categories.exploreAll")}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((category) => (
          <Link
            key={category.label}
            href={category.href}
            aria-label={`Explorer les lives ${category.label}`}
            className="group overflow-hidden rounded-[28px] border border-black/8 bg-white/70 p-5 shadow-sm backdrop-blur-md transition hover:-translate-y-1 hover:bg-white hover:shadow-xl dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.07]"
          >
            <article>
              <div
                className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-orange-50 text-3xl transition group-hover:scale-105 dark:bg-orange-500/10"
                aria-hidden="true"
              >
                {category.emoji}
              </div>

              <h3 className="text-base font-bold text-gray-950 dark:text-white">
                {category.label}
              </h3>

              <p className="mt-1 text-sm leading-6 text-gray-500 dark:text-gray-400">
                {category.description}
              </p>

              <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-orange-600 transition group-hover:gap-3 dark:text-orange-300">
                {t("home.categories.seeLives")}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </article>
          </Link>
        ))}
      </div>
    </section>
  );
}