import { test, expect } from "@playwright/test";
import { enforceLocalOnly, login } from "./helpers";

async function logout(page) {
  const button = page.getByRole("button", { name: /logout|sign out/i }).first();
  await expect(button).toBeVisible();
  await button.click();
  await expect(page).toHaveURL(/\/login/);
}

test.describe("authentication persistence", () => {
  test("Remember Me uses localStorage and survives reload until logout", async ({ page }) => {
    await enforceLocalOnly(page);
    await login(page, "parent", "parent", "TESTADM1", true);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("access_token") !== null)).toBe(true);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("access_token") === null)).toBe(true);
    await page.goto("/parent/profile");
    await expect(page.getByText("Email Notifications & Verification")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Email Notifications & Verification")).toBeVisible();
    await logout(page);
    await expect.poll(() => page.evaluate(() => !localStorage.getItem("access_token") && !sessionStorage.getItem("access_token"))).toBe(true);
    await page.goto("/parent/profile");
    await expect(page).toHaveURL(/\/login/);
  });

  test("session-only login stays in its tab and is cleared on logout", async ({ page, browser }) => {
    await enforceLocalOnly(page);
    await login(page, "parent", "parent", "TESTADM1", false);
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("access_token") !== null)).toBe(true);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("access_token") === null)).toBe(true);
    await page.goto("/parent/profile");
    await page.reload();
    await expect(page.getByText("Email Notifications & Verification")).toBeVisible();
    const fresh = await browser.newContext();
    const freshPage = await fresh.newPage();
    await freshPage.goto("/parent/profile");
    await expect(freshPage).toHaveURL(/\/login/);
    await fresh.close();
    await logout(page);
    await expect.poll(() => page.evaluate(() => !sessionStorage.getItem("access_token"))).toBe(true);
  });
});
