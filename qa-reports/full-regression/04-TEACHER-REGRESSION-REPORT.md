# 04 — Teacher Portal Regression Report

**Executed 24 · Passed 24 · Failed 0**
Sources: S4 API (5), S6/S7/S8 browser (11), existing `e2e/teacher.spec.js` (8). Teacher isolation tests are counted in 09 (7, all pass).

| Step | Verified | Result |
|---|---|---|
| Login → dashboard | Chromium, Firefox, WebKit; DOB-password login for a new teacher | ✔ |
| Assigned classes | Only `TEST-A` for TEACH_TEST; a newly assigned teacher sees exactly the assigned class; unassignment removes it | ✔ |
| Student list | Class-A students only; class-B student never listed (API + UI) | ✔ |
| Attendance | Save, upsert on correction (1 DB row), future date, bad status and empty list rejected; parent sees ABSENT (API + UI) | ✔ |
| Homework | Created and visible to class-A parents only (API + UI); due<assigned rejected | ✔ |
| Exam schedule | Existing UI CRUD spec; cannot edit or delete another teacher's schedule; exam-window validation present | ✔ |
| Marks | Saved to `student_results`; >max rejected; UI over-marks validation (existing spec) | ✔ |
| Result publication restriction | After admin publishes, teacher edits → 409 "already published"; unpublished marks hidden from parents | ✔ |
| Notifications | Teacher circulars (`TEACHER`/`ALL` only, never `PARENT`-only); in-app circular notice delivered to both teachers; bell (existing spec) | ✔ |
| Cross-teacher access | Read and write on an unassigned class → 403/404 | ✔ (09) |
| Logout / expired session | Logout returns to /login and the protected page redirects; garbage token → `/login?session=expired` | ✔ |
| Responsive | 6 viewports + existing tablet/mobile attendance | ✔ |

**Teacher portal working status: fully working in this run. No defects found.**
