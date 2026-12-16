import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const acc = JSON.parse(readFileSync("e2e/.test-accounts.json", "utf8"));
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const pending = new Map(); const done = [];
await page.route("**/*", (r) => { const x = new URL(r.request().url()).hostname; return (x === "127.0.0.1") ? r.continue() : r.abort(); });
page.on("request", (r) => pending.set(r, Date.now()));
page.on("requestfinished", (r) => { done.push(r.url()); pending.delete(r); });
page.on("requestfailed", (r) => { done.push("FAILED " + r.failure()?.errorText + " " + r.url()); pending.delete(r); });
await page.goto("http://127.0.0.1:3100/login");
await page.getByRole("button", { name: "Admin" }).click();
await page.locator('input[name="username"]').fill(acc.admin.username);
await page.locator('input[name="password"]').fill(acc.admin.password);
await page.getByRole("button", { name: /LOGIN|Sign/i }).click();
await page.waitForURL(/\/admin\//); await page.waitForTimeout(10000);
console.log(JSON.stringify({ pendingAfter10s: [...pending.keys()].map((r) => `${r.method()} ${r.url()} type=${r.resourceType()}`),
  failed: done.filter((d) => d.startsWith("FAILED")) }, null, 1));
await b.close();
