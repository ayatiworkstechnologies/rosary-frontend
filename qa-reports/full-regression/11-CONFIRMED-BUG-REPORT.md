# 11 — Confirmed Bug Report

Every bug below was reproduced by an executed test or tool run, and its root cause was located in code. Environment-only artefacts are listed separately in §2 and are **not** counted as bugs.

| ID | Sev | Module | Title |
|---|---|---|---|
| BUG-01 | **P1** | Admin › Users | An admin can deactivate, delete or demote their own account, with no recovery path |
| BUG-04 | **P2** | Admin › Dashboard | The "Create Exam" quick action links to a 404 page |
| BUG-05 | **P2** | Auth (all portals) | The "Forgot Password?" link leads to a placeholder; no password recovery exists |
| BUG-02 | P3 | Admin › Exam schedules | Admin can schedule an exam outside the exam's date window; the teacher path rejects it |
| BUG-03 | P3 | Admin › Students | A future date of birth (2099) is accepted and becomes the parent's login password |
| BUG-06 | P3 | Admin › Notifications | Concurrent duplicate send with the same idempotency key returns HTTP 500 |
| BUG-07 | P3 | Backend (observability) | 53 exception handlers `print()` and discard the traceback, so 500s can't be diagnosed |
| BUG-08 | P3 | UI accessibility | Form selects and inputs have no accessible label on 9 pages |
| BUG-09 | P3 | Repo hygiene | Backend docs contain two real personal email addresses as example allowlist values |

No P0 defects were found.

---

### BUG-01 — Admin can deactivate, delete or demote their own account (P1)
- **API:** `PATCH /api/v1/admin/users/{id}/status`, `DELETE /api/v1/admin/users/{id}`, `PUT /api/v1/admin/users/{id}` · **UI:** `/admin/users`
- **Steps:**
  1. Log in as an admin.
  2. Call PATCH status `{"is_active": false}` with the admin's own id. The same happens with DELETE, or with PUT `{"role": "PARENT"}`.
- **Expected:** 400/403/409, e.g. "You cannot deactivate your own account". The last active admin should be protected too.
- **Actual:** HTTP 200. The admin's session immediately gets 403 "User account is inactive" (or 401 after delete, or 403 after demotion). In the first regression run this locked out the test admin and cascaded into 9 follow-on failures.
- **Root cause:** `app/api/v1/admin/users.py` status handler (≈L689), `delete_admin_user` (L721) and update (≈L480) never compare `user_id` with the current admin, and never count the remaining active admins. `app/admin/users/page.js` doesn't hide these actions for the current user. No password-reset workflow exists (BUG-05), so recovery needs direct DB access.
- **Evidence:** `evidence/pytest-portal_workflows.log` — `test_admin_cannot_deactivate_self`, `test_admin_cannot_delete_self`, `test_admin_cannot_demote_self` (each uses a disposable admin).
- **Fix:** Reject self-deactivation, self-deletion and self-role-change. Reject any change that would leave zero active admins. Hide or disable the actions for the current row in the UI.
- **Status:** Open

### BUG-04 — Dashboard "Create Exam" quick action → 404 (P2)
- **Page:** `/admin/dashboard` → `/admin/exams/add`
- **Steps:** Log in as admin and click **Create Exam** in Quick Actions.
- **Expected:** An exam-creation form, or the exams page with its create dialog.
- **Actual:** HTTP 404. No `app/admin/exams/add` route exists. Next.js also leaves a never-completing RSC prefetch for this URL on the dashboard, which stops the page from ever reaching network idle.
- **Root cause:** `app/admin/dashboard/page.jsx:398` `href: "/admin/exams/add"`.
- **Evidence:** `flows.spec.js` "Link integrity" failure (`admin: /admin/exams/add`); `evidence/diag-admin-pending.json`; `curl` → 404.
- **Fix:** Point the link at `/admin/exams` (where exams are created) or add the route.
- **Status:** Open

### BUG-05 — "Forgot Password?" is a dead end (P2)
- **Page:** `/login` → `/forgot-password`
- **Expected:** A recovery flow, or at least instructions (e.g. "contact the school office").
- **Actual:** The page shows only "Password recovery will be available here." There is no backend reset endpoint for any role. Reproduced in Chromium, Firefox and WebKit.
- **Root cause:** `app/forgot-password/page.jsx` (placeholder); linked from `app/login/page.jsx:1520`.
- **Fix:** Short term, replace the placeholder with actionable contact instructions or hide the link. Long term, implement a reset workflow.
- **Status:** Open

### BUG-02 — Admin schedule ignores the exam date window (P3)
- **API:** `POST /api/v1/admin/exam-schedules`
- **Steps:** Create an exam running from day 1 to day 20, then POST a schedule dated day 60.
- **Expected:** 400/422, as the teacher path returns.
- **Actual:** Admin → **201**. Teacher `POST /api/v1/teacher/exam-schedule` → 400.
- **Root cause:** The window check exists only in `app/routes/teacher.py:2799-2810` (and `:3028-3036` for updates). `app/api/v1/admin/exam_schedules.py` has no equivalent.
- **Evidence:** `test_admin_schedule_rejects_date_outside_exam_window`.
- **Fix:** Share one validator between both paths, for create and update.
- **Status:** Open

