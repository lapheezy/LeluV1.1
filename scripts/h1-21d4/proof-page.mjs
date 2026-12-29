#!/usr/bin/env node
/**
 * Build the H1.21D4 proof page from the real evidence: the live commit (git),
 * the live harness log, the six constraint cases with the check on, and the
 * six humour cases with the check on. No line is typed here; every line is
 * read from git or from the JSON the runs wrote.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const git = (args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const constraint = JSON.parse(readFileSync("docs/missions/h1.21d4/constraint-checked.json", "utf8"));
const humour = JSON.parse(readFileSync("docs/missions/h1.21d4/humour-checked.json", "utf8"));
const liveLog = readFileSync("logs/h1-21d4-live-2.log", "utf8").trim();

const commit = [
  git(["log", "-1", "--format=%H%nAuthor:    %an <%ae>%nCommitter: %cn <%ce>%n%n%B", "f1885f94"]),
  git(["show", "--stat", "--format=", "f1885f94"]),
].join("\n");

const constraintRows = constraint.cases
  .map(
    (item) => `<tr class="${item.pass ? "held" : "missed"}">
      <td>${item.case}</td><td><code>${escape(item.limit)}</code></td>
      <td>${escape(item.ask)}</td>
      <td>${item.firstVerdict.pass ? "held" : "missed"}<br><span class="why">${escape(item.firstVerdict.reason)}</span></td>
      <td>${item.regenerated ? "yes" : "no"}</td>
      <td>${escape(item.finalReply.slice(0, 240))}</td>
      <td><strong>${item.pass ? "PASS" : "FAIL"}</strong><br><span class="why">${escape(item.finalVerdict.reason)}</span></td>
    </tr>`,
  )
  .join("");

const humourRows = humour.cases
  .map(
    (item) => `<tr class="${item.pass ? "held" : "missed"}">
      <td>${item.case}</td><td>${escape(item.prompt)}</td>
      <td>${item.firstVerdict.pass ? "PASS" : "MISS"}<br><span class="why">${escape(item.firstVerdict.reason)}</span></td>
      <td>${item.regenerated ? "yes" : "no"}</td>
      <td>${escape(item.finalReply.slice(0, 240))}</td>
      <td><strong>${item.pass ? "PASS" : "MISS"}</strong></td>
    </tr>`,
  )
  .join("");

writeFileSync(
  "docs/missions/h1.21d4/proof.html",
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>H1.21D4 proof — the check, the six cases, the live run</title>
<style>
 body{font:15px/1.5 ui-monospace,Menlo,monospace;margin:28px;max-width:1180px;color:#16181d;background:#fff}
 h1{font-size:23px;margin:0 0 4px} h2{font-size:18px;margin-top:34px;border-top:2px solid #ddd;padding-top:16px}
 pre{background:#f6f7f9;padding:13px;white-space:pre-wrap;border-left:4px solid #444;font-size:13px}
 table{border-collapse:collapse;width:100%;font-size:12.5px}
 td,th{border-bottom:1px solid #ddd;padding:7px;vertical-align:top;text-align:left}
 th{background:#f2f3f5}
 .held strong{color:#0a6b2d}.missed strong{color:#a8181f}
 .why{color:#555;font-size:11.5px}
 .tag{font-size:12.5px;color:#555;margin:2px 0 0}
 .count{font-size:15px;font-weight:700}
</style></head><body>
<h1>H1.21D4 — the check, six cases, and the live run</h1>
<p class="tag">Built by scripts/h1-21d4/proof-page.mjs from git, the harness log and the run JSON. No line is typed by hand.</p>

<h2>1. The live start-and-finish: one objective, one owner decision, her commit</h2>
<pre>${escape(liveLog)}</pre>
<pre>${escape(commit)}</pre>

<h2>2. The limit check: ${constraint.verdict.passed} of ${constraint.verdict.total} cases hold the limit (${constraint.cases.filter((c) => c.regenerated).length} regenerated)</h2>
<p class="tag">${escape(constraint.pipeline)} · model ${escape(constraint.model)} · no judge · ${constraint.calls} provider calls</p>
<p class="count">${constraint.verdict.passed} / ${constraint.verdict.total} PASS</p>
<table><thead><tr><th>#</th><th>Limit</th><th>Question</th><th>First reply</th><th>Regenerated</th><th>Final reply (opening)</th><th>Verdict</th></tr></thead>
<tbody>${constraintRows}</tbody></table>

<h2>3. The joke check: ${humour.verdict.passed} of ${humour.verdict.total} first sentences answer in kind (${humour.cases.filter((c) => c.regenerated).length} regenerated)</h2>
<p class="tag">${escape(humour.rule)} · model ${escape(humour.model)} · no judge · ${humour.calls} provider calls</p>
<p class="count">${humour.verdict.passed} / ${humour.verdict.total} PASS</p>
<table><thead><tr><th>#</th><th>Joke</th><th>First reply</th><th>Regenerated</th><th>Final reply (opening)</th><th>Verdict</th></tr></thead>
<tbody>${humourRows}</tbody></table>
</body></html>
`,
  "utf8",
);
console.log("wrote docs/missions/h1.21d4/proof.html");
