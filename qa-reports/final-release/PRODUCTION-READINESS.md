# Production readiness

Date: 2026-12-15.

## Verified locally

- Backend baseline: 173 passed, 7 skipped.
- Frontend Playwright baseline: 66/66 passed.
- Tablet authentication stability: 25/25 passed.
- Local SMTP AUTH acceptance: six automatic Parent categories and three reset roles passed through real endpoints, durable outbox, worker, SMTP capture, and final `SENT` status.
- Email-focused regression: 56 passed, 5 subtests passed.

## Release blockers

1. A fresh isolated MySQL 8.0.46 migration run reproducibly fails before application schema creation: `9c6c25f1cda7` references `users` before it exists.
   Root cause: the only root revision is an empty historical “existing database” baseline; no immutable base-schema DDL is present in the repository.

This blocker is resolved for clean local MySQL bootstrap: the frozen historical DDL and guarded baseline handoff reached both Alembic heads on MySQL 8.0.46. Remaining MySQL readiness work is negative bootstrap validation, downgrade/re-upgrade, queue behavior, and full backend regression.

The corrected enhanced validator was also accepted on a second, newly created disposable schema (`rosary_bootstrap_validation_v2`) before successful `alembic upgrade heads`.

Backend regression rerun on 2026-12-16: 180 passed, 7 skipped, 49 subtests passed; exit code 0. Persistent JUnit and log evidence is retained under `rosary-backend/e2e_data/backend-regression/`.

Complete frozen-signature bootstrap acceptance subsequently passed on a new disposable MySQL schema, followed by successful upgrade to both Alembic heads. Remaining MySQL release work is focused mismatch safety coverage, downgrade/re-upgrade, and MySQL queue reliability.

Focused mismatch safety coverage now passes: 2 tests and 14 synthetic invalid-metadata subtests reject every tested signature difference before baseline recording. Downgrade/re-upgrade and MySQL queue reliability remain blockers.

Downgrade/re-upgrade is now a confirmed blocker: MySQL rejects the password-reset migration downgrade because it drops an FK-required index before the table. Upgrade-to-head recovery succeeds, but supported downgrade acceptance is not met.

The password-reset downgrade was corrected to drop its table directly, retaining its FK until table removal. On a disposable MySQL schema, downgrade to `f5b2c3d4e5f6` and re-upgrade to both heads now pass. MySQL queue reliability remains the database release blocker.
2. Live SMTP failure/retry/interruption scenarios have not been accepted through the SMTP capture server; current failure coverage is injected-transport coverage.
3. WebKit execution is indeterminate and its 25-run login stability cycle has not run.

No production database, SMTP provider, account, or deployment was accessed during this verification.

Historical schema discovery has recovered the pre-Alembic 17-table model snapshot from Git. A frozen baseline-DDL/bootstrap design is documented, but no executable bootstrap exists yet pending review of historical indexes/defaults and revision-state handoff.

Historical index/default fidelity is now verified from the frozen Git metadata. The remaining MySQL release blocker is implementation and clean-database acceptance of the reviewed bootstrap DDL plus guarded Alembic handoff.
