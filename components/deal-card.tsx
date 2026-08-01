"use client";

import { useState } from "react";
import type { Listing, Rating } from "../lib/db/schema";
import { formatPrice, verdictColor } from "../lib/format";

export type Deal = Listing & { rating: Rating | null };

// Deterministic tinted placeholder when a listing has no image (seed data has
// empty imageUrls). Keyed off the id so a given card is stable across renders.
const PLACEHOLDER_TINTS = [
  "from-zinc-200 to-zinc-100 dark:from-zinc-800 dark:to-zinc-900",
  "from-stone-200 to-stone-100 dark:from-stone-800 dark:to-stone-900",
  "from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-900",
  "from-neutral-200 to-neutral-100 dark:from-neutral-800 dark:to-neutral-900",
];

function tintFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return PLACEHOLDER_TINTS[Math.abs(h) % PLACEHOLDER_TINTS.length];
}

export function DealCard({ deal }: { deal: Deal }) {
  const [open, setOpen] = useState(false);
  const rating = deal.rating;
  const style = verdictColor(rating?.verdict);
  const image = deal.imageUrls?.[0];

  const market = rating?.estimatedMarketPrice;
  const price = deal.price != null ? Number(deal.price) : null;
  const marketNum = market != null ? Number(market) : null;
  const savings =
    price != null && marketNum != null && marketNum > price
      ? Math.round(((marketNum - price) / marketNum) * 100)
      : null;

  return (
    <article
      data-testid="deal-card"
      className="group glass glass-hover flex flex-col overflow-hidden rounded-2xl"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-100 dark:bg-zinc-900">
        {image ? (
          // Plain img: listing photos come from arbitrary remote hosts, so we
          // skip next/image remotePatterns config here.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={deal.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${tintFor(
              deal.id,
            )}`}
          >
            <span className="px-4 text-center font-mono text-[11px] uppercase tracking-widest text-zinc-500 dark:text-zinc-500">
              {deal.category ?? "listing"}
            </span>
          </div>
        )}

        <div className="absolute left-2 top-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${style.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden />
            {style.label}
            {rating?.score != null && (
              <span className="font-mono opacity-70">· {rating.score}</span>
            )}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-medium leading-snug text-zinc-900 dark:text-zinc-50">
            {deal.title}
          </h3>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-mono text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
            {formatPrice(deal.price, deal.currency)}
          </span>
          {marketNum != null && (
            <span className="font-mono text-xs tabular-nums text-zinc-400 line-through dark:text-zinc-500">
              {formatPrice(marketNum, deal.currency)}
            </span>
          )}
          {savings != null && savings > 0 && (
            <span className="ml-auto font-mono text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              -{savings}%
            </span>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
          {deal.location && (
            <div className="col-span-2 truncate">
              <dt className="sr-only">Location</dt>
              <dd className="truncate">{deal.location}</dd>
            </div>
          )}
          {marketNum != null && (
            <div className="col-span-2">
              <dt className="inline">Est. market </dt>
              <dd className="inline font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                {formatPrice(marketNum, deal.currency)}
              </dd>
            </div>
          )}
        </dl>

        {rating?.rationale && (
          <div className="mt-auto">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className="flex w-full items-center justify-between rounded-md text-left text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <span>Why this rating</span>
              <span
                className={`ml-2 inline-block h-1.5 w-1.5 rotate-45 border-b border-r border-current transition-transform ${
                  open ? "-translate-y-px -rotate-[135deg]" : ""
                }`}
                aria-hidden
              />
            </button>
            {open && (
              <p className="mt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {rating.rationale}
                {rating.confidence != null && (
                  <span className="mt-1 block font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                    confidence {Math.round(Number(rating.confidence) * 100)}%
                    {rating.model ? ` · ${rating.model}` : ""}
                  </span>
                )}
              </p>
            )}
          </div>
        )}

        {rating?.error && (
          <p className="mt-auto rounded-md bg-red-50 px-2 py-1 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-300">
            Rating failed: {rating.error}
          </p>
        )}

        <a
          href={deal.listingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-300 hover:bg-zinc-100 active:translate-y-px dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          View on Marketplace
        </a>
      </div>
    </article>
  );
}

export default DealCard;
