import { test, expect } from "@playwright/test";
import { enforceLocalOnly } from "./helpers";

async function assertRejected(page, token) {
  await enforceLocalOnly(page);
  await page.goto("/login");
  if (token) {
    await page.evaluate((value) => localStorage.setItem("access_token", value), token);
  }
  await page.goto("/parent/profile");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByText("Email Notifications & Verification")).toHaveCount(0);
}

test.describe("invalid authentication tokens", () => {
  test("missing token cannot access parent profile", async ({ page }) => {
    await assertRejected(page, null);
  });

  test("malformed token cannot access parent profile", async ({ page }) => {
    await assertRejected(page, "not-a-jwt");
  });

  test("expired-looking JWT cannot access parent profile", async ({ page }) => {
    await assertRejected(page, "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIiwiZXhwIjoxfQ.invalid");
  });
});
