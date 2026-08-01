import { z } from "zod";

// Filters shared by every integration. Integration-specific filters extend this
// via `.extend(...)` in the registry entry below.
export const BaseFilterSchema = z.object({
  priceMin: z.number().nonnegative().optional(),
  priceMax: z.number().nonnegative().optional(),
  condition: z.enum(["new", "like_new", "good", "fair", "any"]).optional(),
  category: z.string().optional(),
  location: z.string().optional(),
  radiusMiles: z.number().positive().optional(),
  sort: z.enum(["best_match", "price_asc", "price_desc", "newest"]).optional(),
});
export type BaseFilter = z.infer<typeof BaseFilterSchema>;

export interface Integration {
  id: string;
  label: string;
  filterSchema: z.ZodType;
  mcpTool: string;
}

// The harness-encoded integration registry. Adding eBay/Depop later = one entry
// here (id + label + filterSchema + mcpTool); no other file changes.
export const integrations = {
  general: {
    id: "general",
    label: "General (Facebook Marketplace via secondhand-mcp)",
    filterSchema: BaseFilterSchema,
    mcpTool: "search_marketplace",
  },
} satisfies Record<string, Integration>;

export type IntegrationId = keyof typeof integrations;
export const integrationIds = Object.keys(integrations) as [IntegrationId, ...IntegrationId[]];

export function getIntegration(id: string): Integration {
  const found = (integrations as Record<string, Integration>)[id];
  if (!found) throw new Error(`Unknown integration: ${id}`);
  return found;
}
