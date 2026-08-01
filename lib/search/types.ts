import { z } from "zod";
import { BaseFilterSchema, integrationIds } from "./integrations";

// A fully-resolved search the ingestion layer can execute. `plan-search` produces
// this from freeform user text; `filters` is validated against the chosen
// integration's filterSchema (BaseFilterSchema while `general` is the only one).
export const SearchRequestSchema = z.object({
  integration: z.enum(integrationIds).default("general"),
  rawInput: z.string().min(1),
  query: z.string().min(1),
  filters: BaseFilterSchema.default({}),
});
export type SearchRequest = z.infer<typeof SearchRequestSchema>;
