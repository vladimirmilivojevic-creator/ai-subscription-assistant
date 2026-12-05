import { zValidator } from "@hono/zod-validator";
import { sql } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { z } from "zod";
import { classifyScreen } from "./automation/classify";
import type { Db } from "./db/client";
import {
  getEvalRun,
  insertAutomationRun,
  insertEvalRun,
  listAutomationRuns,
  listEvalRuns,
  saveOnboarding,
  trafficStats,
} from "./db/queries";
import { DATASET, DATASET_VERSION } from "./evals/dataset";
import { runCase } from "./evals/run";
import type { LlmClient } from "./llm/client";
import { recordingClient, type RecordedEntry, type Recordings } from "./llm/recorded";
import { getVariant, VARIANTS } from "./llm/variants";
import { generatePlan } from "./onboarding/assistant";
import { PLANS, QUESTIONS, QuizAnswers, TRIAL_TERMS } from "./onboarding/quiz";
import { AutomationRunBody, EvalRunBody } from "./validation";

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export type AppDeps = {
  db: Db;
  llm: LlmClient;
  recordings: Recordings;
  limiter: RateLimiter;
  config: {
    llmMode: "live" | "recorded";
    prodVariant: string;
    ingestKey: string;
    allowedOrigins: string[];
  };
};

type AppEnv = { Bindings: { deps: AppDeps } };

const variantIds = VARIANTS.map((v) => v.id) as [string, ...string[]];

const PlanRequest = z.object({
  answers: QuizAnswers,
  variant: z.enum(variantIds).optional(),
});

/** Bad input gets one consistent 400 shape across all routes. */
const validate = <T extends z.ZodType>(schema: T) =>
  zValidator("json", schema, (result, c) => {
    if (!result.success) {
      return c.json({ error: "invalid_request", issues: result.error.issues.slice(0, 10) }, 400);
    }
  });

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    const origins = c.env.deps.config.allowedOrigins;
    return cors({ origin: (origin) => (origins.includes(origin) ? origin : null), maxAge: 600 })(
      c,
      next,
    );
  });

  /** Ingest routes are called by the eval CLI and the automation worker, never by browsers. */
  const requireIngestKey: MiddlewareHandler<AppEnv> = async (c, next) => {
    const expected = c.env.deps.config.ingestKey;
    const given = c.req.header("authorization")?.replace(/^Bearer /, "") ?? "";
    if (!expected || !safeEqual(given, expected)) return c.json({ error: "unauthorized" }, 401);
    await next();
  };

  /** Per-IP limit on the endpoint that spends model tokens. */
  const rateLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
    const key = c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for") ?? "local";
    const { success } = await c.env.deps.limiter.limit({ key });
    if (!success) {
      c.header("Retry-After", "60");
      return c.json(
        { error: "rate_limited", message: "Too many plans requested. Try again in a minute." },
        429,
      );
    }
    await next();
  };

  app.get("/health", async (c) => {
    const { db, config, recordings } = c.env.deps;
    let database = "ok";
    try {
      await db.execute(sql`select 1`);
    } catch {
      database = "error";
    }
    return c.json({
      status: database === "ok" ? "ok" : "degraded",
      database,
      llmMode: config.llmMode,
      prodVariant: config.prodVariant,
      recordingsFrom: recordings.recordedAt,
    });
  });

  app.get("/v1/quiz", (c) =>
    c.json({
      questions: QUESTIONS,
      plans: PLANS,
      trialTerms: TRIAL_TERMS,
      prodVariant: c.env.deps.config.prodVariant,
      variants: VARIANTS,
    }),
  );

  app.post("/v1/onboarding/plan", rateLimit, validate(PlanRequest), async (c) => {
    const { db, llm, recordings, config } = c.env.deps;
    const { answers, variant } = c.req.valid("json");
    const result = await generatePlan(answers, getVariant(variant ?? config.prodVariant), {
      client: llm,
      recordings,
    });
    try {
      await saveOnboarding(db, answers, result);
    } catch (err) {
      // Analytics must never block the funnel: the user still gets the plan.
      console.error("saveOnboarding failed", err);
    }
    return c.json({ plan: result.plan, meta: result.meta, trialTerms: TRIAL_TERMS });
  });

  app.get("/v1/stats/traffic", async (c) => {
    const days = Math.min(Math.max(Number(c.req.query("days") ?? 7) || 7, 1), 90);
    return c.json(await trafficStats(c.env.deps.db, days));
  });

  app.get("/v1/evals/dataset", (c) => c.json({ version: DATASET_VERSION, cases: DATASET }));

  app.get("/v1/evals/runs", async (c) => c.json({ runs: await listEvalRuns(c.env.deps.db) }));

  app.get("/v1/evals/runs/:id", async (c) => {
    const id = c.req.param("id");
    if (!z.uuid().safeParse(id).success) return c.json({ error: "not_found" }, 404);
    const run = await getEvalRun(c.env.deps.db, id);
    return run ? c.json(run) : c.json({ error: "not_found" }, 404);
  });

  app.post("/v1/evals/runs", requireIngestKey, validate(EvalRunBody), async (c) => {
    const id = await insertEvalRun(c.env.deps.db, c.req.valid("json"));
    return c.json({ id }, 201);
  });

  /** Live eval step: one case x one variant inside the Worker, where the AI binding lives. */
  app.post(
    "/v1/evals/execute",
    requireIngestKey,
    validate(z.object({ caseId: z.string(), variant: z.enum(variantIds) })),
    async (c) => {
      const { caseId, variant } = c.req.valid("json");
      const evalCase = DATASET.find((x) => x.id === caseId);
      if (!evalCase) return c.json({ error: "unknown_case" }, 404);
      const recorded: Record<string, RecordedEntry> = {};
      const result = await runCase(
        evalCase,
        getVariant(variant),
        recordingClient(c.env.deps.llm, recorded),
      );
      return c.json({ result, recordings: recorded });
    },
  );

  app.get("/v1/automation/runs", async (c) =>
    c.json({ runs: await listAutomationRuns(c.env.deps.db) }),
  );

  app.post("/v1/automation/runs", requireIngestKey, validate(AutomationRunBody), async (c) => {
    const id = await insertAutomationRun(c.env.deps.db, c.req.valid("json"));
    return c.json({ id }, 201);
  });

  app.post(
    "/v1/automation/classify-screen",
    requireIngestKey,
    validate(z.object({ text: z.string().min(1).max(5000) })),
    async (c) => c.json(await classifyScreen(c.env.deps.llm, c.req.valid("json").text)),
  );

  app.notFound((c) => c.json({ error: "not_found" }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "internal_error" }, 500);
  });

  return app;
}

/** Compares every character, so response time does not leak how much of the key matched. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
