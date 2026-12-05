import { defineConfig, devices } from "@playwright/test";

const API = "http://localhost:8787";
const WEB = "http://localhost:3000";

/**
 * End-to-end: the real Next.js app against the Hono API running on Node with
 * in-memory PGlite and recorded LLM responses. One worker, because every test
 * shares that single database.
 */
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 60_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: WEB, trace: "retain-on-failure", ...devices["Desktop Chrome"] },
  webServer: [
    {
      command: "npm run start:node -w apps/api",
      url: `${API}/health`,
      reuseExistingServer: !process.env.CI,
      env: { PORT: "8787", INGEST_KEY: "e2e-ingest-key", ALLOWED_ORIGINS: WEB },
      timeout: 120_000,
    },
    {
      // CI builds the app first (NEXT_PUBLIC_API_URL is inlined at build time).
      command: process.env.CI ? "npm run start -w apps/web" : "npm run dev -w apps/web",
      url: WEB,
      reuseExistingServer: !process.env.CI,
      env: { NEXT_PUBLIC_API_URL: API },
      timeout: 180_000,
    },
  ],
});
