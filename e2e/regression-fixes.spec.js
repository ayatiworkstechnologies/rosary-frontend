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
