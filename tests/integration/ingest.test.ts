import { describe, it, expect } from "vitest";
import { makeTestDb } from "../helpers/test-db";
import { listings, ratings } from "../../lib/db/schema";
import { ingestListings } from "../../lib/ingest/ingest";
import type { RawListing } from "../../lib/marketplace/schema";

function rawListing(over: Partial<RawListing> = {}): RawListing {
  return {
    integration: "general",
    fbListingId: "fb_A",
    title: "iPhone 13 128GB",
    price: 400,
    currency: "USD",
    imageUrls: [],
    listingUrl: "https://x/item/A",
    category: "electronics",
    ...over,
  } as RawListing;
}

// A stub generator so ingest -> rateListing never hits the network.
const stubGen = async () => ({
  object: {
    score: 70,
    verdict: "good",
    estimatedMarketPrice: 450,
    confidence: 0.6,
    rationale: "ok deal",
  },
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const deps = { generateObject: stubGen as any };

describe("ingestListings", () => {
  it("rejects a bad payload (throws ZodError)", async () => {
    const db = await makeTestDb();
    await expect(ingestListings(db, { listings: [] }, deps)).rejects.toThrow();
    await expect(
      ingestListings(db, { listings: [{ title: "no id" }] }, deps),
    ).rejects.toThrow();
  });

  it("inserts new listings and rates them", async () => {
    const db = await makeTestDb();
    const results = await ingestListings(
      db,
      {
        listings: [
          rawListing({ fbListingId: "fb_1" }),
          rawListing({ fbListingId: "fb_2", title: "Aeron Chair", category: "furniture" }),
        ],
      },
      deps,
    );
    expect(results).toHaveLength(2);
    expect(results.every((r) => r.outcome === "inserted")).toBe(true);
    expect(results.every((r) => r.listingId)).toBeTruthy();

    const rows = await db.select().from(listings);
    expect(rows).toHaveLength(2);
    const rateRows = await db.select().from(ratings);
    expect(rateRows).toHaveLength(2);
  });

  it("dedups on re-ingest: unchanged -> skipped, no duplicate row", async () => {
    const db = await makeTestDb();
    await ingestListings(db, { listings: [rawListing({ fbListingId: "fb_dup" })] }, deps);
    const second = await ingestListings(
      db,
      { listings: [rawListing({ fbListingId: "fb_dup" })] },
      deps,
    );
    expect(second[0].outcome).toBe("skipped");

    const rows = await db.select().from(listings);
    expect(rows).toHaveLength(1); // upsert, not duplicate
  });

  it("re-rates when a listing changed (price update)", async () => {
    const db = await makeTestDb();
    await ingestListings(
      db,
      { listings: [rawListing({ fbListingId: "fb_chg", price: 400 })] },
      deps,
    );
    const second = await ingestListings(
      db,
      { listings: [rawListing({ fbListingId: "fb_chg", price: 300 })] },
      deps,
    );
    expect(second[0].outcome).toBe("updated");

    const rows = await db.select().from(listings);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].price)).toBe(300);

    const rateRows = await db.select().from(ratings);
    expect(rateRows.length).toBe(2); // rated on insert + on change
  });
});
