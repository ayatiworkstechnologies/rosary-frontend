# SMTP failure and retry results

Date: 2026-12-15.

## Verified existing coverage

```powershell
venv\Scripts\python.exe -m pytest tests\test_smtp_homework_integration.py tests\test_automatic_event_email.py tests\test_automatic_homework_email.py tests\test_email_worker_reliability.py tests\test_parent_email_notifications.py tests\test_parent_email_preferences.py tests\test_operational_email_policy.py tests\test_password_reset.py -q
```

Result: `56 passed, 5 subtests passed`.

The suite verifies retry state and exponential scheduling, permanent authentication/recipient failures, stale processing recovery, maximum-attempt handling, eligibility changes after queueing, error redaction, and generated MySQL `SKIP LOCKED` claim SQL. This coverage uses synthetic database rows and injected transports; it does not constitute live SMTP failure acceptance.

## Live SMTP status

Successful local SMTP AUTH acceptance was already verified for six automatic categories and three password-reset roles. Live failure modes (wrong SMTP credentials, refused connection, server interruption during send, concurrent worker dispatch) have not yet been executed against the localhost capture service in this turn. They remain blocked from production-readiness sign-off, not treated as passing.

No credentials, production recipient, or external relay was used.
