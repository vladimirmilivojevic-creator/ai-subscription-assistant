import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Tests drive a real headless Chromium against small HTML fixtures.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
