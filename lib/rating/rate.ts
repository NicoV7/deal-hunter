import { generateObject } from "ai";
import { z } from "zod";
import { eq } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { listings, ratings, verdictEnum, type Listing, type Rating } from "../db/schema";
import { getComparables } from "./comparables";
import { ratingModel, MODEL_ID } from "../ai/model";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = PgDatabase<any, any, any>;

export interface RateDeps {
  // Injectable so tests never hit the network.
  generateObject?: typeof generateObject;
}

const RatingOutputSchema = z.object({
  score: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe("Deal quality 0-100 (higher = better deal for the buyer)."),
  verdict: z.enum(verdictEnum.enumValues),
  estimatedMarketPrice: z
    .number()
    .nonnegative()
    .describe("Fair market resale price of this item in its condition."),
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
});

function buildPrompt(listing: Listing, comps: Listing[]): string {
  const compLines = comps.length
    ? comps
        .map(
          (c) =>
            `- ${c.title} | ${c.price ?? "n/a"} ${c.currency} | ${c.condition ?? "unknown"} | ${c.location ?? ""}`,
        )
        .join("\n")
    : "(no comparable listings available)";

  return (
    `Rate how good a deal this Facebook Marketplace listing is for a buyer.\n\n` +
    `LISTING:\n` +
    `Title: ${listing.title}\n` +
    `Price: ${listing.price ?? "n/a"} ${listing.currency}\n` +
    `Condition: ${listing.condition ?? "unknown"}\n` +
    `Category: ${listing.category ?? "unknown"}\n` +
    `Location: ${listing.location ?? "unknown"}\n` +
    `Description: ${listing.description ?? "(none)"}\n\n` +
    `COMPARABLE LISTINGS:\n${compLines}\n\n` +
    `Estimate fair market price, then score the deal and give a short rationale.`
  );
}

// Rate a single listing and persist the result. On MODEL failure this does NOT
// throw and does NOT retry: it writes a ratings row carrying only the error and
// returns it, so the listing itself is preserved and the failure is visible.
export async function rateListing(
  db: Db,
  listingId: string,
  deps?: RateDeps,
): Promise<Rating> {
  const [listing] = await db
    .select()
    .from(listings)
    .where(eq(listings.id, listingId));

  if (!listing) {
    // Programmer error, not a model error — surface it.
    throw new Error(`rateListing: listing ${listingId} not found`);
  }

  const gen = deps?.generateObject ?? generateObject;
  const comps = await getComparables(db, listing);

  try {
    const { object } = await gen({
      model: ratingModel,
      schema: RatingOutputSchema,
      maxRetries: 0,
      prompt: buildPrompt(listing, comps),
    });
    const o = object as z.infer<typeof RatingOutputSchema>;
    const [row] = await db
      .insert(ratings)
      .values({
        listingId,
        score: o.score,
        verdict: o.verdict,
        estimatedMarketPrice: String(o.estimatedMarketPrice),
        confidence: String(o.confidence),
        rationale: o.rationale,
        model: MODEL_ID,
      })
      .returning();
    return row;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const [row] = await db
      .insert(ratings)
      .values({ listingId, error: message, model: MODEL_ID })
      .returning();
    return row;
  }
}
