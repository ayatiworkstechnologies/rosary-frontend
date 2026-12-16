# 02 — Backend Fixes

Branch `fix/regression-bug-fixes` in `rosary-backend`, based on `dd79dc9`. Not pushed, not deployed. No database migration is needed.

### BUG-01 — Admins could remove their own access (`7acbead`)
- **Root cause:** the admin check was attached to the router, so the handlers never knew who was calling.
- **Fix:** `lock_user_for_access_removal` in `app/api/v1/admin/users.py` now guards deactivation, deletion and role changes. An admin acting on their own account gets 409 with a specific message. Both rows are locked in id order, and the acting admin must still be an active admin after the lock.
- **Why the last admin is safe:** the acting admin is always active and can never be the target, so at least one active admin remains after every change. If two admins remove each other at once, the second gets 403.
- **Unchanged:** editing your own name, email or username; managing other admins; linked-record checks; password resets.

### BUG-02 — Admin schedules ignored the exam dates (`252a4fe`)
- **Root cause:** only the teacher endpoints had the check.
- **Fix:** one rule, `app/services/exam_schedule_rules.py`, used by admin and teacher create and update. Messages and status (400) match the teacher ones.
- **Choice:** the admin form resubmits every field, so an update is checked only when the exam or date changes. Schedules saved outside the window before this fix stay editable.

### BUG-03 — Implausible dates of birth accepted (`6ce27b8`)
- **Root cause:** no range check in `app/schemas/admin_student.py`.
- **Fix:** create and update require a date from 01-01-1900 up to yesterday (422 otherwise). A refused request creates no student and no login.
- **Choice:** 1900 only catches typing mistakes. It is not an age policy; the school can choose a tighter limit.

### BUG-06 — Simultaneous sends returned 500 (`d2c7813`)
- **Root cause:** the unique-key error is raised by `flush()`, which ran before the recovery block.
- **Fix:** the inserts moved inside the existing recovery block. The loser rolls back and returns the winner's batch with `idempotent_replay: true`, or 409 if the content differs.

### BUG-07 — Tracebacks discarded (`99665cb`)
- **Root cause:** 53 handlers used `print(str(e))`.
- **Fix:** all 53 use `logger.exception`, following `app/main.py`. Status codes and client messages are unchanged.
- **Privacy:** `hide_parameters=True` on the engine keeps bound values (names, emails, password hashes) out of SQLAlchemy errors. The old `print` calls did expose them.
- **Residual:** MySQL's own "Duplicate entry '…'" text can still contain the clashing value. The handlers check for duplicates first, so this needs a race to happen.
- **Not added:** request ids. The application has no request-id support to connect to.

### BUG-09 — Personal addresses in documentation (`fc2d1c7`)
- **Fix:** replaced by `@example.com` addresses in `docs/AUTOMATIC_EMAIL_NOTIFICATIONS.md`. No other tracked document or config contains a personal address.
- **History:** the addresses remain in earlier commits, starting at `27e001d`. History was not rewritten (see 07).

### Tests added (35 test methods)
| File | Methods | Covers |
|---|---:|---|
| `tests/test_admin_account_protection.py` | 8 | BUG-01 |
| `tests/test_exam_schedule_window.py` | 7 | BUG-02 |
| `tests/test_student_date_of_birth.py` | 5 | BUG-03 |
| `tests/test_notification_idempotency_race.py` | 5 | BUG-06 |
| `tests/test_error_logging.py` | 5 | BUG-07 |
| `tests/test_mysql_integration.py` (`0fc8a29`) | 5 | MySQL-only behaviour |
