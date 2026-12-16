# 10 — UI, Cross-Browser & Responsive Report

**Executed 22 in the UI category · Passed 18 · Failed 4.** Portal-specific UI tests are counted in 03/04/05.
Artefacts: `evidence/playwright-html-report/index.html`, `evidence/playwright-existing-html-report/`, `evidence/screenshots/` (24 viewport captures), `evidence/playwright-artifacts/` (trace.zip + video.webm + screenshot for each failure).

## 1. Final browser-suite run (fresh DB): 54 tests, 50 passed, 4 failed

| Project | Passed | Failed | Failures |
|---|---|---|---|
| chromium (smoke + 9 flows) | 14 | 2 | forgot-password (BUG-05), link integrity (BUG-04) |
| firefox | 6 | 1 | forgot-password (BUG-05) |
| webkit | 6 | 1 | forgot-password (BUG-05) |
| vp-375x812 / 390x844 / 768x1024 / 1024x768 / 1440x900 / 1920x1080 | 4 each (24) | 0 | — |

Existing suite (`rosary-frontend/e2e`, unchanged): **51 tests, 50 passed, 1 failed.**
- The first run had 5 `tablet` errors: "WebKit executable doesn't exist". That was environmental; browsers were installed for 1.64.1 and the run repeated.
- Rerun: 4/5 pass. `parent email preferences fit small screens` is **flaky (1/3 passes)**. Root cause: `e2e/helpers.js:login` hard-navigates immediately after the URL changes, and the Windows WebKit port hasn't flushed `localStorage` yet. Diagnostics: 4/5 bounce with an instant goto, 0/5 after a 1 s settle (`evidence/diag-webkit-parent-profile*.json`). **Test-harness issue, not an app defect.** Recommend waiting for the post-login page to settle in that helper.

## 2. Responsive checks at 375×812, 390×844, 768×1024, 1024×768, 1440×900, 1920×1080

| Check | Result |
|---|---|
| Login page fits, no horizontal overflow | ✔ all 6 |
| Admin (dashboard, students table, fees table, notifications, circular form) | ✔ no overflow, navigation reachable (sidebar or menu toggle) |
| Teacher (dashboard, attendance, results) | ✔ |
| Parent (dashboard, fees, results, attendance) | ✔ |
| HTTP 5xx during page sweeps | ✔ none in the final run. One transient 500 in an earlier run; see BUG-07 / 11 §2. |
| Overflow defect screenshots | None needed (0 overflow defects) |

## 3. Accessibility basics (automated DOM heuristics, not a full WCAG audit)

- **BUG-08:** `<select>` controls without any accessible name on 9 pages; unlabelled `<input>` on 3 pages (list in 11).
- Buttons and links all had accessible names; all images had `alt`; `<html lang>` present.

## 4. Other UI findings

- BUG-04: Dashboard "Create Exam" → 404. It also leaves a pending prefetch, so the admin dashboard never reaches network idle.
- BUG-05: "Forgot Password?" leads to a placeholder page in all 3 browsers.
- Validation messages: over-marks and invalid credentials display correctly (existing and new specs).
- Loading and error states: no "Application error" or "Something went wrong" rendered on any of 31 module pages × 3 browsers.
