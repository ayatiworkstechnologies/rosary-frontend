# Email delivery regression

## Architecture

Business event routes create `EmailNotificationBatch` and `EmailDelivery` rows. `process_email_queue` claims durable deliveries, applies recipient/policy checks, and sends through `SMTPEmailTransport`; the worker entry point is `app/workers/email_delivery_worker.py`. Automatic categories are HOMEWORK, ATTENDANCE, RESULTS, CIRCULAR, EVENT, and FEE_PAYMENT. Password recovery queues `PASSWORD_RESET` batches through the same worker.

## Local SMTP capture attempt

Native `aiosmtpd` was already installed and started on `127.0.0.1:1025` with a synthetic-only debugging handler (PID 20224, then stopped). Commands used `EMAIL_TRANSPORT=smtp`, localhost host/port, TLS disabled, and synthetic recipients only.

Result: blocked before a message was sent. The application requires SMTP username and password before SMTP is considered provider-ready; its transport then performs SMTP AUTH whenever a username is configured. The local debugging handler does not support AUTH. No production credentials, real recipients, or production database were used.

## Authenticated local capture

Added test-only `rosary-backend/scripts/auth_smtp_capture.py`, a loopback-only `aiosmtpd` AUTH capture handler. It uses synthetic credentials, accepts no relay beyond its local capture file, and redacts credentials from output.

Command: `python -m app.commands.email_smoke_test --confirm SEND-AUTHORIZED-TEST-EMAIL --allow-real-smtp` with `EMAIL_TRANSPORT=smtp`, host `127.0.0.1`, port `1025`, TLS disabled for this local-only listener, synthetic credentials, and a synthetic recipient.

Result: pass. The SMTP client authenticated, SMTP accepted the message, and `e2e_data/auth-smtp-messages.jsonl` contains the captured synthetic recipient, smoke-test subject, plain body and HTML body. No external relay or real recipient was involved.

## Status

Queue/unit coverage remains verified by the backend suite, but actual SMTP capture, all automatic trigger inbox checks, and reset-email inbox checks are **not verified**. A local SMTP capture service supporting authenticated SMTP (or a test-only explicitly approved provider-ready configuration) is required.

Actual outbox-worker trigger delivery remains unverified: the authenticated capture prerequisite is now available, but every automatic category and reset outbox workflow still requires a dedicated isolated-database run.

## Real Homework outbox-worker acceptance

Added `rosary-backend/tests/test_smtp_homework_integration.py`. It starts the authenticated loopback capture on a test-only port, uses the real teacher Homework API, verifies the generated `AUTOMATIC_HOMEWORK` batch and `EmailDelivery`, invokes the actual `process_email_queue` SMTP path, then reads the captured message file.

Command: `venv\\Scripts\\python.exe -m pytest tests\\test_smtp_homework_integration.py -q`

Result: 1 passed. The synthetic linked parent was the only recipient; one message was captured with the homework title and multipart text/HTML body; the durable delivery finished as `SENT`.

| Category | API Trigger | Outbox | Worker | SMTP Captured | Result |
| --- | --- | --- | --- | --- | --- |
| Homework | Yes | Yes | Yes | Yes | Pass |
| Attendance | Not run | Not run | Not run | Not run | Pending |
| Results | Not run | Not run | Not run | Not run | Pending |
| Circulars | Not run | Not run | Not run | Not run | Pending |
| Events | Not run | Not run | Not run | Not run | Pending |
| Fees | Not run | Not run | Not run | Not run | Pending |
| Admin Reset | Not run | Not run | Not run | Not run | Pending |
| Teacher Reset | Not run | Not run | Not run | Not run | Pending |
| Parent Reset | Not run | Not run | Not run | Not run | Pending |

## Remaining automatic-delivery integration (2026-12-15)

The prior `Not run` entries above are superseded by this isolated, localhost-only execution. The test-only authenticated capture starts on `127.0.0.1:1026`, accepts only synthetic SMTP AUTH credentials, and writes to `rosary-backend/e2e_data/pytest-smtp-messages.jsonl`. Each test starts and stops its own capture process; no external SMTP endpoint or real recipient is used.

New coverage was added to `rosary-backend/tests/test_smtp_homework_integration.py` using the established Homework harness. It exercises the real business API, durable `EmailNotificationBatch`/`EmailDelivery`, unmocked `process_email_queue`, SMTP AUTH transport, captured MIME message, and final `SENT` state.

| Category | API event | Outbox | Worker | SMTP capture | Status |
| --- | --- | --- | --- | --- | --- |
| Homework | Teacher create Homework | Yes | Yes | One synthetic recipient; multipart | Pass |
| Attendance | Teacher initial absence | Yes | Yes | One synthetic recipient; multipart | Pass |
| Results | Admin publish results | Yes | Yes | One synthetic recipient; multipart | Pass |
| Circulars | Admin class circular | Yes | Yes | One synthetic recipient | Pass |
| Events | Admin class calendar event | Yes | Yes | One synthetic recipient | Pass |
| Fees | Admin payment increase | Yes | Yes | One synthetic recipient | Pass |
| Admin Reset | Forgot Password request | Yes | Yes | Reset URL in multipart message | Pass |
| Teacher Reset | Forgot Password request | Yes | Yes | Reset URL in multipart message | Pass |
| Parent Reset | Verified Parent Forgot Password request | Yes | Yes | Reset URL in multipart message | Pass |

Commands executed:

```powershell
venv\Scripts\python.exe -m pytest tests\test_smtp_homework_integration.py tests\test_password_reset.py -q
venv\Scripts\python.exe -m pytest tests\test_smtp_homework_integration.py tests\test_automatic_event_email.py tests\test_automatic_homework_email.py tests\test_email_worker_reliability.py tests\test_parent_email_notifications.py tests\test_parent_email_preferences.py tests\test_operational_email_policy.py tests\test_password_reset.py -q
```

Results: `11 passed` for real SMTP plus reset-security coverage; `56 passed, 5 subtests passed` for the email-focused regression. Warnings were only third-party deprecations and the pre-existing non-writable `.pytest_cache` directory.

One test-only isolation defect was found: initial SMTP tests left automatic batches in the shared synthetic fixture, causing two existing queue tests to observe stale batches. `test_smtp_homework_integration.py` teardown now removes only the automatic batches created by that isolated test module. The affected regression then passed. No application module was changed.

Existing `tests/test_password_reset.py` additionally verifies token expiry rejection, single-use behavior, password replacement, and old-JWT invalidation. Reset tokens and passwords were not emitted in test output or this report.

### Remaining limits

- The real SMTP capture suite does not yet inject wrong SMTP credentials, a stopped capture server, or a mid-worker interruption; retry/lease and duplicate-request behavior is covered by the existing mock-based worker reliability and idempotency tests, not a live SMTP failure capture.
- Capture artifacts are test-temporary and removed/recreated per test; the authoritative evidence is the passing assertions and test command output, not a retained message file.
- This verifies only the local SQLite fixture and loopback SMTP capture, not production MySQL, a production worker process, or an external relay.
