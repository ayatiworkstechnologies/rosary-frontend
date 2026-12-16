# Remaining issues

- Full backend suite and prior email suites were not rerun.
- SMTP capture, MySQL timezone, and Playwright cross-browser services/tests were not run.
- Production SMTP and worker deployment configuration was not inspected or exercised.
- Backend `.pytest_cache` is permission-denied for this sandbox; tests ran but could not write cache.
