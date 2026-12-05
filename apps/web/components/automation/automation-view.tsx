"use client";

import { Fragment, useState } from "react";
import { Card, ErrorNote, Loading, Pill, Stat, StatusBadge } from "@/components/ui";
import { dateTime, ms, pct } from "@/lib/format";
import { useAutomationRuns } from "@/lib/hooks";
import type { AutomationRun } from "@/lib/types";

const DETECTED_BY = {
  marker: "data-screen marker",
  keywords: "keyword rules",
  model: "model (Workers AI)",
};

export function AutomationView() {
  const runs = useAutomationRuns();
  const [open, setOpen] = useState<string | null>(null);

  if (runs.isLoading) return <Loading what="automation runs" />;
  if (runs.isError) return <ErrorNote message="Could not load automation runs from the API." />;
  const data = runs.data ?? [];

  const steps = data.flatMap((r) => r.steps);
  const passed = data.filter((r) => r.status === "passed").length;
  const durations = data.map((r) => r.durationMs).sort((a, b) => a - b);

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Automation runs</h1>
        <p className="max-w-3xl text-zinc-600">
          A Playwright worker opens the funnel in headless Chromium and walks it to checkout, on
          layout A (stable markers) and layout B (a redesign without markers and with new button
          copy). It detects each screen (marker → model → keywords), clicks with resilient selectors
          (test id → role → text), retries steps with backoff, checks that trial terms are visible
          on the paywall and saves a Playwright trace when a run fails. GitHub Actions runs it on a
          schedule against the live demo.
        </p>
      </header>

      {data.length === 0 ? (
        <Card>
          <p>
            No runs yet. Run <code>npm run monitor -- --api &lt;API URL&gt;</code> or wait for the
            scheduled workflow.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Runs shown" value={String(data.length)} />
            <Stat
              label="Passed"
              value={pct(passed / data.length)}
              hint={`${passed} of ${data.length}`}
            />
            <Stat
              label="Median duration"
              value={ms(durations[Math.floor(durations.length / 2)] ?? 0)}
            />
            <Stat
              label="Screens found by the model"
              value={
                steps.length
                  ? pct(steps.filter((s) => s.detectedBy === "model").length / steps.length)
                  : "–"
              }
              hint="when markers are missing"
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-black/10 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 text-left text-xs text-zinc-500 uppercase">
                <tr>
                  {["When", "Layout", "Trigger", "Status", "Duration", "Retries", "Worker", ""].map(
                    (h) => (
                      <th key={h} className="px-3 py-2 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5">
                {data.map((run) => (
                  <Fragment key={run.id}>
                    <tr>
                      <td className="px-3 py-2">{dateTime(run.createdAt)}</td>
                      <td className="px-3 py-2 uppercase">{run.funnelVariant}</td>
                      <td className="px-3 py-2">{run.trigger}</td>
                      <td className="px-3 py-2">
                        <StatusBadge ok={run.status === "passed"} />
                      </td>
                      <td className="px-3 py-2 tabular-nums">{ms(run.durationMs)}</td>
                      <td className="px-3 py-2 tabular-nums">{run.retries}</td>
                      <td className="px-3 py-2">
                        <Pill>{run.workerVersion}</Pill>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => setOpen(open === run.id ? null : run.id)}
                          className="text-series hover:underline"
                        >
                          {open === run.id ? "Hide steps" : "Steps"}
                        </button>
                      </td>
                    </tr>
                    {open === run.id && (
                      <tr>
                        <td colSpan={8} className="bg-zinc-50 px-3 py-3">
                          <Steps run={run} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Steps({ run }: { run: AutomationRun }) {
  return (
    <div className="space-y-2">
      {run.error && <ErrorNote message={run.error} />}
      <table className="w-full text-xs">
        <thead className="text-left text-zinc-500">
          <tr>
            {["#", "Screen", "Detected by", "Action", "Selector used", "Tries", "Time", ""].map(
              (h) => (
                <th key={h} className="px-2 py-1 font-medium">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {run.steps.map((s) => (
            <tr key={s.position} className="border-t border-black/5">
              <td className="px-2 py-1 tabular-nums">{s.position + 1}</td>
              <td className="px-2 py-1 font-mono">{s.screen}</td>
              <td className="px-2 py-1">{DETECTED_BY[s.detectedBy]}</td>
              <td className="px-2 py-1">{s.action}</td>
              <td className="px-2 py-1 font-mono">{s.selector ?? "–"}</td>
              <td className="px-2 py-1 tabular-nums">{s.attempts}</td>
              <td className="px-2 py-1 tabular-nums">{ms(s.durationMs)}</td>
              <td className="px-2 py-1">
                <StatusBadge ok={s.ok} okLabel="ok" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-zinc-500">Target: {run.targetUrl}</p>
    </div>
  );
}
