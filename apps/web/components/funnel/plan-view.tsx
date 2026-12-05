"use client";

import { useState } from "react";
import { ms, shortModel, usd } from "@/lib/format";
import type { PlanResponse } from "@/lib/types";

const SOURCE_LABEL = {
  primary: "Primary model",
  fallback_model: "Fallback model (the primary failed)",
  recorded_persona: "Recorded response (demo mode)",
};

export function PlanView({
  response,
  variants,
  onRegenerate,
}: {
  response: PlanResponse;
  variants: string[];
  onRegenerate: (variant: string) => void;
}) {
  const { plan, meta } = response;
  const [variant, setVariant] = useState(meta.variant);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <div className="space-y-6">
        <p className="text-sm font-medium text-series">Your personal plan</p>
        <h1 className="text-3xl font-semibold tracking-tight">{plan.headline}</h1>
        <p className="text-zinc-700">{plan.summary}</p>
        {plan.safetyNote && (
          <p
            role="note"
            className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
          >
            <span aria-hidden>⚠ </span>
            {plan.safetyNote}
          </p>
        )}

        <div>
          <h2 className="font-semibold">Your first week</h2>
          <ul className="mt-3 divide-y divide-black/5 rounded-xl border border-black/10 bg-white">
            {plan.weeklySchedule.map((day) => (
              <li key={day.day + day.activity} className="flex items-center gap-4 px-4 py-3">
                <span className="w-10 font-mono text-sm text-zinc-500">{day.day}</span>
                <span className="flex-1">{day.activity}</span>
                <span className="text-sm tabular-nums text-zinc-500">{day.minutes} min</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="font-semibold">Tips for the first days</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-zinc-700">
            {plan.firstWeekTips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>

        <p className="text-sm text-zinc-600">
          <span className="font-medium text-zinc-900">
            Why we suggest {plan.recommendedPlanId.replace("_", " ")}:
          </span>{" "}
          {plan.planReason}
        </p>
      </div>

      <aside className="h-fit space-y-3 rounded-xl border border-black/10 bg-white p-4 text-sm">
        <h2 className="font-semibold">How this plan was made</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          <dt className="text-zinc-500">Source</dt>
          <dd>{SOURCE_LABEL[meta.source]}</dd>
          {meta.personaId && (
            <>
              <dt className="text-zinc-500">Persona</dt>
              <dd>closest eval case {meta.personaId}</dd>
            </>
          )}
          <dt className="text-zinc-500">Variant</dt>
          <dd className="font-mono">{meta.variant}</dd>
          <dt className="text-zinc-500">Model</dt>
          <dd className="font-mono break-all">{shortModel(meta.model)}</dd>
          <dt className="text-zinc-500">Prompt</dt>
          <dd className="font-mono">{meta.promptVersion}</dd>
          <dt className="text-zinc-500">Latency</dt>
          <dd className="tabular-nums">{ms(meta.latencyMs)}</dd>
          <dt className="text-zinc-500">Tokens</dt>
          <dd className="tabular-nums">
            {meta.inputTokens} in / {meta.outputTokens} out
          </dd>
          <dt className="text-zinc-500">Cost</dt>
          <dd className="tabular-nums">{usd(meta.costUsd)} at list price</dd>
          <dt className="text-zinc-500">JSON repair</dt>
          <dd>{meta.repaired ? "needed one repair call" : "valid on first try"}</dd>
        </dl>
        <div className="flex gap-2 border-t border-black/5 pt-3">
          <label className="sr-only" htmlFor="variant">
            Variant
          </label>
          <select
            id="variant"
            value={variant}
            onChange={(e) => setVariant(e.target.value)}
            className="flex-1 rounded-md border border-black/15 bg-white px-2 py-1 font-mono"
          >
            {variants.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
          <button
            onClick={() => onRegenerate(variant)}
            className="rounded-md border border-black/15 px-3 py-1 hover:bg-zinc-50"
          >
            Regenerate
          </button>
        </div>
      </aside>
    </div>
  );
}
