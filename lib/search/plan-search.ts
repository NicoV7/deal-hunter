import { generateObject } from "ai";
import { z } from "zod";
import { getIntegration } from "./integrations";
import { SearchRequestSchema, type SearchRequest } from "./types";
import { planModel } from "../ai/model";

export interface PlanSearchDeps {
  // Injectable so tests never hit the network.
  generateObject?: typeof generateObject;
}

// Turn freeform user text ("cheap iphone 13 under 400 near seattle") into a
// fully-resolved, validated SearchRequest. The AI structured-output call is
// shaped by the chosen integration's filterSchema.
export async function planSearch(
  rawInput: string,
  integrationId: string = "general",
  deps?: PlanSearchDeps,
): Promise<SearchRequest> {
  const integration = getIntegration(integrationId);
  const gen = deps?.generateObject ?? generateObject;

  const schema = z.object({
    query: z
      .string()
      .min(1)
      .describe("The core keyword search string for the marketplace."),
    filters: integration.filterSchema,
  });

  const { object } = await gen({
    model: planModel,
    schema,
    maxRetries: 0,
    prompt:
      `You are a Facebook Marketplace search planner. Convert the user's request ` +
      `into a keyword query plus structured filters. Only set filters the user ` +
      `actually implied; leave the rest unset.\n\nUser request: ${rawInput}`,
  });

  // Validate against the shared contract before handing off.
  return SearchRequestSchema.parse({
    integration: integrationId,
    rawInput,
    query: (object as { query: string }).query,
    filters: (object as { filters: unknown }).filters,
  });
}
