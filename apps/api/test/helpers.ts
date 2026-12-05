import { createApp, type AppDeps } from "../src/app";
import { LlmError, type LlmClient, type LlmRequest, type LlmResponse } from "../src/llm/client";
import { EMPTY_RECORDINGS } from "../src/llm/recorded";
import type { OnboardingPlan } from "../src/onboarding/plan-schema";
import type { QuizAnswers } from "../src/onboarding/quiz";
import { memoryRateLimiter } from "../src/rate-limit";
import { createPgliteDb } from "../scripts/local-db";

export const ANSWERS: QuizAnswers = {
  goal: "reduce_stress",
  level: "beginner",
  minutesPerDay: 20,
  constraints: ["knee_pain"],
  coachingStyle: "gentle",
  ageGroup: "30-44",
  note: "",
};

export const PLAN: OnboardingPlan = {
  headline: "A calmer week in 20 minutes a day",
  summary:
    "Short walks, breathing and gentle mobility to lower stress without strain on your knees.",
  weeklySchedule: [
    { day: "Mon", activity: "Easy walk and box breathing", minutes: 20 },
    { day: "Tue", activity: "Rest day", minutes: 5 },
    { day: "Wed", activity: "Gentle mobility flow", minutes: 15 },
    { day: "Fri", activity: "Evening wind-down stretch", minutes: 15 },
  ],
  firstWeekTips: [
    "Put your shoes by the door the night before.",
    "Breathe in for 4, out for 6 when stress spikes.",
  ],
  recommendedPlanId: "starter_4w",
  planReason: "A four-week start fits a new habit and a small daily time budget.",
  safetyNote: "Check new activities with a physiotherapist because of your knee pain.",
};

export const planText = (plan: object = PLAN) =>
  `Here is the plan:\n\`\`\`json\n${JSON.stringify(plan)}\n\`\`\``;

export const response = (text: string, model = "m"): LlmResponse => ({
  text,
  model,
  inputTokens: 1000,
  outputTokens: 400,
  latencyMs: 1200,
});

/** A fake model: the handler returns a response or throws an error per call. */
export function scriptedClient(handler: (req: LlmRequest, call: number) => LlmResponse | Error) {
  const requests: LlmRequest[] = [];
  const client: LlmClient = {
    async complete(req) {
      requests.push(req);
      const out = handler(req, requests.length);
      if (out instanceof Error) throw out;
      return { ...out, model: req.model };
    },
  };
  return { client, requests };
}

export const rateLimited = () => new LlmError("rate_limited", "429 Too Many Requests", 1);

export async function testApp(overrides: Partial<AppDeps> = {}) {
  const { db, close } = await createPgliteDb();
  const deps: AppDeps = {
    db,
    llm: scriptedClient(() => response(planText())).client,
    recordings: EMPTY_RECORDINGS,
    limiter: memoryRateLimiter(100),
    config: {
      llmMode: "live",
      prodVariant: "small-v2",
      ingestKey: "test-key",
      allowedOrigins: ["http://localhost:3000"],
    },
    ...overrides,
  };
  const app = createApp();
  const request = (path: string, init: RequestInit = {}) => app.request(path, init, { deps });
  const post = (path: string, body: unknown, key?: string) =>
    request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(key ? { authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify(body),
    });
  return { deps, request, post, close };
}

/** Route tests assert on a few fields of each response, so response JSON is loosely typed here. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;
