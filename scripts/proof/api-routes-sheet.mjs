/**
 * LÉLU — call every /api/... path literal once, with no sign-in session.
 *
 *   node scripts/proof/api-routes-sheet.mjs <base-url> <routes.txt> <out.json>
 *
 * Reads one route per line, replaces :params and ${...} with "test", sends a
 * GET, and records status, time and the first 240 characters of the body.
 * It never signs in: sign-in is removed on purpose and no test may need one.
 */
import { readFileSync, writeFileSync } from "node:fs";

const BASE = process.argv[2] || "http://127.0.0.1:3000";
const LIST = process.argv[3];
const OUT = process.argv[4];
const routes = readFileSync(LIST, "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
const placeholder = (p) => p.replace(/:[A-Za-z0-9_]+/g, "test").replace(/\$\{[^}]+\}/g, "test").replace(/\*/g, "test");
const rows = [];
for (const literal of routes) {
  const url = BASE + placeholder(literal);
  const t0 = Date.now();
  let status = 0;
  let body = "";
  let error = "";
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, { method: "GET", signal: ctrl.signal, headers: { accept: "application/json, text/html;q=0.9, */*;q=0.5" } });
    clearTimeout(timer);
    status = res.status;
    body = (await res.text()).replace(/\s+/g, " ").slice(0, 240);
  } catch (e) {
    error = String(e.name === "AbortError" ? "timeout 8s" : e.message).slice(0, 160);
  }
  rows.push({ route: literal, method: "GET", status, ms: Date.now() - t0, error, body });
}
const byClass = {};
for (const r of rows) {
  const k = r.error ? "error:" + r.error.split(" ")[0] : `${Math.floor(r.status / 100)}xx`;
  byClass[k] = (byClass[k] || 0) + 1;
}
writeFileSync(OUT, JSON.stringify({ base: BASE, total: routes.length, byClass, rows }, null, 1));
console.log("CALLED", rows.length, JSON.stringify(byClass));
for (const r of rows.filter((x) => !x.status || x.status >= 500).slice(0, 20)) console.log(" ", r.status || r.error, r.route, r.body.slice(0, 90));
