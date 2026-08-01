import { desc } from "drizzle-orm";
import { ZodError } from "zod";
import { getDb } from "../../../lib/db/client";
import { searches } from "../../../lib/db/schema";
import { planSearch } from "../../../lib/search/plan-search";

export const runtime = "nodejs";

// POST: plan a search from freeform text and persist it as a pending search.
export async function POST(request: Request) {
  let body: { rawInput?: string; integration?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawInput = body?.rawInput;
  const integration = body?.integration ?? "general";
  if (!rawInput || typeof rawInput !== "string") {
    return Response.json({ error: "rawInput is required" }, { status: 400 });
  }

  try {
    const req = await planSearch(rawInput, integration);
    const [row] = await getDb()
      .insert(searches)
      .values({
        integration: req.integration,
        rawInput: req.rawInput,
        query: req.query,
        filters: req.filters,
        status: "pending",
      })
      .returning();
    return Response.json(row);
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { error: "Invalid search plan", issues: err.issues },
        { status: 400 },
      );
    }
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}

// GET: list searches, newest first.
export async function GET() {
  const rows = await getDb().select().from(searches).orderBy(desc(searches.createdAt));
  return Response.json(rows);
}
