# 09 — Security & Negative Regression Report

All tests were non-destructive and ran against isolated SQLite and the local stack. **319 executed, 319 passed** (310 API in S3, 9 browser in S6 across 3 browsers).

| Area | Tests | Result | Detail |
|---|---|---|---|
| Unauthenticated access | 132 | ✔ | Every authenticated operation in OpenAPI → 401/403 without a token |
| Cross-role access | 132 | ✔ | Every admin/teacher/parent/staff operation → 403 for each disallowed role. 4 of the 132 cases (`/auth/me` and the 3 `/notifications` operations) had no disallowed role defined, so they assert nothing. |
| JWT | 6 | ✔ | Expired, wrong-signature, `alg:none`, unknown user, non-numeric `sub` all → 401. Tokens carry `exp`. |
| Inactive account | 1 | ✔ | Existing token loses access immediately; login refused |
| Invalid logins | 5 + 1 | ✔ | Wrong password, unknown user, right password + wrong role, empty. No user enumeration (identical status and detail). |
| Brute force | 1 | ✔ | 429 within 7 failed attempts |
| Parent-to-parent isolation | 8 | ✔ | All 7 child sub-resources plus dashboard of another family's child → 403/404 |
| Teacher-to-teacher isolation | 7 | ✔ | Read and write (attendance, homework, results, schedule) on an unassigned class → 403/404. Foreign student in own class rejected. Cannot edit or delete another teacher's schedule. |
| Notification isolation | 2 | ✔ | Cannot mark another user's notification read; parent blocked from staff inbox |
| Email-trigger endpoints | 3 | ✔ | Preview, send and suppression are admin-only |
| Sensitive data leakage | 3 | ✔ | No password hash, argon/bcrypt string, SECRET_KEY or SMTP password in any GET without path parameters, nor in the user, parent and teacher detail responses. Other detail endpoints were not scanned. Email metrics mask addresses. No tracebacks in 4xx/5xx bodies. |
| File upload | 7 | ✔ | `.exe`, `.html`, `.svg`, `.pdf.php` and extensionless rejected; >10 MB rejected; `../../evil.pdf` stored under a random uuid name |
| CORS | 1 | ✔ | Unknown origin not reflected |
| SQL injection in search | 1 | ✔ | Inert (parameterised queries) |
| Browser: invalid creds, garbage token, unauthenticated deep links (×3 browsers) | 9 | ✔ | Error shown and user stays on /login; bad token → `/login?session=expired`; deep links → /login |

## Security-relevant defects found elsewhere

- **BUG-01 (P1):** an admin can deactivate, delete or demote themselves and lock the school out. There is no last-admin guard and no password reset.
- **BUG-09 (P3):** real personal email addresses committed in backend docs.

## Observations (not defects, by design)

- `/uploads/*` is served without authentication. File names are random uuid4 hex, so they can't be guessed; the content is school forms.
- The login limiter is in-process memory (documented). Under multiple API workers or PM2 instances, limits apply per process. nginx rate limiting is recommended, as the code comment says.
- The JWT is stored in `localStorage` ("remember me") or `sessionStorage`. That is standard for this architecture but exposed to XSS. No XSS vector was found in this run; no dedicated XSS fuzzing was performed.
- The `/notifications` (legacy) inbox returns 403 for admin, who uses `/api/v1/staff/notifications` instead.
