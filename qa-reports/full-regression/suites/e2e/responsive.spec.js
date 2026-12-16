// PHASE 9: runs once per viewport project (375x812 ... 1920x1080).
import path from "node:path";
import { test, expect, loginAs, noHorizontalOverflow } from "./fixtures.js";

const SHOTS = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")),
  "../../evidence/screenshots");

const PAGES = {
  admin: ["/admin/dashboard", "/admin/students", "/admin/fees", "/admin/notifications", "/admin/circulars/add"],
  teacher: ["/teacher/dashboard", "/teacher/attendance", "/teacher/results"],
  parent: ["/parent/dashboard", "/parent/fees", "/parent/results", "/parent/attendance"],
};

async function a11yIssues(page) {
  return page.evaluate(() => {
    const out = [];
    const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") ||
      el.innerText || el.getAttribute("aria-labelledby") || "").trim();
    document.querySelectorAll("button, a[href]").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && !name(el) && !el.querySelector("img[alt]:not([alt=''])"))
        out.push(`unnamed ${el.tagName.toLowerCase()} ${el.outerHTML.slice(0, 80)}`);
    });
    document.querySelectorAll("input:not([type=hidden]), select, textarea").forEach((el) => {
      const id = el.id;
      const labelled = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") ||
        (id && document.querySelector(`label[for="${id}"]`)) || el.closest("label") ||
        el.getAttribute("placeholder") || el.getAttribute("title");
      if (!labelled) out.push(`unlabelled ${el.tagName.toLowerCase()}[name=${el.name}]`);
    });
    document.querySelectorAll("img").forEach((el) => {
      if (!el.hasAttribute("alt")) out.push(`img without alt ${el.src.slice(-40)}`);
    });
    if (!document.documentElement.lang) out.push("html missing lang");
    return out;
  });
}

test("login page fits viewport", async ({ page }, ti) => {
  await page.goto("/login");
  await expect(page.locator('input[name="username"]')).toBeVisible();
  const ov = await noHorizontalOverflow(page);
  await page.screenshot({ path: `${SHOTS}/${ti.project.name}-login.png`, fullPage: true });
  expect(ov, "horizontal overflow px").toBeLessThanOrEqual(2);
});

for (const [role, pages] of Object.entries(PAGES)) {
  test(`${role} portal pages: no overflow, navigation reachable, a11y basics`, async ({ page, monitor }, ti) => {
    await loginAs(page, role, role);
    const overflow = {};
    const a11y = {};
    for (const p of pages) {
      await page.goto(p);
      await expect(page.locator("main").first()).toBeVisible();
      await page.waitForLoadState("load");
      const ov = await noHorizontalOverflow(page);
      if (ov > 2) {
        overflow[p] = ov;
        await page.screenshot({ path: `${SHOTS}/DEFECT-${ti.project.name}${p.replace(/\//g, "_")}-overflow.png`, fullPage: true });
      }
      const issues = await a11yIssues(page);
      if (issues.length) a11y[p] = [...new Set(issues)].slice(0, 15);
    }
    await page.screenshot({ path: `${SHOTS}/${ti.project.name}-${role}-last.png` });
    // navigation: either visible nav links or a menu toggle that reveals them
    const navLinks = page.locator("nav a[href], aside a[href]");
    let reachable = await navLinks.filter({ visible: true }).count();
    if (!reachable) {
      const toggle = page.getByRole("button", { name: /menu|navigation|sidebar|open/i }).first();
      if (await toggle.count()) { await toggle.click(); reachable = await navLinks.filter({ visible: true }).count(); }
    }
    ti.annotations.push({ type: "a11y", description: JSON.stringify(a11y) });
    await ti.attach("a11y.json", { body: JSON.stringify(a11y, null, 2), contentType: "application/json" });
    expect(reachable, "navigation reachable").toBeGreaterThan(0);
    expect(overflow, "pages with horizontal overflow (px)").toEqual({});
    expect(monitor.serverErrors).toEqual([]);
  });
}
