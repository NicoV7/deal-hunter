import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { RawListingSchema, type RawListing } from "./schema";
import { getIntegration } from "../search/integrations";
import type { SearchRequest } from "../search/types";

type Item = Record<string, unknown>;

function pick(item: Item, keys: string[]): unknown {
  for (const k of keys) {
    if (item[k] != null) return item[k];
  }
  return undefined;
}

// "$1,200.50" -> 1200.5 ; 380 -> 380 ; null/"" -> undefined
function toPrice(v: unknown): number | undefined {
  if (v == null) return undefined;
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v === "string") {
    const cleaned = v.replace(/[^0-9.]/g, "");
    if (!cleaned) return undefined;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function toImages(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  if (typeof v === "string" && v.length > 0) return [v];
  return [];
}

// Pull the listing array out of whatever secondhand-mcp / a CallToolResult hands
// back. THROWS if the payload is not results-shaped (never silently returns []).
function coerceItems(raw: unknown): Item[] {
  if (Array.isArray(raw)) return raw as Item[];

  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;

    if (obj.structuredContent != null) return coerceItems(obj.structuredContent);
    if (Array.isArray(obj.listings)) return obj.listings as Item[];
    if (Array.isArray(obj.results)) return obj.results as Item[];
    if (Array.isArray(obj.items)) return obj.items as Item[];

    if (Array.isArray(obj.content)) {
      const collected: Item[] = [];
      for (const block of obj.content as Array<Record<string, unknown>>) {
        if (block && block.type === "text" && typeof block.text === "string") {
          let parsed: unknown;
          try {
            parsed = JSON.parse(block.text);
          } catch {
            continue; // non-JSON text block (e.g. human summary) — ignore
          }
          collected.push(...coerceItems(parsed));
        }
      }
      return collected;
    }
  }

  throw new Error(
    "mapMcpResultToRawListings: payload is not results-shaped (expected an array, or an object with content/structuredContent/listings/results/items)",
  );
}

// PURE: normalize an MCP search result into validated RawListings. Rows that fail
// the shared RawListingSchema (e.g. missing id) are dropped; valid rows are kept.
export function mapMcpResultToRawListings(raw: unknown): RawListing[] {
  const items = coerceItems(raw);
  const out: RawListing[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const candidate = {
      integration: (pick(item, ["integration"]) as string) ?? "general",
      fbListingId: pick(item, ["fbListingId", "id", "itemId", "listingId"]),
      title: pick(item, ["title", "name"]),
      price: toPrice(pick(item, ["price", "priceValue", "amount"])),
      currency: (pick(item, ["currency"]) as string) ?? "USD",
      location: pick(item, ["location", "city"]) ?? undefined,
      description: pick(item, ["description", "desc"]) ?? undefined,
      imageUrls: toImages(pick(item, ["imageUrls", "images", "image", "photos"])),
      listingUrl: pick(item, ["listingUrl", "url", "link", "permalink"]),
      seller: pick(item, ["seller", "sellerName"]) ?? undefined,
      condition: pick(item, ["condition"]) ?? undefined,
      category: pick(item, ["category"]) ?? undefined,
      postedAt: pick(item, ["postedAt", "createdTime"]) ?? undefined,
      searchQuery: pick(item, ["searchQuery"]) ?? undefined,
      raw: item,
    };
    const parsed = RawListingSchema.safeParse(candidate);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

// Launch secondhand-mcp over stdio, run the integration's search tool, and map
// the result. On ANY MCP failure this THROWS a clear, wrapped error — no retries,
// no silent empty result.
export async function searchMarketplace(req: SearchRequest): Promise<RawListing[]> {
  const integration = getIntegration(req.integration);
  const transport = new StdioClientTransport({
    command: "npx",
    args: ["-y", "secondhand-mcp"],
  });
  const client = new Client({ name: "deal-hunter", version: "0.1.0" });

  try {
    await client.connect(transport);
    const result = await client.callTool({
      name: integration.mcpTool,
      arguments: { query: req.query, ...req.filters },
    });
    return mapMcpResultToRawListings(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`secondhand-mcp search failed: ${msg}`);
  } finally {
    await client.close().catch(() => {});
  }
}
