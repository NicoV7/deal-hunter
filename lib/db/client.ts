import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

// Core logic functions take a `db` argument so integration tests can inject a
// PGlite-backed instance; this singleton is only the production/runtime handle.
export function createDb(url: string) {
  return drizzle(neon(url), { schema });
}

let cached: ReturnType<typeof createDb> | null = null;

export function getDb() {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  cached = createDb(url);
  return cached;
}

export type DB = ReturnType<typeof createDb>;
export { schema };
