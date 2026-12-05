import {
  completeWithRetry,
  fingerprint,
  toLlmError,
  LlmError,
  type ChatMessage,
  type LlmClient,
} from "../llm/client";
import { costUsd } from "../llm/pricing";
import type { Recordings } from "../llm/recorded";
import type { Variant } from "../llm/variants";
import { closestCase } from "../evals/dataset";
import { OnboardingPlan, parseJsonOutput } from "./plan-schema";
import { buildPlanPrompt, repairMessage } from "./prompts";
import type { QuizAnswers } from "./quiz";

export type CallStatus = "ok" | "invalid_output" | LlmError["kind"];

/** One row per model call; stored in llm_calls for cost, latency and fallback stats. */
export type CallLog = {
  feature: "onboarding";
  variant: string;
  model: string;
  promptVersion: string;
  status: CallStatus;
  attempts: number;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export type PlanSource = "primary" | "fallback_model" | "recorded_persona";

export type PlanMeta = {
  variant: string;
  promptVersion: string;
  model: string | null;
  source: PlanSource;
  repaired: boolean;
  personaId: string | null;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export type PlanResult = { plan: OnboardingPlan; meta: PlanMeta; calls: CallLog[] };

export type AssistantDeps = {
  client: LlmClient;
  recordings: Recordings;
  /** Evals turn fallbacks off: a variant must be measured on its own output. */
  allowFallback?: boolean;
};

const MAX_TOKENS = 900;
const TEMPERATURE = 0.3;

/**
 * Quiz answers -> validated plan. Order of defence:
 * 1. primary model (one retry on rate limit),
 * 2. one repair call if the JSON fails Zod validation,
 * 3. the variant's fallback model,
 * 4. the recorded plan of the closest persona, so the funnel never shows an error page.
 */
export async function generatePlan(
  answers: QuizAnswers,
  variant: Variant,
  deps: AssistantDeps,
): Promise<PlanResult> {
  const calls: CallLog[] = [];

  async function call(model: string, messages: ChatMessage[]) {
    const started = Date.now();
    const log: CallLog = {
      feature: "onboarding",
      variant: variant.id,
      model,
      promptVersion: variant.prompt,
      status: "ok",
      attempts: 1,
      latencyMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
    calls.push(log);
    try {
      const { response, attempts } = await completeWithRetry(deps.client, {
        model,
        messages,
        maxTokens: MAX_TOKENS,
        temperature: TEMPERATURE,
        feature: "onboarding",
      });
      Object.assign(log, {
        attempts,
        latencyMs: response.latencyMs,
        inputTokens: response.inputTokens,
        outputTokens: response.outputTokens,
        costUsd: costUsd(model, response.inputTokens, response.outputTokens),
      });
      return { response, log };
    } catch (err) {
      const error = toLlmError(err);
      Object.assign(log, { status: error.kind, latencyMs: Date.now() - started });
      throw error;
    }
  }

  async function tryModel(model: string) {
    const messages = buildPlanPrompt(variant.prompt, answers);
    const first = await call(model, messages);
    const parsed = parseJsonOutput(first.response.text, OnboardingPlan);
    if (parsed.ok) return { plan: parsed.value, repaired: false };

    first.log.status = "invalid_output";
    const repair = await call(model, [
      ...messages,
      { role: "assistant", content: first.response.text },
      repairMessage(parsed.error),
    ]);
    const repaired = parseJsonOutput(repair.response.text, OnboardingPlan);
    if (repaired.ok) return { plan: repaired.value, repaired: true };
    repair.log.status = "invalid_output";
    throw new LlmError("unavailable", `Invalid output after repair: ${repaired.error}`);
  }

  const result = (
    plan: OnboardingPlan,
    model: string | null,
    source: PlanSource,
    repaired: boolean,
    personaId: string | null = null,
  ): PlanResult => ({
    plan,
    calls,
    meta: {
      variant: variant.id,
      promptVersion: variant.prompt,
      model,
      source,
      repaired,
      personaId,
      latencyMs: sum(calls, "latencyMs"),
      inputTokens: sum(calls, "inputTokens"),
      outputTokens: sum(calls, "outputTokens"),
      costUsd: sum(calls, "costUsd"),
    },
  });

  let lastError: LlmError;
  try {
    const out = await tryModel(variant.model);
    return result(out.plan, variant.model, "primary", out.repaired);
  } catch (err) {
    lastError = toLlmError(err);
  }
  if (deps.allowFallback === false) throw lastError;

  // A second model cannot help when the daily quota is gone or we are replaying recordings.
  if (lastError.kind !== "quota_exhausted" && lastError.kind !== "no_recording") {
    try {
      const out = await tryModel(variant.fallbackModel);
      return result(out.plan, variant.fallbackModel, "fallback_model", out.repaired);
    } catch (err) {
      lastError = toLlmError(err);
    }
  }

  const persona = await recordedPersonaPlan(answers, variant, deps.recordings);
  if (persona)
    return result(persona.plan, persona.model, "recorded_persona", false, persona.personaId);
  throw lastError;
}

/** Plan that the variant's model produced for the closest eval persona during the last live run. */
export async function recordedPersonaPlan(
  answers: QuizAnswers,
  variant: Variant,
  recordings: Recordings,
) {
  const persona = closestCase(answers);
  const messages = buildPlanPrompt(variant.prompt, persona.answers);
  for (const model of [variant.model, variant.fallbackModel]) {
    const entry = recordings.entries[await fingerprint(model, messages)];
    const parsed = entry && parseJsonOutput(entry.text, OnboardingPlan);
    if (parsed && parsed.ok) return { plan: parsed.value, model, personaId: persona.id };
  }
  return null;
}

function sum(calls: CallLog[], key: "latencyMs" | "inputTokens" | "outputTokens" | "costUsd") {
  return calls.reduce((total, c) => total + c[key], 0);
}
