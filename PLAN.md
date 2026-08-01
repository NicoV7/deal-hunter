# Deal Hunter — Facebook Marketplace deal-finding app

A user-facing web app that surfaces good Facebook Marketplace deals, rated by an
AI agent, with an integrated chatbot for querying the marketplace.

## Why this shape
Facebook Marketplace has no official API and blocks anonymous/headless visitors,
so listing data comes from a **local authenticated session**:
- **Primary:** [`jlsookiki/secondhand-mcp`](https://github.com/jlsookiki/secondhand-mcp)
  (`npx -y secondhand-mcp`) — tools `search_marketplace`, `get_listing_details`,
  `list_marketplaces`; FB Marketplace works headless, no login.
- **Fallback:** a Claude-in-Chrome workflow driving the user's logged-in Chrome.

## Stack
Next.js 16 (App Router) · TypeScript · AI SDK v7 via Vercel AI Gateway
(`"anthropic/claude-*"`) · Neon Postgres + Drizzle ORM · Node runtime.

## Flow
`secondhand-mcp` / Chrome → `POST /api/ingest` (validate + dedup by
`(integration, fb_listing_id)`) → rating agent → Neon → deals dashboard + chatbot.

## Data model (`lib/db/schema.ts`)
- `listings` — source listing, dedup key `(integration, fb_listing_id)`
- `ratings` — score 0–100, verdict, estimated market price, rationale, `error`
- `searches` — integration, raw_input, query, filters (jsonb), status
- `chat_messages` — session_id, role, content, tool_calls

## Search types & integration registry (`lib/search/`)
Filters are typed and integration-scoped; the agent maps freeform user input to
typed filters. `integrations.ts` is the harness-encoded registry (currently one:
`general`). Adding eBay/Depop later = one registry entry + its filter schema.

## Principles
- No silent errors or blind retries (`maxRetries: 0`; explicit error states).
- TDD: integration + e2e tests only (no unit tests).
