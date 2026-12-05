/**
 * Workers AI list prices in USD per million tokens (developers.cloudflare.com/workers-ai/platform/pricing,
 * checked December 2026). The demo runs inside the free 10,000 neurons a day, so these numbers
 * are what the same traffic would cost on a paid plan: the figure we compare variants on.
 */
export const PRICES_PER_MILLION: Record<string, { input: number; output: number }> = {
  "@cf/meta/llama-3.1-8b-instruct-fp8-fast": { input: 0.045, output: 0.384 },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { input: 0.293, output: 2.253 },
  "@cf/google/gemma-4-26b-a4b-it": { input: 0.1, output: 0.3 },
};

export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const price = PRICES_PER_MILLION[model];
  if (!price) return 0;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
