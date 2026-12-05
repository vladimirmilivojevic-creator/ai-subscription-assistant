import { LlmError, toLlmError, type LlmClient, type LlmRequest } from "./client";

/** The part of the Workers AI binding we use; typed loosely so any model id is accepted. */
export interface AiBinding {
  run(model: string, input: unknown, options?: unknown): Promise<unknown>;
}

type RawOutput = {
  response?: unknown;
  choices?: { message?: { content?: string } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

/**
 * Workers AI called through Cloudflare AI Gateway. The gateway logs every
 * request with its cost and latency, applies the gateway rate limit and lets us
 * compare variants in one dashboard. No API key is needed inside a Worker.
 */
export function workersAiClient(ai: AiBinding, gatewayId: string, timeoutMs = 20_000): LlmClient {
  return {
    async complete(req: LlmRequest) {
      const started = Date.now();
      const input = {
        messages: req.messages,
        max_tokens: req.maxTokens,
        temperature: req.temperature,
        ...(req.disableThinking && { chat_template_kwargs: { enable_thinking: false } }),
      };
      const options = { gateway: { id: gatewayId, metadata: { feature: req.feature } } };

      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new LlmError("unavailable", "Model timed out")), timeoutMs);
      });

      let output: RawOutput;
      try {
        output = (await Promise.race([ai.run(req.model, input, options), timeout])) as RawOutput;
      } catch (err) {
        throw toLlmError(err);
      } finally {
        clearTimeout(timer);
      }

      // Older models return { response }, newer ones the OpenAI-style { choices }.
      const raw = output.response ?? output.choices?.[0]?.message?.content ?? "";
      const text = typeof raw === "string" ? raw : JSON.stringify(raw);
      return {
        text,
        model: req.model,
        inputTokens: output.usage?.prompt_tokens ?? 0,
        outputTokens: output.usage?.completion_tokens ?? 0,
        latencyMs: Date.now() - started,
      };
    },
  };
}
