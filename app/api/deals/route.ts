import { and, asc, desc, gte, lte, type SQL } from "drizzle-orm";
import { getDb } from "../../../lib/db/client";
import { listings, ratings, type Listing, type Rating } from "../../../lib/db/schema";

export const runtime = "nodejs";

type Deal = Listing & { rating: Rating | null };

// GET /api/deals?minScore=&priceMin=&priceMax=&verdict=&sort=
// Returns listings joined to their LATEST rating, with optional filters.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams;
  const minScore = q.get("minScore") != null ? Number(q.get("minScore")) : undefined;
  const priceMin = q.get("priceMin") != null ? Number(q.get("priceMin")) : undefined;
  const priceMax = q.get("priceMax") != null ? Number(q.get("priceMax")) : undefined;
  const verdict = q.get("verdict") ?? undefined;
  const sort = q.get("sort") ?? "newest";

  const db = getDb();

  // Price filters push down to SQL (numeric compared as string).
  const priceConds: SQL[] = [];
  if (priceMin != null && Number.isFinite(priceMin)) {
    priceConds.push(gte(listings.price, String(priceMin)));
  }
  if (priceMax != null && Number.isFinite(priceMax)) {
    priceConds.push(lte(listings.price, String(priceMax)));
  }

  const listingRows = await db
    .select()
    .from(listings)
    .where(priceConds.length ? and(...priceConds) : undefined);

  // Latest rating per listing: read all, keep newest by createdAt.
  const ratingRows = await db.select().from(ratings).orderBy(asc(ratings.createdAt));
  const latest = new Map<string, Rating>();
  for (const r of ratingRows) latest.set(r.listingId, r); // last write = newest

  let deals: Deal[] = listingRows.map((l) => ({ ...l, rating: latest.get(l.id) ?? null }));

  if (minScore != null && Number.isFinite(minScore)) {
    deals = deals.filter((d) => d.rating?.score != null && d.rating.score >= minScore);
  }
  if (verdict) {
    deals = deals.filter((d) => d.rating?.verdict === verdict);
  }

  deals.sort((a, b) => {
    switch (sort) {
      case "price_asc":
        return (Number(a.price) || 0) - (Number(b.price) || 0);
      case "price_desc":
        return (Number(b.price) || 0) - (Number(a.price) || 0);
      case "score":
        return (b.rating?.score ?? -1) - (a.rating?.score ?? -1);
      case "newest":
      default:
        return new Date(b.scrapedAt).getTime() - new Date(a.scrapedAt).getTime();
    }
  });

  return Response.json(deals);
}
