# 07 — Remaining Issues

None of these come from the fixes. They existed before, were found during verification, and were left alone because they fall outside the nine approved bugs.

## 1. New findings

| ID | Suggested severity | Issue | Evidence | Suggested fix |
|---|---|---|---|---|
| REM-01 | **P2** | Interrupted-email recovery is wrong unless MySQL runs in UTC. Ahead of UTC (India, +05:30), a stuck email waits about 5¾ hours instead of 15 minutes. Behind UTC, an email being sent can be sent twice. | 05, section 3 | Write `updated_at` in UTC from the application, or set the database session to UTC. **Check production's time zone first.** |
| REM-02 | P4 | A new email can be due up to half a second in the future, because MySQL rounds seconds. It is sent on the next worker cycle. | 05, section 2 | Drop microseconds before saving `next_attempt_at` |
| REM-03 | P3 | `alembic downgrade` fails on MySQL at `f5b2c3d4e5f6`, so a migration rollback would stop halfway | 05, section 1 | Drop the table without dropping its indexes first; also remove a redundant `token_hash` index |
| REM-04 | P3 | Teacher dates of birth have the same gap as BUG-03: 2099 is accepted and becomes the password | API probe, 201 | Reuse the student rule |
| REM-05 | P3 | Updating a student through the API without a date of birth clears the stored one, and the parent can then no longer sign in with it unless it is still their saved password. The portal form always sends it. | API probe | Keep the stored value when the field is missing |
| REM-06 | P4 | Teacher schedule update with `exam_date: null` returns 500 | API probe | Reject null |
| REM-07 | P4 | Several backend tests cannot pass on MySQL in default mode | 05, section 2 | Fix with REM-02; correct the shared-email test |

## 2. Decisions for the school

| Topic | Detail |
|---|---|
| **Date-of-birth passwords** | Parents and teachers can sign in with a date of birth, in four formats. It is easy to guess or find out, and it keeps working after an admin sets a new password. Login attempts are rate-limited. Changing this needs an approved migration: forced password change at first login, then withdrawal of date-of-birth login. |
| **Automated password reset** | Not implemented. Recovery is through the school office. |
| **Office contact details** | Needed for the forgot-password page. |
| **Teacher and admin email** | Not implemented. Proposal in 04, section 3. |

## 3. Personal addresses in Git history

Two personal email addresses remain in backend history from commit `27e001d` on. Removing them means rewriting shared history and having everyone clone again. Recommendation: do that only if the repository is or will be public, or if the owners ask. Let the two people know either way.

## 4. Not tested

- Delivery through the school's real email provider
- Production data, configuration and server time zone
- Real phones, tablets and Safari (emulated viewports and Playwright's WebKit were used)
- Screen readers (accessible names and keyboard use were checked automatically)