### BUG-03 — Future date of birth accepted (P3)
- **API:** `POST /api/v1/admin/students` · **UI:** `/admin/students/add`
- **Actual:** `date_of_birth: "2099-01-01"` → 201. The DOB also becomes the generated parent password (DDMMYYYY), so a typo silently creates a wrong credential.
- **Root cause:** No range validator in `app/schemas/admin_student.py`.
- **Evidence:** `test_admin_student_validation[bad6]`.
- **Fix:** Reject DOB ≥ today (and add a sensible lower bound).
- **Status:** Open

### BUG-06 — Concurrent duplicate notification send → HTTP 500 (P3)
- **API:** `POST /api/v1/admin/notifications/send`
- **Steps:** Fire 6 identical requests concurrently with the same `idempotency_key`.
- **Expected:** One request creates the batch; the others get the idempotent replay (200), or 409.
- **Actual:** 1 × 200 and **5 × 500**. Data stayed correct: exactly 1 notification was created.
- **Root cause:** `app/routes/admin_notifications.py:500-501` runs `db.add(batch); db.flush()` **before** the `try:` at L533. The unique-key violation is raised at flush, outside the replay-recovery block that only wraps `commit()`. Code inspection shows MySQL would take the same path. That was not executed on MySQL.
- **Impact:** A double-click or network retry shows an error even though the send succeeded. The UI reuses its key (`page.jsx:452`), so resubmitting replays safely.
- **Evidence:** `evidence/diag-concurrent-idempotency.json`.
- **Fix:** Move the `flush()` inside the `try` and catch `IntegrityError` there.
- **Status:** Open

### BUG-07 — Exceptions swallowed with `print()` (P3)
- **Files:** 53 `except Exception` blocks across `app/api/v1/admin/{circulars,classes,dashboard,fees,parents,parent_links,school_events,students,teachers}.py` and `app/routes/admin_notifications.py`. Only 2 places use `logger.exception`.
- **Actual:** The traceback is discarded, the client gets a generic "Failed to load …" 500, and stdout is block-buffered under process managers. During this run, a one-off `500 GET /api/v1/admin/circulars?is_active=true` could not be root-caused because nothing was logged.
- **Fix:** Use `logger.exception(...)` in every such handler.
- **Status:** Open

### BUG-08 — Unlabelled form controls (P3, accessibility)
- **Pages:** `<select>` without label, `aria-label` or title on `/admin/students`, `/admin/fees`, `/admin/circulars/add`, `/teacher/attendance`, `/teacher/results`, `/parent/dashboard`, `/parent/fees`, `/parent/results`, `/parent/attendance`. Unlabelled `<input>` on `/admin/circulars/add`, `/teacher/attendance`, `/parent/attendance`. The result is the same at all 6 viewports.
- **Evidence:** `a11y.json` attachments in `evidence/playwright-html-report`.
- **Fix:** Add `aria-label` or an associated `<label for>`. This fails WCAG 2.1 SC 1.3.1 / 4.1.2.
- **Status:** Open

### BUG-09 — Personal email addresses in committed docs (P3)
- **File:** `rosary-backend/docs/AUTOMATIC_EMAIL_NOTIFICATIONS.md`. The example value of `EMAIL_HOMEWORK_TEST_RECIPIENTS` contains two real individuals' addresses. They are not reproduced here.
- **Fix:** Replace them with `@example.com` placeholders.
- **Status:** Open

---

## 2. Investigated and NOT counted as application bugs

| Item | Finding | Classification |
|---|---|---|
| Teacher–class assign API returns 500 | MySQL-only `<=>` (`teachers.py:1396/1568`) on the SQLite test DB | Env-blocked. A portability improvement is recommended (07 §3). |
| User delete 409 "linked to parent records" | SQLite does not enforce `ON DELETE CASCADE`; a freed id was reused | Env artifact (07 §3) |
| WebKit parent bounced to /login after hard navigation | The Windows WebKit port flushes `localStorage` asynchronously. It reproduced 4/5 times with an instant `goto` and 0/5 times after a 1 s settle. | Test-harness timing. The existing helper `e2e/helpers.js:login` should wait for the page to settle. |
| One-off 500 on `GET /admin/circulars?is_active=true` (1024×768 run) | 0/60 replays of this endpoint, within 420 mixed concurrent requests; root cause hidden by BUG-07 | Unconfirmed / intermittent; tracked under BUG-07 |
| Existing `tablet` project 5 failures on the first run | WebKit binary for Playwright 1.64.1 was not installed | Environment. Fixed, then re-run. |
