import { z } from "zod";
import { completeWithRetry, type LlmClient } from "../llm/client";
import { MODELS } from "../llm/variants";
import { parseJsonOutput } from "../onboarding/plan-schema";

/** Screens of a web funnel that the automation worker knows how to handle. */
export const SCREENS = [
  "landing",
  "quiz_question",
  "loading",
  "result",
  "paywall",
  "checkout",
  "error",
  "unknown",
] as const;
export type Screen = (typeof SCREENS)[number];

const Classification = z.object({ screen: z.enum(SCREENS), confidence: z.number().min(0).max(1) });
export type Classification = z.infer<typeof Classification>;

export const CLASSIFY_PROMPT = `You classify screens of a subscription web funnel from their visible text.
Screens:
- landing: intro page with a button to start the quiz
- quiz_question: one question with answer options
- loading: the app is preparing a plan
- result: a personalised plan is shown
- paywall: subscription plans with prices and trial terms
- checkout: payment or order confirmation step
- error: an error message
- unknown: none of the above
Reply with JSON only: {"screen": "<one of the screens>", "confidence": <0..1>}`;

/**
 * Model-based screen classification for flows whose markup changes without
 * notice (A/B tests, redesigns). The worker calls it only when the page has no
 * stable marker. Any failure returns "unknown" so the worker can use its own
 * keyword rules.
 */
export async function classifyScreen(client: LlmClient, text: string): Promise<Classification> {
  const snippet = text.replace(/\s+/g, " ").trim().slice(0, 1500);
  try {
    const { response } = await completeWithRetry(client, {
      model: MODELS.small,
      temperature: 0,
      maxTokens: 60,
      feature: "classify",
      messages: [
        { role: "system", content: CLASSIFY_PROMPT },
        { role: "user", content: snippet },
      ],
    });
    const parsed = parseJsonOutput(response.text, Classification);
    if (parsed.ok) return parsed.value;
  } catch {
    // reported as unknown below
  }
  return { screen: "unknown", confidence: 0 };
}
