import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  numeric,
  jsonb,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const verdictEnum = pgEnum("verdict", ["great", "good", "fair", "overpriced"]);
export const searchStatusEnum = pgEnum("search_status", ["pending", "fulfilled", "failed"]);

export const listings = pgTable(
  "listings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    integration: text("integration").notNull().default("general"),
    fbListingId: text("fb_listing_id").notNull(),
    title: text("title").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }),
    currency: text("currency").notNull().default("USD"),
    location: text("location"),
    description: text("description"),
    imageUrls: jsonb("image_urls").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    listingUrl: text("listing_url").notNull(),
    seller: text("seller"),
    condition: text("condition"),
    category: text("category"),
    postedAt: timestamp("posted_at", { withTimezone: true }),
    scrapedAt: timestamp("scraped_at", { withTimezone: true }).notNull().defaultNow(),
    searchQuery: text("search_query"),
    raw: jsonb("raw").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // (integration, fbListingId) is the dedup key for upserts across sources
  (t) => [uniqueIndex("listings_source_uq").on(t.integration, t.fbListingId)],
);

export const ratings = pgTable("ratings", {
  id: uuid("id").defaultRandom().primaryKey(),
  listingId: uuid("listing_id")
    .notNull()
    .references(() => listings.id, { onDelete: "cascade" }),
  score: integer("score"),
  verdict: verdictEnum("verdict"),
  estimatedMarketPrice: numeric("estimated_market_price", { precision: 12, scale: 2 }),
  confidence: numeric("confidence", { precision: 3, scale: 2 }),
  rationale: text("rationale"),
  model: text("model"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const searches = pgTable("searches", {
  id: uuid("id").defaultRandom().primaryKey(),
  integration: text("integration").notNull().default("general"),
  rawInput: text("raw_input").notNull(),
  query: text("query").notNull(),
  filters: jsonb("filters").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
  status: searchStatusEnum("status").notNull().default("pending"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  fulfilledAt: timestamp("fulfilled_at", { withTimezone: true }),
});

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: text("session_id").notNull(),
  role: text("role").notNull(),
  content: text("content").notNull(),
  toolCalls: jsonb("tool_calls").$type<unknown[]>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;
export type Rating = typeof ratings.$inferSelect;
export type Search = typeof searches.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
