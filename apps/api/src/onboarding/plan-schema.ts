import { z } from "zod";
import { PLAN_IDS } from "./quiz";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** The structured output every model and prompt variant must return. */
export const OnboardingPlan = z.object({
  headline: z.string().min(10).max(90),
  summary: z.string().min(40).max(500),
  weeklySchedule: z
    .array(
      z.object({
        day: z.enum(DAYS),
        activity: z.string().min(3).max(80),
        minutes: z.number().int().min(0).max(60).describe("0 on a rest day"),
      }),
    )
    .min(3)
    .max(7),
  firstWeekTips: z.array(z.string().min(5).max(160)).min(2).max(4),
  recommendedPlanId: z.enum(PLAN_IDS),
  planReason: z.string().min(20).max(300),
  safetyNote: z.string().max(240).nullable(),
});
export type OnboardingPlan = z.infer<typeof OnboardingPlan>;

/** JSON Schema of the plan, pasted into prompts so every model sees the same contract. */
export const PLAN_JSON_SCHEMA = JSON.stringify(z.toJSONSchema(OnboardingPlan));

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Models often wrap JSON in prose or ```json fences. Take the outermost {...}
 * block, parse it and validate it. The error string is short on purpose: it is
 * sent back to the model in the repair prompt.
 */
export function parseJsonOutput<T>(text: string, schema: z.ZodType<T>): ParseResult<T> {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start)
    return { ok: false, error: "No JSON object found in the output." };

  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { ok: false, error: "Output is not valid JSON." };
  }

  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const issues = result.error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
  return { ok: false, error: issues.join("; ") };
}
