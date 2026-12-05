export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type LlmRequest = {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature: number;
  /** Which feature made the call; sent to the AI gateway as log metadata. */
  feature: "onboarding" | "judge" | "classify";
  /** Reasoning models think by default and can spend the whole token budget before answering. */
  disableThinking?: boolean;
};

export type LlmResponse = {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

export interface LlmClient {
  complete(req: LlmRequest): Promise<LlmResponse>;
}

export type LlmErrorKind = "rate_limited" | "quota_exhausted" | "unavailable" | "no_recording";

export class LlmError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/**
 * Workers AI and the gateway report problems as error messages with numeric
 * codes (3040 = capacity, 4006 = daily free allocation used up, 429 = rate limit).
 */
export function toLlmError(err: unknown): LlmError {
  if (err instanceof LlmError) return err;
  const message = err instanceof Error ? err.message : String(err);
  if (/4006|neurons|daily free allocation/i.test(message)) {
    return new LlmError("quota_exhausted", message);
  }
  if (/\b429\b|3040|rate limit|capacity/i.test(message)) {
    return new LlmError("rate_limited", message, 1000);
  }
  return new LlmError("unavailable", message);
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** One retry for rate limits, with the wait capped so a user never waits more than 2 s. */
export async function completeWithRetry(
  client: LlmClient,
  req: LlmRequest,
  maxWaitMs = 2000,
): Promise<{ response: LlmResponse; attempts: number }> {
  try {
    return { response: await client.complete(req), attempts: 1 };
  } catch (err) {
    const error = toLlmError(err);
    if (error.kind !== "rate_limited") throw error;
    await sleep(Math.min(error.retryAfterMs ?? 500, maxWaitMs));
    return { response: await client.complete(req), attempts: 2 };
  }
}

/** Stable fingerprint of a request; the key of recorded responses. */
export async function fingerprint(model: string, messages: ChatMessage[]): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify({ model, messages }));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
