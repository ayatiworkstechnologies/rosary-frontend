import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const acc = JSON.parse(readFileSync("e2e/.test-accounts.json", "utf8"));
const out = {};
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  await page.route("**/*", (r) => { const x = new URL(r.request().url()).hostname; return (x === "127.0.0.1") ? r.continue() : r.abort(); });
  await page.goto("http://127.0.0.1:3100/login");
  await page.getByRole("button", { name: "Admin" }).click();
  await page.locator('input[name="username"]').fill(acc.admin.username);
  await page.locator('input[name="password"]').fill(acc.admin.password);
  await page.getByRole("button", { name: /LOGIN|Sign/i }).click();
  await page.waitForURL(/\/admin\//); await page.waitForTimeout(3000);
  const reqs = []; const t0 = Date.now();
  page.on("request", (r) => reqs.push(`${((Date.now()-t0)/1000).toFixed(1)}s ${r.method()} ${r.url().replace("http://127.0.0.1:3100", "")}`));
  await page.waitForTimeout(15000);
  out[`${w}x${h}`] = { count15s: reqs.length, sample: reqs.slice(0, 12) };
  await b.close();
}
console.log(JSON.stringify(out, null, 1));
