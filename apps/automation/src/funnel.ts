import type { Page } from "playwright";
import { withRetry } from "./retry";
import { detectScreen, type Classifier, type DetectedBy, type Screen } from "./screens";
import { button, clickFirst, firstVisible, type Candidate } from "./selectors";

/** Answers the worker picks when they appear on a question screen. */
export const PERSONA = [
  "Reduce stress",
  "Just starting",
  "20 minutes",
  "No equipment at home",
  "Gentle and encouraging",
  "30-44",
];

export type StepTrace = {
  position: number;
  screen: Screen;
  detectedBy: DetectedBy;
  action: string;
  selector: string | null;
  attempts: number;
  durationMs: number;
  ok: boolean;
};

export type Traversal = {
  status: "passed" | "failed";
  steps: StepTrace[];
  error: string | null;
  durationMs: number;
};

export type TraverseOptions = {
  startUrl: string;
  classify?: Classifier;
  persona?: string[];
  maxSteps?: number;
  loadingTimeoutMs?: number;
};

const option = (label: string): Candidate[] => [
  {
    name: `role=radio[name=${label}]`,
    locate: (p) => p.getByRole("radio", { name: label, exact: true }),
  },
  {
    name: `role=checkbox[name=${label}]`,
    locate: (p) => p.getByRole("checkbox", { name: label, exact: true }),
  },
  { name: `text=${label}`, locate: (p) => p.getByText(label, { exact: true }) },
];

/** What identifies a screen for "did the page move on?": its marker and first heading. */
async function signature(page: Page): Promise<string> {
  const heading = await page
    .locator("h1, h2")
    .first()
    .innerText({ timeout: 1000 })
    .catch(() => "");
  const marker = await page
    .locator("[data-screen]")
    .first()
    .getAttribute("data-screen", { timeout: 200 })
    .catch(() => "");
  return `${marker}|${heading}`;
}

async function waitForChange(page: Page, before: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if ((await signature(page)) !== before) return;
    await page.waitForTimeout(200);
  }
  throw new Error(`Screen did not change within ${timeoutMs} ms`);
}

async function handle(
  page: Page,
  screen: Screen,
  persona: string[],
): Promise<{ action: string; selector: string | null }> {
  switch (screen) {
    case "landing":
      return {
        action: "start quiz",
        selector: await clickFirst(page, button("start-quiz", /take the quiz|start|get started/i)),
      };
    case "quiz_question": {
      const picked: string[] = [];
      for (const label of persona) {
        const found = await firstVisible(page, option(label)).catch(() => null);
        if (found) {
          // A retry must not untick a checkbox that the first attempt already ticked.
          if ((await found.locator.getAttribute("aria-checked")) !== "true")
            await found.locator.click();
          picked.push(label);
        }
      }
      const selector = await clickFirst(page, button("continue", /continue|next/i));
      return {
        action: picked.length ? `answer ${picked.join(" + ")}` : "skip optional question",
        selector,
      };
    }
    case "loading":
      return { action: "wait for plan", selector: null };
    case "result": {
      await firstVisible(page, [
        { name: "heading", locate: (p) => p.getByRole("heading", { level: 1 }) },
      ]);
      const days = await page.getByRole("listitem").count();
      if (days < 3) throw new Error(`Plan shows ${days} items, expected at least 3`);
      return {
        action: `check plan (${days} items)`,
        selector: await clickFirst(
          page,
          button("see-plans", /see (my )?plans|choose (a |my )?plan/i),
        ),
      };
    }
    case "paywall": {
      // Compliance check: the renewal terms must be visible before a trial can start.
      if (
        !(await page
          .getByText(/renews/i)
          .first()
          .isVisible())
      )
        throw new Error("Trial renewal terms are not visible");
      const plans = await page.getByRole("radio").count();
      if (plans < 3) throw new Error(`Paywall shows ${plans} plans, expected 3`);
      return {
        action: "check terms, start trial",
        selector: await clickFirst(
          page,
          button("start-trial", /start (my |your )?(7-day )?trial/i),
        ),
      };
    }
    case "checkout":
      return { action: "reached checkout", selector: null };
    default:
      throw new Error(`Cannot handle screen: ${screen}`);
  }
}

/**
 * Walks the funnel from the first screen to checkout. Every step: detect the
 * screen, act on it with retries, wait for the page to move on, record a trace.
 */
export async function traverseFunnel(page: Page, options: TraverseOptions): Promise<Traversal> {
  const {
    startUrl,
    classify,
    persona = PERSONA,
    maxSteps = 20,
    loadingTimeoutMs = 45_000,
  } = options;
  const steps: StepTrace[] = [];
  const started = Date.now();
  const done = (status: Traversal["status"], error: string | null): Traversal => ({
    status,
    steps,
    error,
    durationMs: Date.now() - started,
  });

  try {
    await page.goto(startUrl, { waitUntil: "domcontentloaded" });
  } catch (err) {
    return done("failed", `Could not open ${startUrl}: ${(err as Error).message}`);
  }

  for (let position = 0; position < maxSteps; position++) {
    const stepStarted = Date.now();
    let screen: Screen = "unknown";
    let detectedBy: DetectedBy = "keywords";
    try {
      ({ screen, detectedBy } = (
        await withRetry(async () => {
          const detected = await detectScreen(page, classify);
          if (detected.screen === "unknown" || detected.screen === "error")
            throw new Error(`Screen is ${detected.screen}`);
          return detected;
        })
      ).value);
      const before = await signature(page);
      const { value, attempts } = await withRetry(() => handle(page, screen, persona));
      steps.push({
        position,
        screen,
        detectedBy,
        ...value,
        attempts,
        durationMs: Date.now() - stepStarted,
        ok: true,
      });
      if (screen === "checkout") return done("passed", null);
      await waitForChange(page, before, screen === "loading" ? loadingTimeoutMs : 10_000);
    } catch (err) {
      const message = (err as Error).message.split("\n")[0]!;
      steps.push({
        position,
        screen,
        detectedBy,
        action: "failed",
        selector: null,
        attempts: 3,
        durationMs: Date.now() - stepStarted,
        ok: false,
      });
      return done("failed", message);
    }
  }
  return done("failed", `Did not reach checkout in ${maxSteps} steps`);
}
