// Shared display formatters for the deals dashboard.
// Imported by components/deal-card.tsx (and any surface showing prices/verdicts).

import type { Rating } from "./db/schema";

export type Verdict = NonNullable<Rating["verdict"]>;

/**
 * Format a price for display. `n` may arrive as a number, a numeric string
 * (drizzle returns `numeric` columns as strings), null, or undefined.
 * Returns "Not listed" when there is no usable amount, so callers never render
 * a bare "NaN".
 */
export function formatPrice(
  n: number | string | null | undefined,
  currency = "USD",
): string {
  if (n == null || n === "") return "Not listed";
  const value = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(value)) return "Not listed";

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    // Unknown currency code: fall back to a plain amount plus the raw code.
    return `${value.toLocaleString("en-US")} ${currency}`;
  }
}

export interface VerdictStyle {
  /** Human label shown in the badge. */
  label: string;
  /** Tailwind classes for a pill badge (bg + text + ring), light and dark. */
  badge: string;
  /** Tailwind background class for a small status dot. */
  dot: string;
}

// great = emerald, good = green, fair = amber, overpriced = red.
// These semantic status colors are the only saturated colors on the page;
// the rest of the chrome stays neutral zinc.
const STYLES: Record<Verdict, VerdictStyle> = {
  great: {
    label: "Great deal",
    badge:
      "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20",
    dot: "bg-emerald-500",
  },
  good: {
    label: "Good",
    badge:
      "bg-green-50 text-green-700 ring-1 ring-inset ring-green-600/20 dark:bg-green-500/10 dark:text-green-300 dark:ring-green-400/20",
    dot: "bg-green-500",
  },
  fair: {
    label: "Fair",
    badge:
      "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/20",
    dot: "bg-amber-500",
  },
  overpriced: {
    label: "Overpriced",
    badge:
      "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-400/20",
    dot: "bg-red-500",
  },
};

const UNRATED: VerdictStyle = {
  label: "Unrated",
  badge:
    "bg-zinc-100 text-zinc-600 ring-1 ring-inset ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-400/20",
  dot: "bg-zinc-400",
};

/**
 * Map a verdict to its badge/dot styling. Passing null/undefined (an unrated
 * listing) yields a neutral "Unrated" style.
 */
export function verdictColor(v: Verdict | null | undefined): VerdictStyle {
  if (v == null) return UNRATED;
  return STYLES[v] ?? UNRATED;
}
