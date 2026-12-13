"use client";

import { Moon, Sun } from "lucide-react";
import { usePathname } from "next/navigation";

import { useTheme } from "@/components/theme/ThemeProvider";
import { useI18n } from "@/i18n/LanguageContext";

type Props = {
  /**
   * `app`: above the bottom tab bar on phones (and above the cart button of the shop).
   * `auth`: above the floating accessibility button of the sign-in pages.
   */
  placement?: "app" | "auth";
};

// Where the button sits, so that it never covers another fixed control of the same corner.
const POSITIONS = {
  // The tab bar is 3.5rem + 1px high, plus the safe area, below md.
  app: "bottom-[calc(4.25rem+1px+env(safe-area-inset-bottom))] right-4 md:bottom-6 md:right-6",
  // Centred above the 3.5rem cart button (bottom 4.5rem, right 1rem; md: bottom and right 1.5rem).
  shop: "bottom-[calc(8.75rem+env(safe-area-inset-bottom))] right-[1.375rem] md:bottom-[5.75rem] md:right-[1.875rem]",
  // Centred above the 3rem accessibility button (bottom and right 1.25rem).
  auth: "bottom-20 right-[1.375rem]",
} as const;

// Room left at the end of the page so that its last controls never end up under the button (or the cart button
// under it), on top of the tab bar's own spacer. The auth layout leaves this room with its bottom padding.
const SPACERS = {
  app: "h-14 md:h-[4.25rem]",
  shop: "h-32 md:h-[8.5rem]",
} as const;

/**
 * A small round button in the bottom-right corner that switches between the light and the dark theme, on every
 * page. It sits under the backdrops of the menus, the dialogs and the cart drawer (z-30 and up), and never meets
 * the tab bar; like the tab bar, it is not shown in the live studio, where the corner belongs to the broadcast
 * controls.
 */
export default function ThemeToggleButton({ placement = "app" }: Readonly<Props>) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const pathname = usePathname();

  if (placement === "app" && pathname?.startsWith("/broadcast")) return null;

  const dark = theme === "dark";
  const place = placement === "auth" ? "auth" : pathname?.startsWith("/shop") ? "shop" : "app";
  const Icon = dark ? Sun : Moon;

  return (
    <>
      {place !== "auth" ? <div aria-hidden="true" className={SPACERS[place]} /> : null}
      <button
        type="button"
        onClick={toggleTheme}
        aria-pressed={dark}
        aria-label={t("theme.darkMode")}
        title={dark ? t("theme.switchToLight") : t("theme.switchToDark")}
        className={`fixed z-[25] grid h-11 w-11 place-items-center rounded-full border border-black/10 bg-white text-gray-800 shadow-lg transition hover:scale-105 active:scale-95 dark:border-white/15 dark:bg-neutral-900 dark:text-amber-200 ${POSITIONS[place]}`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </button>
    </>
  );
}
