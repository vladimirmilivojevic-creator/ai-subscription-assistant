/** Applies Drizzle migrations to DATABASE_URL (used by the GitHub "Database" workflow for Supabase). */
import { createMigratedPostgresDb } from "./local-db";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const { close } = await createMigratedPostgresDb(url);
await close();
console.log("Migrations applied");
