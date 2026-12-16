# 04 — Email Regression

Synthetic users only. SMTP went to a local capture server; nothing left the machine. Default email flags were not changed.

## 1. Parent email — 26 of 26 regression tests passed after the fixes

| Trigger | Event, recipient, template, outbox | Result |
|---|---|---|
| Homework created | Parents of the class, one email per address | Pass |
| Absence and correction | Affected student's parents | Pass |
| Results published | Parents of scheduled classes, first publication only | Pass |
| Circular | Audience-scoped (all, parents, class, teachers) | Pass |
| School event | Audience-scoped | Pass |
| Fee payment increase | Affected student's parents | Pass |
| Manual announcement | All, class, student and individual targeting | Pass |
| Email verification | Covered by the backend's lifecycle tests | Pass |

| Safeguard | Result |
|---|---|
| Disabled category creates no email; in-app notice kept | Pass |
| Test-mode allowlist blocks everyone when blank | Pass |
| Opt-out, suppression, unverified and inactive parents excluded | Pass |
| Duplicate event gives one batch; same key sent 6 times at once gives one batch and one email (MySQL) | Pass |
| SMTP failure retries then stops; permanent rejection is not retried | Pass |
| Disabling a category cancels its queued email | Pass |
| No email is ever addressed to staff | Pass |

"Passed" means the captured message reached the local SMTP server. Delivery through the school's real provider was **not** tested.

## 2. Teacher and admin email: not implemented

This is a missing feature, not a defect. In-app notifications for staff exist and were left unchanged.

## 3. Proposal (needs approval before any work)

| Topic | Proposal |
|---|---|
| Teacher triggers | New or changed exam schedule, results published or returned, staff circular, event for staff |
| Admin triggers | Results submitted by a teacher, email delivery failures (daily summary) |
| Recipients | Active staff with a verified address; class-scoped for teachers. Reuses the current in-app recipient rules |
| Preferences | Opt-in per category, off by default, with an unsubscribe link, as for parents |
| Templates | Short notice with a portal link; no marks or student names in the email |
| Delivery | The existing outbox, worker, retries, suppression list and test-mode allowlist |
| Permissions | Staff edit only their own preferences; admins see totals, not inboxes |
| Database | `email_deliveries.parent_user_id` is parent-specific: add a general recipient column, plus a staff category-preference table. One migration |
| Tests | Recipient scoping, opt-in default, duplicates, disabled flags, no student data in messages, parent email unchanged |

**Relative effort:** shared recipient support is the largest part, because it touches the parent path. Teacher triggers are medium, and admin triggers small. A date estimate needs the decisions below first.

**Decisions needed from the school:**
1. Which triggers are wanted?
2. Is staff email opt-in, or required for work?
3. May an email name a class or an exam?
