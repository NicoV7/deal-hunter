import { z } from "zod";

// URLs are kept as plain strings, not z.url(): Marketplace image/listing URLs
// carry odd query params and over-strict parsing would silently drop valid deals.
export const RawListingSchema = z.object({
  integration: z.string().min(1).default("general"),
  fbListingId: z.string().min(1),
  title: z.string().min(1),
  price: z.number().nonnegative().nullable().optional(),
  currency: z.string().min(1).default("USD"),
  location: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  imageUrls: z.array(z.string().min(1)).default([]),
  listingUrl: z.string().min(1),
  seller: z.string().nullable().optional(),
  condition: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  postedAt: z.string().nullable().optional(),
  searchQuery: z.string().nullable().optional(),
  raw: z.record(z.string(), z.unknown()).optional(),
});
export type RawListing = z.infer<typeof RawListingSchema>;

export const IngestPayloadSchema = z.object({
  searchId: z.string().uuid().optional(),
  listings: z.array(RawListingSchema).min(1),
});
export type IngestPayload = z.infer<typeof IngestPayloadSchema>;

export type IngestOutcome = "inserted" | "updated" | "skipped" | "rate_failed";
export interface IngestResultItem {
  fbListingId: string;
  outcome: IngestOutcome;
  listingId?: string;
  error?: string;
}
