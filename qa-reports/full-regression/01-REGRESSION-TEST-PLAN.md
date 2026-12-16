# 01 — Regression Test Plan

**Run date:** 2026-12-14 · **Backend commit:** `dd79dc9` (rosary-backend `main`) · **Frontend commit:** `c2ba0a9` (rosary-frontend `main`)

## 1. Scope

The plan covers every implemented module in the Admin, Teacher and Parent portals, all 137 backend API operations, the automatic parent email outbox and its worker, the admin bulk notification path, role and data-isolation security, and responsive UI at 6 viewports.

## 2. Environment and safety

| Item | Configuration actually used | Why |
|---|---|---|
| Database | Isolated SQLite. API suites use in-memory SQLite through the project guard `tests/_env.py`. E2E uses a file DB at `rosary-backend/e2e_data/`, recreated on every boot by `scripts/e2e_server.py`. | No `.env` or MySQL credentials exist in either repo. A MySQL server is listening on :3306, but its credentials and ownership are unknown, so it was **not touched**. Docker daemon was not running, so no disposable MySQL container was possible. |
| Backend for E2E | `scripts/e2e_server.py` on 127.0.0.1:8017. It refuses MySQL and does not use the PM2/production port 8016. | Project's own safety design |
| Frontend for E2E | `next build` + `next start` on 127.0.0.1:3100, with `LOCAL_BACKEND_URL=http://127.0.0.1:8017` baked into the build rewrites | Production API cannot be reached. The routes-manifest was checked before the run (see 06). |
| Browser network | Every Playwright page uses `enforceLocalOnly`: requests to any non-localhost host are aborted | Stops leaks to production, CDNs or analytics |
| Email | `EMAIL_TRANSPORT=mock` by default. For sandbox tests the real `SMTPEmailTransport` was pointed at an **in-process aiosmtpd sink on 127.0.0.1** with a random port. | No Mailpit/MailHog binary was available and Docker was down. The local sink is an equivalent capture inbox. |
| Recipients | Only synthetic `*@example.com` addresses from the TEST_* seed plus QA-created synthetic users | No real school users |
| Credentials | Synthetic only (`e2e/.test-accounts.json`, gitignored) | — |

**Nothing was deployed. No production data was read or changed. No email left the machine.**

## 3. Tooling

| Layer | Tool |
|---|---|
| Backend API, DB and email | Pytest 9.2 + FastAPI TestClient (httpx), SQLAlchemy sessions for direct DB assertions, aiosmtpd 1.4.6 as the SMTP sink |
| Browser E2E | Playwright 1.64.1. Chromium, Firefox and WebKit for the cross-browser smoke; Chromium for flows and the responsive matrix |
| Reports | JUnit XML (pytest), Playwright HTML and JSON reports, screenshots, traces and videos retained on failure |

## 4. Suites executed

| # | Suite | Location | Type |
|---|---|---|---|
| S1 | Existing backend tests (21 modules) | `rosary-backend/tests/` | Pre-existing, run unchanged |
| S2 | Existing Playwright E2E (7 specs, desktop/tablet/mobile) | `rosary-frontend/e2e/` | Pre-existing, run unchanged |
| S3 | Security and negative regression | `suites/backend/test_security_regression.py` | **New** |
| S4 | Portal workflows, cross-portal flows, DB verification | `suites/backend/test_portal_workflows.py` | **New** |
| S5 | Email notification regression and SMTP sandbox | `suites/backend/test_email_regression.py` | **New** |
| S6 | Cross-browser smoke (Chromium/Firefox/WebKit) | `suites/e2e/cross-browser.spec.js` | **New** |
| S7 | Cross-portal UI flows | `suites/e2e/flows.spec.js` | **New** |
| S8 | Responsive and accessibility basics at 6 viewports | `suites/e2e/responsive.spec.js` | **New** |

All new suites live under `qa-reports/full-regression/suites/`. **No application code or existing test file in either repository was modified.**

## 5. How to re-run

```powershell
# backend (from rosary-frontend/qa-reports/full-regression/suites/backend)
..\..\..\..\..\rosary-backend\venv\Scripts\python.exe -m pytest -p no:cacheprovider test_security_regression.py
..\..\..\..\..\rosary-backend\venv\Scripts\python.exe -m pytest -p no:cacheprovider test_portal_workflows.py
..\..\..\..\..\rosary-backend\venv\Scripts\python.exe -m pytest -p no:cacheprovider test_email_regression.py

# browser (from rosary-frontend; requires a prior local `npx playwright test` build)
npx playwright test -c qa-reports/full-regression/suites/e2e/playwright.regression.config.js
```

Run each backend file in its own process. Each process gets a fresh in-memory DB, so the files cannot interfere with each other.

## 6. Evidence status vocabulary (email)

`TRIGGER` = business API succeeded · `QUEUED` = batch and delivery rows written · `ACCEPTED` = transport accepted (status `SENT`) · `SANDBOX` = message captured by the local SMTP sink · `REAL` = real inbox delivery. **REAL was never attempted and is never claimed.**

## 7. Entry and exit criteria

- Entry: isolated DB guard active, email transport mock or local-sink only, local-only browser routing.
- A test counts as **Passed** only after a successful execution.
- **Failed** means the assertion failed and the root cause was investigated and classified as an application defect.
- **Skipped/Blocked** means the test could not execute in this environment. The reason is recorded.
- Failures caused by test-side contract mistakes were corrected and re-run. They are listed in 12 §Test corrections so the process is transparent.
