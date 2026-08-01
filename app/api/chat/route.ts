import {
  streamText,
  convertToModelMessages,
  stepCountIs,
  type UIMessage,
} from "ai";
import { chatModel } from "@/lib/ai/model";
import { getDb } from "../../../lib/db/client";
import { buildTools } from "../../../lib/chat/tools";

// Tools hit Neon + spawn MCP work — must run on Node, not the Edge runtime.
export const runtime = "nodejs";

const SYSTEM_PROMPT = [
  "You are Deal Hunter's shopping assistant for Facebook Marketplace deals.",
  "Answer questions about stored listings and their AI price ratings.",
  "Use searchDeals to find matching deals, getListing to inspect one by id,",
  "rateListing to (re)run the AI pricing rating for a listing, and enqueueSearch",
  "to queue a brand-new marketplace search when the user wants deals that are not",
  "yet in the database. Prefer citing concrete listings (title, price, verdict).",
].join(" ");

export async function POST(req: Request): Promise<Response> {
  // No try/catch swallow: a malformed body or DB failure surfaces as a 500 with
  // detail rather than being silently absorbed.
  const { messages }: { messages: UIMessage[] } = await req.json();

  if (!Array.isArray(messages)) {
    return new Response(
      JSON.stringify({ error: "Request body must include a `messages` array." }),
      { status: 400, headers: { "content-type": "application/json" } },
    );
  }

  const result = streamText({
    model: chatModel,
    maxRetries: 0,
    system: SYSTEM_PROMPT,
    tools: buildTools(getDb()),
    stopWhen: stepCountIs(5),
    messages: await convertToModelMessages(messages),
  });

  // Surface streaming/model errors to the client instead of hiding them.
  return result.toUIMessageStreamResponse({
    onError: (error) =>
      error instanceof Error ? error.message : String(error),
  });
}
