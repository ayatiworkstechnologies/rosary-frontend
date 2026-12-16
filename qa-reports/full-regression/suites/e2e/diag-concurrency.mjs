import { readFileSync } from "node:fs";
const acc = JSON.parse(readFileSync("e2e/.test-accounts.json", "utf8"));
const B = "http://127.0.0.1:8017";
const tok = (await (await fetch(`${B}/api/v1/auth/login`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ username: acc.admin.username, password: acc.admin.password, role: "ADMIN" }) })).json()).access_token;
const H = { Authorization: `Bearer ${tok}` };
const paths = ["/api/v1/admin/circulars?is_active=true", "/api/v1/admin/dashboard/stats", "/api/v1/admin/students",
  "/api/v1/admin/fees", "/api/v1/admin/exams", "/notifications/unread-count", "/api/v1/admin/calendar"];
const tally = {}; const samples = {};
for (let round = 0; round < 30; round++) {
  const rs = await Promise.all(paths.flatMap((p) => [p, p]).map(async (p) => {
    const r = await fetch(B + p, { headers: H }); return [p, r.status, r.status >= 500 ? await r.text() : ""]; }));
  for (const [p, s, body] of rs) { tally[`${p} ${s}`] = (tally[`${p} ${s}`] || 0) + 1; if (body) samples[p] = body; }
}
console.log(JSON.stringify({ tally, samples }, null, 1));
