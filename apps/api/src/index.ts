import recordingsJson from "../recordings/llm-recordings.json";
import { createApp, type AppDeps, type RateLimiter } from "./app";
import { createPostgresDb } from "./db/client";
import { recordedClient, type Recordings } from "./llm/recorded";
import { workersAiClient, type AiBinding } from "./llm/workers-ai";

export interface Env {
  AI: AiBinding;
  ONBOARDING_LIMITER: RateLimiter;
  DATABASE_URL: string;
  INGEST_KEY?: string;
  LLM_MODE: string;
  AI_GATEWAY_ID: string;
  PROD_VARIANT: string;
  ALLOWED_ORIGINS: string;
}

const app = createApp();
const recordings = recordingsJson as Recordings;

export default {
  async fetch(request, env, ctx) {
    // postgres.js connects lazily, so routes that never query pay nothing.
    const { db, close } = createPostgresDb(env.DATABASE_URL);
    const llmMode = env.LLM_MODE === "recorded" ? "recorded" : "live";
    const deps: AppDeps = {
      db,
      llm:
        llmMode === "live"
          ? workersAiClient(env.AI, env.AI_GATEWAY_ID)
          : recordedClient(recordings),
      recordings,
      limiter: env.ONBOARDING_LIMITER,
      config: {
        llmMode,
        prodVariant: env.PROD_VARIANT,
        ingestKey: env.INGEST_KEY ?? "",
        allowedOrigins: env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()),
      },
    };
    const response = await app.fetch(request, { deps }, ctx);
    ctx.waitUntil(close());
    return response;
  },
} satisfies ExportedHandler<Env>;
