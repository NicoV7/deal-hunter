"use client";

import { useEffect, useState } from "react";
import DealGrid from "../components/deal-grid";
import SearchBox from "../components/search-box";
import Chat from "../components/chat";
import type { Deal } from "../components/deal-card";

export default function Home() {
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/deals")
      .then(async (r) => {
        if (!r.ok) throw new Error(`Failed to load deals (${r.status})`);
        return (await r.json()) as Deal[];
      })
      .then((d) => alive && setDeals(d))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="min-h-dvh bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-200/70 bg-white/80 backdrop-blur dark:border-zinc-800/70 dark:bg-zinc-950/80">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 ring-1 ring-inset ring-emerald-500/30">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
                <circle cx="7" cy="7" r="1.2" fill="currentColor" />
              </svg>
            </span>
            <div>
              <h1 className="text-sm font-semibold tracking-tight">Deal Hunter</h1>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">AI-rated Marketplace deals</p>
            </div>
          </div>
          <SearchBox />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {error}. If the database is empty, seed it with{" "}
            <code className="rounded bg-black/5 px-1 font-mono dark:bg-white/10">pnpm db:seed</code>.
          </div>
        ) : deals === null ? (
          <GridSkeleton />
        ) : deals.length === 0 ? (
          <EmptyState />
        ) : (
          <DealGrid deals={deals} />
        )}
      </main>

      <Chat />
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
          <div className="aspect-[4/3] animate-pulse bg-zinc-100 dark:bg-zinc-900" />
          <div className="space-y-2 p-4">
            <div className="h-3 w-3/4 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
            <div className="h-4 w-1/3 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-zinc-300 py-20 text-center dark:border-zinc-700">
      <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">No deals yet</p>
      <p className="mx-auto mt-1 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
        Run a search above, or seed sample data with{" "}
        <code className="rounded bg-black/5 px-1 font-mono dark:bg-white/10">pnpm db:seed</code>. New
        listings arrive via the secondhand-mcp ingest.
      </p>
    </div>
  );
}
