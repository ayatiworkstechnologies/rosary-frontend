# 05 — MySQL Verification

**Status: completed** on a private MySQL 8.0.46 instance created for this work (own data folder, `127.0.0.1:33307`, database `rosary_portal_test`). The MySQL service on port 3306 was not used. No production database was contacted.

## 1. Results

| Area | Result | Evidence |
|---|---|---|
| Migrations, pre-migration schema → head | Pass, all 5 steps; existing rows kept with email off | `alembic upgrade head` |
| Migrations, downgrade | **Fail** (REM-03) | Error 1553 at `f5b2c3d4e5f6` |
| Migrations on an empty database | Not supported by design: the first revision assumes existing tables | Error 1824 |
| Teacher–class assignment, blank subjects compared safely | Pass (was blocked on SQLite) | `test_teacher_class_assignment_is_null_safe` |
| Parent deletion and cascades | Pass (was blocked on SQLite) | `test_parent_delete_cascades` |
| Unique and foreign keys | Pass | `test_unique_and_foreign_keys_are_enforced` |
| Transaction rollback | Pass | `test_failed_write_rolls_back_completely` |
| Two admins removing each other | Pass, 15 rounds, always exactly one survivor | `test_concurrent_mutual_removal_keeps_one_admin` |
| Six identical sends at once | Pass, 10 rounds: 6 × 200, one batch, one email | `test_concurrent_requests_with_one_key` |
| Four workers sharing a queue | Pass, 12 emails each sent once | `test_parallel_workers_send_each_email_once` |
| Recovery of interrupted emails | **Fail unless MySQL runs in UTC** (REM-01) | Section 3 |

Before the BUG-06 fix, the same six-request test on MySQL returned one 200 and five 500s. The defect was real on MySQL, not only on SQLite.

## 2. Whole backend suite on MySQL

The suite had not been run on MySQL before. It failed there **before** any fix too (6 failures on the original code).

| Server setting | Passed | Failed |
|---|---:|---:|
| Default | 167 | 9 |
| Fractional seconds truncated (`TIME_TRUNCATE_FRACTIONAL`) | 173 | 1 |

- **Default-mode failures are timing.** MySQL rounds `DATETIME` to the nearest second, so an email queued "now" can be due up to half a second later. Tests that run the worker immediately find nothing to send. The number varies between runs (8 and 9 seen). In real use the email waits for the next worker cycle (REM-02).
- **The last failure is a test assumption.** It gives two accounts the same email in different letter case. MySQL refuses that, which is the stricter and correct behaviour.

## 3. Interrupted email recovery depends on the server time zone

`email_deliveries.updated_at` is written with `NOW()` (server time), but the worker compares it with UTC. The timeout is 15 minutes.

| MySQL time zone | Interrupted 1 hour ago | Being sent right now |
|---|---|---|
| +05:30 | Stuck; not retried for about 5¾ hours | Left alone |
| UTC | Retried, correct | Left alone, correct |
| −05:00 | Retried | **Queued again: risk of a duplicate email** |
