import {
  fingerprint,
  LlmError,
  toLlmError,
  type LlmClient,
  type LlmErrorKind,
  type LlmRequest,
} from "./client";

export type RecordedEntry = {
  model: string;
  text: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  /** Set when the live call failed (timeout, capacity): replay fails the same way. */
  error?: { kind: LlmErrorKind; message: string };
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
      if (entry.error) throw new LlmError(entry.error.kind, entry.error.message);
      return { ...entry, model: req.model };
    },
  };
}

/**
 * Wraps a live client and keeps every outcome, failures included, so a live run
 * can be saved as recordings and replayed with the same results.
 */
export function recordingClient(inner: LlmClient, sink: Record<string, RecordedEntry>): LlmClient {
  return {
    async complete(req: LlmRequest) {
      const key = await fingerprint(req.model, req.messages);
      const started = Date.now();
      let response;
      try {
        response = await inner.complete(req);
      } catch (err) {
        const error = toLlmError(err);
        sink[key] = {
          model: req.model,
          text: "",
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: Date.now() - started,
          error: { kind: error.kind, message: error.message },
        };
        throw error;
      }
      sink[key] = {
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
