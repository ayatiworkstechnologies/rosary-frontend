# AuthGuard login-race verification

Root cause: the E2E helper treated token persistence as authentication completion. A following hard navigation could start before the protected route's `AuthGuard` had completed `/auth/me` validation.

Changed: `e2e/helpers.js`. The helper now requires a token in either browser storage, a non-login URL, and the visible role dashboard navigation link. It does not log tokens or use fixed waits. No application authentication code changed.

Focused tablet test, Chromium iPad (gen 7) project: 25 attempts, 25 passed, 0 failed, 0 redirects, 0 timeouts; individual runs took 3.8-5.0 seconds.

Remaining: remembered/non-remembered dedicated session tests and complete Playwright/backend reruns were not run in this pass. SMTP capture, MySQL and WebKit remain environment blockers.
