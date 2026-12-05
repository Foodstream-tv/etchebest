"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, PlayCircle, Radio, ShoppingBag, Video } from "lucide-react";
import type { ComponentType, SVGProps } from "react";

import { useI18n } from "@/i18n/LanguageContext";

type Item = {
  href: string;
  labelKey: "nav.home" | "nav.lives" | "nav.studio" | "nav.replays" | "nav.shop";
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** The call to action of the bar: the icon sits on an orange pill. */
  primary?: boolean;
};

const ITEMS: Item[] = [
  { href: "/home", labelKey: "nav.home", icon: House },
  { href: "/watch", labelKey: "nav.lives", icon: Radio },
  { href: "/studio", labelKey: "nav.studio", icon: Video, primary: true },
  { href: "/replays", labelKey: "nav.replays", icon: PlayCircle },
  { href: "/shop", labelKey: "nav.shop", icon: ShoppingBag },
];

/**
 * The main navigation of the app below the md breakpoint, where the links of the top bar are hidden: a bar of
 * five tabs fixed to the bottom of the screen, within thumb reach. It stays out of the way of the live studio.
 * Its z-index sits under the cart drawer and its backdrop (z-40 and z-50), which must cover it.
 */
export default function MobileTabBar() {
  const pathname = usePathname();
  const { t } = useI18n();

  if (pathname?.startsWith("/broadcast")) return null;

  return (
    <>
      <nav
        aria-label={t("nav.mainNavAria")}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-black/5 bg-[#f6f1e9]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden dark:border-white/10 dark:bg-[#14100d]/90"
      >
        <ul className="mx-auto flex max-w-md items-stretch">
          {ITEMS.map(({ href, labelKey, icon: Icon, primary }) => {
            const active = href === "/home" ? pathname === "/home" : pathname?.startsWith(href);

            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold transition",
                    active
                      ? "text-orange-700 dark:text-orange-300"
                      : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white",
                  ].join(" ")}
                >
                  {primary ? (
                    <span className="grid h-7 w-11 place-items-center rounded-full bg-orange-500 text-[#1a0f05]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  ) : (
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>{t(labelKey)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* The bar is fixed: this keeps the end of every page from sitting behind it. */}
      <div aria-hidden="true" className="h-[calc(3.5rem+1px+env(safe-area-inset-bottom))] md:hidden" />
    </>
  );
}
