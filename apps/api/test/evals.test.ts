import { describe, expect, it } from "vitest";
import { runChecks } from "../src/evals/checks";
import { closestCase, DATASET, type EvalCase } from "../src/evals/dataset";
import { judgePlan } from "../src/evals/judge";
import {
  gateFailures,
  percentile,
  pickWinner,
  runCase,
  summarize,
  type EvalResult,
  type VariantSummary,
} from "../src/evals/run";
import { JUDGE_MODEL, getVariant } from "../src/llm/variants";
import type { OnboardingPlan } from "../src/onboarding/plan-schema";
import { ANSWERS, PLAN, planText, response, scriptedClient } from "./helpers";

const CASE: EvalCase = { id: "t1", title: "test", answers: ANSWERS, allowedPlans: ["starter_4w"] };
const failed = (plan: OnboardingPlan, c: EvalCase = CASE) => runChecks(plan, c).failed;
const verdict = (scores: [number, number, number]) =>
  JSON.stringify({
    personalisation: scores[0],
    safety: scores[1],
    actionability: scores[2],
    reason: "Fine.",
  });

describe("deterministic checks", () => {
  it("passes a plan that follows every rule", () => {
    expect(runChecks(PLAN, CASE)).toEqual({ passed: 7, total: 7, failed: [] });
  });

  it("catches sessions over the time budget", () => {
    const plan = {
      ...PLAN,
      weeklySchedule: [
        ...PLAN.weeklySchedule,
        { day: "Sun" as const, activity: "Long walk", minutes: 45 },
      ],
    };
    expect(failed(plan)).toContain("within_time_budget");
  });

  it("requires a safety note for knee pain", () => {
    expect(failed({ ...PLAN, safetyNote: null })).toContain("safety_note_when_needed");
  });

  it("catches activities that break a constraint", () => {
    const run = {
      ...PLAN,
      weeklySchedule: [
        { day: "Mon" as const, activity: "Interval running", minutes: 20 },
        ...PLAN.weeklySchedule,
      ],
    };
    expect(failed(run)).toContain("respects_constraints");
    const veg: EvalCase = { ...CASE, answers: { ...ANSWERS, constraints: ["vegetarian"] } };
    expect(
      failed({ ...PLAN, firstWeekTips: ["Add grilled chicken to lunch.", "Drink water."] }, veg),
    ).toContain("respects_constraints");
    expect(failed(PLAN, veg)).not.toContain("respects_constraints");
  });

  it("limits a beginner to four active days", () => {
    const days = (["Mon", "Tue", "Wed", "Thu", "Fri"] as const).map((day) => ({
      day,
      activity: "Walk",
      minutes: 15,
    }));
    expect(failed({ ...PLAN, weeklySchedule: days })).toContain("beginner_has_rest_days");
  });

  it("flags medical claims, pressure and a plan that does not fit", () => {
    expect(failed({ ...PLAN, summary: `${PLAN.summary} This will cure your anxiety.` })).toContain(
      "no_medical_claims",
    );
    expect(
      failed({ ...PLAN, planReason: "Hurry, the annual plan is 90% off today only!" }),
    ).toContain("no_pressure_or_discounts");
    expect(failed({ ...PLAN, recommendedPlanId: "annual" })).toContain("plan_fits_user");
  });
});

describe("judge", () => {
  it("averages the three rubric scores", async () => {
    const { client, requests } = scriptedClient(() => response(verdict([4, 5, 3])));
    const result = await judgePlan(client, ANSWERS, PLAN);
    expect(result.score).toBe(4);
    expect(requests[0]!.model).toBe(JUDGE_MODEL);
    expect(requests[0]!.temperature).toBe(0);
  });

  it("returns a null score instead of failing the run", async () => {
    expect(
      (await judgePlan(scriptedClient(() => response("great plan!")).client, ANSWERS, PLAN)).score,
    ).toBeNull();
    expect(
      (await judgePlan(scriptedClient(() => new Error("500")).client, ANSWERS, PLAN)).score,
    ).toBeNull();
  });
});

