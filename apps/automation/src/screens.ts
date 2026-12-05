import type { Page } from "playwright";

export const SCREENS = [
  "landing",
  "quiz_question",
  "loading",
  "result",
  "paywall",
  "checkout",
  "error",
  "unknown",
] as const;
export type Screen = (typeof SCREENS)[number];
export type DetectedBy = "marker" | "model" | "keywords";

/** Asks a model what screen the visible text belongs to (the API's /classify-screen). */
export type Classifier = (text: string) => Promise<{ screen: Screen; confidence: number }>;

const isScreen = (value: string | null): value is Screen => SCREENS.includes(value as Screen);

/** Ordered rules: the first match wins, so more specific screens come first. */
const KEYWORD_RULES: [Screen, RegExp][] = [
  ["error", /something went wrong|could not load/i],
  ["checkout", /checkout|no payment is taken|payment details/i],
  ["paywall", /choose your plan|start (your |my )?(7-day )?trial|renews/i],
  ["loading", /building your plan|analy[sz]ing|please wait/i],
  ["result", /your (personal )?plan|first week/i],
  ["quiz_question", /question \d+ of \d+|step \d+ of \d+/i],
  ["landing", /take the quiz|start the quiz|get started/i],
];

export function keywordScreen(text: string): Screen {
  return KEYWORD_RULES.find(([, re]) => re.test(text))?.[0] ?? "unknown";
}

/**
 * Three ways to know where we are, cheapest first:
 * 1. a stable data-screen marker (our own funnel, variant A),
 * 2. a model reading the visible text (markup changed, e.g. variant B redesign),
 * 3. keyword rules, when no model is configured or it is unsure.
 */
export async function detectScreen(
  page: Page,
  classify?: Classifier,
): Promise<{ screen: Screen; detectedBy: DetectedBy }> {
  const marker = await page
    .locator("[data-screen]")
    .first()
    .getAttribute("data-screen", { timeout: 500 })
    .catch(() => null);
  if (isScreen(marker)) return { screen: marker, detectedBy: "marker" };

  const text = await page.locator("body").innerText({ timeout: 2000 });
  if (classify) {
    const answer = await classify(text).catch(() => null);
    if (answer && answer.screen !== "unknown" && answer.confidence >= 0.5) {
      return { screen: answer.screen, detectedBy: "model" };
    }
  }
  return { screen: keywordScreen(text), detectedBy: "keywords" };
}
