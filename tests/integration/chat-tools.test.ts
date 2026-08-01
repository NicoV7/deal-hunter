import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../lib/db/schema";
import { buildTools, type ChatToolDeps } from "../../lib/chat/tools";
import type { SearchRequest } from "../../lib/search/types";

type TestDb = Awaited<ReturnType<typeof makeDb>>;

// Agent A owns tests/helpers/test-db.ts. Prefer it when present; otherwise fall
// back to this self-contained PGlite harness so Agent C stays green independently.
async function makeDb() {
  try {
    const helper = await import("../helpers/test-db");
    const anyHelper = helper as Record<string, unknown>;
    const factory = (anyHelper.createTestDb ??
      anyHelper.makeTestDb ??
      anyHelper.default) as ((...a: unknown[]) => unknown) | undefined;
    if (typeof factory === "function") {
      return (await factory()) as ReturnType<typeof drizzle<typeof schema>>;
    }
  } catch {
    // helper not shipped yet — use the inline harness below.
  }

  const pg = new PGlite();
  const dir = join(process.cwd(), "drizzle");
  const sqlFiles = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  if (sqlFiles.length === 0) {
    throw new Error("No drizzle/*.sql migrations found — run `pnpm db:generate`.");
  }
  for (const file of sqlFiles) {
    const raw = readFileSync(join(dir, file), "utf8");
    for (const stmt of raw.split("--> statement-breakpoint")) {
      const trimmed = stmt.trim();
      if (trimmed) await pg.exec(trimmed);
    }
  }
  return drizzle(pg, { schema });
}

// Directly invoke a tool's execute() the way the model runtime would.
function callTool(tool: unknown, input: unknown) {
  const exec = (tool as { execute: (i: unknown, o: unknown) => Promise<unknown> })
    .execute;
  return exec(input, { toolCallId: "test-call", messages: [] });
}

let db: TestDb;
let cheapId: string;
let pricyId: string;

beforeAll(async () => {
  db = await makeDb();

  const inserted = await db
    .insert(schema.listings)
    .values([
      {
        integration: "general",
        fbListingId: "fb-cheap-1",
        title: "Herman Miller Aeron office chair",
        price: "250.00",
        currency: "USD",
        location: "Brooklyn, NY",
        description: "Fully adjustable ergonomic desk chair, great condition",
        listingUrl: "https://facebook.com/marketplace/item/cheap-1",
      },
      {
        integration: "general",
        fbListingId: "fb-pricy-1",
        title: "Steelcase Leap office chair",
        price: "900.00",
        currency: "USD",
        location: "Queens, NY",
        description: "Barely used ergonomic chair",
        listingUrl: "https://facebook.com/marketplace/item/pricy-1",
      },
    ])
    .returning({ id: schema.listings.id, fbListingId: schema.listings.fbListingId });

  cheapId = inserted.find((r) => r.fbListingId === "fb-cheap-1")!.id;
  pricyId = inserted.find((r) => r.fbListingId === "fb-pricy-1")!.id;

  await db.insert(schema.ratings).values({
    listingId: cheapId,
    score: 88,
    verdict: "great",
    estimatedMarketPrice: "600.00",
    confidence: "0.90",
    rationale: "Well below market for an Aeron in this condition.",
    model: "anthropic/claude-sonnet-5",
  });
});

describe("chat tools: searchDeals", () => {
  it("returns listings matching a text query, with joined rating fields", async () => {
    const tools = buildTools(db);
    const result = (await callTool(tools.searchDeals, { query: "Aeron" })) as Array<{
      id: string;
      title: string;
      price: string | null;
      verdict: string | null;
      score: number | null;
    }>;

    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBe(1);
    expect(result[0].id).toBe(cheapId);
    expect(result[0].title).toContain("Aeron");
    expect(result[0].verdict).toBe("great");
    expect(result[0].score).toBe(88);
  });

  it("applies a priceMax filter to exclude pricier listings", async () => {
    const tools = buildTools(db);
    const result = (await callTool(tools.searchDeals, {
      query: "chair",
      priceMax: 300,
    })) as Array<{ id: string }>;

    const ids = result.map((r) => r.id);
    expect(ids).toContain(cheapId);
    expect(ids).not.toContain(pricyId);
  });
});

describe("chat tools: getListing", () => {
  it("returns a single listing with its rating by id", async () => {
    const tools = buildTools(db);
    const result = (await callTool(tools.getListing, { id: cheapId })) as {
      found: boolean;
      listing?: { id: string; title: string };
      rating?: { verdict: string | null };
    };

    expect(result.found).toBe(true);
    expect(result.listing?.id).toBe(cheapId);
    expect(result.rating?.verdict).toBe("great");
  });

  it("reports not found for an unknown id without throwing", async () => {
    const tools = buildTools(db);
    const result = (await callTool(tools.getListing, {
      id: "00000000-0000-0000-0000-000000000000",
    })) as { found: boolean };
    expect(result.found).toBe(false);
  });
});

describe("chat tools: enqueueSearch", () => {
  it("plans then inserts a pending searches row (planner stubbed, no network)", async () => {
    const planned: SearchRequest = {
      integration: "general",
      rawInput: "cheap ergonomic office chairs near brooklyn under 300",
      query: "ergonomic office chair",
      filters: { priceMax: 300, location: "Brooklyn, NY" },
    };

    let plannerCalls = 0;
    const deps: ChatToolDeps = {
      planSearch: async (input) => {
        plannerCalls += 1;
        expect(input.rawInput).toContain("ergonomic");
        return planned;
      },
    };

    const tools = buildTools(db, deps);
    const result = (await callTool(tools.enqueueSearch, {
      rawInput: "cheap ergonomic office chairs near brooklyn under 300",
    })) as { searchId: string; status: string; query: string };

    expect(plannerCalls).toBe(1);
    expect(result.status).toBe("pending");
    expect(result.query).toBe("ergonomic office chair");
    expect(result.searchId).toBeTruthy();

    const rows = await db.select().from(schema.searches);
    const row = rows.find((r) => r.id === result.searchId);
    expect(row).toBeTruthy();
    expect(row!.status).toBe("pending");
    expect(row!.query).toBe("ergonomic office chair");
    expect(row!.rawInput).toContain("ergonomic");
    expect((row!.filters as Record<string, unknown>).priceMax).toBe(300);
  });
});
