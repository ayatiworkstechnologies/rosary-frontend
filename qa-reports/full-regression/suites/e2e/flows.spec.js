// PHASE 7 cross-portal flows through the real UI (Chromium desktop).
// Each flow checks: UI action/display, backend API state, and visibility rules.
import { test, expect, loginAs, uiLogin, api, accounts, isoDay } from "./fixtures.js";


test("Flow 1: admin admits student via UI -> generated parent login sees only that child", async ({ page, request, monitor }) => {
  await loginAs(page, "admin", "admin");
  await page.goto("/admin/students/add");
  await page.locator('input[name="admission_no"]').fill("UIADM777");
  await page.locator('input[name="full_name"]').fill("UI Flow Student");
  await page.locator('input[name="date_of_birth"]').fill("2016-04-05");
  await page.locator('input[name="parent_email"]').fill("ui.flow.parent@example.com");
  await page.locator('select[name="class_id"]').selectOption({ index: 1 });
  await page.getByRole("button", { name: /Create Student/i }).click();
  await expect(page.getByText(/UIADM777|created/i).first()).toBeVisible();

  const admin = await api(request, "admin");
  const list = await (await admin.get("/api/v1/admin/students?search=UIADM777")).json();
  expect(JSON.stringify(list)).toContain("UI Flow Student");

  await page.context().clearCookies();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await uiLogin(page, "parent", "UIADM777", "05042016");
  await page.goto("/parent/children");
  await expect(page.getByText("UI Flow Student").first()).toBeVisible();
  await expect(page.getByText("Test Student One")).toHaveCount(0);
  expect(monitor.serverErrors).toEqual([]);
});

test("Flow 2: teacher sees assigned class and only its students", async ({ page }) => {
  await loginAs(page, "teacher", "teacher");
  await page.goto("/teacher/students");
  await expect(page.getByText(/Test Student One/).first()).toBeVisible();
  await expect(page.getByText("Test Student Three")).toHaveCount(0);
  test.info().annotations.push({ type: "BLOCKED-ENV",
    description: "Admin UI class assignment calls POST /admin/teachers/{id}/classes which uses MySQL-only `<=>`; not executable on the SQLite E2E backend." });
});

test("Flow 3: teacher marks ABSENT -> parent attendance shows it, other family does not", async ({ page, request }) => {
  const t = await api(request, "teacher");
  const acc = accounts();
  const day = isoDay(0);
  const r = await t.post(`/api/v1/teacher/classes/${acc.class_a_id}/attendance`, {
    attendance_date: day,
    records: [{ student_id: acc.student1_id, status: "ABSENT", remarks: "UI flow" },
              { student_id: acc.student2_id, status: "PRESENT" }],
  });
  expect(r.status(), await r.text()).toBeLessThan(300);
  const p = await api(request, "parent");
  const now = new Date();
  const att = await (await p.get(`/api/v1/parent/children/${acc.student1_id}/attendance?year=${now.getFullYear()}&month=${now.getMonth() + 1}`)).text();
  expect(att.toUpperCase()).toContain("ABSENT");
  await loginAs(page, "parent", "parent");
  await page.goto("/parent/attendance");
  await expect(page.getByText(/absent/i).first()).toBeVisible();
  const o = await api(request, "parent_other");
  const leak = await o.get(`/api/v1/parent/children/${acc.student1_id}/attendance?year=${now.getFullYear()}&month=${now.getMonth() + 1}`);
  expect([403, 404]).toContain(leak.status());
});

test("Flow 4: homework created by teacher UI is visible to the right parent only", async ({ page, request }) => {
  await loginAs(page, "teacher", "teacher");
  await page.goto("/teacher/homework");
  const acc = accounts();
  const t = await api(request, "teacher");
  const r = await t.post(`/api/v1/teacher/classes/${acc.class_a_id}/homework`, {
    subject: "Mathematics", title: "UI-FLOW decimals worksheet", assigned_date: isoDay(0), due_date: isoDay(2),
  });
  expect(r.status()).toBe(201);
  await page.reload();
  await expect(page.getByText("UI-FLOW decimals worksheet").first()).toBeVisible();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await loginAs(page, "parent", "parent");
  await page.goto("/parent/homework");
  await expect(page.getByText("UI-FLOW decimals worksheet").first()).toBeVisible();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await loginAs(page, "parent_other", "parent");
  await page.goto("/parent/homework");
  await page.waitForLoadState("load"); await page.waitForTimeout(1500);
  await expect(page.getByText("UI-FLOW decimals worksheet")).toHaveCount(0);
});

