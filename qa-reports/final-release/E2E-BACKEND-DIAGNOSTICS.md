# E2E backend diagnostics

## Monitored environment

Started the existing disposable server from `rosary-backend` with:

`venv\\Scripts\\python.exe scripts\\e2e_server.py`

It used the existing `e2e_data/rosary_portal_test_e2e.db`, bound to `127.0.0.1:8017`, and wrote separate tracked stdout/stderr logs: `e2e_data/manual-e2e-stdout.log` and `e2e_data/manual-e2e-stderr.log`. PID: 5432.

## Results

- Health before requests: HTTP 200.
- Direct authenticated `GET /api/v1/parent/profile`: 20/20 HTTP 200.
- Backend process remained alive after all requests.
- Health after requests: HTTP 200.
- Captured stderr: empty.

## Conclusion

The prior `ECONNRESET` was not reproduced in the FastAPI server or direct parent-profile API. The older `server-diag.log` records a different, earlier notification idempotency error and is not causal evidence. Proxy/process-lifecycle correlation remains required before any code change; no files were modified for the application.
