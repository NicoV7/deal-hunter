import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// Single source of truth for model routing. Swap provider/model here only.
// Free-tier default; override per-call via OPENROUTER_MODEL if needed.
const openrouter = createOpenRouter({ apiKey: process.env.OPENROUTER_API_KEY ?? "" });

const FREE_MODEL = process.env.OPENROUTER_MODEL ?? "deepseek/deepseek-chat-v3-0324:free";

export const ratingModel = openrouter.chat(FREE_MODEL);
export const chatModel = openrouter.chat(FREE_MODEL);
export const planModel = openrouter.chat(FREE_MODEL);

export const MODEL_ID = FREE_MODEL;
