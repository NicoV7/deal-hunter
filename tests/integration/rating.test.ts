import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { makeTestDb } from "../helpers/test-db";
import { listings, ratings } from "../../lib/db/schema";
import { rateListing } from "../../lib/rating/rate";
import { getComparables } from "../../lib/rating/comparables";

async function insertListing(
  db: Awaited<ReturnType<typeof makeTestDb>>,
  over: Partial<typeof listings.$inferInsert> = {},
) {
  const [row] = await db
    .insert(listings)
    .values({
      integration: "general",
      fbListingId: `fb_${Math.random().toString(36).slice(2)}`,
      title: "iPhone 13 128GB",
      price: "400.00",
      currency: "USD",
      category: "electronics",
      listingUrl: "https://x/item/1",
      ...over,
    })
    .returning();
  return row;
}

describe("getComparables", () => {
  it("returns same-category listings excluding self, capped at limit", async () => {
    const db = await makeTestDb();
    const subject = await insertListing(db, { category: "electronics" });
    for (let i = 0; i < 10; i++) {
      await insertListing(db, { category: "electronics" });
    }
    await insertListing(db, { category: "furniture" }); // different category

    const comps = await getComparables(db, subject, 8);
    expect(comps.length).toBe(8);
    expect(comps.every((c) => c.category === "electronics")).toBe(true);
    expect(comps.every((c) => c.id !== subject.id)).toBe(true);
  });
});

describe("rateListing", () => {
  it("persists a rating row on model success", async () => {
    const db = await makeTestDb();
    const listing = await insertListing(db);
    await insertListing(db); // a comparable

    const stub = async (opts: Record<string, unknown>) => {
      expect(opts.maxRetries).toBe(0);
      return {
        object: {
          score: 82,
          verdict: "great",
          estimatedMarketPrice: 520,
          confidence: 0.8,
          rationale: "Priced well below comparable listings.",
        },
      };
    };

    const rating = await rateListing(db, listing.id, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      generateObject: stub as any,
    });

    expect(rating.error).toBeNull();
    const rows = await db
      .select()
      .from(ratings)
      .where(eq(ratings.listingId, listing.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].score).toBe(82);
    expect(rows[0].verdict).toBe("great");
    expect(rows[0].model).toBeTruthy();
  });

  it("writes an error rating row and keeps the listing when the model throws", async () => {
    const db = await makeTestDb();
    const listing = await insertListing(db);

    const throwing = async () => {
      throw new Error("gateway 500");
    };

    // Must NOT throw.
    const rating = await rateListing(db, listing.id, {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      generateObject: throwing as any,
    });

    expect(rating.error).toContain("gateway 500");
    expect(rating.score).toBeNull();

    // Error row persisted.
    const rows = await db
      .select()
      .from(ratings)
      .where(eq(ratings.listingId, listing.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].error).toContain("gateway 500");
    expect(rows[0].score).toBeNull();

    // Listing survives.
    const stillThere = await db
      .select()
      .from(listings)
      .where(eq(listings.id, listing.id));
    expect(stillThere).toHaveLength(1);
  });
});
