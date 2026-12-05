import { describe, expect, it } from "vitest";
import { OnboardingPlan, PLAN_JSON_SCHEMA, parseJsonOutput } from "../src/onboarding/plan-schema";
import { PLAN, planText } from "./helpers";

describe("parseJsonOutput", () => {
  it("extracts JSON wrapped in prose and code fences", () => {
    const result = parseJsonOutput(planText(), OnboardingPlan);
    expect(result).toEqual({ ok: true, value: PLAN });
  });

  it("reports missing JSON", () => {
    expect(parseJsonOutput("Sorry, I cannot help with that.", OnboardingPlan)).toEqual({
      ok: false,
      error: "No JSON object found in the output.",
    });
  });

  it("reports broken JSON", () => {
    expect(parseJsonOutput('{"headline": "x",}', OnboardingPlan)).toEqual({
      ok: false,
      error: "Output is not valid JSON.",
    });
  });

  it("lists schema issues with their paths, for the repair prompt", () => {
    const bad = { ...PLAN, recommendedPlanId: "lifetime", weeklySchedule: [] };
    const result = parseJsonOutput(JSON.stringify(bad), OnboardingPlan);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("weeklySchedule");
      expect(result.error).toContain("recommendedPlanId");
    }
  });

  it("exposes the schema as JSON Schema for prompts", () => {
    const schema = JSON.parse(PLAN_JSON_SCHEMA);
    expect(schema.required).toContain("recommendedPlanId");
  });
});
