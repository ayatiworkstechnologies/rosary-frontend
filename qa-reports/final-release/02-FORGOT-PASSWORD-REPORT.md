# Forgot Password

Implemented Admin, Teacher, and verified-email Parent recovery. Tokens are SHA-256 hashes, expire after 30 minutes by default, are single-use, and are delivered via the outbox worker. Reset increments `users.auth_version`, invalidating older JWTs. Unverified/no-email accounts receive the same generic response and must use office-assisted recovery.

Executed: `venv\\Scripts\\python.exe -m pytest tests\\test_password_reset.py tests\\test_admin_authorization.py -q`

Result: 9 passed. Evidence: `rosary-backend/tests/test_password_reset.py`.
