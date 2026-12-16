# 03 — Admin Portal Regression Report

**Executed 54 · Passed 46 · Failed 6 · Blocked 2 (env)**
Sources: S4 API (27), new browser suites S6/S7/S8 (11), existing `e2e/admin.spec.js` (16).

| # | Module | API | UI | Result | Notes |
|---|---|---|---|---|---|
| 1 | Login / logout | ✔ | ✔ Chromium, Firefox, WebKit | Pass | |
| 2 | Dashboard | ✔ counts = DB | ✔ | **Fail (UI)** | "Create Exam" quick action → 404 (**BUG-04**) |
| 3 | Teachers | ✔ CRUD, dup, password, deactivate | ✔ list | Pass | |
| 4 | Students / admission | ✔ lifecycle, search, filter, deactivate, generated parent login | ✔ **Flow 1 via UI form** | **Fail (1 case)** | Future DOB accepted (**BUG-03**) |
| 5 | Parents | ✔ CRUD, dup, password, delete | ✔ | Pass | |
| 6 | Parent–student linking | ✔ link, dup, FK, wrong-role, unlink revokes access | ✔ list | Pass | |
| 7 | Classes & sections | ✔ CRUD, dup, delete-guard, validation | ✔ | Pass | |
| 8 | Teacher–class assignment | ⚠ Blocked-env (MySQL `<=>`) | — | **Blocked** | Flow continued via DB insert; teacher view verified |
| 9 | Attendance (admin view) | n/a | — | — | No admin attendance module exists |
| 10 | Homework (admin) | n/a | — | — | No admin homework module exists |
| 11 | Exams | ✔ CRUD, date validation, status, publish/unpublish | ✔ (existing spec: pagination + publish) | Pass | |
| 12 | Exam schedules | ✔ CRUD, time/FK validation | ✔ list | **Fail (1 case)** | Out-of-window date accepted (**BUG-02**) |
| 13 | Marks & results | ✔ CRUD, over-max, publish gating | ✔ | Pass | |
| 14 | Circulars | ✔ CRUD, audience/class validation, inactive hidden | ✔ **Flow 6 via UI form** | Pass | |
| 15 | Events (calendar) | ✔ CRUD, date validation, visibility | ✔ | Pass | |
| 16 | Fees & payments | ✔ create, partial payment, validation, deactivate | ✔ | Pass | |
| 17 | Downloads | ✔ upload, update, deactivate, delete, restrictions | ✔ | Pass | |
| 18 | Notifications (bulk, email health) | ✔ (08) | ✔ existing spec: disabled-email reason, sibling targeting, review, bell | Pass | |
| 19 | Users / profile | ✔ list/filter/create/update/password/delete | ✔ | **Fail (3)** | Self-deactivate, self-delete, self-demote allowed (**BUG-01**, P1) |
| — | Link integrity (all admin dashboard/nav links) | — | ✔ | **Fail** | `/admin/exams/add` 404 (BUG-04) |
| — | Responsive (6 viewports) | — | ✔ | Pass | No overflow; navigation reachable |

**Admin portal working status:** functional across all 17 implemented modules, with 1 P1 (BUG-01), 1 P2 (BUG-04) and 2 P3 validation defects. The teacher–class assignment API was not executable here (SQLite).
