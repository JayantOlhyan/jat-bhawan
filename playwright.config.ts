import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
/** Lets the write tests re-render pages after they change the database directly (POST /api/revalidate). */
export const E2E_REVALIDATE_SECRET = "e2e-revalidate-secret-not-for-production";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Runs against the production build (`npm run build` first).
    command: `npx next start --port ${PORT}`,
    url: `http://localhost:${PORT}/hi`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DEMO_ADMIN_PASSWORD: process.env.DEMO_ADMIN_PASSWORD ?? "e2e-demo-pass",
      // Write tests (throwaway database only) use the built-in test payment dialog.
      ...(process.env.E2E_ALLOW_WRITES === "1" ? { ALLOW_TEST_PAYMENTS: "true", REVALIDATE_SECRET: E2E_REVALIDATE_SECRET, ADMIN_ACCOUNT_EMAIL: process.env.ADMIN_ACCOUNT_EMAIL ?? "admin@localhost.test" } : {}),
    },
  },
});
