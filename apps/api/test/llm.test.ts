import { describe, expect, it, vi } from "vitest";
import {
  completeWithRetry,
  fingerprint,
  LlmError,
  toLlmError,
  type LlmRequest,
} from "../src/llm/client";
import { costUsd } from "../src/llm/pricing";
import { recordedClient, recordingClient, type RecordedEntry } from "../src/llm/recorded";
import { getVariant, MODELS, VARIANTS } from "../src/llm/variants";
import { workersAiClient } from "../src/llm/workers-ai";
import { rateLimited, response, scriptedClient } from "./helpers";

const req: LlmRequest = {
  model: MODELS.small,
  messages: [{ role: "user", content: "hi" }],
  maxTokens: 10,
  temperature: 0,
  feature: "onboarding",
};

describe("toLlmError", () => {
  it.each([
    [
      "AiError: 4006: you have used up your daily free allocation of 10,000 neurons",
      "quota_exhausted",
    ],
    ["429 Too Many Requests", "rate_limited"],
    ["3040: Capacity temporarily exceeded", "rate_limited"],
    ["500 Internal Server Error", "unavailable"],
  ])("maps %s to %s", (message, kind) => {
    expect(toLlmError(new Error(message)).kind).toBe(kind);
  });

  it("keeps LlmError as is and handles non-errors", () => {
    const err = new LlmError("no_recording", "x");
    expect(toLlmError(err)).toBe(err);
    expect(toLlmError("boom").kind).toBe("unavailable");
  });
});

describe("completeWithRetry", () => {
  it("retries a rate-limited call once", async () => {
    const { client, requests } = scriptedClient((_, call) =>
      call === 1 ? rateLimited() : response("ok"),
    );
    const out = await completeWithRetry(client, req);
    expect(out.attempts).toBe(2);
    expect(requests).toHaveLength(2);
  });

  it("does not retry other errors", async () => {
    const { client, requests } = scriptedClient(() => new Error("500 upstream"));
    await expect(completeWithRetry(client, req)).rejects.toMatchObject({ kind: "unavailable" });
    expect(requests).toHaveLength(1);
  });
});

describe("recordings", () => {
  it("fingerprints the same request the same way", async () => {
    expect(await fingerprint("m", req.messages)).toBe(await fingerprint("m", req.messages));
    expect(await fingerprint("m", req.messages)).not.toBe(await fingerprint("other", req.messages));
  });

  it("records live responses and replays them", async () => {
    const sink: Record<string, RecordedEntry> = {};
    const live = recordingClient(scriptedClient(() => response("recorded text")).client, sink);
    await live.complete(req);
    const replay = recordedClient({ recordedAt: "2026-12-05", entries: sink });
    expect((await replay.complete(req)).text).toBe("recorded text");
  });

  it("records a failed live call and replays the same failure", async () => {
    const sink: Record<string, RecordedEntry> = {};
    const failing = {
      complete: () => Promise.reject(new LlmError("unavailable", "Model timed out")),
    };
    await expect(recordingClient(failing, sink).complete(req)).rejects.toMatchObject({
      kind: "unavailable",
    });
    const replay = recordedClient({ recordedAt: "2026-12-05", entries: sink });
    await expect(replay.complete(req)).rejects.toMatchObject({
      kind: "unavailable",
      message: "Model timed out",
    });
  });

  it("throws no_recording when a prompt changed", async () => {
    const replay = recordedClient({ recordedAt: null, entries: {} });
    await expect(replay.complete(req)).rejects.toMatchObject({ kind: "no_recording" });
  });
});

describe("workersAiClient", () => {
  it("calls the binding through the AI gateway and reads { response, usage }", async () => {
    const run = vi
      .fn()
      .mockResolvedValue({ response: "hello", usage: { prompt_tokens: 12, completion_tokens: 3 } });
    const out = await workersAiClient({ run }, "gw").complete(req);
    expect(out).toMatchObject({
      text: "hello",
      inputTokens: 12,
      outputTokens: 3,
      model: MODELS.small,
    });
    expect(run).toHaveBeenCalledWith(
      MODELS.small,
      expect.objectContaining({ max_tokens: 10, messages: req.messages }),
      { gateway: { id: "gw", metadata: { feature: "onboarding" } } },
    );
  });

  it("reads OpenAI-style choices and object responses", async () => {
    const choices = {
      run: vi.fn().mockResolvedValue({ choices: [{ message: { content: "from choices" } }] }),
    };
    expect((await workersAiClient(choices, "gw").complete(req)).text).toBe("from choices");
    const object = { run: vi.fn().mockResolvedValue({ response: { a: 1 } }) };
    expect((await workersAiClient(object, "gw").complete(req)).text).toBe('{"a":1}');
  });

  it("turns reasoning off only when the request asks for it", async () => {
    const run = vi.fn().mockResolvedValue({ response: "ok" });
    await workersAiClient({ run }, "gw").complete({ ...req, disableThinking: true });
    await workersAiClient({ run }, "gw").complete(req);
    expect(run.mock.calls[0]?.[1]).toMatchObject({
      chat_template_kwargs: { enable_thinking: false },
    });
    expect(run.mock.calls[1]?.[1]).not.toHaveProperty("chat_template_kwargs");
  });

  it("maps binding errors and times out slow models", async () => {
    const failing = {
      run: vi.fn().mockRejectedValue(new Error("3040: Capacity temporarily exceeded")),
    };
    await expect(workersAiClient(failing, "gw").complete(req)).rejects.toMatchObject({
      kind: "rate_limited",
    });
    const slow = { run: () => new Promise(() => undefined) };
    await expect(workersAiClient(slow, "gw", 20).complete(req)).rejects.toMatchObject({
      kind: "unavailable",
    });
  });
});

describe("pricing and variants", () => {
  it("computes list-price cost per call", () => {
    expect(costUsd(MODELS.small, 1_000_000, 1_000_000)).toBeCloseTo(1.12);
    expect(costUsd("unknown-model", 100, 100)).toBe(0);
  });

  it("defines a 2x2 grid with a fallback on the other model", () => {
    expect(VARIANTS.map((v) => v.id)).toEqual(["small-v1", "small-v2", "large-v1", "large-v2"]);
    expect(getVariant("small-v2").fallbackModel).toBe(MODELS.large);
    expect(() => getVariant("nope")).toThrow("Unknown variant");
  });
});
