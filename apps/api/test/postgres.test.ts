import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  insertAutomationRun,
  listAutomationRuns,
  saveOnboarding,
  trafficStats,
} from "../src/db/queries";
import type { Db } from "../src/db/client";
import { createMigratedPostgresDb } from "../scripts/local-db";
import { ANSWERS, PLAN } from "./helpers";

/**
 * Runs only when TEST_DATABASE_URL is set: in CI against a PostgreSQL service
 * container, with the same postgres.js driver and settings the Worker uses.
 */
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("real PostgreSQL (postgres.js driver)", () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createMigratedPostgresDb(url!));
    await db.execute(sql.raw("truncate automation_runs, onboarding_sessions, llm_calls cascade"));
  });
  afterAll(() => close());

  it("applies migrations and writes in transactions", async () => {
    await saveOnboarding(db, ANSWERS, {
      plan: PLAN,
      meta: {
        variant: "small-v2",
        promptVersion: "v2",
        model: "m",
        source: "primary",
        repaired: false,
        personaId: null,
        latencyMs: 900,
        inputTokens: 1,
        outputTokens: 1,
        costUsd: 0.001,
      },
      calls: [
        {
          feature: "onboarding",
          variant: "small-v2",
          model: "m",
          promptVersion: "v2",
          status: "ok",
          attempts: 1,
          latencyMs: 900,
          inputTokens: 1,
          outputTokens: 1,
          costUsd: 0.001,
        },
      ],
    });
    const stats = await trafficStats(db, 1);
    expect(stats.variants[0]).toMatchObject({ sessions: 1, latencyP50Ms: 900 });
  });

  it("stores and lists automation runs", async () => {
    await insertAutomationRun(db, {
      trigger: "ci",
      targetUrl: "http://x",
      funnelVariant: "a",
      workerVersion: "1",
      status: "passed",
      durationMs: 1,
      retries: 0,
      error: null,
      steps: [
        {
          position: 0,
          screen: "landing",
          detectedBy: "marker",
          action: "start",
          selector: null,
          attempts: 1,
          durationMs: 1,
          ok: true,
        },
      ],
    });
    const runs = await listAutomationRuns(db);
    expect(runs[0]!.steps).toHaveLength(1);
  });
});
