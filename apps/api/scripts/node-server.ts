/**
 * Node entry for local dev, Docker and the e2e suite. Same Hono app as the
 * Worker; the LLM replays recorded responses because the Workers AI binding
 * only exists on Cloudflare.
 */
import { serve } from "@hono/node-server";
import recordingsJson from "../recordings/llm-recordings.json";
import { createApp } from "../src/app";
import { recordedClient, type Recordings } from "../src/llm/recorded";
import { memoryRateLimiter } from "../src/rate-limit";
import { createMigratedPostgresDb, createPgliteDb } from "./local-db";
import { seedDemoData } from "./seed-data";

const port = Number(process.env.PORT ?? 8787);
const url = process.env.DATABASE_URL;
const { db } = url
  ? await createMigratedPostgresDb(url)
  : await createPgliteDb(process.env.PGLITE_DIR);
if (await seedDemoData(db)) console.log("Seeded the latest eval run");

const recordings = recordingsJson as Recordings;
const deps = {
  db,
  llm: recordedClient(recordings),
  recordings,
  limiter: memoryRateLimiter(Number(process.env.RATE_LIMIT_PER_MINUTE ?? 30)),
  config: {
    llmMode: "recorded" as const,
    prodVariant: process.env.PROD_VARIANT ?? "large-v2",
    ingestKey: process.env.INGEST_KEY ?? "local-ingest-key",
    allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000").split(","),
  },
};

const app = createApp();
serve({ fetch: (req) => app.fetch(req, { deps }), port }, () =>
  console.log(`API on http://localhost:${port} (database: ${url ? "postgres" : "pglite"})`),
);
