import { fingerprint, LlmError, type LlmClient, type LlmRequest } from "./client";

export type RecordedEntry = {
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
};

export type Recordings = {
  recordedAt: string | null;
  entries: Record<string, RecordedEntry>;
};

export const EMPTY_RECORDINGS: Recordings = { recordedAt: null, entries: {} };

/**
 * Replays real model responses captured during a live eval run. The key is a
 * hash of model + messages, so changing a prompt makes its recordings miss:
 * a prompt change cannot pass CI without a new live eval run.
 */
export function recordedClient(recordings: Recordings): LlmClient {
  return {
    async complete(req: LlmRequest) {
      const key = await fingerprint(req.model, req.messages);
      const entry = recordings.entries[key];
      if (!entry) throw new LlmError("no_recording", `No recording for ${req.model} (${key})`);
      return { ...entry, model: req.model };
    },
  };
}

/** Wraps a live client and keeps every response, so a live run can be saved as recordings. */
export function recordingClient(inner: LlmClient, sink: Record<string, RecordedEntry>): LlmClient {
  return {
    async complete(req: LlmRequest) {
      const response = await inner.complete(req);
      sink[await fingerprint(req.model, req.messages)] = {
        model: response.model,
        text: response.text,
        inputTokens: response.inputTokens,
        outputTokens: response.outputTokens,
        latencyMs: response.latencyMs,
      };
      return response;
    },
  };
}
