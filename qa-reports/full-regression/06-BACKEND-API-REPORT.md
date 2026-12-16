# 06 — Backend API Regression Report

**Target:** `rosary-backend@dd79dc9`. FastAPI 0.141.1, in-process TestClient. Isolated in-memory SQLite.
**Evidence:** `evidence/pytest-*.log`, `evidence/pytest-*-junit.xml`, `evidence/route-inventory.txt`

## 1. Execution summary

| Suite | Executed | Passed | Failed | Skipped/Blocked | Log |
|---|---|---|---|---|---|
| S1 Existing backend tests (20 modules) | 139 | **139** | 0 | 0 | `pytest-existing.log` |
| S3 Security & negative (new) | 310 | **310** | 0 | 0 | `pytest-security_regression.log` |
| S4 Portal workflows & flows (new) | 35 | **28** | **5** | 2 (env) | `pytest-portal_workflows.log` |
| S5 Email regression (new) | 26 | **26** | 0 | 0 | `pytest-email_regression.log` |
| **Total backend** | **510** | **503** | **5** | **2** | |

All 5 failures are confirmed application defects (BUG-01…BUG-03 in `11-CONFIRMED-BUG-REPORT.md`). None is a test or environment issue.

## 2. Endpoint coverage

- **137/137 operations** are in the authorization matrix: 132 unauthenticated cases and 132 wrong-role cases, all passing (4 wrong-role cases have no disallowed role to test; see 09).
- **Functional (happy path + DB verification):** every CRUD family in `02-MODULE-TEST-COVERAGE.md` §2.
- **Not functionally executable on SQLite:** `POST /api/v1/admin/teachers/{id}/classes` and `PUT …/classes/{assignment_id}`. These use the MySQL-only null-safe operator `<=>` (`app/api/v1/admin/teachers.py:1396`, `:1568`) and return HTTP 500 on SQLite. **Blocked (environment), not an application bug in production MySQL.** The remaining assignment workflow (teacher sees class and roster, unassignment, invalid class id → 404) was verified by inserting the mapping row directly.

## 3. Results by area

| Area | Result | Notes |
|---|---|---|
| Auth (`/auth/login`, `/auth/me`) | ✔ | DOB-password login for teachers and generated parent accounts works. Wrong role → 401/403. Brute-force lockout → 429 within 7 attempts. Identical error for unknown user vs wrong password. |
| Admin classes | ✔ | Duplicate class → 409. Deleting a class that has students → blocked. Validation → 422. |
| Admin students | ✔ / ✘ | Lifecycle, duplicate admission (409), FK and email validation OK. **Future DOB 2099-01-01 accepted (BUG-03).** |
| Admin teachers | ✔ | Duplicate username/employee id rejected. Password reset re-enables login. Deactivated teacher's token loses access immediately. |
| Admin parents & links | ✔ | Duplicate link 409. Linking a non-parent user (teacher) rejected. Unlink immediately removes parent access (403/404). |
| Admin users | ✔ / ✘ | Role filter and invalid role OK. **An admin can deactivate, delete or demote their own account (BUG-01).** |
| Exams / schedules | ✔ / ✘ | end<start → 422. Schedule FK and time checks OK. **Admin schedule outside the exam window accepted (BUG-02).** The teacher path rejects it. |
| Results | ✔ | Over-max marks 422. Unpublished results hidden from parents (marks and exam list). Teacher edits locked after publication. Unpublish hides again. |
| Circulars / calendar | ✔ | Invalid audience, CLASS without class_id, and end<start rejected. Inactive circulars hidden. |
| Fees | ✔ | Negative amount, over-payment and unknown student rejected. Partial status and balance correct for parents. Inactive fee hidden. |
| Downloads | ✔ | PDF upload, update, deactivate (hidden from parents), delete. Restrictions in 09. |
| Teacher attendance | ✔ | Future date, bad status and empty list rejected. Re-marking upserts and does not duplicate. |
| Teacher homework | ✔ | due<assigned rejected. Visible only to the class's parents. |
| Parent portal | ✔ | Multi-child (2 children), dashboard per child, profile. |
| Notifications | ✔ | Unread count decreases by exactly 1. Read is idempotent. Cross-user read blocked. |

## 4. Response-contract observations (not defects)

- Create endpoints wrap payloads as `{"success", "message", "data": {...}}`, but list endpoints vary (`items` / `data`). The harness tolerates both. Consider standardising.
- `POST /admin/parents` returns `data.id` = **parent_profiles.id**, while `/admin/parent-links` expects **users.id** (`data.user_id`). This is correct but easy to misuse. A test was written against the wrong id first and corrected; see 12 §Test corrections.
- `POST /admin/notifications/send` with `send_email=true` requires `idempotency_key` and `confirmed_email_recipient_count`. These are good safety controls.
