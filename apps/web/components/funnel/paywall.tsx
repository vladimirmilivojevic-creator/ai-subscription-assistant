"use client";

import { useState } from "react";
import type { CatalogPlan } from "@/lib/types";

export function Paywall({
  plans,
  recommendedId,
  trialTerms,
  cta,
  ctaProps,
  onStart,
}: {
  plans: CatalogPlan[];
  recommendedId: string;
  trialTerms: string;
  cta: string;
  ctaProps: Record<string, string>;
  onStart: () => void;
}) {
  const [selected, setSelected] = useState(recommendedId);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Choose your plan</h1>
      <div role="radiogroup" aria-label="Subscription plans" className="grid gap-4 md:grid-cols-3">
        {plans.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={selected === p.id}
            onClick={() => setSelected(p.id)}
            className={`rounded-xl border bg-white p-5 text-left transition ${
              selected === p.id
                ? "border-series ring-2 ring-series/30"
                : "border-black/15 hover:border-zinc-400"
            }`}
          >
            {p.id === recommendedId && (
              <span className="mb-2 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800">
                Recommended for you
              </span>
            )}
            <div className="font-semibold">{p.name}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">${p.priceUsd}</div>
            <div className="text-sm text-zinc-500">
              ${(p.priceUsd / p.weeks).toFixed(2)} per week · {p.weeks} weeks
            </div>
            <div className="mt-3 text-sm text-zinc-600">Best for {p.bestFor}.</div>
          </button>
        ))}
      </div>
      {/* Fixed copy from the API: the model never writes prices or renewal terms. */}
      <p className="rounded-lg bg-zinc-100 p-3 text-sm text-zinc-700">{trialTerms}</p>
      <button
        {...ctaProps}
        onClick={onStart}
        className="rounded-lg bg-zinc-900 px-5 py-3 font-medium text-white hover:bg-zinc-700"
      >
        {cta}
      </button>
    </div>
  );
}
