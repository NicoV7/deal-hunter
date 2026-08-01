# Chrome ingest fallback runbook

Facebook Marketplace has no official API and blocks anonymous/headless visitors.
The **primary** path is `secondhand-mcp` (`npx -y secondhand-mcp`, tool
`search_marketplace`). When that path is blocked (rate-limited, login wall, MCP
process failing), fall back to the **Claude-in-Chrome** workflow that drives the
user's already-logged-in Chrome session.

## When to use this
- `POST /api/searches` succeeds (a search is planned + persisted) but
  `searchMarketplace()` throws `secondhand-mcp search failed: ...`.
- You need listings from a page that requires the user's authenticated session.

## Pieces involved
- `lib/marketplace/extract.ts`
  - `EXTRACT_JS` — a browser JS string. Run it in the page context of an open
    Marketplace search/results tab. It reads the visible listing cards and
    returns `JSON.stringify(array)`.
  - `parseExtracted(json)` — parses that JSON string into validated
    `RawListing[]` (normalizes prices like `"$1,200"` → `1200`, drops rows that
    fail `RawListingSchema`).
- `POST /api/ingest` — accepts `{ listings: RawListing[] }`, dedups by
  `(integration, fbListingId)`, and rates new/changed listings.

## Steps
1. In the user's logged-in Chrome, open the Marketplace search you want, e.g.
   `https://www.facebook.com/marketplace/category/search?query=iphone%2013`.
   Scroll so the listing cards you care about are rendered.
2. Execute `EXTRACT_JS` in that tab's page context (via the Claude-in-Chrome
   `javascript_tool`). Capture the returned JSON string.
3. Turn it into listings and post them:

   ```ts
   import { parseExtracted } from "@/lib/marketplace/extract";

   const listings = parseExtracted(jsonFromPage);
   await fetch("http://localhost:3000/api/ingest", {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ listings }),
   });
   ```

   Or post the payload directly if you already have `RawListing[]`:

   ```json
   {
     "listings": [
       {
         "integration": "general",
         "fbListingId": "1234567890",
         "title": "iPhone 13 128GB Unlocked",
         "price": 380,
         "currency": "USD",
         "location": "Seattle, WA",
         "imageUrls": ["https://scontent.example/x.jpg"],
         "listingUrl": "https://www.facebook.com/marketplace/item/1234567890"
       }
     ]
   }
   ```

4. The response is `{ results: IngestResultItem[] }` with per-listing outcomes
   (`inserted` | `updated` | `skipped` | `rate_failed`). A `rate_failed` outcome
   still keeps the listing; it means the rating model call failed and the
   ratings row carries the error (no retry — surface it).

## Notes
- `fbListingId` comes from the `/marketplace/item/<id>` URL segment; it is the
  dedup key together with `integration`. Re-running extraction on the same cards
  updates rather than duplicates.
- `EXTRACT_JS` is intentionally defensive: Marketplace markup changes often, so
  it selects on the stable `a[href*="/marketplace/item/"]` anchors and reads
  nearby text/image nodes. Expect to occasionally adjust selectors.
