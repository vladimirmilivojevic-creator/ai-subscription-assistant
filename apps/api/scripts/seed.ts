/** Seeds DATABASE_URL with the latest real eval run, if the database has none yet. */
import { createMigratedPostgresDb } from "./local-db";
import { seedDemoData } from "./seed-data";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const { db, close } = await createMigratedPostgresDb(url);
console.log((await seedDemoData(db)) ? "Seeded the latest eval run" : "Nothing to seed");
await close();
