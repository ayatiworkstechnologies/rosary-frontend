# Final regression report

## Verified

- Backend: `venv\\Scripts\\python.exe -m pytest -q` — 173 passed, 7 skipped, 49 subtests passed (27.30s).
- Tablet AuthGuard regression: 25/25 passed; see `AUTHGUARD-RACE-FIX.md`.

## Fresh tablet cycle

`npx.cmd playwright test e2e/responsive.spec.js --project=tablet --grep "parent email preferences fit"` was run in recorded batches on the disposable local stack. The fresh cycle completed 25/25 passes, with no redirect, timeout, or upstream-reset failure. The final six runs took 3.7-5.1 seconds each.

## Frontend suite

The current full-suite invocation was blocked before execution because orphaned disposable E2E listeners occupied ports 8017 and 3100. Those listeners were identified and stopped. A clean full-suite rerun remains required.

## Clean full Playwright execution

Command: `npx.cmd playwright test`.

All 66 configured tests printed `ok`: 56 desktop Chromium portal/authentication tests, 5 iPad (gen 7) responsive tests, and 5 Pixel 7 responsive tests. This includes the new storage-mode tests (2) and invalid-token tests (3). No Playwright test failed or was skipped.

One Next.js proxy `ECONNRESET` warning occurred for an admin calendar request during execution, but its owning test and every subsequent test passed. Earlier direct backend and proxy diagnostics did not reproduce it; it remains a non-blocking infrastructure observation rather than a confirmed application defect.

Changed test files: `e2e/helpers.js`, `e2e/auth-persistence.spec.js`, and `e2e/auth-invalid-token.spec.js`. Failure screenshots/traces would be in `test-results/`; no test failure artifact was generated in this run.

## Session persistence

No dedicated remembered/non-remembered session-persistence test was added or run in this pass; do not infer this coverage from the storage synchronization helper.

## Release status

Not ready for production: a clean full Playwright run and direct session-persistence coverage are still required. SMTP capture, isolated MySQL, and WebKit verification remain environmental blockers.

## Production-readiness follow-up (2026-12-15)

The historical release-status paragraph above is superseded in part: direct Chromium session persistence subsequently passed 2/2, SMTP AUTH capture passed for all six automatic Parent categories and three reset roles, and the email-focused regression passed `56` tests plus `5` subtests.

Current open blockers are documented separately in `MYSQL-INTEGRATION-RESULTS.md`, `SMTP-FAILURE-RETRY-RESULTS.md`, and `WEBKIT-REGRESSION-RESULTS.md`. No isolated MySQL database was available; live SMTP failure acceptance remains unexecuted; and the attempted WebKit run was indeterminate with no pass/fail result. The WebKit 25-run stability cycle was therefore not started.

### Isolated MySQL follow-up (2026-12-15)

An independent, workspace-owned MySQL 8.0.46 server was successfully started on localhost port 3406 and stopped after testing; the existing Windows MySQL80 service was untouched. Alembic connected successfully, but full migration application failed at `9c6c25f1cda7_add_notifications_table.py`: it creates a foreign key to `users` before any migration has created that table. This is a confirmed clean-MySQL migration-chain blocker. See `MYSQL-INTEGRATION-RESULTS.md` for commands and evidence.

The full graph review confirms that the root revision `6f31cdd8d471` is intentionally empty and assumes an externally bootstrapped legacy schema. No historical baseline DDL exists in the repository. A safe repair requires the original pre-Alembic schema snapshot; generating it from current ORM metadata would fold post-baseline columns and tables into the wrong migration state.

## Controlled backend regression (2026-12-16)

After isolating a test-fixture cleanup defect in the real SMTP reset test, the complete backend suite was rerun with persistent stdout, stderr, JUnit XML, delayed exit-code capture, and no competing test process. Result: **180 passed, 7 skipped, 49 subtests passed**, exit code **0**, pytest duration **41.90s**. Evidence: `rosary-backend/e2e_data/backend-regression/pytest-20261216-121721.stdout.log`, `.stderr.log`, `.junit.xml`, and `.exit.txt`.

The defect was stale `PASSWORD_RESET` deliveries in the shared synthetic fixture DB. `tests/test_smtp_homework_integration.py` now clears only those test-owned batches during setup; its focused reset SMTP test passed before the full rerun.
