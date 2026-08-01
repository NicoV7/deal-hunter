import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import type { PgDatabase } from "drizzle-orm/pg-core";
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

// Widened so the same core-logic functions accept either the Neon runtime handle
// or the PGlite instance the integration tests inject.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DB = PgDatabase<any, any, any>;
export { schema };
