/**
 * Funnel monitor: opens the funnel in headless Chromium, walks it to checkout
 * for each layout variant, retries a failed run once, saves a Playwright trace
 * of failures and reports every run to the API.
 *
 *   npm run monitor -- --base-url https://<web> --api https://<api> --variant both --trigger schedule
 */
import { mkdirSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { traverseFunnel, type Traversal } from "./funnel";
import { apiClassifier, postReport, type RunReport } from "./report";

const { values: args } = parseArgs({
  options: {
    "base-url": { type: "string", default: process.env.BASE_URL ?? "http://localhost:3000" },
    api: { type: "string", default: process.env.API_URL ?? "" },
    variant: { type: "string", default: "both" },
    trigger: { type: "string", default: "manual" },
    headed: { type: "boolean", default: false },
  },
});

const baseUrl = args["base-url"].replace(/\/$/, "");
const api = args.api.replace(/\/$/, "");
const key = process.env.INGEST_KEY ?? "";
const trigger = (
  ["schedule", "ci", "manual"].includes(args.trigger) ? args.trigger : "manual"
) as RunReport["trigger"];
const variants = (args.variant === "both" ? ["a", "b"] : [args.variant]) as ("a" | "b")[];
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf-8")) as {
  version: string;
};
// Pinned worker version: package version + commit, so every run is traceable to frozen code.
const workerVersion = `${pkg.version}+${process.env.GITHUB_SHA?.slice(0, 7) ?? "local"}`;
const MAX_RUNS = 2;

mkdirSync("artifacts", { recursive: true });
const browser = await chromium.launch({ headless: !args.headed });
let failed = 0;

for (const variant of variants) {
  const startUrl = `${baseUrl}/quiz?layout=${variant}`;
  let traversal: Traversal | undefined;
  let run = 0;
  for (; run < MAX_RUNS; run++) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.tracing.start({ screenshots: true, snapshots: true });
    const page = await context.newPage();
    traversal = await traverseFunnel(page, {
      startUrl,
      classify: api && key ? apiClassifier(api, key) : undefined,
    });
    if (traversal.status === "failed") {
      // A retry that passes would otherwise hide why the first attempt failed.
      console.log(`variant ${variant}: attempt ${run + 1} failed: ${traversal.error}`);
      const name = `artifacts/variant-${variant}-run-${run + 1}`;
      await page.screenshot({ path: `${name}.png`, fullPage: true }).catch(() => undefined);
      await context.tracing.stop({ path: `${name}-trace.zip` });
    } else {
      await context.tracing.stop();
    }
    await context.close();
    if (traversal.status === "passed") break;
  }

  const report: RunReport = {
    ...traversal!,
    trigger,
    targetUrl: startUrl,
    funnelVariant: variant,
    workerVersion,
    retries: Math.min(run, MAX_RUNS - 1),
  };
  if (report.status === "failed") failed++;
  console.log(
    `variant ${variant}: ${report.status} in ${report.durationMs} ms, retries=${report.retries}${report.error ? `, error: ${report.error}` : ""}`,
  );
  console.table(
    report.steps.map((s) => ({
      screen: s.screen,
      by: s.detectedBy,
      action: s.action,
      selector: s.selector,
      tries: s.attempts,
      ms: s.durationMs,
    })),
  );
  if (api && key) await postReport(api, key, report);
}

await browser.close();
process.exit(failed ? 1 : 0);
