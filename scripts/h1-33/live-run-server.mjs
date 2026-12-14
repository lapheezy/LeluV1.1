#!/usr/bin/env node
/*
 * A LIVE PAGE FOR A RUNNING ENGINEERING RUN.
 *
 * The harness writes its record at the end, so a run gives no sign of progress
 * while it holds the local lane. With LELU_ENGINEERING_PROGRESS set, the harness
 * appends every recorded entry to one JSON-lines file. This server reads that
 * file and serves it, and a page polls it every two seconds.
 *
 * Usage: node scripts/h1-33/live-run-server.mjs <port> <progress.jsonl> <label>
 */
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";

const port = Number(process.argv[2] ?? 3006);
const progressPath = process.argv[3] ?? "/tmp/h1-33-live/progress.jsonl";
const label = process.argv[4] ?? "run";

function entries() {
  let text = "";
  try {
    text = readFileSync(progressPath, "utf8");
  } catch {
    return { absent: true, entries: [] };
  }
  const lines = text.split("\n").filter((line) => line.trim().startsWith("{"));
  const parsed = [];
  for (const line of lines) {
    try {
      parsed.push(JSON.parse(line));
    } catch {
      /* a half-written last line is skipped, not hidden */
    }
  }
  return { absent: false, entries: parsed };
}

const html = `<!doctype html>
<meta charset="utf-8">
<title>LÉLU — live run ${label}</title>
<style>
  :root { color-scheme: dark; }
  body { background: #0b1020; color: #dbe4f0; font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0; padding: 22px; }
  h1 { font-size: 15px; letter-spacing: .04em; margin: 0 0 4px; }
  .sub { color: #93a4bd; margin-bottom: 14px; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 9px; font-size: 11px; letter-spacing: .08em; }
  .live { background: #16351f; color: #7ee2a8; border: 1px solid #2f6d45; }
  .done { background: #2a2438; color: #c9b8ff; border: 1px solid #584a7a; }
  table { border-collapse: collapse; width: 100%; }
  th { text-align: left; color: #7f90a8; font-weight: 600; font-size: 11px; letter-spacing: .06em; padding: 4px 8px 4px 0; border-bottom: 1px solid #22304a; }
  td { padding: 4px 8px 4px 0; border-bottom: 1px solid #161f33; vertical-align: top; }
  td.t { color: #6f819b; white-space: nowrap; }
  td.a { color: #f0c987; white-space: nowrap; }
  td.d { color: #c8d4e5; }
  .empty { color: #6f819b; padding: 12px 0; }
  #clock { color: #8fdcff; }
</style>
<h1>LÉLU — engineering run <span id="label"></span></h1>
<div class="sub">live from the run's own progress file · every recorded entry, newest last ·
elapsed <span id="clock">0 s</span> · <span id="badge" class="badge live">LIVE</span></div>
<table><thead><tr><th>t</th><th>actor</th><th>action</th><th>detail</th></tr></thead>
<tbody id="rows"><tr><td colspan="4" class="empty">waiting for the first entry…</td></tr></tbody></table>
<script>
const rows = document.getElementById("rows");
document.getElementById("label").textContent = ${JSON.stringify(label)};
const badge = document.getElementById("badge");
let first = null;
function esc(text) {
  return String(text ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}
async function tick() {
  try {
    const res = await fetch("/progress", { cache: "no-store" });
    const data = await res.json();
    const list = data.entries ?? [];
    if (list.length) {
      first = first ?? list[0].at;
      rows.innerHTML = list.map((e) => {
        const t = (((e.at - first) / 1000)).toFixed(1) + "s";
        return "<tr><td class='t'>" + t + "</td><td class='a'>" + esc(e.actor) + "</td><td class='a'>" + esc(e.action) + "</td><td class='d'>" + esc(e.detail) + "</td></tr>";
      }).join("");
      const last = list[list.length - 1];
      const finished = /complete|approved|failed|refused|awaiting/i.test(last.action);
      badge.textContent = finished ? "RUN ENDED" : "LIVE";
      badge.className = "badge " + (finished ? "done" : "live");
      document.getElementById("clock").textContent = (((Date.now() - first) / 1000) | 0) + " s";
    }
    document.getElementById("clock").textContent = list.length ? (((Date.now() - first) / 1000) | 0) + " s" : "0 s";
  } catch (err) {
    badge.textContent = "SERVER LOST";
  }
}
tick();
setInterval(tick, 2000);
</script>`;

createServer((request, response) => {
  if (request.url?.startsWith("/progress")) {
    const { entries: list } = entries();
    let size = 0;
    try {
      size = statSync(progressPath).size;
    } catch {
      /* the file does not exist yet */
    }
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ label, size, entries: list.slice(-400) }));
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  response.end(html);
}).listen(port, "0.0.0.0", () => {
  console.log(`live run page on ${port}, reading ${progressPath}`);
});
