import { webkit, devices } from "@playwright/test";
import { readFileSync } from "node:fs";
const acc = JSON.parse(readFileSync("e2e/.test-accounts.json", "utf8"));
const results = [];
for (let run = 0; run < 5; run++) {
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ ...devices["iPad (gen 7)"] });
  const page = await ctx.newPage();
  const log = [];
  await page.route("**/*", (r) => { const h = new URL(r.request().url()).hostname; return (h === "127.0.0.1" || h === "localhost") ? r.continue() : r.abort(); });
  page.on("response", (r) => { if (r.url().includes("/backend/")) log.push(`${r.status()} ${r.request().method()} ${r.url().replace(/.*\/backend/, "")} auth=${!!r.request().headers()["authorization"]}`); });
  await page.goto("http://127.0.0.1:3100/login");
  await page.getByRole("button", { name: "Parents" }).click();
  await page.locator('input[name="username"]').fill("TESTADM1");
  await page.locator('input[name="password"]').fill(acc.parent.password);
  await page.getByRole("button", { name: /LOGIN|Sign/i }).click();
  await page.waitForURL(/\/parent\//);
  await page.waitForLoadState("networkidle"); await page.waitForTimeout(1000);
  log.push("---- goto /parent/profile");
  await page.goto("http://127.0.0.1:3100/parent/profile");
  await page.waitForTimeout(4000);
  results.push({ run, finalUrl: page.url(), log });
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
