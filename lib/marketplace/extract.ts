import { RawListingSchema, type RawListing } from "./schema";

// Browser JS (run in the page context of a logged-in Marketplace results tab).
// Reads the visible listing cards and returns a JSON string of raw rows. Kept
// defensive: Marketplace markup churns, so we anchor on the stable
// /marketplace/item/ links and read nearby text/image nodes.
export const EXTRACT_JS = String.raw`
(() => {
  const anchors = Array.from(
    document.querySelectorAll('a[href*="/marketplace/item/"]')
  );
  const seen = new Set();
  const rows = [];
  for (const a of anchors) {
    const href = a.href || "";
    const m = href.match(/\/marketplace\/item\/(\d+)/);
    if (!m) continue;
    const id = m[1];
    if (seen.has(id)) continue;
    seen.add(id);

    // The card is usually a few levels up from the anchor.
    let card = a;
    for (let i = 0; i < 4 && card.parentElement; i++) card = card.parentElement;

    const text = (card.innerText || "").trim();
    const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);

    // Price line: first line containing a currency-looking token.
    const priceLine = lines.find((l) => /[$£€]\s?\d/.test(l)) || null;
    // Title: the longest non-price line (Marketplace puts title after price).
    const nonPrice = lines.filter((l) => l !== priceLine);
    const title =
      nonPrice.sort((x, y) => y.length - x.length)[0] || lines[0] || "";
    // Location: often the shortest trailing line; best-effort only.
    const location = nonPrice.length > 1 ? nonPrice[nonPrice.length - 1] : null;

    const img = card.querySelector("img");
    const imageUrls = img && img.src ? [img.src] : [];

    rows.push({
      fbListingId: id,
      title,
      price: priceLine,
      listingUrl: href.split("?")[0],
      imageUrls,
      location,
    });
  }
  return JSON.stringify(rows);
})()
`;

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

// Parse the JSON produced by EXTRACT_JS into validated RawListings. Rows that
// fail the shared schema (e.g. no id/title) are dropped; a non-array or invalid
// JSON payload THROWS (no silent empty result).
export function parseExtracted(json: string): RawListing[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`parseExtracted: invalid JSON from page: ${msg}`);
  }
  if (!Array.isArray(data)) {
    throw new Error("parseExtracted: expected a JSON array of listing rows");
  }

  const out: RawListing[] = [];
  for (const item of data as Array<Record<string, unknown>>) {
    if (!item || typeof item !== "object") continue;
    const candidate = {
      integration: (item.integration as string) ?? "general",
      fbListingId: item.fbListingId ?? item.id,
      title: item.title,
      price: toPrice(item.price),
      currency: (item.currency as string) ?? "USD",
      location: item.location ?? undefined,
      description: item.description ?? undefined,
      imageUrls: Array.isArray(item.imageUrls)
        ? (item.imageUrls as unknown[]).filter((x): x is string => typeof x === "string")
        : [],
      listingUrl: item.listingUrl ?? item.url,
      seller: item.seller ?? undefined,
      condition: item.condition ?? undefined,
      category: item.category ?? undefined,
      raw: item,
    };
    const parsed = RawListingSchema.safeParse(candidate);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}
