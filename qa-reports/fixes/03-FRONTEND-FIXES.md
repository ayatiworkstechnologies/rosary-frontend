# 03 — Frontend Fixes

Branch `fix/regression-bug-fixes` in `rosary-frontend`, based on `c2ba0a9`. Not pushed, not deployed.

### BUG-01 — User management page (`38a633d`)
On the signed-in admin's own row, the status and delete buttons are disabled, with a tooltip explaining why. In the edit dialog, Role and Active User are disabled for the same account. Other rows are unchanged. The API enforces the same rules.

### BUG-04 — "Create Exam" quick action (`0c4dff9`)
The dashboard now links to `/admin/exams?create=1`, which opens the existing create dialog. No second form was built. The parameter is cleared straight away, so a refresh does not reopen the dialog. The stuck background request on the dashboard is gone.

### BUG-05 — Forgot password (`82a979d`)
The placeholder is replaced by three steps: contact the school office, give your login ID, and sign in with the password an admin sets.

**Automated password reset is still not implemented.** No document approves it, and `docs/AUTOMATIC_EMAIL_NOTIFICATIONS.md` says no such workflow exists. No phone number or email is shown because the repository has no approved contact details; the school should supply them.

### BUG-03 — Student form (`57e03a9`)
Add and edit limit the date picker to the same range as the API. API validation errors now read as sentences; before, the page showed `[object Object]`.

### BUG-08 — Accessible names (`b8e7251`)
- Visible labels on the nine pages are now linked to their controls.
- Filters, searches and the marks grid, which have no visible label, got an `aria-label`. Marks inputs include the student's name.
- Only `id`, `htmlFor` and `aria-label` attributes were added. No class, style or layout changed.

### Tests added
`e2e/regression-fixes.spec.js`: 10 browser tests for BUG-01, 03, 04, 05 and 08, including keyboard order, focus visibility and submitting a form by its labels.
