/**
 * Eval runner: every dataset case x every A/B variant -> checks + LLM judge -> summary.
 *
 *   npm run eval                                   replay recorded responses (CI, offline)
 *   npm run eval -- --gate                         ...and fail if the production variant regresses
 *   npm run eval -- --mode live --api URL --save   run on Workers AI through the deployed Worker,
 *                                                  then save the run and the new recordings
 *   add --post to store the run in the database (shown on the /evals page)
 *   --only c06/small-v1,c07/small-v1               re-run only these pairs live and merge them
 *                                                  into the saved run (e.g. after a timeout)
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { NewEvalRun } from "../src/db/queries";
import { DATASET, DATASET_VERSION } from "../src/evals/dataset";
import {
  gateFailures,
  runCase,
  summarize,
  type EvalResult,
  type EvalSummary,
} from "../src/evals/run";
import { recordedClient, type RecordedEntry, type Recordings } from "../src/llm/recorded";
import { VARIANTS } from "../src/llm/variants";
import { LATEST_RUN_FILE } from "./seed-data";

const RECORDINGS_FILE = fileURLToPath(
  new URL("../recordings/llm-recordings.json", import.meta.url),
);
const WRANGLER_FILE = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));

const { values: args } = parseArgs({
  options: {
    mode: { type: "string", default: "recorded" },
    api: { type: "string" },
    gate: { type: "boolean", default: false },
    save: { type: "boolean", default: false },
    post: { type: "boolean", default: false },
    only: { type: "string" },
  },
});
const mode = args.mode === "live" ? "live" : "recorded";
const api = (args.api ?? process.env.API_URL ?? "").replace(/\/$/, "");
const ingestKey = process.env.INGEST_KEY ?? "";

async function replayRecorded(): Promise<EvalResult[]> {
  const recordings = JSON.parse(readFileSync(RECORDINGS_FILE, "utf-8")) as Recordings;
  const client = recordedClient(recordings);
  const results: EvalResult[] = [];
  for (const c of DATASET) for (const v of VARIANTS) results.push(await runCase(c, v, client));
  return results;
}

const only = args.only ? new Set(args.only.split(",")) : null;

/** With --only, the other results and recordings come from the last saved live run. */
function savedRun(): { results: EvalResult[]; entries: Record<string, RecordedEntry> } {
  if (!only) return { results: [], entries: {} };
  const run = JSON.parse(readFileSync(LATEST_RUN_FILE, "utf-8")) as NewEvalRun;
  const recordings = JSON.parse(readFileSync(RECORDINGS_FILE, "utf-8")) as Recordings;
  return { results: run.results, entries: recordings.entries };
}

async function runLive(): Promise<EvalResult[]> {
  if (!api || !ingestKey) throw new Error("Live mode needs --api (or API_URL) and INGEST_KEY");
  const { results, entries } = savedRun();
  for (const c of DATASET) {
    for (const v of VARIANTS) {
      if (only && !only.has(`${c.id}/${v.id}`)) continue;
      const response = await fetch(`${api}/v1/evals/execute`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${ingestKey}` },
        body: JSON.stringify({ caseId: c.id, variant: v.id }),
      });
      if (!response.ok)
        throw new Error(
          `execute ${c.id}/${v.id} failed: ${response.status} ${await response.text()}`,
        );
      const body = (await response.json()) as {
        result: EvalResult;
        recordings: Record<string, RecordedEntry>;
      };
      const index = results.findIndex((r) => r.caseId === c.id && r.variant === v.id);
      if (index === -1) results.push(body.result);
      else results[index] = body.result;
      Object.assign(entries, body.recordings);
      const r = body.result;
      console.log(
        `${c.id} ${v.id.padEnd(9)} valid=${r.schemaValid} checks=${r.checksPassed}/${r.checksTotal} judge=${r.judgeScore}`,
      );
    }
  }
  if (args.save) {
    const recordings: Recordings = { recordedAt: new Date().toISOString(), entries };
    writeFileSync(RECORDINGS_FILE, `${JSON.stringify(recordings, null, 2)}\n`, "utf-8");
    console.log(`Saved ${Object.keys(entries).length} recorded responses`);
  }
  return results;
}

function printSummary(summary: EvalSummary) {
  console.table(
    summary.variants.map((v) => ({
      variant: v.variant,
      validJson: v.schemaValidRate,
      checks: v.checksPassRate,
      judge: v.judgeAvg,
      p50ms: v.latencyP50Ms,
      p95ms: v.latencyP95Ms,
      "usd/1k": v.costPer1kUsd,
    })),
  );
  console.log(`Winner: ${summary.winner ?? "none"} (${summary.rule})`);
}

function prodVariant(): string {
  const match = readFileSync(WRANGLER_FILE, "utf-8").match(/"PROD_VARIANT":\s*"([^"]+)"/);
  return match?.[1] ?? "large-v2";
}

function gitSha(): string | null {
  try {
    return (
      process.env.GITHUB_SHA?.slice(0, 7) ??
      execSync("git rev-parse --short HEAD").toString().trim()
    );
  } catch {
    return null;
  }
}

const results = mode === "live" ? await runLive() : await replayRecorded();
const summary = summarize(results);
printSummary(summary);
const run: NewEvalRun = {
  mode,
  datasetVersion: DATASET_VERSION,
  gitSha: gitSha(),
  summary,
  results,
};

if (args.save && mode === "live") {
  writeFileSync(LATEST_RUN_FILE, `${JSON.stringify(run, null, 2)}\n`, "utf-8");
  console.log("Saved evals/latest-run.json");
}

if (args.post) {
  const response = await fetch(`${api}/v1/evals/runs`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ingestKey}` },
    body: JSON.stringify(run),
  });
  console.log(`Posted run: ${response.status}`);
}

if (args.gate) {
  const missing = results.filter((r) => r.judgeReason?.startsWith("No recording")).length;
  const failures = gateFailures(summary, prodVariant());
  if (missing)
    failures.unshift(
      `${missing} results have no recording: a prompt or model changed, run the live eval`,
    );
  if (failures.length) {
    console.error(`Eval gate failed:\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`Eval gate passed for ${prodVariant()}`);
}
