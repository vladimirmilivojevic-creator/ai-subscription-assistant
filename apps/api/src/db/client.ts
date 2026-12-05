import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/** Any Drizzle Postgres database: postgres.js in production, PGlite in tests and local dev. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Supabase's transaction pooler (port 6543) does not support prepared
 * statements, so they are off. One connection per Worker request is enough.
 */
export function createPostgresDb(url: string) {
  const client = postgres(url, { prepare: false, max: 1, fetch_types: false, connect_timeout: 10 });
  return {
    db: drizzle(client, { schema }) as unknown as Db,
    close: () => client.end({ timeout: 5 }),
  };
}
