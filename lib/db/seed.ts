import type { PgDatabase } from "drizzle-orm/pg-core";
import { listings, ratings } from "./schema";
import type { RawListing } from "../marketplace/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<any, any, any>;

type Verdict = (typeof ratings.verdict.enumValues)[number];

interface SeedRow {
  listing: Omit<RawListing, "raw"> & { fbListingId: string };
  score: number;
  verdict: Verdict;
  estimatedMarketPrice: number;
  confidence: number;
  rationale: string;
}

const SAMPLE: SeedRow[] = [
  {
    listing: {
      integration: "general",
      fbListingId: "seed_iphone13",
      title: "iPhone 13 128GB — Unlocked, Excellent",
      price: 320,
      currency: "USD",
      location: "Seattle, WA",
      description: "Battery health 91%. No scratches. Comes with case.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_iphone13",
      condition: "like_new",
      category: "electronics",
    },
    score: 88,
    verdict: "great",
    estimatedMarketPrice: 470,
    confidence: 0.82,
    rationale: "Well below comparable unlocked iPhone 13 listings in the area.",
  },
  {
    listing: {
      integration: "general",
      fbListingId: "seed_aeron",
      title: "Herman Miller Aeron Size B",
      price: 540,
      currency: "USD",
      location: "Bellevue, WA",
      description: "Fully adjustable, posture fit. Light wear.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_aeron",
      condition: "good",
      category: "furniture",
    },
    score: 74,
    verdict: "good",
    estimatedMarketPrice: 650,
    confidence: 0.7,
    rationale: "Fair discount to typical used Aeron pricing.",
  },
  {
    listing: {
      integration: "general",
      fbListingId: "seed_trek",
      title: "Trek FX 2 Hybrid Bike — Medium",
      price: 430,
      currency: "USD",
      location: "Portland, OR",
      description: "Recently tuned. New tires.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_trek",
      condition: "good",
      category: "bikes",
    },
    score: 61,
    verdict: "fair",
    estimatedMarketPrice: 460,
    confidence: 0.6,
    rationale: "Priced close to market; minor upside after tune-up.",
  },
  {
    listing: {
      integration: "general",
      fbListingId: "seed_dewalt",
      title: "DeWalt 20V Drill/Driver Kit",
      price: 180,
      currency: "USD",
      location: "Tacoma, WA",
      description: "Two batteries and charger included.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_dewalt",
      condition: "good",
      category: "tools",
    },
    score: 45,
    verdict: "overpriced",
    estimatedMarketPrice: 150,
    confidence: 0.68,
    rationale: "New kits frequently go on sale near this price.",
  },
  {
    listing: {
      integration: "general",
      fbListingId: "seed_ps5",
      title: "PlayStation 5 Disc Edition + 2 Controllers",
      price: 360,
      currency: "USD",
      location: "Seattle, WA",
      description: "Adult owned, boxed.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_ps5",
      condition: "like_new",
      category: "electronics",
    },
    score: 83,
    verdict: "great",
    estimatedMarketPrice: 470,
    confidence: 0.8,
    rationale: "Extra controller and low price beat most local listings.",
  },
  {
    listing: {
      integration: "general",
      fbListingId: "seed_sofa",
      title: "West Elm Harmony 3-Seat Sofa",
      price: 700,
      currency: "USD",
      location: "Renton, WA",
      description: "Performance velvet, pet-free home.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_sofa",
      condition: "good",
      category: "furniture",
    },
    score: 68,
    verdict: "good",
    estimatedMarketPrice: 850,
    confidence: 0.65,
    rationale: "Solid discount to retail for a lightly used performance sofa.",
  },
  {
    listing: {
      integration: "general",
      fbListingId: "seed_stroller",
      title: "UPPAbaby Vista V2 Stroller",
      price: 520,
      currency: "USD",
      location: "Kirkland, WA",
      description: "Includes bassinet and rain shield.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_stroller",
      condition: "good",
      category: "baby",
    },
    score: 57,
    verdict: "fair",
    estimatedMarketPrice: 560,
    confidence: 0.58,
    rationale: "Reasonable but not standout for a used Vista V2.",
  },
  {
    listing: {
      integration: "general",
      fbListingId: "seed_lens",
      title: "Sony 35mm f/1.8 FE Lens",
      price: 690,
      currency: "USD",
      location: "Seattle, WA",
      description: "Boxed with hood. Barely used.",
      imageUrls: [],
      listingUrl: "https://www.facebook.com/marketplace/item/seed_lens",
      condition: "like_new",
      category: "cameras",
    },
    score: 40,
    verdict: "overpriced",
    estimatedMarketPrice: 600,
    confidence: 0.72,
    rationale: "Above typical used price; new units sometimes discount to this.",
  },
];

// Insert sample listings, each with a rating, so the dashboard has data.
export async function seedDb(db: Db): Promise<void> {
  for (const row of SAMPLE) {
    const l = row.listing;
    const [inserted] = await db
      .insert(listings)
      .values({
        integration: l.integration,
        fbListingId: l.fbListingId,
        title: l.title,
        price: l.price != null ? String(l.price) : null,
        currency: l.currency,
        location: l.location ?? null,
        description: l.description ?? null,
        imageUrls: l.imageUrls,
        listingUrl: l.listingUrl,
        condition: l.condition ?? null,
        category: l.category ?? null,
      })
      .onConflictDoNothing({ target: [listings.integration, listings.fbListingId] })
      .returning();

    if (!inserted) continue; // already seeded

    await db.insert(ratings).values({
      listingId: inserted.id,
      score: row.score,
      verdict: row.verdict,
      estimatedMarketPrice: String(row.estimatedMarketPrice),
      confidence: String(row.confidence),
      rationale: row.rationale,
      model: "seed",
    });
  }
}

// Runnable via `pnpm db:seed` (tsx lib/db/seed.ts).
if (import.meta.url === `file://${process.argv[1]}`) {
  (async () => {
    const { config } = await import("dotenv");
    config({ path: ".env.local" });
    const { getDb } = await import("./client");
    await seedDb(getDb());
    console.log(`Seeded ${SAMPLE.length} listings with ratings.`);
    process.exit(0);
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
