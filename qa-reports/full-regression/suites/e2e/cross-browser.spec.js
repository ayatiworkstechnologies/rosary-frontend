// Cross-browser smoke: Chromium, Firefox, WebKit.
import { test, expect, loginAs, uiLogin, accounts } from "./fixtures.js";

const PORTALS = [
  { key: "admin", role: "admin", home: "/admin/dashboard",
    pages: ["/admin/students", "/admin/teachers", "/admin/classes", "/admin/fees",
            "/admin/exams", "/admin/circulars", "/admin/calendar", "/admin/downloads",
            "/admin/results", "/admin/exam-schedules", "/admin/parent-linking",
            "/admin/users", "/admin/notifications"] },
  { key: "teacher", role: "teacher", home: "/teacher/dashboard",
    pages: ["/teacher/students", "/teacher/attendance", "/teacher/homework",
            "/teacher/exam-schedule", "/teacher/results", "/teacher/circulars",
            "/teacher/calendar", "/teacher/profile"] },
  { key: "parent", role: "parent", home: "/parent/dashboard",
    pages: ["/parent/children", "/parent/attendance", "/parent/homework",
            "/parent/exam-schedule", "/parent/results", "/parent/fees",
            "/parent/circulars", "/parent/calendar", "/parent/downloads", "/parent/profile"] },
];

for (const p of PORTALS) {
  test(`${p.role}: login, every module page renders without server errors, logout`, async ({ page, monitor }) => {
    await loginAs(page, p.key, p.role);
    await page.goto(p.home);
    await expect(page.locator("main").first()).toBeVisible();
    const broken = [];
    for (const path of p.pages) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(path));
      await expect(page.locator("main").first()).toBeVisible();
      await page.waitForLoadState("load");
      const txt = await page.locator("main").first().innerText();
      if (/something went wrong|unhandled|application error/i.test(txt)) broken.push(path);
    }
    expect(broken, "pages showing error states").toEqual([]);
    expect(monitor.serverErrors, "HTTP 5xx during navigation").toEqual([]);
    expect(monitor.requestFailures, "failed local requests").toEqual([]);

    // logout
    const logout = page.getByRole("button", { name: /log ?out|sign ?out/i }).first();
    if (!(await logout.isVisible())) {
      await page.getByRole("button", { name: /menu|profile|account/i }).first().click().catch(() => {});
    }
    await page.getByRole("button", { name: /log ?out|sign ?out/i }).first().click();
    await page.waitForURL(/\/login/);
    await page.goto(p.home);
    await page.waitForURL(/\/login/, { timeout: 20_000 });
  });
}

test("invalid credentials show an error and stay on /login", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Admin" }).click();
  await page.locator('input[name="username"]').fill("ADM_TEST");
  await page.locator('input[name="password"]').fill("definitely-wrong");
  await page.getByRole("button", { name: /LOGIN|Sign/i }).click();
  await expect(page.getByText(/invalid|incorrect|failed|wrong/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("expired/garbage token is rejected and user returns to /login", async ({ page }) => {
  await loginAs(page, "parent", "parent");
  await page.evaluate(() => {
    for (const s of [localStorage, sessionStorage]) {
      if (s.getItem("access_token")) s.setItem("access_token", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0IiwiZXhwIjoxfQ.x");
    }
  });
  // the app may redirect before goto settles; an interrupted navigation is the expected outcome
  await page.goto("/parent/fees").catch((e) => { if (!/interrupted|ERR_ABORTED|NS_BINDING_ABORTED/.test(e.message)) throw e; });
  await page.waitForURL(/\/login/, { timeout: 30_000 });
});

test("unauthenticated deep link redirects to /login", async ({ page }) => {
  for (const p of ["/admin/students", "/teacher/attendance", "/parent/results"]) {
    await page.goto(p);
    await page.waitForURL(/\/login/, { timeout: 30_000 });
  }
});

test("forgot-password link leads to a usable recovery path", async ({ page }) => {
  await page.goto("/login");
  await page.getByText(/Forgot Password\?/i).first().click();
  await page.waitForURL(/forgot-password/);
  const body = await page.locator("body").innerText();
  test.info().annotations.push({ type: "page-text", description: body.slice(0, 200) });
  expect(body, "forgot-password is a placeholder with no recovery action")
    .not.toMatch(/will be available here/i);
});
