import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { and, desc, eq, gte, ilike, lte, or, type SQL } from "drizzle-orm";
import type { DB } from "../db/client";
import { listings, ratings, searches } from "../db/schema";
import { verdictEnum } from "../db/schema";
import { SearchRequestSchema, type SearchRequest } from "../search/types";
import type { Rating } from "../db/schema";

// Anything the tools call out to is injected so integration tests never touch the
// network or sibling modules that other agents own. Defaults lazily import the
// real implementations, so importing this module never fails while those files
// are still being built — a missing dep only surfaces (loudly) if the tool runs.
export interface ChatToolDeps {
  planSearch?: (input: {
    integration: string;
    rawInput: string;
  }) => Promise<SearchRequest>;
  rateListing?: (db: DB, listingId: string) => Promise<Rating>;
}

async function resolvePlanSearch(deps: ChatToolDeps): Promise<NonNullable<ChatToolDeps["planSearch"]>> {
  if (deps.planSearch) return deps.planSearch;
  const mod = await import("../search/plan-search");
  if (typeof mod.planSearch !== "function") {
    throw new Error("planSearch is not available: lib/search/plan-search must export planSearch");
  }
  const real = mod.planSearch;
  // Real planSearch is positional (rawInput, integrationId); adapt to the object dep shape.
  return (input) => real(input.rawInput, input.integration);
}

async function resolveRateListing(deps: ChatToolDeps): Promise<NonNullable<ChatToolDeps["rateListing"]>> {
  if (deps.rateListing) return deps.rateListing;
  const mod = (await import("../rating/rate")) as {
    rateListing?: NonNullable<ChatToolDeps["rateListing"]>;
  };
  if (!mod.rateListing) {
    throw new Error("rateListing is not available: lib/rating/rate must export rateListing");
  }
  return mod.rateListing;
}

// Compact shapes the model consumes — the DB rows are wider than the chat needs.
function toDealDto(row: {
  listing: typeof listings.$inferSelect;
  rating: typeof ratings.$inferSelect | null;
}) {
  const { listing, rating } = row;
  return {
    id: listing.id,
    title: listing.title,
    price: listing.price,
    currency: listing.currency,
    location: listing.location,
    condition: listing.condition,
    listingUrl: listing.listingUrl,
    verdict: rating?.verdict ?? null,
    score: rating?.score ?? null,
    estimatedMarketPrice: rating?.estimatedMarketPrice ?? null,
    rationale: rating?.rationale ?? null,
  };
}

export function buildTools(db: DB, deps: ChatToolDeps = {}): ToolSet {
  return {
    searchDeals: tool({
      description:
        "Search stored Facebook Marketplace listings and their AI ratings. Use this " +
        "to answer questions about available deals. Filter by free text, price range, " +
        "and rating verdict.",
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe("Free-text match against listing title and description"),
        priceMin: z.number().nonnegative().optional(),
        priceMax: z.number().nonnegative().optional(),
        verdict: z.enum(verdictEnum.enumValues).optional().describe(
          "Only return deals with this AI verdict",
        ),
        limit: z.number().int().min(1).max(50).optional().default(10),
      }),
      execute: async ({ query, priceMin, priceMax, verdict, limit }) => {
        const filters: SQL[] = [];
        if (query && query.trim()) {
          const pattern = `%${query.trim()}%`;
          const textMatch = or(
            ilike(listings.title, pattern),
            ilike(listings.description, pattern),
          );
          if (textMatch) filters.push(textMatch);
        }
        // price is a numeric column (string at rest); drizzle emits the right cast.
        if (priceMin !== undefined) filters.push(gte(listings.price, String(priceMin)));
        if (priceMax !== undefined) filters.push(lte(listings.price, String(priceMax)));
        if (verdict) filters.push(eq(ratings.verdict, verdict));

        const rows = await db
          .select({ listing: listings, rating: ratings })
          .from(listings)
          .leftJoin(ratings, eq(ratings.listingId, listings.id))
          .where(filters.length ? and(...filters) : undefined)
          .orderBy(desc(ratings.score), desc(listings.scrapedAt))
          .limit(limit ?? 10);

        return rows.map(toDealDto);
      },
    }),

    getListing: tool({
      description:
        "Fetch a single stored listing and its latest rating by listing id. Returns " +
        "{ found: false } when no listing matches (does not throw).",
      inputSchema: z.object({
        id: z.string().uuid().describe("The listing id (uuid)"),
      }),
      execute: async ({ id }) => {
        const rows = await db
          .select({ listing: listings, rating: ratings })
          .from(listings)
          .leftJoin(ratings, eq(ratings.listingId, listings.id))
          .where(eq(listings.id, id))
          .orderBy(desc(ratings.createdAt))
          .limit(1);

        if (rows.length === 0) {
          return { found: false as const, id };
        }
        const { listing, rating } = rows[0];
        return { found: true as const, listing, rating: rating ?? null };
      },
    }),

    rateListing: tool({
      description:
        "Run (or re-run) the AI pricing rating for a stored listing by id, then " +
        "return the resulting rating (score, verdict, estimated market price).",
      inputSchema: z.object({
        listingId: z.string().uuid().describe("The listing id (uuid) to rate"),
      }),
      execute: async ({ listingId }) => {
        const rate = await resolveRateListing(deps);
        const rating = await rate(db, listingId);
        return rating;
      },
    }),

    enqueueSearch: tool({
      description:
        "Turn a shopper's free-text request into a structured marketplace search and " +
        "queue it. Plans typed filters, then inserts a pending search the ingestion " +
        "pipeline will fulfill. Use when the user wants deals that are not yet stored.",
      inputSchema: z.object({
        rawInput: z
          .string()
          .min(1)
          .describe("The shopper's free-text description of what they want to find"),
        integration: z.string().optional().default("general"),
      }),
      execute: async ({ rawInput, integration }) => {
        const plan = await resolvePlanSearch(deps);
        const planned = await plan({ integration: integration ?? "general", rawInput });
        // Validate the planner output against the shared contract before persisting.
        const request = SearchRequestSchema.parse(planned);

        const [row] = await db
          .insert(searches)
          .values({
            integration: request.integration,
            rawInput: request.rawInput,
            query: request.query,
            filters: request.filters as Record<string, unknown>,
            status: "pending",
          })
          .returning({
            id: searches.id,
            status: searches.status,
            query: searches.query,
            filters: searches.filters,
          });

        return {
          searchId: row.id,
          status: row.status,
          query: row.query,
          filters: row.filters,
        };
      },
    }),
  };
}
