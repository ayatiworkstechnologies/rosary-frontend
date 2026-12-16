# 00 — Baseline Analysis

Written on 2026-12-15, before any source file was modified.

## 1. Inputs
- `pdf.zip` was **not found** (home folder, both repositories, Downloads, three folder levels deep). The same 12 reports plus the combined report exist in `qa-reports/full-regression/` (Markdown) and `qa-reports/full-regression/pdf/` (PDF). Those were used, as the brief allows.
- Backend: `main` @ `dd79dc9`, clean. Frontend: `main` @ `c2ba0a9`; only `qa-reports/` was untracked.
- Regression baseline: 616 checks, 603 passed, 11 failed, 2 blocked.

## 2. Defects compared with the current code
All nine defects are still present in the source.

| ID | Sev | Where | Root cause confirmed in source | Data / email touched | Reproduction |
|---|---|---|---|---|---|
| BUG-01 | P1 | `app/api/v1/admin/users.py` (PUT, PATCH status, DELETE); `/admin/users` | Admin check is a router-level dependency, so handlers never know who is calling. No comparison with the caller, no protection of the last admin | `users`; no email | `test_admin_cannot_{deactivate,delete,demote}_self` |
| BUG-04 | P2 | `app/admin/dashboard/page.jsx:398` | Links to `/admin/exams/add`, which has no route. The create dialog lives in `/admin/exams` | none | Link integrity test |
| BUG-05 | P2 | `app/forgot-password/page.jsx` | Placeholder text only; no backend reset endpoint | none | Forgot-password test ×3 browsers |
| BUG-02 | P3 | `app/api/v1/admin/exam_schedules.py` (create, update) | Date-window check exists only in `app/routes/teacher.py` | `exam_schedules`; staff in-app notice | `test_admin_schedule_rejects_date_outside_exam_window` |
| BUG-03 | P3 | `app/schemas/admin_student.py` | `date_of_birth` is a bare `date`; its value becomes the parent's password | `students`, `users` | `test_admin_student_validation[bad6]` |
| BUG-06 | P3 | `app/routes/admin_notifications.py` | `flush()` runs before the `try` that handles a key collision | `email_notification_batches`, `email_deliveries`, `notifications` | `diag-concurrent-idempotency.mjs` |
| BUG-07 | P3 | `app/api/v1/admin/*.py`, `app/services/notification_service.py` | `print(str(e))` discards the traceback | none | source scan |
| BUG-08 | P3 | nine pages | Visible `<label>` elements are not associated with their controls; filter selects have no name at all | none | `a11y.json` evidence |
| BUG-09 | P3 | `docs/AUTOMATIC_EMAIL_NOTIFICATIONS.md` | Two real addresses in an example value | none | source scan |

## 3. Findings that shape the fixes
- **BUG-01:** the edit form always sends `role` and `is_active`, so an admin must still be able to save their own name with those values unchanged. Parent and teacher endpoints restrict their `users` writes by role, so they cannot remove an admin.
- **BUG-05:** nothing in the code or documentation approves self-service reset. Parent and teacher logins accept the date of birth, and admins can reset any password in the portal. The fix is therefore recovery instructions, not a reset flow.
- **BUG-03:** login accepts the student's date of birth directly, in four formats. Changing that scheme needs an approved migration and is out of scope.
- **BUG-07:** SQLAlchemy puts bound values (names, emails, password hashes) in its exception text. Logging full tracebacks without hiding them would leak data, so that has to change together with the handlers.

## 4. Test environment
- SQLite for the existing suites; synthetic accounts only; mock or local-capture email.
- A **private MySQL 8.0.46 instance** was created for this work: own data folder, `127.0.0.1:33307`, database `rosary_portal_test`. The MySQL service already running on port 3306 was not connected to.

## 5. Order of work
BUG-01 → 04 → 05 → 02 → 03 → 06 → 07 → 08 → 09 → email verification → MySQL verification → full regression.
