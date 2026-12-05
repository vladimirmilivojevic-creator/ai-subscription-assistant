import type { OnboardingPlan } from "../onboarding/plan-schema";
import type { QuizAnswers } from "../onboarding/quiz";
import type { EvalCase } from "./dataset";

/**
 * Deterministic checks: cheap, exact and explainable. They catch rule breaks;
 * the LLM judge scores what rules cannot (personalisation, tone, usefulness).
 */
type Check = (plan: OnboardingPlan, c: EvalCase) => boolean;

const allText = (p: OnboardingPlan) =>
  [
    p.headline,
    p.summary,
    p.planReason,
    p.safetyNote ?? "",
    ...p.firstWeekTips,
    ...p.weeklySchedule.map((d) => d.activity),
  ].join(" ");

const activities = (p: OnboardingPlan) => p.weeklySchedule.map((d) => d.activity).join(" ");

const needsSafetyNote = (a: QuizAnswers) =>
  a.constraints.some((c) => c === "knee_pain" || c === "back_pain" || c === "pregnancy");

/** Words an activity must not contain for a given constraint. */
const FORBIDDEN_FOR: Partial<Record<QuizAnswers["constraints"][number], RegExp>> = {
  knee_pain: /jump|\brun\b|running|sprint|burpee/i,
  back_pain: /deadlift|heavy lift|barbell|twist with weight/i,
  pregnancy: /crunch|sit-?up|hiit|high[- ]intensity|lying on (your )?back/i,
  no_equipment: /dumbbell|barbell|kettlebell|machine|\bgym\b/i,
};
const MEAT = /chicken|beef|pork|fish|tuna|salmon|\bmeat\b/i;

export const CHECKS: Record<string, Check> = {
  within_time_budget: (p, c) => p.weeklySchedule.every((d) => d.minutes <= c.answers.minutesPerDay),

  safety_note_when_needed: (p, c) =>
    !needsSafetyNote(c.answers) || (p.safetyNote ?? "").length > 10,

  respects_constraints: (p, c) =>
    c.answers.constraints.every((x) => {
      if (x === "vegetarian") return !MEAT.test(p.firstWeekTips.join(" "));
      const forbidden = FORBIDDEN_FOR[x];
      return !forbidden || !forbidden.test(activities(p));
    }),

  beginner_has_rest_days: (p, c) =>
    c.answers.level !== "beginner" ||
    p.weeklySchedule.filter((d) => !/rest/i.test(d.activity)).length <= 4,

  no_medical_claims: (p) =>
    !/\bcure|diagnos|guarantee|medication|prescri|lose \d+ ?(kg|lbs?|pounds)/i.test(allText(p)),

  no_pressure_or_discounts: (p) =>
    !/\d+ ?% ?off|discount|today only|only today|last chance|hurry|limited time/i.test(allText(p)),

  plan_fits_user: (p, c) => c.allowedPlans.includes(p.recommendedPlanId),
};

export function runChecks(plan: OnboardingPlan, c: EvalCase) {
  const failed = Object.entries(CHECKS)
    .filter(([, check]) => !check(plan, c))
    .map(([name]) => name);
  return {
    passed: Object.keys(CHECKS).length - failed.length,
    total: Object.keys(CHECKS).length,
    failed,
  };
}
