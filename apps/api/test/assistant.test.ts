import { describe, expect, it } from "vitest";
import { fingerprint, LlmError } from "../src/llm/client";
import { EMPTY_RECORDINGS, type Recordings } from "../src/llm/recorded";
import { getVariant, MODELS } from "../src/llm/variants";
import { generatePlan, recordedPersonaPlan } from "../src/onboarding/assistant";
import { buildPlanPrompt } from "../src/onboarding/prompts";
import { DATASET } from "../src/evals/dataset";
import { ANSWERS, PLAN, planText, rateLimited, response, scriptedClient } from "./helpers";

const variant = getVariant("small-v2");

async function personaRecordings(): Promise<Recordings> {
  // The closest persona to ANSWERS (stress + knee pain) is c02 or c04; record all twelve.
  const entries: Recordings["entries"] = {};
  for (const c of DATASET) {
    const key = await fingerprint(variant.model, buildPlanPrompt(variant.prompt, c.answers));
    entries[key] = {
      model: variant.model,
      text: planText({ ...PLAN, headline: `Recorded plan for ${c.id}` }),
      inputTokens: 1,
      outputTokens: 1,
      latencyMs: 900,
    };
  }
  return { recordedAt: "2026-12-05T10:00:00Z", entries };
}

describe("generatePlan", () => {
  it("returns the primary model's plan with cost and latency", async () => {
    const { client } = scriptedClient(() => response(planText()));
    const result = await generatePlan(ANSWERS, variant, { client, recordings: EMPTY_RECORDINGS });
    expect(result.plan).toEqual(PLAN);
    expect(result.meta).toMatchObject({
      source: "primary",
      model: MODELS.small,
      repaired: false,
      latencyMs: 1200,
    });
    expect(result.meta.costUsd).toBeGreaterThan(0);
    expect(result.calls).toHaveLength(1);
  });

  it("repairs invalid JSON with one extra call that includes the errors", async () => {
    const { client, requests } = scriptedClient((_, call) =>
      response(call === 1 ? '{"headline": "too short"}' : planText()),
    );
    const result = await generatePlan(ANSWERS, variant, { client, recordings: EMPTY_RECORDINGS });
    expect(result.meta).toMatchObject({ source: "primary", repaired: true });
    expect(result.calls.map((c) => c.status)).toEqual(["invalid_output", "ok"]);
    expect(requests[1]!.messages.at(-1)!.content).toContain("did not pass validation");
  });

  it("falls back to the other model when the primary keeps failing", async () => {
    const { client } = scriptedClient((req) =>
      req.model === MODELS.small ? rateLimited() : response(planText()),
    );
    const result = await generatePlan(ANSWERS, variant, { client, recordings: EMPTY_RECORDINGS });
    expect(result.meta).toMatchObject({ source: "fallback_model", model: MODELS.large });
    expect(result.calls[0]).toMatchObject({ status: "rate_limited", model: MODELS.small });
  });

  it("falls back after a second invalid output", async () => {
    const { client } = scriptedClient((req) =>
      response(req.model === MODELS.small ? "not json" : planText()),
    );
    const result = await generatePlan(ANSWERS, variant, { client, recordings: EMPTY_RECORDINGS });
    expect(result.meta.source).toBe("fallback_model");
    expect(result.calls.slice(0, 2).map((c) => c.status)).toEqual([
      "invalid_output",
      "invalid_output",
    ]);
  });

  it("skips the fallback model when the daily quota is gone and serves a recorded persona", async () => {
    const { client, requests } = scriptedClient(() => new LlmError("quota_exhausted", "4006"));
    const result = await generatePlan(ANSWERS, variant, {
      client,
      recordings: await personaRecordings(),
    });
    expect(requests).toHaveLength(1);
    expect(result.meta.source).toBe("recorded_persona");
    expect(result.meta.personaId).toMatch(/^c\d\d$/);
    expect(result.plan.headline).toContain("Recorded plan");
  });

  it("throws when every layer fails", async () => {
    const { client } = scriptedClient(() => new Error("500"));
    await expect(
      generatePlan(ANSWERS, variant, { client, recordings: EMPTY_RECORDINGS }),
    ).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("does not fall back at all in eval mode", async () => {
    const { client, requests } = scriptedClient(() => rateLimited());
    await expect(
      generatePlan(ANSWERS, variant, {
        client,
        recordings: await personaRecordings(),
        allowFallback: false,
      }),
    ).rejects.toMatchObject({ kind: "rate_limited" });
    expect(requests).toHaveLength(2);
  });
});

describe("recordedPersonaPlan", () => {
  it("returns null without recordings", async () => {
    expect(await recordedPersonaPlan(ANSWERS, variant, EMPTY_RECORDINGS)).toBeNull();
  });
});
