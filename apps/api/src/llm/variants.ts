import type { PromptVersion } from "../onboarding/prompts";

/** Two models: a smaller mixture-of-experts one (17B active) and a large dense one (70B). Both run on the Workers AI free plan. */
export const MODELS = {
  small: "@cf/meta/llama-4-scout-17b-16e-instruct",
  large: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
} as const;

/** The judge comes from a different model family, so it does not favour its own style. */
export const JUDGE_MODEL = "@cf/google/gemma-4-26b-a4b-it";

export type Variant = {
  id: string;
  model: string;
  prompt: PromptVersion;
  /** Used when the primary model fails (rate limit, outage, invalid output after repair). */
  fallbackModel: string;
};

/** A/B grid: 2 models x 2 prompt versions, so each effect can be read on its own. */
export const VARIANTS: Variant[] = [
  { id: "small-v1", model: MODELS.small, prompt: "v1", fallbackModel: MODELS.large },
  { id: "small-v2", model: MODELS.small, prompt: "v2", fallbackModel: MODELS.large },
  { id: "large-v1", model: MODELS.large, prompt: "v1", fallbackModel: MODELS.small },
  { id: "large-v2", model: MODELS.large, prompt: "v2", fallbackModel: MODELS.small },
];

export function getVariant(id: string): Variant {
  const variant = VARIANTS.find((v) => v.id === id);
  if (!variant) throw new Error(`Unknown variant: ${id}`);
  return variant;
}
