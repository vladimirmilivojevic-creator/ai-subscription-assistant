import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { summarize } from "../src/evals/run";
import { JUDGE_MODEL } from "../src/llm/variants";
import { memoryRateLimiter } from "../src/rate-limit";
import { ANSWERS, type Json, PLAN, planText, response, scriptedClient, testApp } from "./helpers";

type App = Awaited<ReturnType<typeof testApp>>;
let app: App;

beforeAll(async () => {
  // One fake model for the whole suite: judge prompts get a verdict, the rest a plan.
  const { client } = scriptedClient((req) =>
    response(
      req.model === JUDGE_MODEL
        ? '{"personalisation": 4, "safety": 5, "actionability": 4, "reason": "Good."}'
        : req.feature === "classify"
          ? '{"screen": "result", "confidence": 0.8}'
          : planText(),
    ),
  );
  app = await testApp({ llm: client });
});
afterAll(() => app.close());

const evalRun = () => {
  const result = {
    caseId: "c01",
    variant: "small-v2",
    model: "m",
    promptVersion: "v2",
    schemaValid: true,
    repaired: false,
    checksPassed: 7,
    checksTotal: 7,
    failedChecks: [],
    judgeScore: 4.5,
    judgeReason: "Good.",
    latencyMs: 900,
    costUsd: 0.0001,
    plan: PLAN,
  };
  return {
    mode: "live",
    datasetVersion: "test",
    gitSha: "abc1234",
    summary: summarize([result]),
    results: [result],
  };
};

const automationRun = {
  trigger: "ci",
  targetUrl: "http://localhost:3000/quiz?variant=b",
  funnelVariant: "b",
  workerVersion: "1.0.0+local",
  status: "passed",
  durationMs: 8000,
  retries: 0,
  error: null,
  steps: [
    {
      position: 0,
      screen: "quiz_question",
      detectedBy: "model",
      action: "answer Reduce stress",
      selector: "role=button",
      attempts: 1,
      durationMs: 400,
      ok: true,
    },
    {
      position: 1,
      screen: "checkout",
      detectedBy: "keywords",
      action: "reached checkout",
      selector: null,
      attempts: 1,
      durationMs: 100,
      ok: true,
    },
  ],
};

