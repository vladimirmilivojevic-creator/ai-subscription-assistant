import type { Locator, Page } from "playwright";

/** One way to find an element, with a name that ends up in the run trace. */
export type Candidate = { name: string; locate: (page: Page) => Locator };

/**
 * Resilient selectors: try candidates from most to least stable (test id ->
 * accessible role and name -> visible text) and use the first visible one.
 * A copy change or a redesign breaks one candidate, not the run.
 */
export async function firstVisible(
  page: Page,
  candidates: Candidate[],
): Promise<{ locator: Locator; name: string }> {
  for (const candidate of candidates) {
    const locator = candidate.locate(page).first();
    if (await locator.isVisible().catch(() => false)) return { locator, name: candidate.name };
  }
  throw new Error(`No visible element for: ${candidates.map((c) => c.name).join(", ")}`);
}

export async function clickFirst(page: Page, candidates: Candidate[]): Promise<string> {
  const { locator, name } = await firstVisible(page, candidates);
  await locator.click({ timeout: 3000 });
  return name;
}

/** Candidates for a button, by test id, then role + name, then plain text. */
export function button(testId: string, name: RegExp): Candidate[] {
  return [
    { name: `testid=${testId}`, locate: (p) => p.getByTestId(testId) },
    { name: `role=button[name~${name.source}]`, locate: (p) => p.getByRole("button", { name }) },
    { name: `text~${name.source}`, locate: (p) => p.getByText(name) },
  ];
}
