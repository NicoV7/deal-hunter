import { and, eq } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { listings, type Listing, type NewListing } from "../db/schema";
import {
  IngestPayloadSchema,
  type IngestResultItem,
  type RawListing,
} from "../marketplace/schema";
import { rateListing, type RateDeps } from "../rating/rate";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<any, any, any>;

export type IngestDeps = RateDeps;

function toValues(raw: RawListing): NewListing {
  return {
    integration: raw.integration,
    fbListingId: raw.fbListingId,
    title: raw.title,
    price: raw.price != null ? String(raw.price) : null,
    currency: raw.currency,
    location: raw.location ?? null,
    description: raw.description ?? null,
    imageUrls: raw.imageUrls,
    listingUrl: raw.listingUrl,
    seller: raw.seller ?? null,
    condition: raw.condition ?? null,
    category: raw.category ?? null,
    postedAt: raw.postedAt ? new Date(raw.postedAt) : null,
    searchQuery: raw.searchQuery ?? null,
    raw: raw.raw ?? null,
    scrapedAt: new Date(),
  };
}

// A listing is "changed" (and thus worth re-rating) when price, title, or
// description differs from what we already stored.
function hasChanged(existing: Listing, raw: RawListing): boolean {
  const oldPrice = existing.price != null ? Number(existing.price) : null;
  const newPrice = raw.price ?? null;
  return (
    oldPrice !== newPrice ||
    existing.title !== raw.title ||
    (existing.description ?? null) !== (raw.description ?? null)
  );
}

// Validate + dedup-upsert by (integration, fbListingId), then rate NEW/CHANGED
// listings. Throws (ZodError) on an invalid payload. Never silently swallows a
// failure: a model error surfaces as outcome "rate_failed" with the message.
export async function ingestListings(
  db: Db,
  payload: unknown,
  deps?: IngestDeps,
): Promise<IngestResultItem[]> {
  const parsed = IngestPayloadSchema.parse(payload); // throws on bad payload
  const results: IngestResultItem[] = [];

  for (const raw of parsed.listings) {
    const [existing] = await db
      .select()
      .from(listings)
      .where(
        and(
          eq(listings.integration, raw.integration),
          eq(listings.fbListingId, raw.fbListingId),
        ),
      );

    let outcome: IngestResultItem["outcome"];
    let listingId: string;

    if (!existing) {
      const [row] = await db.insert(listings).values(toValues(raw)).returning();
      listingId = row.id;
      outcome = "inserted";
    } else if (hasChanged(existing, raw)) {
      const [row] = await db
        .update(listings)
        .set(toValues(raw))
        .where(eq(listings.id, existing.id))
        .returning();
      listingId = row.id;
      outcome = "updated";
    } else {
      listingId = existing.id;
      outcome = "skipped";
    }

    const item: IngestResultItem = { fbListingId: raw.fbListingId, outcome, listingId };

    if (outcome !== "skipped") {
      const rating = await rateListing(db, listingId, deps);
      if (rating.error) {
        item.outcome = "rate_failed";
        item.error = rating.error;
      }
    }

    results.push(item);
  }

  return results;
}
