# 05 — Parent Portal Regression Report

**Executed 31 · Passed 31 · Failed 0**
Sources: S4 API (3), S6/S7/S8 browser (14), existing `e2e/parent.spec.js` + `parent-email.spec.js` (14). Parent isolation tests are counted in 09 (8, all pass).

| Step | Verified | Result |
|---|---|---|
| Login | Username login and admission-number + DOB login; generated parent from a UI admission sees only that child | ✔ |
| Dashboard / linked children | 2 children for PAR_TEST, dashboard per child; other family's child → 403/404 | ✔ |
| Attendance | Teacher ABSENT shows in API and UI; other family blocked | ✔ |
| Homework | Class homework visible for both siblings; not visible to other family (API + UI) | ✔ |
| Exam schedule | Schedules for the child's class only | ✔ |
| Results | Hidden until published (marks and exam list); visible after publish (UI shows 73); hidden again after unpublish | ✔ |
| Fees | Correct records per child; partial payment shows the remaining balance; inactive fees hidden; UI row shows status | ✔ |
| Circulars & events | Audience matrix: PARENT/ALL/own CLASS shown; TEACHER and other-class hidden; inactive hidden | ✔ |
| Downloads | PARENT-audience form visible; hidden once deactivated | ✔ |
| Notifications | Bell shows the admin announcement; unread count drops by exactly 1; read is idempotent; cross-user read blocked | ✔ |
| Email preferences / verification / unsubscribe | Existing spec (5) | ✔ |
| Responsive | 6 viewports; existing mobile/tablet suite | ✔ (1 existing tablet test flaky on WebKit from test-harness timing; see 10) |

**Parent portal working status: fully working in this run. No application defects found.**
