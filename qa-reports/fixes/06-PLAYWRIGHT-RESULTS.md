# 06 — Playwright Results

Production build of the fix branch, disposable SQLite backend, synthetic accounts.

| Suite | Coverage | Passed | Failed |
|---|---|---:|---:|
| Project suite (`e2e/`), final run | Desktop, tablet, mobile; admin, teacher, parent | 61 | 0 |
| Original regression suite | Chromium, Firefox, WebKit, six screen sizes, full workflows | 53 | 1 |

The project suite had 51 tests; 10 were added in `e2e/regression-fixes.spec.js`.

## Original failures, re-run

| Original failure | Now |
|---|---|
| Forgot password, 3 browsers (BUG-05) | Pass |
| Broken link check (BUG-04) | Pass |

## The one failure

`[webkit] expired/garbage token is rejected and user returns to /login` stops with `Frame load interrupted`: the app's redirect to the login page interrupts the navigation the test is waiting for.

| Code | Runs | Failed |
|---|---:|---:|
| Original (`c2ba0a9`) | 25 | 15 |
| Fix branch | 16 | 3 |

The same error appears on the original code, so the fixes did not cause it. It is an unreliable test on Windows WebKit and was left unchanged. A first comparison run was discarded because its build was misconfigured.