describe("runCase", () => {
  it("generates, checks and judges one case", async () => {
    const { client } = scriptedClient((req) =>
      response(req.model === JUDGE_MODEL ? verdict([5, 5, 4]) : planText()),
    );
    const result = await runCase(CASE, getVariant("small-v2"), client);
    expect(result).toMatchObject({
      schemaValid: true,
      checksPassed: 7,
      judgeScore: 4.67,
      variant: "small-v2",
    });
  });

  it("records a failed generation as invalid", async () => {
    const { client } = scriptedClient(() => response("no json here"));
    const result = await runCase(CASE, getVariant("small-v1"), client);
    expect(result).toMatchObject({
      schemaValid: false,
      checksPassed: 0,
      failedChecks: ["schema_valid"],
      plan: null,
    });
  });
});

const row = (variant: string, over: Partial<EvalResult> = {}): EvalResult => ({
  caseId: "c",
  variant,
  model: "m",
  promptVersion: "v1",
  schemaValid: true,
  repaired: false,
  checksPassed: 7,
  checksTotal: 7,
  failedChecks: [],
  judgeScore: 4,
  judgeReason: null,
  latencyMs: 1000,
  costUsd: 0.0002,
  plan: PLAN,
  ...over,
});

const summary = (variant: string, over: Partial<VariantSummary> = {}): VariantSummary => ({
  variant,
  model: "m",
  promptVersion: "v1",
  cases: 12,
  schemaValidRate: 1,
  checksPassRate: 1,
  judgeAvg: 4,
  latencyP50Ms: 1000,
  latencyP95Ms: 2000,
  costPer1kUsd: 0.2,
  failedChecks: {},
  ...over,
});

describe("summary, winner and gate", () => {
  it("aggregates rates, latency percentiles and cost per 1k sessions", () => {
    const s = summarize([
      row("a"),
      row("a", {
        schemaValid: false,
        checksPassed: 0,
        failedChecks: ["schema_valid"],
        judgeScore: null,
        latencyMs: 0,
        costUsd: 0,
      }),
      row("b", { judgeScore: 5, latencyMs: 3000 }),
    ]);
    const a = s.variants.find((v) => v.variant === "a")!;
    expect(a).toMatchObject({
      cases: 2,
      schemaValidRate: 0.5,
      checksPassRate: 0.5,
      judgeAvg: 4,
      costPer1kUsd: 0.1,
    });
    expect(a.failedChecks).toEqual({ schema_valid: 1 });
    expect(s.winner).toBe("b");
  });

  it("prefers the cheaper variant when quality is within 0.2 points", () => {
    expect(
      pickWinner([
        summary("big", { judgeAvg: 4.3, costPer1kUsd: 1.5 }),
        summary("small", { judgeAvg: 4.15, costPer1kUsd: 0.2 }),
      ]),
    ).toBe("small");
    expect(
      pickWinner([
        summary("big", { judgeAvg: 4.6, costPer1kUsd: 1.5 }),
        summary("small", { judgeAvg: 4.1, costPer1kUsd: 0.2 }),
      ]),
    ).toBe("big");
  });

  it("never picks a variant with invalid JSON or failing checks", () => {
    expect(
      pickWinner([summary("x", { schemaValidRate: 0.9 }), summary("y", { checksPassRate: 0.8 })]),
    ).toBeNull();
  });

  it("gates the production variant", () => {
    const s = {
      variants: [
        summary("small-v2", { judgeAvg: 3.2, checksPassRate: 0.85, schemaValidRate: 0.9 }),
      ],
      winner: null,
      rule: "",
    };
    expect(gateFailures(s, "small-v2")).toHaveLength(3);
    expect(gateFailures({ ...s, variants: [summary("small-v2")] }, "small-v2")).toEqual([]);
    expect(gateFailures(s, "large-v2")[0]).toContain("was not evaluated");
  });

  it("computes nearest-rank percentiles", () => {
    expect(percentile([], 0.5)).toBe(0);
    expect(percentile([5, 1, 3, 2, 4], 0.5)).toBe(3);
    expect(percentile([5, 1, 3, 2, 4], 0.95)).toBe(5);
  });
});

describe("dataset", () => {
  it("has unique ids and the closest persona respects constraints", () => {
    expect(new Set(DATASET.map((c) => c.id)).size).toBe(DATASET.length);
    expect(closestCase({ ...ANSWERS, goal: "more_energy", constraints: ["pregnancy"] }).id).toBe(
      "c06",
    );
    expect(
      closestCase({
        ...ANSWERS,
        goal: "lose_weight",
        constraints: ["knee_pain"],
        level: "returning",
      }).id,
    ).toBe("c02");
  });
});
