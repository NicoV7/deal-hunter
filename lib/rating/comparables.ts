import { and, desc, eq, ne } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { listings, type Listing } from "../db/schema";

// Accepts either the production Neon handle or a PGlite test handle.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<any, any, any>;

// Recent same-source, same-category listings used as price context for rating.
// Excludes the subject listing itself.
export async function getComparables(
  db: Db,
  listing: Listing,
  limit: number = 8,
): Promise<Listing[]> {
  const conditions = [
    eq(listings.integration, listing.integration),
    ne(listings.id, listing.id),
  ];
  if (listing.category) {
    conditions.push(eq(listings.category, listing.category));
  }

  return db
    .select()
    .from(listings)
    .where(and(...conditions))
    .orderBy(desc(listings.createdAt))
    .limit(limit);
}
