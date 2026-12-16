# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: cross-browser.spec.js >> expired/garbage token is rejected and user returns to /login
- Location: qa-reports\full-regression\suites\e2e\cross-browser.spec.js:60:1

# Error details

```
Error: page.waitForURL: Frame load interrupted
=========================== logs ===========================
waiting for navigation until "load"
============================================================
```

# Test source

```ts
  1  | // Cross-browser smoke: Chromium, Firefox, WebKit.
  2  | import { test, expect, loginAs, uiLogin, accounts } from "./fixtures.js";
  3  | 
  4  | const PORTALS = [
  5  |   { key: "admin", role: "admin", home: "/admin/dashboard",
  6  |     pages: ["/admin/students", "/admin/teachers", "/admin/classes", "/admin/fees",
  7  |             "/admin/exams", "/admin/circulars", "/admin/calendar", "/admin/downloads",
  8  |             "/admin/results", "/admin/exam-schedules", "/admin/parent-linking",
  9  |             "/admin/users", "/admin/notifications"] },
  10 |   { key: "teacher", role: "teacher", home: "/teacher/dashboard",
  11 |     pages: ["/teacher/students", "/teacher/attendance", "/teacher/homework",
  12 |             "/teacher/exam-schedule", "/teacher/results", "/teacher/circulars",
  13 |             "/teacher/calendar", "/teacher/profile"] },
  14 |   { key: "parent", role: "parent", home: "/parent/dashboard",
  15 |     pages: ["/parent/children", "/parent/attendance", "/parent/homework",
  16 |             "/parent/exam-schedule", "/parent/results", "/parent/fees",
  17 |             "/parent/circulars", "/parent/calendar", "/parent/downloads", "/parent/profile"] },
  18 | ];
  19 | 
  20 | for (const p of PORTALS) {
  21 |   test(`${p.role}: login, every module page renders without server errors, logout`, async ({ page, monitor }) => {
  22 |     await loginAs(page, p.key, p.role);
  23 |     await page.goto(p.home);
  24 |     await expect(page.locator("main").first()).toBeVisible();
  25 |     const broken = [];
  26 |     for (const path of p.pages) {
  27 |       await page.goto(path);
  28 |       await expect(page).toHaveURL(new RegExp(path));
  29 |       await expect(page.locator("main").first()).toBeVisible();
  30 |       await page.waitForLoadState("load");
  31 |       const txt = await page.locator("main").first().innerText();
  32 |       if (/something went wrong|unhandled|application error/i.test(txt)) broken.push(path);
  33 |     }
  34 |     expect(broken, "pages showing error states").toEqual([]);
  35 |     expect(monitor.serverErrors, "HTTP 5xx during navigation").toEqual([]);
  36 |     expect(monitor.requestFailures, "failed local requests").toEqual([]);
  37 | 
  38 |     // logout
  39 |     const logout = page.getByRole("button", { name: /log ?out|sign ?out/i }).first();
  40 |     if (!(await logout.isVisible())) {
  41 |       await page.getByRole("button", { name: /menu|profile|account/i }).first().click().catch(() => {});
  42 |     }
  43 |     await page.getByRole("button", { name: /log ?out|sign ?out/i }).first().click();
  44 |     await page.waitForURL(/\/login/);
  45 |     await page.goto(p.home);
  46 |     await page.waitForURL(/\/login/, { timeout: 20_000 });
  47 |   });
  48 | }
  49 | 
  50 | test("invalid credentials show an error and stay on /login", async ({ page }) => {
  51 |   await page.goto("/login");
  52 |   await page.getByRole("button", { name: "Admin" }).click();
  53 |   await page.locator('input[name="username"]').fill("ADM_TEST");
  54 |   await page.locator('input[name="password"]').fill("definitely-wrong");
  55 |   await page.getByRole("button", { name: /LOGIN|Sign/i }).click();
  56 |   await expect(page.getByText(/invalid|incorrect|failed|wrong/i).first()).toBeVisible();
  57 |   await expect(page).toHaveURL(/\/login/);
  58 | });
  59 | 
  60 | test("expired/garbage token is rejected and user returns to /login", async ({ page }) => {
  61 |   await loginAs(page, "parent", "parent");
  62 |   await page.evaluate(() => {
  63 |     for (const s of [localStorage, sessionStorage]) {
  64 |       if (s.getItem("access_token")) s.setItem("access_token", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0IiwiZXhwIjoxfQ.x");
  65 |     }
  66 |   });
  67 |   // the app may redirect before goto settles; an interrupted navigation is the expected outcome
  68 |   await page.goto("/parent/fees").catch((e) => { if (!/interrupted|ERR_ABORTED|NS_BINDING_ABORTED/.test(e.message)) throw e; });
> 69 |   await page.waitForURL(/\/login/, { timeout: 30_000 });
     |              ^ Error: page.waitForURL: Frame load interrupted
  70 | });
  71 | 
  72 | test("unauthenticated deep link redirects to /login", async ({ page }) => {
  73 |   for (const p of ["/admin/students", "/teacher/attendance", "/parent/results"]) {
  74 |     await page.goto(p);
  75 |     await page.waitForURL(/\/login/, { timeout: 30_000 });
  76 |   }
  77 | });
  78 | 
  79 | test("forgot-password link leads to a usable recovery path", async ({ page }) => {
  80 |   await page.goto("/login");
  81 |   await page.getByText(/Forgot Password\?/i).first().click();
  82 |   await page.waitForURL(/forgot-password/);
  83 |   const body = await page.locator("body").innerText();
  84 |   test.info().annotations.push({ type: "page-text", description: body.slice(0, 200) });
  85 |   expect(body, "forgot-password is a placeholder with no recovery action")
  86 |     .not.toMatch(/will be available here/i);
  87 | });
  88 | 
```