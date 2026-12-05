/** Shapes returned by the Hono API (apps/api). */

export type QuizQuestion = {
  id: string;
  title: string;
  kind: "single" | "multi" | "text";
  options: { value: string | number; label: string }[];
};

export type CatalogPlan = {
  id: string;
  name: string;
  weeks: number;
  priceUsd: number;
  bestFor: string;
};

export type Variant = { id: string; model: string; prompt: string; fallbackModel: string };

export type QuizConfig = {
  questions: QuizQuestion[];
  plans: CatalogPlan[];
  trialTerms: string;
  prodVariant: string;
  variants: Variant[];
};

export type Answers = Record<string, string | number | string[]>;

export type OnboardingPlan = {
  headline: string;
  summary: string;
  weeklySchedule: { day: string; activity: string; minutes: number }[];
  firstWeekTips: string[];
  recommendedPlanId: string;
  planReason: string;
  safetyNote: string | null;
};

export type PlanMeta = {
  variant: string;
  promptVersion: string;
  model: string | null;
  source: "primary" | "fallback_model" | "recorded_persona";
  repaired: boolean;
  personaId: string | null;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export type PlanResponse = { plan: OnboardingPlan; meta: PlanMeta; trialTerms: string };

export type Health = {
  status: "ok" | "degraded";
  database: "ok" | "error";
  llmMode: "live" | "recorded";
  prodVariant: string;
  recordingsFrom: string | null;
};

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

export type EvalRun = {
  id: string;
  createdAt: string;
  mode: "live" | "recorded";
  datasetVersion: string;
  gitSha: string | null;
  winner: string | null;
  summary: { variants: VariantSummary[]; winner: string | null; rule: string };
};

export type EvalResult = {
  caseId: string;
  variant: string;
  model: string;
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

export type EvalRunDetail = EvalRun & { results: EvalResult[] };

export type EvalCase = { id: string; title: string; answers: Answers; allowedPlans: string[] };

export type AutomationStep = {
  position: number;
  screen: string;
  detectedBy: "marker" | "keywords" | "model";
  action: string;
  selector: string | null;
  attempts: number;
  durationMs: number;
  ok: boolean;
};

export type AutomationRun = {
  id: string;
  createdAt: string;
  trigger: string;
  targetUrl: string;
  funnelVariant: "a" | "b";
  workerVersion: string;
  status: "passed" | "failed";
  durationMs: number;
  retries: number;
  error: string | null;
  steps: AutomationStep[];
};

export type TrafficStats = {
  days: number;
  variants: {
    variant: string;
    sessions: number;
    primary: number;
    fallbackModel: number;
    recordedPersona: number;
    latencyP50Ms: number;
    latencyP95Ms: number;
    avgCostUsd: number;
  }[];
  calls: { model: string; status: string; calls: number; avgLatencyMs: number; costUsd: number }[];
};