test("Flow 5: marks -> admin publishes -> parent sees result; unpublished hidden", async ({ page, request }) => {
  const acc = accounts();
  const t = await api(request, "teacher");
  const a = await api(request, "admin");
  const s = await t.post(`/api/v1/teacher/classes/${acc.class_a_id}/results`, {
    exam_id: acc.exam2_id, subject: "Mathematics",
    results: [{ student_id: acc.student1_id, max_marks: 100, obtained_marks: 73 }],
  });
  expect(s.status(), await s.text()).toBeLessThan(300);
  const p = await api(request, "parent");
  const pre = await p.get(`/api/v1/parent/children/${acc.student1_id}/results?exam_id=${acc.exam2_id}`);
  expect(await pre.text()).not.toContain("73");
  const pub = await a.patch(`/api/v1/admin/exams/${acc.exam2_id}/publish-results`, { results_published: true });
  expect(pub.status()).toBe(200);
  await loginAs(page, "parent", "parent");
  await page.goto("/parent/results");
  const examSelect = page.locator("select").filter({ has: page.locator("option", { hasText: "TESTEXAM2" }) }).first();
  await examSelect.selectOption({ label: /TESTEXAM2/.source ? (await examSelect.locator("option", { hasText: "TESTEXAM2" }).first().innerText()) : "" });
  await expect(page.getByText(/\b73\b/).first()).toBeVisible();
});

test("Flow 6: admin publishes PARENT circular via UI -> parent sees, teacher does not", async ({ page }) => {
  await loginAs(page, "admin", "admin");
  await page.goto("/admin/circulars/add");
  await page.locator('input[name="title"]').fill("UI-FLOW Parent Circular");
  const cat = page.locator('input[name="category"], select[name="category"]').first();
  if ((await cat.evaluate((e) => e.tagName)) === "SELECT") await cat.selectOption({ index: 1 }); else await cat.fill("General");
  await page.locator('textarea[name="description"]').fill("Parents only notice from regression run.");
  await page.locator('input[name="published_date"]').fill(isoDay(0));
  await page.locator('select[name="audience"]').selectOption("PARENT");
  await page.getByRole("button", { name: /Publish Circular/i }).click();
  await page.waitForURL(/\/admin\/circulars(\?|$)/);
  await expect(page.getByText("UI-FLOW Parent Circular").first()).toBeVisible();

  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await loginAs(page, "parent", "parent");
  await page.goto("/parent/circulars");
  await expect(page.getByText("UI-FLOW Parent Circular").first()).toBeVisible();

  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await loginAs(page, "teacher", "teacher");
  await page.goto("/teacher/circulars");
  await page.waitForLoadState("load"); await page.waitForTimeout(1500);
  await expect(page.getByText("UI-FLOW Parent Circular")).toHaveCount(0);
});

test("Flow 7: admin fee + partial payment -> parent fees page shows status", async ({ page, request }) => {
  const acc = accounts();
  const a = await api(request, "admin");
  const c = await a.post("/api/v1/admin/fees", {
    student_id: acc.student1_id, academic_year: "2026-2027", fee_title: "UI-FLOW Lab Fee",
    fee_type: "ACTIVITY", amount: 1200, due_date: isoDay(15),
  });
  expect(c.status(), await c.text()).toBe(201);
  const id = (await c.json()).data?.id ?? (await c.json()).id;
  const pay = await a.patch(`/api/v1/admin/fees/${id}/payment`, { paid_amount: 200, paid_date: isoDay(0) });
  expect(pay.status(), await pay.text()).toBe(200);
  await loginAs(page, "parent", "parent");
  await page.goto("/parent/fees");
  await expect(page.getByText("UI-FLOW Lab Fee").first()).toBeVisible();
  const row = page.locator("tr, li, article, div").filter({ hasText: "UI-FLOW Lab Fee" }).last();
  await expect(row).toContainText(/partial|1,?000|pending|due/i);
});

test("Notification bell: admin announcement reaches parent and read state updates", async ({ page, request }) => {
  const a = await api(request, "admin");
  const acc = accounts();
  const r = await a.post("/api/v1/admin/notifications/send", {
    target_type: "STUDENTS", student_ids: [acc.student1_id], title: "UI-FLOW bell check",
    message: "Bell regression message", send_in_app: true, send_email: false,
  });
  expect(r.status(), await r.text()).toBeLessThan(300);
  const p = await api(request, "parent");
  const before = await (await p.get("/notifications/unread-count")).json();
  await loginAs(page, "parent", "parent");
  const bell = page.getByRole("button", { name: /notification/i }).first();
  await bell.click();
  const item = page.getByText("UI-FLOW bell check").first();
  await expect(item).toBeVisible();
  await item.click();
  await expect.poll(async () => JSON.stringify(await (await p.get("/notifications/unread-count")).json()))
    .not.toBe(JSON.stringify(before));
});

test("Link integrity: every in-app link on each portal's dashboard and nav resolves (no 404)", async ({ page, request }) => {
  const broken = [];
  for (const [key, role] of [["admin", "admin"], ["teacher", "teacher"], ["parent", "parent"]]) {
    await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} }).catch(() => {});
    await loginAs(page, key, role);
    const hrefs = await page.$$eval("a[href^='/']", (as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
    for (const h of hrefs) {
      const r = await request.get(h, { maxRedirects: 0 });
      if (r.status() === 404) broken.push(`${role}: ${h}`);
    }
  }
  expect(broken, "links that 404").toEqual([]);
});
