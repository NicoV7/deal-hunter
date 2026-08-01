"use client";

import { useMemo, useState } from "react";
import Filters, { DEFAULT_FILTERS, type BrowseFilters } from "./filters";
import DealCard, { type Deal } from "./deal-card";

// Browse-time filtering/sorting happens client-side over the already-fetched
// deals so toggling filters is instant (no refetch).
export default function DealGrid({ deals }: { deals: Deal[] }) {
  const [filters, setFilters] = useState<BrowseFilters>(DEFAULT_FILTERS);

  const visible = useMemo(() => {
    const pMin = filters.priceMin === "" ? null : Number(filters.priceMin);
    const pMax = filters.priceMax === "" ? null : Number(filters.priceMax);

    const out = deals.filter((d) => {
      if (filters.verdict !== "all" && d.rating?.verdict !== filters.verdict) return false;
      if (filters.minScore > 0 && (d.rating?.score ?? -1) < filters.minScore) return false;
      const price = d.price != null ? Number(d.price) : null;
      if (pMin != null && (price == null || price < pMin)) return false;
      if (pMax != null && (price == null || price > pMax)) return false;
      return true;
    });

    return out.sort((a, b) => {
      switch (filters.sort) {
        case "price_asc":
          return (Number(a.price) || Infinity) - (Number(b.price) || Infinity);
        case "price_desc":
          return (Number(b.price) || -Infinity) - (Number(a.price) || -Infinity);
        case "newest":
          return new Date(b.scrapedAt).getTime() - new Date(a.scrapedAt).getTime();
        case "score":
        default:
          return (b.rating?.score ?? -1) - (a.rating?.score ?? -1);
      }
    });
  }, [deals, filters]);

  return (
    <div className="flex flex-col gap-5">
      <Filters value={filters} onChange={setFilters} count={visible.length} total={deals.length} />
      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 py-16 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          No deals match these filters.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((d) => (
            <DealCard key={d.id} deal={d} />
          ))}
        </div>
      )}
    </div>
  );
}
