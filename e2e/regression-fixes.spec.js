import { test, expect } from "@playwright/test";
import {
  accounts,
  autoDialog,
  backendContext,
  enforceLocalOnly,
  LOCAL_BACKEND,
  login,
} from "./helpers";

// Each block is named after the bug ID in qa-reports/full-regression.

test.describe("BUG-01 admin account protection", () => {
  test("own row cannot be deactivated, deleted or demoted", async ({ page }) => {
    await enforceLocalOnly(page);
    await login(page, "admin", "admin");
    await page.goto("/admin/users");

    const { username } = accounts().admin;
    const ownRow = page.getByRole("row").filter({ hasText: username });
    await expect(ownRow.getByRole("button", { name: "Active" })).toBeDisabled();
    await expect(
      ownRow.getByTitle("You cannot delete your own account")
    ).toBeDisabled();

    await ownRow.getByTitle("Edit").click();
    await expect(page.getByLabel(/^Role/)).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: /Active User/ })).toBeDisabled();

    // Editing the remaining details of the own account still works.
    await page.getByRole("button", { name: "Update User" }).click();
    await expect(page.getByText("User updated successfully.")).toBeVisible();
  });

  test("another admin can still be managed", async ({ page, request }) => {
    const ctx = await backendContext(request, "admin");
    const username = `ADM_E2E_${Date.now()}`;
    const created = await request.post(`${LOCAL_BACKEND}/api/v1/admin/users`, {
      headers: ctx.headers,
      data: {
        name: "Disposable Admin",
        username,
        password: "Disposable@Test1!",
        role: "ADMIN",
      },
    });
    expect(created.status(), await created.text()).toBe(201);

    await enforceLocalOnly(page);
    await login(page, "admin", "admin");
    autoDialog(page);
    await page.goto("/admin/users");
    const row = page.getByRole("row").filter({ hasText: username });

    await row.getByRole("button", { name: "Active" }).click();
    await expect(page.getByText("User deactivated successfully.")).toBeVisible();
    await expect(row.getByRole("button", { name: "Inactive" })).toBeEnabled();

    await row.getByTitle("Delete").click();
    await expect(page.getByText("User deleted successfully.")).toBeVisible();
    await expect(row).toHaveCount(0);
  });
});

test.describe("BUG-04 dashboard Create Exam action", () => {
  // The teacher schedule page preselects the newest exam, so leave none behind.
  test.afterEach(async ({ request }) => {
    const ctx = await backendContext(request, "admin");
    const url = `${LOCAL_BACKEND}/api/v1/admin/exams`;
    const list = await request.get(`${url}?page_size=100`, { headers: ctx.headers });
    for (const exam of (await list.json()).data) {
      if (exam.name.startsWith("E2E Exam ")) {
        const removed = await request.delete(`${url}/${exam.id}`, { headers: ctx.headers });
        expect(removed.ok()).toBeTruthy();
      }
    }
  });

  test("opens the exam dialog and creates an exam", async ({ page }) => {
    const failures = [];
    page.on("response", (response) => {
      if (response.status() >= 400) {
        failures.push(`${response.status()} ${response.url()}`);
      }
    });

    await enforceLocalOnly(page);
    await login(page, "admin", "admin");
    await page.goto("/admin/dashboard");
    // The broken link left a prefetch pending, so this never settled before.
    await page.waitForLoadState("networkidle", { timeout: 20_000 });

    await page.getByRole("link", { name: /Create Exam/ }).click();
    await expect(page).toHaveURL(/\/admin\/exams$/);
    await expect(page.getByRole("button", { name: "Save Exam" })).toBeVisible();

    const name = `E2E Exam ${Date.now()}`;
    await page.locator('input[name="name"]').fill(name);
    await page.locator('input[name="start_date"]').fill("2027-03-01");
    await page.locator('input[name="end_date"]').fill("2027-03-10");
    await page.getByRole("button", { name: "Save Exam" }).click();
    await expect(page.getByText("Exam created successfully.")).toBeVisible();
    await expect(page.getByText(name).first()).toBeVisible();

    // A refresh shows the list, not the dialog again.
    await page.reload();
    await expect(page.getByText(name).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Save Exam" })).toHaveCount(0);
    expect(failures).toEqual([]);
  });
});

test.describe("BUG-05 forgot password", () => {
  test("explains how to get a new password and leads back to login", async ({ page }) => {
    await enforceLocalOnly(page);
    await page.goto("/login");
    await page.getByRole("button", { name: "Forgot Password?" }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);

    await expect(page.getByRole("heading", { name: "Forgot your password?" })).toBeVisible();
    await expect(page.getByText("Contact the school office")).toBeVisible();
    await expect(page.getByText(/admission number.*employee ID/)).toBeVisible();
    await expect(page.getByText(/will be available here/i)).toHaveCount(0);

    await page.getByRole("link", { name: "Back to login" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("BUG-03 student date of birth", () => {
  test("future date is blocked in the form and explained by the API", async ({ page }) => {
    await enforceLocalOnly(page);
    await login(page, "admin", "admin");
    await page.goto("/admin/students/add");

    const dob = page.locator('input[name="date_of_birth"]');
    await page.locator('input[name="admission_no"]').fill(`DOBE2E${Date.now()}`);
    await page.locator('input[name="full_name"]').fill("Dob Student");
    await dob.fill("2099-01-01");
    expect(await dob.evaluate((el) => el.validity.rangeOverflow)).toBe(true);
    await dob.fill("1015-06-01");
    expect(await dob.evaluate((el) => el.validity.rangeUnderflow)).toBe(true);

    // Bypass the browser check to prove the API message is readable too.
    await dob.evaluate((el) => el.form.setAttribute("novalidate", ""));
    await dob.fill("2099-01-01");
    await page.getByRole("button", { name: /Save|Create|Add/ }).last().click();
    await expect(
      page.getByText("Date of birth must be a past date, not before 01-01-1900")
    ).toBeVisible();
  });
});
