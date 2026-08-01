"use client";

import { useState } from "react";

type Parsed = {
  id: string;
  query: string;
  filters: Record<string, unknown>;
  status: string;
} | null;

type State = "idle" | "loading" | "done" | "error";

// Freeform text -> POST /api/searches, where the planSearch agent maps it to a
// typed SearchRequest and enqueues a pending search for the ingest worker.
export default function SearchBox() {
  const [q, setQ] = useState("");
  const [state, setState] = useState<State>("idle");
  const [parsed, setParsed] = useState<Parsed>(null);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rawInput = q.trim();
    if (!rawInput) return;
    setState("loading");
    setErr(null);
    setParsed(null);
    try {
      const r = await fetch("/api/searches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rawInput }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data?.error ?? `Request failed (${r.status})`);
      setParsed(data);
      setState("done");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }

  const hasFilters = parsed?.filters && Object.keys(parsed.filters).length > 0;

  return (
    <div className="w-full md:max-w-md">
      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden
          >
            <circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" />
          </svg>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a deal — e.g. standing desk under $150"
            aria-label="Request a marketplace search"
            className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-9 pr-3 text-sm text-zinc-900 outline-none transition-colors placeholder:text-zinc-400 focus:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-600"
          />
        </div>
        <button
          type="submit"
          disabled={state === "loading"}
          className="shrink-0 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
        >
          {state === "loading" ? "Searching…" : "Search"}
        </button>
      </form>
      {state === "done" && parsed && (
        <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
          Queued <span className="font-medium text-zinc-700 dark:text-zinc-200">“{parsed.query}”</span> — pending ingest.
          {hasFilters && (
            <span className="ml-1 font-mono text-zinc-400">{JSON.stringify(parsed.filters)}</span>
          )}
        </p>
      )}
      {state === "error" && (
        <p className="mt-2 text-[11px] text-red-600 dark:text-red-400">{err}</p>
      )}
    </div>
  );
}
