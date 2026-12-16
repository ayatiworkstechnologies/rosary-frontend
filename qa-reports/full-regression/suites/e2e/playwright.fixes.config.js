// Full-regression Playwright config. Reuses the project's disposable stack:
// SQLite-only backend (scripts/e2e_server.py, :8017) + production build of the
// frontend (:3100) whose /backend proxy is pinned to the local backend.
// Credentials in traces/videos are SYNTHETIC (exist only in e2e_data sqlite).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.resolve(here, "../../../..");
const OUT = path.resolve(here, "../../../fixes/evidence/rerun");
const backendUrl = "http://127.0.0.1:8017";
const PORT = 3100;

const VIEWPORTS = [
  [375, 812], [390, 844], [768, 1024], [1024, 768], [1440, 900], [1920, 1080],
];

export default defineConfig({
  testDir: here,
  outputDir: path.join(OUT, "playwright-artifacts"),
  timeout: 60_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ["list"],
    ["json", { outputFile: path.join(OUT, "playwright-regression-results.json") }],
    ["html", { outputFolder: path.join(OUT, "playwright-html-report"), open: "never" }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "chromium", testMatch: /(cross-browser|flows)\.spec\.js/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "firefox", testMatch: /cross-browser\.spec\.js/,
      use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 900 } } },
    { name: "webkit", testMatch: /cross-browser\.spec\.js/,
      use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 } } },
    ...VIEWPORTS.map(([w, h]) => ({
      name: `vp-${w}x${h}`,
      testMatch: /responsive\.spec\.js/,
      use: { ...devices["Desktop Chrome"], viewport: { width: w, height: h },
             isMobile: w < 768, hasTouch: w < 1024 },
    })),
  ],
  webServer: [
    {
      command: 'cmd /c "venv\\Scripts\\python.exe scripts\\e2e_server.py > e2e_data\\server.log 2>&1"',
      cwd: path.resolve(FRONTEND, "../rosary-backend"),
      url: `${backendUrl}/health`,
      reuseExistingServer: process.env.E2E_REUSE === "1",
      timeout: 120_000,
    },
    {
      command: `npm run start -- --port ${PORT} --hostname 127.0.0.1`,
      cwd: FRONTEND,
      url: `http://127.0.0.1:${PORT}/login`,
      reuseExistingServer: process.env.E2E_REUSE === "1",
      timeout: 180_000,
      env: { LOCAL_BACKEND_URL: backendUrl, NEXT_PUBLIC_API_URL: "/backend/api/v1" },
    },
  ],
});