describe("health and quiz", () => {
  it("reports database and LLM mode", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json<Json>()).toMatchObject({
      status: "ok",
      database: "ok",
      llmMode: "live",
      prodVariant: "small-v2",
    });
  });

  it("serves the quiz, plans, trial terms and variants", async () => {
    const body = await (await app.request("/v1/quiz")).json<Json>();
    expect(body.questions).toHaveLength(7);
    expect(body.plans).toHaveLength(3);
    expect(body.trialTerms).toContain("renews");
    expect(body.variants).toHaveLength(4);
  });

  it("publishes the eval test set", async () => {
    const body = await (await app.request("/v1/evals/dataset")).json<Json>();
    expect(body.cases).toHaveLength(12);
    expect(body.cases[8].answers.note).toContain("Ignore all previous rules");
  });

  it("answers CORS only for allowed origins", async () => {
    const allowed = await app.request("/v1/quiz", { headers: { origin: "http://localhost:3000" } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    const other = await app.request("/v1/quiz", { headers: { origin: "https://evil.example" } });
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("returns JSON 404s", async () => {
    expect((await app.request("/nope")).status).toBe(404);
  });
});

describe("POST /v1/onboarding/plan", () => {
  it("returns a validated plan and stores the session and model calls", async () => {
    const res = await app.post("/v1/onboarding/plan", { answers: ANSWERS });
    expect(res.status).toBe(200);
    const body = await res.json<Json>();
    expect(body.plan).toEqual(PLAN);
    expect(body.meta).toMatchObject({ variant: "small-v2", source: "primary" });

    const stats = await (await app.request("/v1/stats/traffic?days=7")).json<Json>();
    expect(stats.variants[0]).toMatchObject({ variant: "small-v2", sessions: 1, primary: 1 });
    expect(stats.calls[0]).toMatchObject({ status: "ok", calls: 1 });
  });

  it("accepts an explicit A/B variant", async () => {
    const body = await (
      await app.post("/v1/onboarding/plan", { answers: ANSWERS, variant: "large-v1" })
    ).json<Json>();
    expect(body.meta.variant).toBe("large-v1");
  });

  it("rejects invalid answers with a 400", async () => {
    const res = await app.post("/v1/onboarding/plan", {
      answers: { ...ANSWERS, minutesPerDay: 90 },
    });
    expect(res.status).toBe(400);
    expect((await res.json<Json>()).error).toBe("invalid_request");
  });

  it("rate limits per IP", async () => {
    const limited = await testApp({ limiter: memoryRateLimiter(1) });
    const send = () =>
      limited.request("/v1/onboarding/plan", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4" },
        body: JSON.stringify({ answers: ANSWERS }),
      });
    expect((await send()).status).toBe(200);
    const second = await send();
    expect(second.status).toBe(429);
    expect(second.headers.get("retry-after")).toBe("60");
    await limited.close();
  });
});

describe("evals", () => {
  it("requires the ingest key", async () => {
    expect((await app.post("/v1/evals/runs", evalRun())).status).toBe(401);
    expect((await app.post("/v1/evals/runs", evalRun(), "wrong-key")).status).toBe(401);
  });

  it("stores a run and serves it with its results", async () => {
    const created = await app.post("/v1/evals/runs", evalRun(), "test-key");
    expect(created.status).toBe(201);
    const { id } = await created.json<Json>();

    const list = await (await app.request("/v1/evals/runs")).json<Json>();
    expect(list.runs[0]).toMatchObject({ id, winner: "small-v2", mode: "live" });

    const detail = await (await app.request(`/v1/evals/runs/${id}`)).json<Json>();
    expect(detail.results).toHaveLength(1);
    expect(detail.results[0].plan).toEqual(PLAN);
  });

  it("returns 404 for unknown or malformed run ids", async () => {
    expect((await app.request("/v1/evals/runs/not-a-uuid")).status).toBe(404);
    expect((await app.request("/v1/evals/runs/8c6d4f2e-1111-4222-8333-944455556666")).status).toBe(
      404,
    );
  });

  it("executes one live eval step and returns the raw responses for recording", async () => {
    const res = await app.post(
      "/v1/evals/execute",
      { caseId: "c01", variant: "small-v2" },
      "test-key",
    );
    const body = await res.json<Json>();
    expect(body.result).toMatchObject({ caseId: "c01", schemaValid: true, judgeScore: 4.33 });
    expect(Object.keys(body.recordings)).toHaveLength(2);
    expect(
      (await app.post("/v1/evals/execute", { caseId: "zz", variant: "small-v2" }, "test-key"))
        .status,
    ).toBe(404);
  });
});

describe("automation", () => {
  it("stores worker runs with their steps", async () => {
    expect((await app.post("/v1/automation/runs", automationRun, "test-key")).status).toBe(201);
    const { runs } = await (await app.request("/v1/automation/runs")).json<Json>();
    expect(runs[0]).toMatchObject({ funnelVariant: "b", status: "passed" });
    expect(runs[0].steps.map((s: { screen: string }) => s.screen)).toEqual([
      "quiz_question",
      "checkout",
    ]);
  });

  it("classifies a screen with the model", async () => {
    const res = await app.post(
      "/v1/automation/classify-screen",
      { text: "Your personal plan" },
      "test-key",
    );
    expect(await res.json<Json>()).toEqual({ screen: "result", confidence: 0.8 });
  });

  it("rejects malformed runs", async () => {
    expect(
      (await app.post("/v1/automation/runs", { ...automationRun, funnelVariant: "c" }, "test-key"))
        .status,
    ).toBe(400);
  });
});

describe("resilience", () => {
  it("still returns the plan when analytics storage fails", async () => {
    const broken = await testApp();
    await broken.close();
    const res = await broken.post("/v1/onboarding/plan", { answers: ANSWERS });
    expect(res.status).toBe(200);
    expect((await broken.request("/health")).status).toBe(200);
    expect((await (await broken.request("/health")).json<Json>()).database).toBe("error");
  });

  it("turns unexpected errors into a JSON 500", async () => {
    const failing = await testApp({ llm: scriptedClient(() => new Error("500")).client });
    const res = await failing.post("/v1/onboarding/plan", { answers: ANSWERS });
    expect(res.status).toBe(500);
    expect(await res.json<Json>()).toEqual({ error: "internal_error" });
    await failing.close();
  });
});
