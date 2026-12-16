# MySQL integration results

Date: 2026-12-15. No MySQL migration or queue test was run.

## Availability check

- A Windows service named `MySQL80` was reported as running by `Get-Service`.
- No listener was present on local TCP ports 3306 or 3307.
- The MySQL client executable was not on `PATH`.
- Service process/configuration inspection through `Win32_Service` was denied by the local permission boundary.
- Docker Desktop's CLI exists, but its daemon pipe was unavailable; Docker could not provision a disposable database.

This is an unknown existing MySQL installation, not a confirmed disposable instance. It was deliberately not started, stopped, queried, or reconfigured.

## Result

## Isolated instance attempt

An independent MySQL Community Server 8.0.46 binary was initialized into the workspace-owned `rosary-backend/e2e_data/mysql-isolated/data` directory and launched on `127.0.0.1:3406`. It used a separate configuration, data directory, synthetic TCP-only user, and disposable database. The existing `MySQL80` Windows service was not contacted or modified. The test process was stopped after the check.

`python -m alembic upgrade head` correctly refused to choose between two repository heads. The explicit full-chain command below connected to the isolated MySQL server, but failed:

```powershell
venv\Scripts\python.exe -m alembic upgrade heads
```

Failure: migration `9c6c25f1cda7_add_notifications_table.py` creates `notifications.user_id` with a foreign key to `users`, but no prior migration creates `users`. MySQL returned `OperationalError (1824): Failed to open the referenced table 'users'`.

Result: **failed / release blocker**. This is a reproducible clean-MySQL migration-chain defect, not an infrastructure absence. `c8d9e0f1a2b3`, schema constraints, UTC/offset storage, retry deadline, lease, concurrent-claim, restart recovery, and rollback checks could not run because the schema never reached the password-reset migration.

## Required safe setup

Repair or supply the missing base-schema migration/dependency ordering, then rerun `alembic upgrade heads` against a fresh disposable database. The local isolated instance can be recreated without touching the Windows service.

## Root-cause analysis (2026-12-16)

The migration graph is:

```text
6f31cdd8d471 (empty baseline for an existing database)
  -> 9c6c25f1cda7 (notifications; requires users)
  -> c37b0e63a001 (exam result flag; requires exams)
  -> e4a1b2c3d4e5 (email outbox; requires users)
  -> f5b2c3d4e5f6 (email verification tokens; requires users)
     -> a7b8c9d0e1f2 (operational email policy; head)
     -> c8d9e0f1a2b3 (password reset tokens; head)
```

`6f31cdd8d471` has `down_revision = None`, but both its upgrade and downgrade are `pass`. The original users/exams/classes/etc. tables are created by neither Alembic nor production startup; only test fixtures and ad-hoc seed scripts call `Base.metadata.create_all()`. Therefore the notification migration is correctly ordered after the historical baseline, but the baseline is incomplete for a fresh installation.

No source migration was changed in this investigation. Replacing the empty baseline with current ORM metadata would be unsafe: it would include columns and tables that later historical migrations add, producing duplicate-DDL failures and unreliable downgrade behavior. A safe repair requires a reviewed, frozen pre-`9c6c25f1cda7` schema snapshot (or the original bootstrap DDL) as a real baseline migration, followed by clean-Mysql upgrade/downgrade regression.

## Historical reconstruction (2026-12-16)

The pre-Alembic parent commit `045d7fd` was recovered from Git and compiled for the MySQL dialect in an isolated detached worktree. It provides a high-confidence, 17-table historical schema inventory and confirms that `Notification` did not exist before the baseline. The inventory and bootstrap preconditions are in `rosary-backend/docs/HISTORICAL-BASELINE-SCHEMA.md`.

No executable bootstrap has been created yet. The historical table/index/default review must be completed before implementing any baseline DDL or revision-state handoff; this preserves existing installations and avoids rewriting applied migration history.

