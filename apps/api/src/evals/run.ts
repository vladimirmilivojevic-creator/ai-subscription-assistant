import type { LlmClient } from "../llm/client";
import { EMPTY_RECORDINGS } from "../llm/recorded";
import type { Variant } from "../llm/variants";
import { generatePlan } from "../onboarding/assistant";
import type { OnboardingPlan } from "../onboarding/plan-schema";
import { CHECKS, runChecks } from "./checks";
import type { EvalCase } from "./dataset";
import { judgePlan } from "./judge";

export type EvalResult = {
  caseId: string;
  variant: string;
  model: string;
  promptVersion: string;
  schemaValid: boolean;
  repaired: boolean;
  checksPassed: number;
  checksTotal: number;
  failedChecks: string[];
  judgeScore: number | null;
  judgeReason: string | null;
  latencyMs: number;
  costUsd: number;
  plan: OnboardingPlan | null;
};

/** One case x one variant: generate (no fallbacks), run the checks, ask the judge. */
export async function runCase(
  c: EvalCase,
  variant: Variant,
  client: LlmClient,
): Promise<EvalResult> {
  const base = {
    caseId: c.id,
    variant: variant.id,
    model: variant.model,
    promptVersion: variant.prompt,
  };
  try {
    const { plan, meta } = await generatePlan(c.answers, variant, {
      client,
      recordings: EMPTY_RECORDINGS,
      allowFallback: false,
    });
    const checks = runChecks(plan, c);
    const judge = await judgePlan(client, c.answers, plan);
    return {
      ...base,
      schemaValid: true,
      repaired: meta.repaired,
      checksPassed: checks.passed,
      checksTotal: checks.total,
      failedChecks: checks.failed,
      judgeScore: judge.score,
      judgeReason: judge.verdict?.reason ?? null,
      latencyMs: meta.latencyMs,
      costUsd: meta.costUsd,
      plan,
    };
  } catch (err) {
    return {
      ...base,
      schemaValid: false,
      repaired: false,
      checksPassed: 0,
      checksTotal: Object.keys(CHECKS).length,
      failedChecks: ["schema_valid"],
      judgeScore: null,
      judgeReason: err instanceof Error ? err.message.slice(0, 300) : "failed",
      latencyMs: 0,
      costUsd: 0,
      plan: null,
    };
  }
}

export type VariantSummary = {
  variant: string;
  model: string;
  promptVersion: string;
  cases: number;
  schemaValidRate: number;
  checksPassRate: number;
  judgeAvg: number | null;
  latencyP50Ms: number;
  latencyP95Ms: number;
  costPer1kUsd: number;
  failedChecks: Record<string, number>;
};

export type EvalSummary = { variants: VariantSummary[]; winner: string | null; rule: string };

export const WINNER_RULE =
  "Eligible: 100% valid JSON and at least 90% of checks passed. Best judge score wins; a variant within 0.2 points of the best that is cheaper wins instead.";

export function summarize(results: EvalResult[]): EvalSummary {
  const ids = [...new Set(results.map((r) => r.variant))];
  const variants = ids.map((id) => summarizeVariant(results.filter((r) => r.variant === id)));
  return { variants, winner: pickWinner(variants), rule: WINNER_RULE };
}

function summarizeVariant(rows: EvalResult[]): VariantSummary {
  const first = rows[0]!;
  const scores = rows.map((r) => r.judgeScore).filter((s): s is number => s !== null);
  const failedChecks: Record<string, number> = {};
  for (const name of rows.flatMap((r) => r.failedChecks))
    failedChecks[name] = (failedChecks[name] ?? 0) + 1;
  const latencies = rows.filter((r) => r.schemaValid).map((r) => r.latencyMs);
  return {
    variant: first.variant,
    model: first.model,
    promptVersion: first.promptVersion,
    cases: rows.length,
    schemaValidRate: round(rows.filter((r) => r.schemaValid).length / rows.length),
    checksPassRate: round(sumOf(rows, "checksPassed") / sumOf(rows, "checksTotal")),
    judgeAvg: scores.length ? round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    latencyP50Ms: percentile(latencies, 0.5),
    latencyP95Ms: percentile(latencies, 0.95),
    costPer1kUsd: round((sumOf(rows, "costUsd") / rows.length) * 1000, 4),
    failedChecks,
  };
}

export function pickWinner(variants: VariantSummary[]): string | null {
  const eligible = variants.filter(
    (v) => v.schemaValidRate === 1 && v.checksPassRate >= 0.9 && v.judgeAvg !== null,
  );
  if (!eligible.length) return null;
  const best = Math.max(...eligible.map((v) => v.judgeAvg!));
  const close = eligible.filter((v) => v.judgeAvg! >= best - 0.2);
  return close.reduce((a, b) => (b.costPer1kUsd < a.costPer1kUsd ? b : a)).variant;
}

/** CI quality gate for the variant that serves production traffic. */
export function gateFailures(summary: EvalSummary, prodVariant: string, minJudge = 3.5): string[] {
  const v = summary.variants.find((x) => x.variant === prodVariant);
  if (!v) return [`Production variant ${prodVariant} was not evaluated`];
  const failures: string[] = [];
  if (v.schemaValidRate < 1)
    failures.push(`${prodVariant}: valid JSON rate ${v.schemaValidRate} < 1`);
  if (v.checksPassRate < 0.9)
    failures.push(`${prodVariant}: checks pass rate ${v.checksPassRate} < 0.9`);
  if ((v.judgeAvg ?? 0) < minJudge)
    failures.push(`${prodVariant}: judge average ${v.judgeAvg} < ${minJudge}`);
  return failures;
}

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]!;
}

const round = (n: number, digits = 3) => Math.round(n * 10 ** digits) / 10 ** digits;
const sumOf = (rows: EvalResult[], key: "checksPassed" | "checksTotal" | "costUsd") =>
  rows.reduce((total, r) => total + r[key], 0);
