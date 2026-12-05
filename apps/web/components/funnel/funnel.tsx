"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ErrorNote } from "@/components/ui";
import { usePlan, useQuiz } from "@/lib/hooks";
import type { Answers, QuizQuestion } from "@/lib/types";
import { Paywall } from "./paywall";
import { PlanView } from "./plan-view";

type Screen = "landing" | "quiz_question" | "loading" | "result" | "paywall" | "checkout" | "error";

/**
 * Layout A has stable data-screen / data-testid markers. Layout B simulates a
 * redesign: no markers and different button copy. The automation worker must
 * get through both.
 */
const COPY = {
  a: {
    start: "Take the quiz",
    next: "Continue",
    step: "Question",
    seePlans: "See my plans",
    trial: "Start my 7-day trial",
  },
  b: {
    start: "Get started",
    next: "Next",
    step: "Step",
    seePlans: "Choose a plan",
    trial: "Start your 7-day trial",
  },
};

export function Funnel() {
  const params = useSearchParams();
  const layout = params.get("layout") === "b" ? "b" : "a";
  const copy = COPY[layout];
  const variant = params.get("variant") ?? undefined;

  const quiz = useQuiz();
  const plan = usePlan();
  const [screen, setScreen] = useState<Screen>("landing");
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({ constraints: [], note: "" });

  // Markers exist only in layout A.
  const marker = (name: Screen): Record<string, string> =>
    layout === "a" ? { "data-screen": name } : {};
  const testId = (id: string): Record<string, string> =>
    layout === "a" ? { "data-testid": id } : {};

  function requestPlan(withVariant = variant) {
    setScreen("loading");
    plan.mutate(
      { answers, variant: withVariant },
      { onSuccess: () => setScreen("result"), onError: () => setScreen("error") },
    );
  }

  if (quiz.isLoading) return <p className="text-zinc-500">Loading…</p>;
  if (quiz.isError || !quiz.data) {
    return (
      <div {...marker("error")}>
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <ErrorNote message="The quiz could not load. The API may be waking up; refresh in a few seconds." />
      </div>
    );
  }

  const { questions } = quiz.data;
  const question = questions[index]!;

  if (screen === "landing") {
    return (
      <div {...marker("landing")} className="space-y-6 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Build a habit that fits your life</h1>
        <p className="text-zinc-600">
          Answer {questions.length} quick questions and get a personalised starter week from your AI
          coach.
        </p>
        <button
          {...testId("start-quiz")}
          onClick={() => setScreen("quiz_question")}
          className={PRIMARY}
        >
          {copy.start}
        </button>
      </div>
    );
  }

  if (screen === "quiz_question") {
    const isLast = index === questions.length - 1;
    const answered = question.kind !== "single" || answers[question.id] !== undefined;
    return (
      <div {...marker("quiz_question")} className="space-y-6">
        <Progress current={index + 1} total={questions.length} label={copy.step} />
        <h1 className="text-2xl font-semibold">{question.title}</h1>
        <QuestionInput question={question} answers={answers} onChange={setAnswers} />
        <button
          {...testId("continue")}
          disabled={!answered}
          onClick={() => (isLast ? requestPlan() : setIndex(index + 1))}
          className={PRIMARY}
        >
          {copy.next}
        </button>
      </div>
    );
  }

  if (screen === "loading") {
    return (
      <div {...marker("loading")} className="space-y-4 py-10 text-center" aria-busy>
        <h1 className="text-2xl font-semibold">Building your plan…</h1>
        <p className="text-zinc-500">The AI coach is reading your answers.</p>
        <div className="mx-auto h-1 w-48 overflow-hidden rounded bg-zinc-200">
          <div className="h-full w-1/2 animate-pulse bg-series" />
        </div>
      </div>
    );
  }

  if (screen === "error" || !plan.data) {
    return (
      <div {...marker("error")} className="space-y-4">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <ErrorNote message={plan.error?.message ?? "No plan was returned."} />
        <button onClick={() => requestPlan()} className={PRIMARY}>
          Try again
        </button>
      </div>
    );
  }

  if (screen === "result") {
    return (
      <div {...marker("result")}>
        <PlanView
          response={plan.data}
          variants={quiz.data.variants.map((v) => v.id)}
          onRegenerate={(id) => requestPlan(id)}
        />
        <button
          {...testId("see-plans")}
          onClick={() => setScreen("paywall")}
          className={`${PRIMARY} mt-8`}
        >
          {copy.seePlans}
        </button>
      </div>
    );
  }

  if (screen === "paywall") {
    return (
      <div {...marker("paywall")}>
        <Paywall
          plans={quiz.data.plans}
          recommendedId={plan.data.plan.recommendedPlanId}
          trialTerms={plan.data.trialTerms}
          cta={copy.trial}
          ctaProps={testId("start-trial")}
          onStart={() => setScreen("checkout")}
        />
      </div>
    );
  }

  return (
    <div {...marker("checkout")} className="space-y-4 text-center">
      <h1 className="text-2xl font-semibold">Demo checkout</h1>
      <p className="text-zinc-600">
        No payment is taken. In production the payment provider&apos;s page opens here.
      </p>
      <div className="flex justify-center gap-3">
        <button
          onClick={() => {
            setIndex(0);
            setAnswers({ constraints: [], note: "" });
            setScreen("landing");
          }}
          className={SECONDARY}
        >
          Start over
        </button>
        <Link href="/evals" className={PRIMARY}>
          See how the AI is evaluated
        </Link>
      </div>
    </div>
  );
}