The frozen-model fidelity review is now complete: no table/column/constraint discrepancy was found. Named indexes, database defaults, and ORM-only defaults are documented in `docs/HISTORICAL-BASELINE-SCHEMA.md`; the bootstrap must preserve that distinction. The baseline is ready for a reviewed executable DDL artifact with guarded structural verification, but no such artifact has yet been created.

## Clean bootstrap and Alembic verification (2026-12-16)

Created artifacts:

- `rosary-backend/db/bootstrap/historical_baseline_045d7fd.sql`
- `rosary-backend/scripts/bootstrap_historical_mysql.py`

The SQL artifact was materialized from the detached historical `045d7fd` worktree, not current metadata. SHA-256: `65cbb2d784ca0cb363e2834fc93393d033542b1174931e1021b630cd36b74cc8`.

An independently initialized MySQL 8.0.46 process bound to `127.0.0.1:3406` was used. The existing Windows MySQL80 service was not accessed. Command:

```powershell
venv\Scripts\python.exe scripts\bootstrap_historical_mysql.py --database-url <synthetic localhost URL>/rosary_bootstrap_e2e --confirm-database rosary_bootstrap_e2e
$env:DATABASE_URL=<same synthetic localhost URL>; venv\Scripts\python.exe -m alembic upgrade heads
```

Result: bootstrap passed, creating exactly 16 historical application tables and then recording only `6f31cdd8d471`. `alembic upgrade heads` passed, applying `9c6c25f1cda7`, `c37b0e63a001`, `e4a1b2c3d4e5`, `f5b2c3d4e5f6`, `c8d9e0f1a2b3`, and `a7b8c9d0e1f2`. Final revision rows are both heads: `a7b8c9d0e1f2` and `c8d9e0f1a2b3`. Verified final objects include notifications, email batches/deliveries, verification/reset tokens, `users.auth_version`, and `exams.results_published`.

Current limitation: the utility rejects non-empty schemas and verifies the 16-table set, but does not yet perform its promised column/index/FK `information_schema` comparison. Negative bootstrap, downgrade/re-upgrade, MySQL queue, and full backend regression are not yet executed; they remain open verification work.

## Bootstrap safety follow-up (2026-12-16)

`bootstrap_historical_mysql.py` now extracts the expected table, column, named-index, and FK-name signatures from the frozen SQL artifact and checks them with SQLAlchemy's MySQL `information_schema` inspection before creating `alembic_version`. The existing empty-schema/name/confirmation guards remain in place.

Executed negative checks against the disposable localhost instance:

```powershell
python scripts/bootstrap_historical_mysql.py .../rosary_bootstrap_e2e --confirm-database rosary_bootstrap_e2e
python scripts/bootstrap_historical_mysql.py .../not_rosary --confirm-database not_rosary
```

Results: repeated bootstrap rejected a non-empty schema (`exit 1`); an invalid database name was rejected before target use (`exit 1`). No DDL or revision record was added by either check.

Limit: the enhanced column/index/FK validation has not yet been accepted on a second freshly created schema, and it does not yet compare type length, nullability, defaults, FK actions, or composite unique constraints. Those, downgrade/re-upgrade, MySQL queue testing, and backend regression remain open.

## Enhanced-validator fresh attempt (2026-12-16)

Fresh schema `rosary_bootstrap_validation` began the frozen DDL bootstrap and correctly refused to record the baseline when validator parsing reported a false `exam_schedules` column mismatch. Root cause was the validator treating a `CONSTRAINT` line as a column. The parser was corrected; its signature validation now passes against that created schema. Per fail-closed policy, the interrupted schema was not stamped or reused. A second fresh disposable schema is required for acceptance.

## Complete frozen signature comparator (2026-12-16)

Added `db/bootstrap/historical_baseline_045d7fd.signature.json`, captured from the 16-table historical SQL on the isolated MySQL instance. `bootstrap_historical_mysql.py` now compares MySQL inspector metadata for columns (types, nullability, defaults, auto-increment), primary keys, named/ordered indexes, unique constraints, foreign keys, and FK options before baseline recording. A direct read-only comparison against the isolated pre-Alembic schema passed (`complete-signature-pass`).

