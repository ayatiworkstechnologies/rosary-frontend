# 08 — Final Regression Report

2026-12-15. Branch `fix/regression-bug-fixes` in both repositories. Nothing was pushed or deployed.

## 1. Outcome

**All nine original defects are fixed**, and every original reproduction now passes. The change is ready for code review and staging, **not yet for production**: REM-01 must be checked against the production database's time zone first.

## 2. Test results

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Backend suite, SQLite | 167 | 0 | 7 (MySQL only) |
| Security and cross-role access | 310 | 0 | 0 |
| Portal workflows | 33 | 0 | 2 (covered on MySQL) |
| Email regression | 26 | 0 | 0 |
| Project Playwright suite | 61 | 0 | 0 |
| Original Playwright suite | 53 | 1 (unreliable test, see 06) | 0 |
| **Total** | **650** | **1** | **9** |

The backend suite was also run on MySQL: 167 passed and 9 failed by default, or 173 passed and 1 failed with fractional seconds truncated. Those failures are in existing tests, not in the fixes (see 05). All 7 MySQL-only tests pass. Nothing is blocked any more.

New tests: 35 backend and 10 browser.

## 3. Status by area

| Area | Status |
|---|---|
| Original bugs | 9 of 9 fixed |
| New findings | 7 open, REM-01 to REM-07 (see 07) |
| Parent email | All triggers pass on local capture; real provider not tested |
| Teacher and admin email | Not implemented; proposal in 04 |
| Automated password reset | Not implemented; recovery through the school office |
| MySQL | Verified on an isolated 8.0.46 server |

## 4. Before release

1. Check the production MySQL time zone, and fix REM-01 if it is not UTC. India time delays stuck emails; a zone behind UTC can duplicate them.
2. Review and merge both branches, and release the backend first or together with the frontend. The backend enforces the rules; the pages only reflect them.
3. Add the school office's contact details to the forgot-password page.
4. Send one test email through the real provider to a test address.

No database migration is needed. To roll back, redeploy the previous versions.

## 5. Evidence

Logs are in `qa-reports/fixes/evidence/`. The re-run overwrote some of the original browser evidence; `full-regression/evidence/NOTE.md` lists what was replaced.
