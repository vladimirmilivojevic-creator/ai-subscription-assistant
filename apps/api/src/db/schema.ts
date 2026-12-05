import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** Every model call from the live funnel: the source of the cost, latency and fallback stats. */
export const llmCalls = pgTable(
  "llm_calls",
  {
    id: id(),
    createdAt: createdAt(),
    feature: text("feature").notNull(),
    variant: text("variant"),
    model: text("model").notNull(),
    promptVersion: text("prompt_version"),
    status: text("status").notNull(),
    attempts: integer("attempts").notNull(),
    latencyMs: integer("latency_ms").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    costUsd: doublePrecision("cost_usd").notNull(),
  },
  (t) => [index("llm_calls_created_at_idx").on(t.createdAt)],
);

/** One completed quiz: answers in, plan out, and how the plan was produced. */
export const onboardingSessions = pgTable(
  "onboarding_sessions",
  {
    id: id(),
    createdAt: createdAt(),
    variant: text("variant").notNull(),
    source: text("source").notNull(),
    model: text("model"),
    answers: jsonb("answers").notNull(),
    plan: jsonb("plan").notNull(),
    latencyMs: integer("latency_ms").notNull(),
    costUsd: doublePrecision("cost_usd").notNull(),
  },
  (t) => [index("onboarding_sessions_created_at_idx").on(t.createdAt)],
);

export const evalRuns = pgTable("eval_runs", {
  id: id(),
  createdAt: createdAt(),
  mode: text("mode").notNull(),
  datasetVersion: text("dataset_version").notNull(),
  gitSha: text("git_sha"),
  winner: text("winner"),
  summary: jsonb("summary").notNull(),
});

export const evalResults = pgTable(
  "eval_results",
  {
    id: id(),
    runId: uuid("run_id")
      .notNull()
      .references(() => evalRuns.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    variant: text("variant").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    schemaValid: boolean("schema_valid").notNull(),
    repaired: boolean("repaired").notNull(),
    checksPassed: integer("checks_passed").notNull(),
    checksTotal: integer("checks_total").notNull(),
    failedChecks: jsonb("failed_checks").$type<string[]>().notNull(),
    judgeScore: doublePrecision("judge_score"),
    judgeReason: text("judge_reason"),
    latencyMs: integer("latency_ms").notNull(),
    costUsd: doublePrecision("cost_usd").notNull(),
    plan: jsonb("plan"),
  },
  (t) => [index("eval_results_run_id_idx").on(t.runId)],
);

/** One traversal of the funnel by the Playwright worker. */
export const automationRuns = pgTable(
  "automation_runs",
  {
    id: id(),
    createdAt: createdAt(),
    trigger: text("trigger").notNull(),
    targetUrl: text("target_url").notNull(),
    funnelVariant: text("funnel_variant").notNull(),
    workerVersion: text("worker_version").notNull(),
    status: text("status").notNull(),
    durationMs: integer("duration_ms").notNull(),
    retries: integer("retries").notNull(),
    error: text("error"),
  },
  (t) => [index("automation_runs_created_at_idx").on(t.createdAt)],
);

export const automationSteps = pgTable(
  "automation_steps",
  {
    id: id(),
    runId: uuid("run_id")
      .notNull()
      .references(() => automationRuns.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    screen: text("screen").notNull(),
    detectedBy: text("detected_by").notNull(),
    action: text("action").notNull(),
    selector: text("selector"),
    attempts: integer("attempts").notNull(),
    durationMs: integer("duration_ms").notNull(),
    ok: boolean("ok").notNull(),
  },
  (t) => [index("automation_steps_run_id_idx").on(t.runId)],
);
