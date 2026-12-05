import { z } from "zod";
import { SCREENS } from "./automation/classify";
import { OnboardingPlan } from "./onboarding/plan-schema";

/** Request bodies of the ingest routes (eval CLI and automation worker). */

const EvalResultBody = z.object({
  caseId: z.string(),
  variant: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  schemaValid: z.boolean(),
  repaired: z.boolean(),
  checksPassed: z.number().int().min(0),
  checksTotal: z.number().int().min(1),
  failedChecks: z.array(z.string()),
  judgeScore: z.number().min(1).max(5).nullable(),
  judgeReason: z.string().nullable(),
  latencyMs: z.number().int().min(0),
  costUsd: z.number().min(0),
  plan: OnboardingPlan.nullable(),
});

const VariantSummaryBody = z.object({
  variant: z.string(),
  model: z.string(),
  promptVersion: z.string(),
  cases: z.number().int(),
  schemaValidRate: z.number(),
  checksPassRate: z.number(),
  judgeAvg: z.number().nullable(),
  latencyP50Ms: z.number(),
  latencyP95Ms: z.number(),
  costPer1kUsd: z.number(),
  failedChecks: z.record(z.string(), z.number()),
});

export const EvalRunBody = z.object({
  mode: z.enum(["live", "recorded"]),
  datasetVersion: z.string(),
  gitSha: z.string().nullable(),
  summary: z.object({
    variants: z.array(VariantSummaryBody),
    winner: z.string().nullable(),
    rule: z.string(),
  }),
  results: z.array(EvalResultBody).max(500),
});

export const AutomationRunBody = z.object({
  trigger: z.enum(["schedule", "ci", "manual"]),
  targetUrl: z.url(),
  funnelVariant: z.enum(["a", "b"]),
  workerVersion: z.string().max(40),
  status: z.enum(["passed", "failed"]),
  durationMs: z.number().int().min(0),
  retries: z.number().int().min(0),
  error: z.string().max(1000).nullable(),
  steps: z
    .array(
      z.object({
        position: z.number().int().min(0),
        screen: z.enum(SCREENS),
        detectedBy: z.enum(["marker", "keywords", "model"]),
        action: z.string().max(200),
        selector: z.string().max(200).nullable(),
        attempts: z.number().int().min(1),
        durationMs: z.number().int().min(0),
        ok: z.boolean(),
      }),
    )
    .max(50),
});
