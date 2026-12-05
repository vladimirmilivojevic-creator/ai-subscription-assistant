import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { traverseFunnel } from "../src/funnel";
import { detectScreen, keywordScreen, type Classifier } from "../src/screens";

const FIXTURE = pathToFileURL(
  new URL("./fixtures/funnel.html", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"),
).href;
const PERSONA = ["Reduce stress", "No equipment at home"];
let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(() => browser.close());

async function run(query: string, classify?: Classifier) {
  const page = await browser.newPage();
  const result = await traverseFunnel(page, {
    startUrl: `${FIXTURE}?${query}`,
    persona: PERSONA,
    classify,
    loadingTimeoutMs: 5000,
  });
  await page.close();
  return result;
}

describe("keywordScreen", () => {
  it.each([
    ["Question 2 of 7  How active are you?", "quiz_question"],
    ["Building your plan…", "loading"],
    ["Choose your plan. Renews at full price.", "paywall"],
    ["Demo checkout. No payment is taken.", "checkout"],
    ["Something went wrong", "error"],
    ["Lorem ipsum", "unknown"],
  ])("%s -> %s", (text, screen) => {
    expect(keywordScreen(text)).toBe(screen);
  });
});

describe("detectScreen", () => {
  it("prefers the data-screen marker", async () => {
    const page = await browser.newPage();
    await page.setContent('<main data-screen="paywall"><h1>Anything</h1></main>');
    expect(await detectScreen(page)).toEqual({ screen: "paywall", detectedBy: "marker" });
    await page.close();
  });

  it("asks the model when there is no marker and ignores unsure answers", async () => {
    const page = await browser.newPage();
    await page.setContent("<h1>Question 1 of 2</h1>");
    expect(
      await detectScreen(page, async () => ({ screen: "quiz_question", confidence: 0.9 })),
    ).toEqual({ screen: "quiz_question", detectedBy: "model" });
    expect(await detectScreen(page, async () => ({ screen: "result", confidence: 0.2 }))).toEqual({
      screen: "quiz_question",
      detectedBy: "keywords",
    });
    await page.close();
  });
});

describe("traverseFunnel", () => {
  it("walks variant A to checkout using stable markers and test ids", async () => {
    const result = await run("layout=a");
    expect(result.status).toBe("passed");
    expect(result.steps.map((s) => s.screen)).toEqual([
      "landing",
      "quiz_question",
      "quiz_question",
      "loading",
      "result",
      "paywall",
      "checkout",
    ]);
    expect(result.steps.every((s) => s.detectedBy === "marker")).toBe(true);
    expect(result.steps[1]!.selector).toBe("testid=continue");
    expect(result.steps[2]!.action).toBe("answer No equipment at home");
  });

  it("survives the variant B redesign with keyword detection and role selectors", async () => {
    const result = await run("layout=b");
    expect(result.status).toBe("passed");
    expect(result.steps[1]).toMatchObject({
      detectedBy: "keywords",
      selector: "role=button[name~continue|next]",
    });
  });

  it("uses the model classifier on variant B when one is configured", async () => {
    const classify: Classifier = async (text) => ({ screen: keywordScreen(text), confidence: 0.9 });
    const result = await run("layout=b", classify);
    expect(result.status).toBe("passed");
    expect(result.steps.filter((s) => s.detectedBy === "model").length).toBeGreaterThan(3);
  });

  it("retries a step whose button renders late", async () => {
    const result = await run("layout=a&flaky=1");
    expect(result.status).toBe("passed");
    expect(result.steps[1]!.attempts).toBeGreaterThan(1);
  });

  it("fails when the paywall hides the renewal terms", async () => {
    const result = await run("layout=a&noterms=1");
    expect(result.status).toBe("failed");
    expect(result.error).toContain("renewal terms");
    expect(result.steps.at(-1)).toMatchObject({ screen: "paywall", ok: false });
  });

  it("fails cleanly when the funnel cannot be opened", async () => {
    const page = await browser.newPage();
    const result = await traverseFunnel(page, { startUrl: "http://127.0.0.1:9/quiz" });
    expect(result).toMatchObject({ status: "failed", steps: [] });
    await page.close();
  });
});
