// Fires N identical bulk-send requests (same idempotency key) concurrently at the
// file-SQLite E2E backend, then counts batches with that key via the admin API.
import { readFileSync } from "node:fs";
const acc = JSON.parse(readFileSync("e2e/.test-accounts.json", "utf8"));
const B = "http://127.0.0.1:8017";
const login = async (u, p, r) => (await (await fetch(`${B}/api/v1/auth/login`, { method: "POST",
  headers: { "content-type": "application/json" }, body: JSON.stringify({ username: u, password: p, role: r }) })).json()).access_token;
const H = { Authorization: `Bearer ${await login(acc.admin.username, acc.admin.password, "ADMIN")}`, "content-type": "application/json" };
const key = `qa-concurrent-${Date.now()}`;
const title = `QA-CONCURRENT ${key}`;
const body = JSON.stringify({ target_type: "INDIVIDUAL_PARENT", parent_user_id: null, title, message: "Concurrent duplicate QA",
  send_in_app: true, send_email: false, idempotency_key: key });
// resolve parent user id via parent-options
const opts = await (await fetch(`${B}/api/v1/admin/parent-options?search=PAR_TEST`, { headers: H })).json();
const pid = (opts.data || opts.items || opts)[0]?.user_id ?? (opts.data || opts.items || opts)[0]?.id;
const b = body.replace('"parent_user_id":null', `"parent_user_id":${pid}`);
const statuses = await Promise.all(Array.from({ length: 6 }, () =>
  fetch(`${B}/api/v1/admin/notifications/send`, { method: "POST", headers: H, body: b }).then(async (r) => [r.status, (await r.text()).slice(0, 120)])));
const pt = await login(acc.parent.username, acc.parent.password, "PARENT");
const notes = await (await fetch(`${B}/notifications?page_size=100`, { headers: { Authorization: `Bearer ${pt}` } })).json();
const list = notes.items || notes.notifications || notes.data || notes;
const delivered = (Array.isArray(list) ? list : []).filter((n) => n.title === title).length;
console.log(JSON.stringify({ parent_user_id: pid, statuses, in_app_notifications_created_for_parent: delivered }, null, 1));
