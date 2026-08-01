"use client";

import type { Verdict } from "../lib/format";

export type SortKey = "score" | "price_asc" | "price_desc" | "newest";

export interface BrowseFilters {
  minScore: number;
  priceMin: string;
  priceMax: string;
  verdict: Verdict | "all";
  sort: SortKey;
}

export const DEFAULT_FILTERS: BrowseFilters = {
  minScore: 0,
  priceMin: "",
  priceMax: "",
  verdict: "all",
  sort: "score",
};

const VERDICTS: { value: BrowseFilters["verdict"]; label: string }[] = [
  { value: "all", label: "All verdicts" },
  { value: "great", label: "Great" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "overpriced", label: "Overpriced" },
];

const SORTS: { value: SortKey; label: string }[] = [
  { value: "score", label: "Best score" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "newest", label: "Newest" },
];

const controlBase =
  "rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm text-zinc-900 outline-none transition-colors focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";

const labelBase =
  "text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400";

export function Filters({
  value,
  onChange,
  count,
  total,
}: {
  value: BrowseFilters;
  onChange: (next: BrowseFilters) => void;
  count: number;
  total: number;
}) {
  function set<K extends keyof BrowseFilters>(key: K, v: BrowseFilters[K]) {
    onChange({ ...value, [key]: v });
  }

  return (
    <div className="glass flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:flex-wrap sm:items-end">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="filter-verdict" className={labelBase}>
          Verdict
        </label>
        <select
          id="filter-verdict"
          data-testid="filter-verdict"
          value={value.verdict}
          onChange={(e) => set("verdict", e.target.value as BrowseFilters["verdict"])}
          className={controlBase}
        >
          {VERDICTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="filter-min-score" className={labelBase}>
          Min score: <span className="font-mono tabular-nums">{value.minScore}</span>
        </label>
        <input
          id="filter-min-score"
          data-testid="filter-min-score"
          type="range"
          min={0}
          max={100}
          step={5}
          value={value.minScore}
          onChange={(e) => set("minScore", Number(e.target.value))}
          className="h-9 w-40 accent-zinc-900 dark:accent-zinc-100"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={labelBase}>Price range</span>
        <div className="flex items-center gap-2">
          <input
            aria-label="Minimum price"
            data-testid="filter-price-min"
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Min"
            value={value.priceMin}
            onChange={(e) => set("priceMin", e.target.value)}
            className={`${controlBase} w-24 font-mono tabular-nums`}
          />
          <span className="text-zinc-400">to</span>
          <input
            aria-label="Maximum price"
            data-testid="filter-price-max"
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Max"
            value={value.priceMax}
            onChange={(e) => set("priceMax", e.target.value)}
            className={`${controlBase} w-24 font-mono tabular-nums`}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="filter-sort" className={labelBase}>
          Sort
        </label>
        <select
          id="filter-sort"
          data-testid="filter-sort"
          value={value.sort}
          onChange={(e) => set("sort", e.target.value as SortKey)}
          className={controlBase}
        >
          {SORTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-3 sm:ml-auto">
        <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
          {count} / {total}
        </span>
        <button
          type="button"
          onClick={() => onChange(DEFAULT_FILTERS)}
          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          Reset
        </button>
      </div>
    </div>
  );
}

export default Filters;
