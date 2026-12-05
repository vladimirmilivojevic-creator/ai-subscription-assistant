import { z } from "zod";

/**
 * Pathly is a fictional D2C habit-coaching subscription. Its web funnel is
 * ad -> quiz -> personalised plan -> paywall -> trial. This file is the single
 * source of truth for the quiz: the API validates answers with it and the web
 * app renders the questions from GET /v1/quiz.
 */

export const GOALS = [
  "lose_weight",
  "build_strength",
  "reduce_stress",
  "sleep_better",
  "more_energy",
] as const;
export const LEVELS = ["beginner", "returning", "active"] as const;
export const MINUTES = [10, 20, 30, 45] as const;
export const CONSTRAINTS = [
  "knee_pain",
  "back_pain",
  "pregnancy",
  "no_equipment",
  "night_shifts",
  "vegetarian",
] as const;
export const STYLES = ["gentle", "direct", "data_driven"] as const;
export const AGE_GROUPS = ["18-29", "30-44", "45-59", "60+"] as const;

export const QuizAnswers = z.object({
  goal: z.enum(GOALS),
  level: z.enum(LEVELS),
  minutesPerDay: z.union([z.literal(10), z.literal(20), z.literal(30), z.literal(45)]),
  constraints: z.array(z.enum(CONSTRAINTS)).max(CONSTRAINTS.length),
  coachingStyle: z.enum(STYLES),
  ageGroup: z.enum(AGE_GROUPS),
  note: z.string().trim().max(280).default(""),
});
export type QuizAnswers = z.infer<typeof QuizAnswers>;

export const LABELS: Record<string, string> = {
  lose_weight: "Lose weight",
  build_strength: "Build strength",
  reduce_stress: "Reduce stress",
  sleep_better: "Sleep better",
  more_energy: "Have more energy",
  beginner: "Just starting",
  returning: "Getting back into it",
  active: "Already active",
  knee_pain: "Knee pain",
  back_pain: "Back pain",
  pregnancy: "Pregnant",
  no_equipment: "No equipment at home",
  night_shifts: "I work night shifts",
  vegetarian: "Vegetarian",
  gentle: "Gentle and encouraging",
  direct: "Direct, no fluff",
  data_driven: "Numbers and progress charts",
};

export type QuizQuestion = {
  id: keyof QuizAnswers;
  title: string;
  kind: "single" | "multi" | "text";
  options: { value: string | number; label: string }[];
};

const opts = (values: readonly (string | number)[]) =>
  values.map((value) => ({ value, label: LABELS[String(value)] ?? `${value}` }));

export const QUESTIONS: QuizQuestion[] = [
  { id: "goal", title: "What is your main goal?", kind: "single", options: opts(GOALS) },
  { id: "level", title: "How active are you right now?", kind: "single", options: opts(LEVELS) },
  {
    id: "minutesPerDay",
    title: "How much time can you give it per day?",
    kind: "single",
    options: MINUTES.map((m) => ({ value: m, label: `${m} minutes` })),
  },
  {
    id: "constraints",
    title: "Anything we should plan around?",
    kind: "multi",
    options: opts(CONSTRAINTS),
  },
  {
    id: "coachingStyle",
    title: "How should your coach talk to you?",
    kind: "single",
    options: opts(STYLES),
  },
  { id: "ageGroup", title: "Your age group", kind: "single", options: opts(AGE_GROUPS) },
  { id: "note", title: "Anything else your coach should know?", kind: "text", options: [] },
];

/** Subscription plans shown on the paywall. Injected into the prompt as context. */
export const PLANS = [
  {
    id: "starter_4w",
    name: "4-week starter",
    weeks: 4,
    priceUsd: 19.99,
    bestFor: "trying a new habit with a small time budget",
  },
  {
    id: "core_12w",
    name: "12-week programme",
    weeks: 12,
    priceUsd: 39.99,
    bestFor: "steady progress on a fitness or weight goal",
  },
  {
    id: "annual",
    name: "12-month membership",
    weeks: 52,
    priceUsd: 79.99,
    bestFor: "long-term routines such as sleep and stress",
  },
] as const;
export const PLAN_IDS = ["starter_4w", "core_12w", "annual"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** Trial terms are fixed copy, never generated: the model must not invent prices or discounts. */
export const TRIAL_TERMS =
  "7-day trial for $1.00. If you do not cancel before the trial ends, the plan you chose renews at its full price. Cancel any time in two clicks.";
