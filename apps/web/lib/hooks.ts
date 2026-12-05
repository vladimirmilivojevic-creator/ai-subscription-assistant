"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type {
  Answers,
  AutomationRun,
  EvalCase,
  EvalRun,
  EvalRunDetail,
  Health,
  PlanResponse,
  QuizConfig,
  TrafficStats,
} from "./types";

export const useHealth = () =>
  useQuery({
    queryKey: ["health"],
    queryFn: () => api<Health>("/health"),
    refetchInterval: 30_000,
    retry: 1,
  });

export const useQuiz = () =>
  useQuery({ queryKey: ["quiz"], queryFn: () => api<QuizConfig>("/v1/quiz") });

export const usePlan = () =>
  useMutation({
    mutationFn: (body: { answers: Answers; variant?: string }) =>
      api<PlanResponse>("/v1/onboarding/plan", { method: "POST", body: JSON.stringify(body) }),
  });

export const useEvalRuns = () =>
  useQuery({
    queryKey: ["eval-runs"],
    queryFn: () => api<{ runs: EvalRun[] }>("/v1/evals/runs").then((r) => r.runs),
  });

export const useEvalRun = (id: string | undefined) =>
  useQuery({
    queryKey: ["eval-run", id],
    queryFn: () => api<EvalRunDetail>(`/v1/evals/runs/${id}`),
    enabled: Boolean(id),
  });

export const useDataset = () =>
  useQuery({
    queryKey: ["dataset"],
    queryFn: () => api<{ cases: EvalCase[] }>("/v1/evals/dataset").then((r) => r.cases),
  });

export const useTraffic = () =>
  useQuery({ queryKey: ["traffic"], queryFn: () => api<TrafficStats>("/v1/stats/traffic?days=7") });

export const useAutomationRuns = () =>
  useQuery({
    queryKey: ["automation-runs"],
    queryFn: () => api<{ runs: AutomationRun[] }>("/v1/automation/runs").then((r) => r.runs),
  });