const PRIMARY =
  "inline-flex items-center justify-center rounded-lg bg-zinc-900 px-5 py-3 font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-300";
const SECONDARY =
  "rounded-lg border border-black/15 bg-white px-5 py-3 font-medium hover:bg-zinc-50";

function Progress({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-zinc-500">
        {label} {current} of {total}
      </p>
      <div className="h-1.5 rounded-full bg-zinc-200">
        <div
          className="h-full rounded-full bg-series"
          style={{ width: `${(current / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

function QuestionInput({
  question,
  answers,
  onChange,
}: {
  question: QuizQuestion;
  answers: Answers;
  onChange: (next: Answers) => void;
}) {
  if (question.kind === "text") {
    return (
      <label className="block space-y-2">
        <span className="text-sm text-zinc-500">Optional, up to 280 characters</span>
        <textarea
          value={String(answers.note ?? "")}
          maxLength={280}
          rows={4}
          onChange={(e) => onChange({ ...answers, note: e.target.value })}
          className="w-full rounded-lg border border-black/15 bg-white p-3"
          placeholder="e.g. I travel a lot for work"
        />
      </label>
    );
  }

  const multi = question.kind === "multi";
  const selected = (value: string | number) =>
    multi
      ? ((answers[question.id] as string[]) ?? []).includes(String(value))
      : answers[question.id] === value;

  function toggle(value: string | number) {
    if (!multi) return onChange({ ...answers, [question.id]: value });
    const current = (answers[question.id] as string[]) ?? [];
    const next = current.includes(String(value))
      ? current.filter((v) => v !== value)
      : [...current, String(value)];
    onChange({ ...answers, [question.id]: next });
  }

  return (
    <div
      role={multi ? "group" : "radiogroup"}
      aria-label={question.title}
      className="grid gap-3 sm:grid-cols-2"
    >
      {question.options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role={multi ? "checkbox" : "radio"}
          aria-checked={selected(option.value)}
          onClick={() => toggle(option.value)}
          className={`rounded-lg border px-4 py-3 text-left transition ${
            selected(option.value)
              ? "border-series bg-blue-50 font-medium"
              : "border-black/15 bg-white hover:border-zinc-400"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
