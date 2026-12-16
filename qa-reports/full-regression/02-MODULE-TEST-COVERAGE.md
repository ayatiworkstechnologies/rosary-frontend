# 02 — Module & Endpoint Inventory and Test Coverage

Source of truth: live OpenAPI contract of `app.main:app` (full dump in `evidence/route-inventory.txt`) and the Next.js `app/` route tree.

## 1. Discovered inventory

| Portal | Frontend routes | Backend operations |
|---|---|---|
| Admin | 30 pages (`/admin/*`) | 93 (`/api/v1/admin/*`) |
| Teacher | 9 pages | 16 (`/api/v1/teacher/*`) |
| Parent | 11 pages | 18 (`/api/v1/parent/*` incl. email preferences) |
| Shared (7) | `/` , `/login`, `/forgot-password`, `/verify-email`, `/unsubscribe`, `/demo-preview/*` ×2 (build-flag gated → 404) | auth (2), `/notifications` (3), `/api/v1/staff/notifications` (3), `/`, `/health` |
| **Total** | **57 page routes** | **137 operations** (132 authenticated, 5 public) |

**Discovered functional modules: 41 (counted per portal)** — Admin 19 (dashboard, classes, students/admission, teachers, teacher–class assignment, parents, parent–student linking, users, exams, exam schedules, results/publication, circulars, calendar/events, fees & payments, downloads, notifications/bulk send, email health/metrics/suppressions, login, logout) · Teacher 10 (dashboard, classes, roster, attendance, homework, exam schedule, results/marks, circulars, calendar, profile/notifications) · Parent 12 (dashboard, children, attendance, homework, exam schedule, results, fees, circulars, calendar, downloads, profile, email preferences/verification) — modules present in several portals are counted once in each.

### Not implemented (verified absent — not tested as failures)

| Requested area | Evidence |
|---|---|
| Password reset (all roles) | No backend endpoint; `/forgot-password` is a placeholder page ("Password recovery will be available here.") |
| Account activation / welcome email | No activation workflow; creating teacher/parent accounts queues **zero** email (test `test_account_creation_generates_no_email`) |
| Teacher email notifications (any) | Outbox is parent-only by design (`docs/AUTOMATIC_EMAIL_NOTIFICATIONS.md`); verified no delivery row ever addressed to staff |
| Admin email notifications (security, workflow failures, delivery failures) | None; admins see delivery failures in-app via `/admin/notifications/email-metrics` |
| Exam-schedule publication email | Schedules have no publish state |
| Homework update/delete | No endpoints |
| Student delete / teacher delete | Only deactivate (status) endpoints — by design |
| Teacher-only bulk announcement | Bulk send targets parents only; teacher announcements = circular `audience=TEACHER` (in-app) |

## 2. Coverage matrix (module → suites that executed it)

| Module | API CRUD | Validation | Search/filter | DB verified | Role/Isolation | UI | Email |
|---|---|---|---|---|---|---|---|
| Auth / login / logout / JWT | ✔ S3 | ✔ S3 | — | — | ✔ S3 | ✔ S2 S6 (3 browsers) | — |
| Admin dashboard | ✔ S4 | — | — | ✔ S4 counts | ✔ S3 | ✔ S2 S6 S8 | — |
| Classes | ✔ S4 | ✔ S4 | ✔ | ✔ | ✔ S3 | ✔ S2 S6 | — |
| Students / admission | ✔ S4 | ✔ S4 (7 cases) | ✔ | ✔ | ✔ S3 | ✔ S7 Flow 1 | — |
| Teachers | ✔ S4 | ✔ dup user/emp-id | ✔ | ✔ | ✔ S3 | ✔ S6 | ✔ none generated |
| Teacher–class assignment | ⚠ **Blocked-env** (MySQL `<=>`) — mapping inserted via DB to continue flow | ✔ invalid FK | — | ✔ | ✔ | ✔ S7 Flow 2 (view) | — |
| Parents | ✔ S4 | ✔ dup | ✔ | ✔ | ✔ S3 | ✔ S6 | ✔ none generated |
| Parent–student links | ✔ S4 | ✔ dup/FK/role | — | ✔ | ✔ | ✔ S2 S6 | — |
| Users | ✔ S4 | ✔ bad role | ✔ role filter | — | ✔ S3 | ✔ S2 S6 | — |
| Exams + publish | ✔ S4 | ✔ date order | ✔ | ✔ | ✔ | ✔ S2 S7 | ✔ RESULTS |
| Exam schedules (admin/teacher) | ✔ S4 | ✔ time/FK/window | ✔ | ✔ | ✔ teacher-vs-teacher | ✔ S2 | n/a |
| Results / marks | ✔ S4 | ✔ over-max | ✔ | ✔ | ✔ publish gating | ✔ S2 S7 Flow 5 | ✔ |
| Circulars | ✔ S4 | ✔ audience/class | ✔ | — | ✔ 4-audience matrix | ✔ S7 Flow 6 | ✔ 5 audiences |
| Calendar / events | ✔ S4 | ✔ date order | — | — | ✔ | ✔ S6 | ✔ EVENT |
| Fees & payments | ✔ S4 | ✔ neg/over-pay/FK | ✔ | ✔ | ✔ | ✔ S7 Flow 7 | ✔ FEE_PAYMENT, FEE_REMINDER |
| Downloads | ✔ S4 | ✔ 5 bad types, size, traversal | — | — | ✔ | ✔ S6 | — |
| Attendance | ✔ S4 | ✔ future/status/empty | — | ✔ upsert | ✔ | ✔ S2 S7 Flow 3 | ✔ ABSENT + correction |
| Homework | ✔ S4 | ✔ dates/required | — | ✔ | ✔ | ✔ S2 S7 Flow 4 | ✔ HOMEWORK |
| Notifications (in-app) | ✔ | — | — | ✔ | ✔ cross-user | ✔ S2 S7 bell | — |
| Admin bulk send / preview | ✔ S5 | ✔ count mismatch, idempotency | — | ✔ | ✔ S3 | ✔ S2 | ✔ |
| Email worker / SMTP | ✔ S5 | — | — | ✔ statuses | — | — | ✔ sandbox, retry, bounce |
| Parent email preferences / verify / unsubscribe | ✔ S1 | ✔ S1 | — | ✔ S1 | ✔ S3 | ✔ S2 | ✔ S1 |
| Responsive | — | — | — | — | — | ✔ S8 6 viewports, S2 tablet/mobile | — |

Legend: S1–S8 per `01-REGRESSION-TEST-PLAN.md` §4.
