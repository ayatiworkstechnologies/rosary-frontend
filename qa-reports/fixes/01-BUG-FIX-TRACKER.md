# 01 — Bug Fix Tracker

All nine original defects are fixed on `fix/regression-bug-fixes` in both repositories. BE = `rosary-backend`, FE = `rosary-frontend`.

| Bug | Sev | Root cause | Files changed | Fix | Tests added | Before | After | Regression | Status | Commit |
|---|---|---|---|---|---|---|---|---|---|---|
| BUG-01 | P1 | Handlers never compared the target with the caller | BE `admin/users.py`; FE `admin/users/page.js`, `lib/admin-users.js` | 409 on self-removal; row locks; own-row actions disabled | 8 API, 2 browser | 200, admin locked out; on MySQL two admins could remove each other | 409; one admin always survives 15 MySQL races | Pass | **Fixed** | BE `7acbead`, FE `38a633d` |
| BUG-04 | P2 | Link to a route that does not exist | FE `dashboard/page.jsx`, `exams/page.js` | Opens the existing create dialog | 1 browser | 404 and a stuck request | Exam created from the action; page settles | Pass | **Fixed** | FE `0c4dff9` |
| BUG-05 | P2 | Placeholder page | FE `forgot-password/page.jsx` | Recovery steps through the school office | 1 browser | Dead end | Clear steps, link back to login | Pass, 3 browsers | **Fixed** (automated reset still not implemented) | FE `82a979d` |
| BUG-02 | P3 | Date check only in the teacher endpoints | BE `exam_schedule_rules.py`, `exam_schedules.py`, `teacher.py` | One shared rule | 7 API | Admin 201 outside the window | 400, same as teacher | Pass | **Fixed** | BE `252a4fe` |
| BUG-03 | P3 | No range check | BE `admin_student.py`; FE student forms, `adminStudentService.js`, `date-of-birth.js` | 01-01-1900 to yesterday; readable errors | 5 API, 1 browser | 2099 accepted, wrong login created | 422, no student or login created | Pass | **Fixed** | BE `6ce27b8`, FE `57e03a9` |
| BUG-06 | P3 | Key error raised outside the recovery block | BE `admin_notifications.py` | Inserts moved inside it | 5 API | 1 × 200, 5 × 500 | 6 × 200, one batch, one email | Pass, SQLite and MySQL | **Fixed** | BE `d2c7813` |
| BUG-07 | P3 | `print(str(e))` in 53 handlers | BE 9 admin modules, `notification_service.py`, `database.py` | `logger.exception`; SQL values hidden | 5 API | Traceback lost | Traceback in the server log only | Pass | **Fixed** | BE `99665cb` |
| BUG-08 | P3 | Labels not linked to controls | FE nine pages | Linked labels, named filters | 5 browser | Unnamed controls on 9 pages | None | Pass | **Fixed** | FE `b8e7251` |
| BUG-09 | P3 | Real addresses in an example | BE `AUTOMATIC_EMAIL_NOTIFICATIONS.md` | `@example.com` addresses | Source scan | 2 personal addresses | 0 in current files; still in Git history | Pass | **Fixed** | BE `fc2d1c7` |

Each API or browser fix was committed only after its own tests passed. The API tests for BUG-01, 02, 03 and 06 were first run without the fix and failed as expected.