This is not fresh-bootstrap acceptance: a new disposable schema must still exercise the complete comparator, and focused mismatch tests have not yet been added.

## Complete-signature fresh acceptance (2026-12-16)

New disposable schema `rosary_bootstrap_signature_e2e` was created only by the workspace-owned MySQL 8.0.46 instance on `127.0.0.1:3406`. The complete frozen-signature bootstrap returned `bootstrap-exit=0`: 16 historical tables were created, fully compared, and only then revision `6f31cdd8d471` was recorded. `alembic upgrade heads` returned `alembic-exit=0` and applied all later revisions to heads `a7b8c9d0e1f2` and `c8d9e0f1a2b3`.

The complete historical bootstrap acceptance criterion is met locally. Focused synthetic mismatch tests for every metadata category, downgrade/re-upgrade, and MySQL queue reliability remain open and are not implied by this acceptance run.

## Invalid-metadata signature matrix (2026-12-16)

Added `tests/test_historical_mysql_signature.py`. It uses synthetic inspector snapshots and an immutable copy of the frozen JSON signature; it does not modify a MySQL schema. Command:

```powershell
venv\Scripts\python.exe -m pytest tests\test_historical_mysql_signature.py -q
```

Result: `2 passed, 14 subtests passed`. Rejection was verified for missing/extra table, missing column, type, nullability, server default, auto-increment, missing primary key, missing index, ordered composite-unique mismatch, missing composite unique, FK reference, and FK delete/update action mismatch. `_validate` raises before the code path that creates or inserts `alembic_version`; therefore these synthetic invalid signatures cannot receive a baseline record.

Remaining release checks: real MySQL downgrade/re-upgrade through the branched graph, MySQL-backed queue timezone/retry/lease/concurrency/recovery tests, and their associated report evidence.

## Branched downgrade attempt (2026-12-16)

Graph review confirmed branchpoint `f5b2c3d4e5f6`, with heads `a7b8c9d0e1f2` (operational email policy) and `c8d9e0f1a2b3` (password reset). On disposable `rosary_bootstrap_signature_e2e`, `alembic downgrade f5b2c3d4e5f6` correctly began both branch downgrades but failed on `c8d9e0f1a2b3` with MySQL error 1553: `ix_password_reset_tokens_user_id` cannot be dropped while it is required by the table's foreign key. The downgrade exit code was 1.

`alembic upgrade heads` then returned exit 0 and restored both heads. This is a confirmed MySQL downgrade defect in the password-reset migration ordering. No migration source was changed in this run because it is an applied historical revision and needs a reviewed compatibility repair. MySQL queue reliability is not yet run.

## Password-reset downgrade repair (2026-12-16)

Review confirmed the password-reset migration file is a local untracked revision, not an immutable committed deployment artifact. Its three explicit indexes are table-local. The downgrade was corrected to drop `password_reset_tokens` directly; MySQL automatically removes the FK-supporting index with its table. The revision ID and dependencies were unchanged.

On disposable `rosary_bootstrap_signature_e2e`: `alembic downgrade f5b2c3d4e5f6` returned `down-exit=0`; current state was the single branchpoint. `alembic upgrade heads` returned `up-exit=0`; both `a7b8c9d0e1f2` and `c8d9e0f1a2b3` were restored. The MySQL downgrade blocker is resolved locally. MySQL queue reliability remains unverified.

## Fresh enhanced-validator acceptance (2026-12-16)

A new workspace-owned MySQL 8.0.46 process on `127.0.0.1:3406` created separate schema `rosary_bootstrap_validation_v2`; prior partial schema was not reused. The corrected command returned `bootstrap-exit=0`, creating exactly 16 historical tables and recording `6f31cdd8d471` only after signature validation. `alembic upgrade heads` returned `alembic-exit=0` and applied all six later revisions to both heads.

The clean bootstrap/Alembic migration blocker is resolved locally. Remaining work is detailed metadata comparison (types, nullability, defaults, FK actions, composite unique order), broader negative fixtures, downgrade/re-upgrade, MySQL queue tests, and backend regression.
