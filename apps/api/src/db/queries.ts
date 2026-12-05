import { desc, eq, inArray, sql } from "drizzle-orm";
import type { EvalResult, EvalSummary } from "../evals/run";
import type { PlanResult } from "../onboarding/assistant";
import type { QuizAnswers } from "../onboarding/quiz";
import type { Db } from "./client";
import {
  automationRuns,
  automationSteps,
  evalResults,
  evalRuns,
  llmCalls,
  onboardingSessions,
} from "./schema";

export async function saveOnboarding(db: Db, answers: QuizAnswers, result: PlanResult) {
  const { meta } = result;
  await db.transaction(async (tx) => {
    await tx.insert(onboardingSessions).values({
      variant: meta.variant,
      source: meta.source,
      model: meta.model,
      answers,
      plan: result.plan,
      latencyMs: meta.latencyMs,
      costUsd: meta.costUsd,
    });
    if (result.calls.length) await tx.insert(llmCalls).values(result.calls);
  });
}

/** Live-traffic stats per variant for the last N days: where plans came from, latency, cost. */
export async function trafficStats(db: Db, days = 7) {
  const since = sql`now() - make_interval(days => ${days})`;
  const variants = await db
    .select({
      variant: onboardingSessions.variant,
      sessions: sql<number>`count(*)::int`,
      primary: sql<number>`count(*) filter (where ${onboardingSessions.source} = 'primary')::int`,
      fallbackModel: sql<number>`count(*) filter (where ${onboardingSessions.source} = 'fallback_model')::int`,
      recordedPersona: sql<number>`count(*) filter (where ${onboardingSessions.source} = 'recorded_persona')::int`,
      latencyP50Ms: sql<number>`coalesce(percentile_cont(0.5) within group (order by ${onboardingSessions.latencyMs}), 0)::int`,
      latencyP95Ms: sql<number>`coalesce(percentile_cont(0.95) within group (order by ${onboardingSessions.latencyMs}), 0)::int`,
      avgCostUsd: sql<number>`coalesce(avg(${onboardingSessions.costUsd}), 0)::float8`,
    })
    .from(onboardingSessions)
    .where(sql`${onboardingSessions.createdAt} > ${since}`)
    .groupBy(onboardingSessions.variant)
    .orderBy(onboardingSessions.variant);

  const calls = await db
    .select({
      model: llmCalls.model,
      status: llmCalls.status,
      calls: sql<number>`count(*)::int`,
      avgLatencyMs: sql<number>`coalesce(avg(${llmCalls.latencyMs}), 0)::int`,
      costUsd: sql<number>`coalesce(sum(${llmCalls.costUsd}), 0)::float8`,
    })
    .from(llmCalls)
    .where(sql`${llmCalls.createdAt} > ${since}`)
    .groupBy(llmCalls.model, llmCalls.status)
    .orderBy(llmCalls.model, llmCalls.status);

  return { days, variants, calls };
}

export type NewEvalRun = {
  mode: "live" | "recorded";
  datasetVersion: string;
  gitSha: string | null;
  summary: EvalSummary;
  results: EvalResult[];
};

export async function insertEvalRun(db: Db, run: NewEvalRun): Promise<string> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(evalRuns)
      .values({
        mode: run.mode,
        datasetVersion: run.datasetVersion,
        gitSha: run.gitSha,
        winner: run.summary.winner,
        summary: run.summary,
      })
      .returning({ id: evalRuns.id });
    const runId = row!.id;
    if (run.results.length)
      await tx.insert(evalResults).values(run.results.map((r) => ({ ...r, runId })));
    return runId;
  });
}

export function listEvalRuns(db: Db, limit = 20) {
  return db.select().from(evalRuns).orderBy(desc(evalRuns.createdAt)).limit(limit);
}

export async function getEvalRun(db: Db, id: string) {
  const [run] = await db.select().from(evalRuns).where(eq(evalRuns.id, id));
  if (!run) return null;
  const results = await db
    .select()
    .from(evalResults)
    .where(eq(evalResults.runId, id))
    .orderBy(evalResults.caseId, evalResults.variant);
  return { ...run, results };
}

export type NewAutomationRun = Omit<typeof automationRuns.$inferInsert, "id" | "createdAt"> & {
  steps: Omit<typeof automationSteps.$inferInsert, "id" | "runId">[];
};

export async function insertAutomationRun(db: Db, run: NewAutomationRun): Promise<string> {
  const { steps, ...values } = run;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(automationRuns)
      .values(values)
      .returning({ id: automationRuns.id });
    const runId = row!.id;
    if (steps.length) await tx.insert(automationSteps).values(steps.map((s) => ({ ...s, runId })));
    return runId;
  });
}

export async function listAutomationRuns(db: Db, limit = 30) {
  const runs = await db
    .select()
    .from(automationRuns)
    .orderBy(desc(automationRuns.createdAt))
    .limit(limit);
  if (!runs.length) return [];
  const steps = await db
    .select()
    .from(automationSteps)
    .where(
      inArray(
        automationSteps.runId,
        runs.map((r) => r.id),
      ),
    )
    .orderBy(automationSteps.position);
  return runs.map((r) => ({ ...r, steps: steps.filter((s) => s.runId === r.id) }));
}
