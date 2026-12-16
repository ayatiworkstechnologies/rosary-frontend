# 12 — Final Regression Summary

**Run:** 2026-12-14 · backend `dd79dc9` · frontend `c2ba0a9` · isolated SQLite + local SMTP sink · no production access, no real email, nothing deployed, **no application code modified** (`git status` in both repos shows only the new `qa-reports/` folder).

## Regression test summary

| Area | Total | Passed | Failed | Skipped (not implemented) | Blocked |
|---|---|---|---|---|---|
| Admin | 54 | 46 | 6 | 0 | 2 |
| Teacher | 24 | 24 | 0 | 0 | 0 |
| Parent | 31 | 31 | 0 | 0 | 0 |
| Backend APIs (existing non-email suite) | 89 | 89 | 0 | 0 | 0 |
| Database | *(DB assertions inside 10 Admin/Teacher/Parent tests and all 26 S5 email tests; not double-counted)* | — | — | — | MySQL: blocked |
| Parent Email | 68 | 68 | 0 | 0 | 0 |
| Teacher Email | 1 | 1 | 0 | 7 | 0 |
| Admin Email | 1 | 1 | 0 | 7 | 0 |
| Bulk Notifications | 7 | 6 | 1 | 0 | 0 |
| Security | 319 | 319 | 0 | 0 | 0 |
| Responsive / cross-browser UI | 22 | 18 | 4 | 0 | 0 |
| **Total** | **616** | **603** | **11** | **14 (not executed)** | **2** |

603 + 11 + 2 = 616 executions: pytest 510, new Playwright 54, existing Playwright 51 (final runs), plus 1 concurrency check counted under Bulk. Blocked = teacher–class assign API and user delete after a cascade, both SQLite limits. The MySQL integration layer as a whole is also blocked (see 07).

Of the 11 failures, **10 are confirmed application defects** and **1 is a test-harness flake** (existing WebKit tablet test).

## Required final output

1. **Discovered modules:** 41 functional modules counted per portal (Admin 19, Teacher 10, Parent 12). 137 API operations and 57 page routes.
2. **Total test scenarios:** 630 = 616 executed + 14 requested email triggers that turned out not to be implemented.
3. **Total tests executed:** 616 (pytest 510 · Playwright 54 new + 51 existing, final runs · 1 concurrency check). Diagnostic scripts used only for root-causing are not counted.
4. **Totals:** Passed 603 · Failed 11 · Blocked 2 · Skipped 14 (not implemented, not executed). The MySQL layer is also blocked.
5. **Admin portal:** Working, with defects. 1 P1 (self-lockout), 1 P2 (404 quick action), P3 validation gaps. Teacher–class assignment API was not executable on SQLite.
6. **Teacher portal:** Working. 24/24.
7. **Parent portal:** Working. 31/31.
8. **Backend/database integration:** Working on SQLite for every executed workflow, verified by direct DB assertions. MySQL-specific behaviour (migrations, `<=>` queries, cascades, `SKIP LOCKED`) is **not verified**.
9. **Parent automatic email:** Working. All 6 automatic categories verified to QUEUED with correct recipients, deduplication, gating and test-mode fail-closed. Homework verified to **SANDBOX** through the real SMTP transport. Retry, permanent failure, auto-suppression and kill switch all verified. **Real-inbox delivery not verified.**
10. **Teacher automatic email:** Not implemented. Verified that nothing is generated.
11. **Admin automatic email:** Not implemented. Verified that nothing is generated.
12. **Bulk notifications:** Working. Correct targeting, no duplicates, idempotency, count-confirmation guard and role restriction. One P3 defect: concurrent duplicate returns 500 (BUG-06).
13. **Confirmed bugs by severity:** P0: 0 · **P1: 1** (BUG-01) · **P2: 2** (BUG-04, BUG-05) · **P3: 6** (BUG-02, 03, 06, 07, 08, 09). Details are in `11-CONFIRMED-BUG-REPORT.md`.
14. **Remaining blockers:**
    - No isolated MySQL instance (Docker daemon down; no `rosary_portal_test` credentials), so the assign-class API, Alembic migrations, cascades and worker `SKIP LOCKED` are untested.
    - No authorised real inbox, so REAL delivery is unverified.
    - Mailpit/MailHog were not available; a local aiosmtpd sink was used instead.
15. **Overall readiness assessment:** **Not ready to sign off as-is. Conditionally ready after BUG-01 is fixed.** Core Teacher and Parent workflows, data isolation, role security (0 failures in 319 tests) and the parent email pipeline are solid. Fix BUG-01 (admin self-lockout with no recovery path) before release. Fix BUG-04/05 (visible broken navigation) in the same cycle. Re-run S4 and the browser suites, plus a MySQL-backed run of the teacher–class assignment and parent-delete paths, before final sign-off. (No readiness percentage is given: the evidence does not support one.)

## Test corrections made during the run (transparency)

These were mistakes in the **new test code**, fixed and re-run. None of them changed application behaviour:

- Parent links used `parent_profiles.id` instead of `users.id`.
- Message shorter than the API minimum (3 characters).
- Missing `idempotency_key`, `paid_date`, and marks-before-publish preconditions.
- Teacher circular in-app notices are titled "New Circular"; the test filter was wrong.
- Circulars deleted between cases caused SQLite id reuse.
- The SMTP sink needed AUTH because `provider_ready` requires credentials.
- The worker kill switch needs the category flag on during send.
- Playwright: `networkidle` replaced (blocked by BUG-04's pending prefetch); navigation-abort noise filtered; WebKit settle added; exact locators for `<select>` options and `textarea[name=description]`.
- The admin self-deactivation test first ran against the shared admin, which is how BUG-01 was found. It was then isolated to a disposable admin.

## Artefacts

`evidence/` holds: pytest logs + JUnit XML, Playwright HTML reports (new and existing), JSON results, failure traces/videos/screenshots, 24 viewport screenshots, route inventory, diagnostic JSONs. `suites/` holds the re-runnable new backend and browser suites.
