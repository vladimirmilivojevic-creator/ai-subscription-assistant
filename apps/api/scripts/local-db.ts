import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import { fileURLToPath } from "node:url";
import { createPostgresDb, type Db } from "../src/db/client";
import * as schema from "../src/db/schema";

const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url));

/**
 * PGlite is real Postgres compiled to WebAssembly: local dev and unit tests get
 * Postgres behaviour (jsonb, percentile_cont, transactions) without Docker.
 */
export async function createPgliteDb(
  dataDir?: string,
): Promise<{ db: Db; close: () => Promise<void> }> {
  const client = new PGlite(dataDir);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return { db: db as unknown as Db, close: () => client.close() };
}

/** Postgres (CI service container, Docker, Supabase): migrate and return the database. */
export async function createMigratedPostgresDb(url: string) {
  const { db, close } = createPostgresDb(url);
  await migratePostgres(db as never, { migrationsFolder });
  return { db, close };
}
