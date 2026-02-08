import type { BonusType } from "@shared/schema";

export const BONUS_COLORS: Record<BonusType, { bg: string; text: string; label: string }> = {
  none: { bg: "bg-amber-50 dark:bg-amber-950/30", text: "text-transparent", label: "" },
  dl: { bg: "bg-sky-200 dark:bg-sky-800", text: "text-sky-700 dark:text-sky-300", label: "DL" },
  tl: { bg: "bg-emerald-300 dark:bg-emerald-700", text: "text-emerald-800 dark:text-emerald-200", label: "TL" },
  dw: { bg: "bg-rose-300 dark:bg-rose-700", text: "text-rose-800 dark:text-rose-200", label: "DW" },
  tw: { bg: "bg-orange-400 dark:bg-orange-600", text: "text-orange-900 dark:text-orange-100", label: "TW" },
  star: { bg: "bg-amber-300 dark:bg-amber-600", text: "text-amber-800 dark:text-amber-200", label: "" },
};

export const TILE_BG_ON_BONUS: Record<BonusType, string> = {
  none: "bg-amber-100 dark:bg-amber-900/60",
  dl: "bg-sky-200 dark:bg-sky-800",
  tl: "bg-emerald-300 dark:bg-emerald-700",
  dw: "bg-rose-300 dark:bg-rose-700",
  tw: "bg-orange-400 dark:bg-orange-600",
  star: "bg-amber-300 dark:bg-amber-600",
};

export const TILE_TEXT_ON_BONUS: Record<BonusType, string> = {
  none: "text-stone-900 dark:text-amber-100",
  dl: "text-sky-900 dark:text-sky-100",
  tl: "text-emerald-900 dark:text-emerald-100",
  dw: "text-rose-900 dark:text-rose-100",
  tw: "text-orange-900 dark:text-orange-100",
  star: "text-amber-900 dark:text-amber-100",
};
