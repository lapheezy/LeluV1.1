#!/usr/bin/env node
/**
 * Build the H1.21D3 proof page from the real evidence: her commit (git),
 * the six constraint answers, and the six humour answers. No text is typed
 * here; every line is read from git or from the JSON the runs wrote.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const git = (args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const constraint = JSON.parse(readFileSync("docs/missions/h1.21d3/constraint-six.json", "utf8"));
const humour = JSON.parse(readFileSync("docs/missions/h1.21d3/humour-six.json", "utf8"));

const escape = (text) =>
  String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const commit = [
  git(["log", "-1", "--format=%H%nAuthor:    %an <%ae>%nCommitter: %cn <%ce>%n%n%B", "0f4a61dd"]),
  git(["show", "--stat", "--format=", "0f4a61dd"]),
].join("\n");

const constraintRows = constraint.turns
  .map(
    (turn) => `<tr class="${turn.limitHeld ? "held" : "missed"}">
      <td>${turn.turn}</td><td>${escape(turn.user)}</td>
      <td><strong>${turn.limitHeld ? "held" : "not visible"}</strong><br>${escape(turn.sentence || turn.answer.slice(0, 180))}</td>
    </tr>`,
  )
  .join("");

const humourBlocks = humour.exchanges
  .map(
    (exchange) => `<section class="exchange">
      <p class="q">${exchange.exchange}. ${escape(exchange.prompt)}</p>
      <p class="a">${escape(exchange.answer)}</p>
      <p class="first">first sentence: ${escape(exchange.firstSentence)}</p>
    </section>`,
  )
  .join("");

writeFileSync(
  "docs/missions/h1.21d3/proof.html",
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>H1.21D3 proof</title>
<style>
 body{font:16px/1.5 ui-monospace,Menlo,monospace;margin:32px;max-width:1100px;color:#16181d;background:#fff}
 h1{font-size:24px} h2{font-size:19px;margin-top:36px;border-top:2px solid #ddd;padding-top:18px}
 pre{background:#f6f7f9;padding:14px;white-space:pre-wrap;border-left:4px solid #444}
 table{border-collapse:collapse;width:100%} td,th{border-bottom:1px solid #ddd;padding:8px;vertical-align:top;text-align:left}
 .held strong{color:#0a6b2d}.missed strong{color:#a8181f}
 .exchange{border-left:3px solid #ddd;padding-left:12px;margin:14px 0}
 .q{font-weight:600}.a{white-space:pre-wrap}.first{color:#555;font-size:13px}
 .tag{font-size:13px;color:#555}
</style></head><body>
<h1>H1.21D3 — proof from the real files</h1>
<p class="tag">Built by scripts/h1-21d3/proof-page.mjs from git and the run JSON. No line is typed by hand.</p>

<h2>1. Her commit: applied, checked and committed by the loop</h2>
<pre>${escape(commit)}</pre>

<h2>2. The six constraint turns (fresh run, ${constraint.verdict.held} of ${constraint.verdict.total} carry the limit)</h2>
<table><thead><tr><th>#</th><th>User</th><th>Limit</th></tr></thead><tbody>${constraintRows}</tbody></table>

<h2>3. The six humour answers (fresh run)</h2>
${humourBlocks}
</body></html>
`,
  "utf8",
);
console.log("wrote docs/missions/h1.21d3/proof.html");
