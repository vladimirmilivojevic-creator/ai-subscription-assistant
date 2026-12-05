import { describe, expect, it } from "vitest";
import { classifyScreen } from "../src/automation/classify";
import { response, scriptedClient } from "./helpers";

describe("classifyScreen", () => {
  it("returns the model's validated answer", async () => {
    const { client, requests } = scriptedClient(() =>
      response('{"screen": "paywall", "confidence": 0.9}'),
    );
    expect(await classifyScreen(client, "Choose your plan   $19.99")).toEqual({
      screen: "paywall",
      confidence: 0.9,
    });
    expect(requests[0]!.messages[1]!.content).toBe("Choose your plan $19.99");
  });

  it("returns unknown for invalid output or errors", async () => {
    expect(
      await classifyScreen(scriptedClient(() => response('{"screen": "homepage"}')).client, "x"),
    ).toEqual({ screen: "unknown", confidence: 0 });
    expect(await classifyScreen(scriptedClient(() => new Error("500")).client, "x")).toEqual({
      screen: "unknown",
      confidence: 0,
    });
  });
});
