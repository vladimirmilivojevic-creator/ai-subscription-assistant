import { describe, expect, it } from "vitest";
import { withRetry } from "../src/retry";

describe("withRetry", () => {
  it("returns the value and how many attempts it took", async () => {
    let calls = 0;
    const result = await withRetry(
      async () => {
        calls++;
        if (calls < 3) throw new Error("not yet");
        return "done";
      },
      { baseMs: 1 },
    );
    expect(result).toEqual({ value: "done", attempts: 3 });
  });

  it("throws the last error after the final attempt", async () => {
    await expect(
      withRetry(async (n) => Promise.reject(new Error(`fail ${n}`)), { attempts: 2, baseMs: 1 }),
    ).rejects.toThrow("fail 2");
  });
});
