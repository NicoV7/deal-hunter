import { ZodError } from "zod";
import { getDb } from "../../../lib/db/client";
import { ingestListings } from "../../../lib/ingest/ingest";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const results = await ingestListings(getDb(), body);
    return Response.json({ results });
  } catch (err) {
    if (err instanceof ZodError) {
      return Response.json(
        { error: "Invalid ingest payload", issues: err.issues },
        { status: 400 },
      );
    }
    // Surface everything else — no silent failure.
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
}
