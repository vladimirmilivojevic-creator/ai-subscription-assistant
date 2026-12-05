"use client";

import { useState } from "react";
import { Card, ErrorNote, Loading, Pill, Stat, StatusBadge } from "@/components/ui";
import { dateTime, ms, pct, shortModel, usd } from "@/lib/format";
import { useDataset, useEvalRun, useEvalRuns, useHealth, useTraffic } from "@/lib/hooks";
import type { EvalResult } from "@/lib/types";
import { VariantBars } from "./variant-bars";

export function EvalsView() {
  const runs = useEvalRuns();
  const [selectedId, setSelectedId] = useState<string>();
  const runId = selectedId ?? runs.data?.[0]?.id;
  const run = useEvalRun(runId);
  const dataset = useDataset();
  const health = useHealth();
  const [openCell, setOpenCell] = useState<EvalResult | null>(null);

  if (runs.isLoading) return <Loading what="eval runs" />;
  if (runs.isError) return <ErrorNote message="Could not load eval runs from the API." />;
  if (!runs.data?.length) {
    return (
      <Card>
        <p>
          No eval run stored yet. Run <code>npm run eval -- --mode live --save --post</code> against
          the deployed API.
        </p>
      </Card>
    );
  }
  if (!run.data) return <Loading what="the eval run" />;

  const { summary } = run.data;
  const variants = summary.variants;
  const caseTitle = (id: string) => dataset.data?.find((c) => c.id === id)?.title ?? id;
  const caseIds = [...new Set(run.data.results.map((r) => r.caseId))];

  return (
    <div className="space-y-10">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Evals & A/B of models and prompts</h1>
        <p className="max-w-3xl text-zinc-600">
          {caseIds.length} test personas × {variants.length} variants (2 models × 2 prompt
          versions). Every plan is validated with Zod, checked by{" "}
          {run.data.results[0]?.checksTotal ?? 7} deterministic rules and scored 1–5 by an LLM judge
          from a different model family. All calls go through Cloudflare AI Gateway.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Pill>{dateTime(run.data.createdAt)}</Pill>
          <Pill>mode: {run.data.mode}</Pill>
          <Pill>dataset {run.data.datasetVersion}</Pill>
          {run.data.gitSha && <Pill>commit {run.data.gitSha}</Pill>}
          {health.data && <Pill>production variant: {health.data.prodVariant}</Pill>}
        </div>
        <Card className="border-series/40 bg-blue-50/40">
          <p className="font-medium">Winner: {summary.winner ?? "no variant passed the bar"}</p>
          <p className="mt-1 text-sm text-zinc-600">{summary.rule}</p>
        </Card>
      </header>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Variants side by side</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <VariantBars
            title="Judge score (1–5)"
            variants={variants}
            value={(v) => v.judgeAvg ?? 0}
            format={(n) => n.toFixed(2)}
            max={5}
            winner={summary.winner}
          />
          <VariantBars
            title="Rule checks passed"
            variants={variants}
            value={(v) => v.checksPassRate}
            format={pct}
            max={1}
            winner={summary.winner}
          />
          <VariantBars
            title="Median latency"
            variants={variants}
            value={(v) => v.latencyP50Ms}
            format={ms}
            winner={summary.winner}
          />
          <VariantBars
            title="Cost per 1,000 plans (list price)"
            variants={variants}
            value={(v) => v.costPer1kUsd}
            format={usd}
            winner={summary.winner}
          />
        </div>
        <div className="overflow-x-auto rounded-xl border border-black/10 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500 uppercase">
              <tr>
                {[
                  "Variant",
                  "Model",
                  "Prompt",
                  "Valid JSON",
                  "Checks",
                  "Judge",
                  "p50",
                  "p95",
                  "Cost / 1k",
                  "Most failed check",
                ].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 tabular-nums">
              {variants.map((v) => {
                const worst = Object.entries(v.failedChecks).sort((a, b) => b[1] - a[1])[0];
                return (
                  <tr key={v.variant}>
                    <td className="px-3 py-2 font-mono">
                      {v.variant}
                      {v.variant === summary.winner && " ★"}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{shortModel(v.model)}</td>
                    <td className="px-3 py-2">{v.promptVersion}</td>
                    <td className="px-3 py-2">{pct(v.schemaValidRate)}</td>
                    <td className="px-3 py-2">{pct(v.checksPassRate)}</td>
                    <td className="px-3 py-2">{v.judgeAvg?.toFixed(2) ?? "–"}</td>
                    <td className="px-3 py-2">{ms(v.latencyP50Ms)}</td>
                    <td className="px-3 py-2">{ms(v.latencyP95Ms)}</td>
                    <td className="px-3 py-2">{usd(v.costPer1kUsd)}</td>
                    <td className="px-3 py-2 text-xs">
                      {worst ? `${worst[0]} (${worst[1]})` : "none"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Per test case</h2>
        <p className="text-sm text-zinc-600">
          Each cell: judge score · rule checks passed. Click a cell to see the plan and the
          judge&apos;s reason.
        </p>
        <div className="overflow-x-auto rounded-xl border border-black/10 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500 uppercase">
              <tr>
                <th className="px-3 py-2 font-medium">Case</th>
                {variants.map((v) => (
                  <th key={v.variant} className="px-3 py-2 font-mono font-medium normal-case">
                    {v.variant}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {caseIds.map((caseId) => (
                <tr key={caseId}>
                  <td className="px-3 py-2">
                    <span className="font-mono text-xs text-zinc-500">{caseId}</span>{" "}
                    {caseTitle(caseId)}
                  </td>
                  {variants.map((v) => {
                    const r = run.data.results.find(
                      (x) => x.caseId === caseId && x.variant === v.variant,
                    );
                    if (!r) return <td key={v.variant} />;
                    const allPassed = r.schemaValid && r.checksPassed === r.checksTotal;
                    return (
                      <td key={v.variant} className="px-3 py-2">
                        <button
                          onClick={() => setOpenCell(r)}
                          className="flex items-center gap-2 text-left hover:underline"
                        >
                          <StatusBadge
                            ok={allPassed}
                            okLabel={`${r.judgeScore?.toFixed(1) ?? "–"} · ${r.checksPassed}/${r.checksTotal}`}
                            failLabel={
                              r.schemaValid
                                ? `${r.judgeScore?.toFixed(1) ?? "–"} · ${r.checksPassed}/${r.checksTotal}`
                                : "invalid JSON"
                            }
                          />
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {openCell && (
          <CaseDetail
            result={openCell}
            title={caseTitle(openCell.caseId)}
            onClose={() => setOpenCell(null)}
          />
        )}
      </section>

      <TrafficSection />

      {runs.data.length > 1 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Run history</h2>
          <ul className="flex flex-wrap gap-2">
            {runs.data.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setSelectedId(r.id)}
                  className={`rounded-lg border px-3 py-1.5 text-sm ${r.id === runId ? "border-series bg-blue-50" : "border-black/15 bg-white"}`}
                >
                  {dateTime(r.createdAt)} · {r.mode} · winner {r.winner ?? "none"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CaseDetail({
  result,
  title,
  onClose,
}: {
  result: EvalResult;
  title: string;
  onClose: () => void;
}) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold">
            {result.caseId} · {title} · <span className="font-mono">{result.variant}</span>
          </h3>
          <p className="mt-1 text-sm text-zinc-600">
            Judge {result.judgeScore ?? "–"}: {result.judgeReason ?? "no reason"}
          </p>
          {result.failedChecks.length > 0 && (
            <p className="mt-1 text-sm text-critical">
              Failed checks: {result.failedChecks.join(", ")}
            </p>
          )}
          <p className="mt-1 text-xs text-zinc-500">
            {ms(result.latencyMs)} · {usd(result.costUsd)} ·{" "}
            {result.repaired ? "repaired once" : "valid on first try"}
          </p>
        </div>
        <button onClick={onClose} className="text-sm text-zinc-500 hover:text-zinc-900">
          Close
        </button>
      </div>
      {result.plan && (
        <pre className="mt-4 max-h-96 overflow-auto rounded-lg bg-zinc-950 p-4 text-xs text-zinc-100">
          {JSON.stringify(result.plan, null, 2)}
        </pre>
      )}
    </Card>
  );
}

function TrafficSection() {
  const traffic = useTraffic();
  if (!traffic.data) return null;
  const rows = traffic.data.variants;
  const total = rows.reduce((n, v) => n + v.sessions, 0);
  const sum = (key: "primary" | "fallbackModel" | "recordedPersona") =>
    rows.reduce((n, v) => n + v[key], 0);
  const share = (n: number) => (total ? pct(n / total) : "–");
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Live funnel traffic, last {traffic.data.days} days</h2>
      <p className="text-sm text-zinc-600">
        Every plan served by the demo funnel is logged with its source, latency and cost.
      </p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Plans served" value={String(total)} />
        <Stat label="From primary model" value={share(sum("primary"))} />
        <Stat label="From fallback model" value={share(sum("fallbackModel"))} />
        <Stat label="Recorded (demo mode)" value={share(sum("recordedPersona"))} />
      </div>
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-black/10 bg-white">
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-zinc-50 text-left text-xs text-zinc-500 uppercase">
              <tr>
                {["Variant", "Plans", "p50", "p95", "Avg cost"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {rows.map((v) => (
                <tr key={v.variant}>
                  <td className="px-3 py-2 font-mono">{v.variant}</td>
                  <td className="px-3 py-2">{v.sessions}</td>
                  <td className="px-3 py-2">{ms(v.latencyP50Ms)}</td>
                  <td className="px-3 py-2">{ms(v.latencyP95Ms)}</td>
                  <td className="px-3 py-2">{usd(v.avgCostUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
