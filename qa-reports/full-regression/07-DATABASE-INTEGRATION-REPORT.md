# 07 — Database Integration Report

## 1. Database isolation (verified)

| Check | Result |
|---|---|
| `.env` present in backend or frontend | **No.** No production DATABASE_URL is reachable from the code. |
| Test guard `tests/_env.py` | Ignores the inherited DATABASE_URL and only allows `sqlite*` or `*rosary_portal_test*`. Asserted again in `suites/backend/conftest.py`. |
| E2E backend `scripts/e2e_server.py` | File SQLite at `rosary-backend/e2e_data/rosary_portal_test_e2e.db`, deleted and re-seeded on each boot. It raises if the URL contains `mysql`. |
| Local MySQL on :3306 | Detected, **not accessed**. No credentials exist and ownership is unknown. |
| Isolated MySQL test DB | **Blocked.** The Docker daemon was not running and there are no credentials for `rosary_portal_test` (`scripts/sql/rosary_portal_test_setup.sql` exists but was not run against an unknown server). |
| Alembic migrations | 6 revisions present. Not applied: SQLite schema comes from `Base.metadata.create_all`. MySQL migration behaviour is **not verified**. |

## 2. Persistence verified by direct SQLAlchemy queries (S4/S5)

| Workflow | Table(s) asserted |
|---|---|
| Class create/update/status/delete | `school_classes` |
| Student admission + generated parent | `students`, `users` (PARENT_<adm>), `parent_profiles`, `parent_students` |
| Teacher–class mapping | `teacher_classes` (count = 1, no duplicate) |
| Parent link / unlink | `parent_students` |
| Exam schedule create/update | `exam_schedules.room` |
| Attendance mark + correction | `attendance`: status updated in place, **row count stays 1** |
| Homework | `homework.class_id` |
| Marks | `student_results.obtained_marks` |
| Fee payment | `student_fees.paid_amount` |
| Notifications | `notifications`: recipients by user id and role |
| Email outbox | `email_notification_batches`, `email_deliveries` (recipients, status, attempt_count, provider_message_id, sent_at), `email_suppressions` |
| Dashboard | active student and class counts match the API figures |

All of the above **passed**.

## 3. Environment divergences from production found during testing

| # | Divergence | Effect | Classification |
|---|---|---|---|
| ENV-1 | `teachers.py:1396/1568` use MySQL `<=>` | Teacher–class assign/update APIs return 500 on SQLite | Env-blocked. Portability improvement recommended: SQLAlchemy `is_not_distinct_from` or `(subject = :s OR (subject IS NULL AND :s IS NULL))`. |
| ENV-2 | SQLite foreign keys are **not enforced**: the test engine never runs `PRAGMA foreign_keys=ON` | `DELETE /admin/parents/{id}` relies on `ON DELETE CASCADE` (`parents.py:1324`). In SQLite the `parent_profiles` row survives, and SQLite then reuses the freed user id. A later admin user inherited "parent links" and could not be deleted (409). | Env artifact. MySQL/InnoDB cascades correctly. Recommend enabling FK enforcement in the test engine so tests reflect production. |
| ENV-3 | SQLite rowid reuse after delete | Automatic-email idempotency keys (`CIRCULAR:<id>`) collided in tests that deleted circulars | Test artifact. MySQL AUTO_INCREMENT does not reuse ids. |
| ENV-4 | In-memory SQLite shares **one connection** across threads (StaticPool) | A true concurrency test of duplicate `send` cannot run in-process | Concurrency was checked against the file-based E2E server instead (see 08 §E). |

## 4. Status

**Backend ↔ database integration: working for every executed workflow.** MySQL-specific behaviour (migrations, `<=>` paths, cascade deletes, `SKIP LOCKED` worker claims) is **not verified** in this run because no isolated MySQL instance was available.
