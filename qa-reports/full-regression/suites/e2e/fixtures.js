import { test as base, expect } from "@playwright/test";
import { accounts, enforceLocalOnly, LOCAL_BACKEND } from "../../../../e2e/helpers.js";

export { expect, accounts, LOCAL_BACKEND };

/**
 * Every test gets: local-only network enforcement, console-error capture,
 * and failed-response (>=500, or aborted) capture. Monitors are attached to
 * the test report as JSON so issues are visible even when the test passes.
 */
export const test = base.extend({
  monitor: [async ({ page }, use, testInfo) => {
    const consoleErrors = [];
    const serverErrors = [];
    const requestFailures = [];
    await enforceLocalOnly(page);
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text().slice(0, 400));
    });
    page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`.slice(0, 400)));
    page.on("response", (r) => {
      if (r.status() >= 500) serverErrors.push(`${r.status()} ${r.request().method()} ${r.url()}`);
    });
    page.on("requestfailed", (r) => {
      const host = new URL(r.url()).hostname;
      const err = r.failure()?.errorText || "";
      // aborted/cancelled = normal navigation cancellation, not a failure
      if (/ABORTED|cancelled|net::ERR_ABORTED/i.test(err)) return;
      if (host === "127.0.0.1" || host === "localhost") {
        requestFailures.push(`${r.failure()?.errorText} ${r.url()}`);
      }
    });
    const m = { consoleErrors, serverErrors, requestFailures };
    await use(m);
    await testInfo.attach("monitor.json", {
      body: JSON.stringify(m, null, 2), contentType: "application/json",
    });
  }, { auto: true }],
});

export async function uiLogin(page, role, username, password) {
  const label = { parent: "Parents", teacher: "Teachers", admin: "Admin" }[role];
  await page.goto("/login");
  await page.getByRole("button", { name: label }).click();
  await page.locator('input[name="username"]').fill(username);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /LOGIN|Sign/i }).click();
  await page.waitForURL(new RegExp(`/${role}/`), { timeout: 45_000 });
  await expect(page.locator("main").first()).toBeVisible({ timeout: 30_000 });
  // WebKit (Windows port) flushes localStorage asynchronously; an immediate hard
  // navigation can lose the just-written token (diagnosed in 10-UI report).
  // Chromium/Firefox need no pause. networkidle is NOT used: the admin
  // dashboard leaves a never-settling prefetch to the 404 /admin/exams/add.
  if (page.context().browser()?.browserType().name() === "webkit") await page.waitForTimeout(1500);
}

export async function loginAs(page, key, role, username) {
  const a = accounts()[key];
  await uiLogin(page, role, username || a.username, a.password);
}

export async function api(request, key) {
  const a = accounts()[key];
  const r = await request.post(`${LOCAL_BACKEND}/api/v1/auth/login`, {
    data: { username: a.username, password: a.password, role: a.role },
  });
  expect(r.ok()).toBeTruthy();
  const { access_token } = await r.json();
  const headers = { Authorization: `Bearer ${access_token}` };
  const wrap = (m) => async (p, data) => {
    const res = await request[m](`${LOCAL_BACKEND}${p}`, { headers, data });
    return res;
  };
  return { headers, get: wrap("get"), post: wrap("post"), put: wrap("put"), patch: wrap("patch"),
           delete: wrap("delete") };
}

export async function noHorizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

export const isoDay = (n = 0) => {
  const d = new Date(); d.setDate(d.getDate() + n);
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
};
