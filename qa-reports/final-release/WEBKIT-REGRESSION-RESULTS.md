# WebKit regression results

Date: 2026-12-15.

## Configuration

The frontend uses `@playwright/test` 1.64.1. The compatible local bundle contains `webkit-2370`. A dedicated `webkit` project was added to `playwright.config.js`; it preserves the existing desktop, tablet, and mobile project definitions and excludes the Chromium-specific responsive project.

## Execution

```powershell
npx.cmd playwright test e2e/auth-persistence.spec.js --project=webkit --reporter=list
```

The disposable backend and frontend reached readiness and the runner announced two tests. Its process completed teardown of both listeners, but did not return a completed Playwright result, pass/fail summary, or test artifact through the local execution channel. No browser process or failure screenshot was retained.

Result: blocked / indeterminate. No WebKit tests are counted as passed. The required 25-run WebKit login-race cycle was not started.

## Next safe action

Run the command interactively in a terminal with stdout redirected to a retained local log, then investigate any browser-launch or runner shutdown diagnostic before scheduling the 25-repeat run.
