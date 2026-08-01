import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../lib/db/schema";

export type TestDb = ReturnType<typeof drizzle<typeof schema>>;

// Spin up an in-process Postgres (PGlite) and apply the drizzle-generated SQL so
// integration tests run against the REAL schema without a server. Run
// `pnpm db:generate` first to (re)emit drizzle/*.sql.
export async function makeTestDb(): Promise<TestDb> {
  const client = new PGlite();
  const drizzleDir = join(__dirname, "..", "..", "drizzle");
  const sqlFiles = readdirSync(drizzleDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  if (sqlFiles.length === 0) {
    throw new Error(
      `No drizzle/*.sql files found in ${drizzleDir}. Run 'pnpm db:generate' first.`,
    );
  }

  for (const file of sqlFiles) {
    const raw = readFileSync(join(drizzleDir, file), "utf8");
    // drizzle separates statements with a "--> statement-breakpoint" marker.
    const statements = raw
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      await client.exec(stmt);
    }
  }

  return drizzle(client, { schema });
}
