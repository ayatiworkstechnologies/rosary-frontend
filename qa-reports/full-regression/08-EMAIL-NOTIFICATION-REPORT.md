# 08 — Automatic Email Notification Report

**Delivery evidence levels:** TRIGGER → QUEUED → ACCEPTED → SANDBOX → REAL.
**REAL inbox delivery: not attempted and not claimed for any message.** No authorised inbox was provided, and every recipient was a synthetic `@example.com` address.

## 1. Which triggers actually exist (from code and docs, verified by tests)

| Trigger | Implemented | Recipients |
|---|---|---|
| Homework created | ✔ | Active, verified, opted-in parents of the class (deduplicated) |
| Attendance ABSENT / correction | ✔ | That student's parents |
| Results published (unpublished→published) | ✔ | Parents of classes scheduled for the exam |
| Circular created (ALL/PARENT/CLASS) | ✔ | Matching parents; TEACHER audience → in-app only |
| School event created | ✔ | Matching parents |
| Fee payment increase | ✔ | That student's parents |
| Admin announcement / fee reminder (manual bulk) | ✔ | Admin-selected parents; fee reminder behind its own flag |
| Parent email verification | ✔ | The requesting parent |
| Account creation, activation, welcome | ✘ | — |
| Password reset / security notices | ✘ | — |
| Exam-schedule publication | ✘ (no publish state) | — |
| **Any teacher email** | ✘ (outbox is parent-only) | — |
| **Any admin email** | ✘ (failures surface in-app via email-metrics) | — |

All automatic categories default to **off**. Tests turned flags on per test, in-process only.

## 2. A — Parent email (S5 + existing S1)

| Test | Result | Evidence level reached |
|---|---|---|
| Homework → one email per parent even with 2 children | ✔ | QUEUED |
| Attendance: PRESENT no email; ABSENT email; repeat ABSENT no duplicate; correction email | ✔ | QUEUED |
| Results publish → only the class-B family; republish/unpublish no email | ✔ | QUEUED |
| Circular audiences ALL / PARENT / CLASS-A / CLASS-B / TEACHER (5 cases) | ✔ | QUEUED; TEACHER → 0 email and in-app to both teachers only |
| Event (CLASS audience) | ✔ | QUEUED |
| Fee payment → only the payer's family; unchanged payment or metadata edit → no email | ✔ | QUEUED |
| Flags off → no outbox, in-app still created | ✔ | — |
| Test mode: empty allowlist sends to nobody; allowlist honoured | ✔ | QUEUED |
| Unverified, opted-out, suppressed and invalid-address parents excluded | ✔ | QUEUED |
| **Worker → real `SMTPEmailTransport` → local 127.0.0.1 aiosmtpd sink** | ✔ | **SANDBOX**. 1 message captured: To = parent only, `From: Rosary School <school@example.com>`, Message-ID present, subject/body contain the homework title, **no other family's student names**. Delivery row `SENT` with provider_message_id and sent_at. |
| Existing S1 email tests (verification, preferences, unsubscribe, lifecycle, worker reliability, operational policy, smoke-test guard) | 50/50 ✔ | QUEUED / ACCEPTED (mock) |

## 3. B — Teacher email · C — Admin email

| Test | Result |
|---|---|
| Creating a teacher and a parent account and changing the teacher's password queue **zero** emails | ✔ (confirms "not implemented": nothing is silently sent) |
| No `email_deliveries` row is ever addressed to an ADMIN/TEACHER email (checked over the whole run DB) | ✔ |
| Teacher triggers requested (7) and admin triggers requested (7) | **Not implemented**: recorded as Skipped (N/I), not failed |

## 4. D — Bulk notifications

| Check | Result |
|---|---|
| ALL_PARENTS: one batch, no duplicate addresses, both test parents included, no staff address | ✔ |
| In-app recipients of the bulk send are all role PARENT | ✔ |
| Same idempotency key resent → no second batch | ✔ |
| CLASSES [B] → only class-B parent; STUDENTS [sibling1, sibling2] → that parent exactly once | ✔ |
| Stale `confirmed_email_recipient_count` → refused, nothing queued | ✔ |
| Test mode → admin allowlist enforced | ✔ |
| FEE_REMINDER refused while its gate is off; allowed and categorised when on | ✔ |
| Teacher-only / parent-only announcement separation | ✔ via circular audience (bulk send targets parents only by design) |
| Unauthorised roles cannot preview, send or suppress (teacher, parent, anonymous) | ✔ (09) |
| Concurrent duplicate (6 parallel, same key) on file-SQLite server | ⚠ Data correct (1 notification) but 5 × HTTP 500 → **BUG-06** |

## 5. E — Error handling

| Scenario | Result |
|---|---|
| SMTP connection refused (dead local port) | ✔ `RETRY` attempt 1 → … → `FAILED` at attempt 3 (= `EMAIL_MAX_ATTEMPTS`); `last_error` holds no credentials |
| Provider rejects recipient (sink returns `550 5.1.1`) | ✔ `FAILED` after 1 attempt (no retry), **address auto-suppressed**, nothing delivered |
| Mock provider rejection | ✔ `RETRY` with next_attempt_at; `email-metrics` does not expose the full address |
| Category disabled after queueing (kill switch) | ✔ worker marks deliveries `FAILED` and sends nothing |
| Duplicate event (sequential, same key) | ✔ single batch |
| Background job failure / interrupted PROCESSING | Covered by existing `test_email_worker_reliability` (12/12 ✔) |

## 6. Status

| Area | Status |
|---|---|
| Parent automatic email | **Working.** Verified to QUEUED for all 6 automatic categories and to **SANDBOX** for homework through the real SMTP transport. Real-inbox delivery is unverified. |
| Teacher automatic email | **Not implemented** (verified that none is generated) |
| Admin automatic email | **Not implemented** (verified that none is generated) |
| Bulk notifications | **Working**, with one P3 error-handling defect (BUG-06) |
