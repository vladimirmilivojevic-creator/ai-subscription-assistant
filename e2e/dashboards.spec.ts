import { expect, test } from "@playwright/test";
import { traverseFunnel } from "../apps/automation/src/funnel";
import { postReport } from "../apps/automation/src/report";

const API = "http://localhost:8787";

test("the overview page links to all three parts", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "AI Subscription Assistant" })).toBeVisible();
  await expect(page.getByText("API online")).toBeVisible();
  await page.getByRole("link", { name: /See the results/ }).click();
  await expect(page).toHaveURL(/\/evals$/);
});

test("the evals page shows the stored run with all four variants", async ({ page }) => {
  await page.goto("/evals");
  await expect(page.getByText(/^Winner:/)).toBeVisible();
  for (const variant of ["small-v1", "small-v2", "large-v1", "large-v2"]) {
    await expect(page.getByRole("cell", { name: new RegExp(`^${variant}`) }).first()).toBeVisible();
  }
  await page.getByRole("button", { name: /·/ }).first().click();
  await expect(page.getByText(/^Judge \d/)).toBeVisible();
});

test("the automation worker gets through both layouts and its runs show up", async ({
  page,
  baseURL,
}) => {
  for (const layout of ["a", "b"] as const) {
    const startUrl = `${baseURL}/quiz?layout=${layout}`;
    const result = await traverseFunnel(page, { startUrl, loadingTimeoutMs: 20_000 });
    expect(result.error).toBeNull();
    expect(result.steps.at(-1)?.screen).toBe("checkout");
    await postReport(API, "e2e-ingest-key", {
      ...result,
      trigger: "ci",
      targetUrl: startUrl,
      funnelVariant: layout,
      workerVersion: "e2e",
      retries: 0,
    });
  }

  await page.goto("/automation");
  await expect(page.getByRole("cell", { name: "e2e" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Steps" }).first().click();
  await expect(page.getByText("keyword rules").first()).toBeVisible();
});
