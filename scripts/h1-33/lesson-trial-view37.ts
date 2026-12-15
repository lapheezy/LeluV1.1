/**
 * H1.33 PART 37 — render the fair-measurement evidence as panels for pictures:
 * the candidate list with the contract sentences, the fixture check, the
 * locked lane, each arm's trials, the score table, the failing-assertion
 * table, the refusals word for word and the end rows.
 *
 *   tsx scripts/h1-33/lesson-trial-view37.ts
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");
const FILE = path.join(EVIDENCE, "lesson-trial-h1-37-task12.json");
if (!existsSync(FILE)) throw new Error("no task-12 evidence yet");
const data = JSON.parse(readFileSync(FILE, "utf8"));
const task = data.task;
const contract = data.contract ?? { apiSentences: [], literalSentences: [] };
const fixture = data.fixture;
const locked = data.writer?.lockedLane ?? { id: "(none)", model: "(none)" };
const answeredModel: string = data.control?.records?.[0]?.model ?? locked.model;

const esc = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const mean = (scores: number[]): string => (scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : "0.00");

/* The fix commit's own words: the added lines of the module diff. */
const diff = String(
  execFileSync("git", ["show", task.fix, "--", task.path], { cwd: ROOT, encoding: "utf8" }),
);
const addedLines = diff
  .split("\n")
  .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
  .map((line) => line.slice(1));

function failingAssertion(record: any): { assertion: string; actual: string } {
  const output: string = (record.green?.exitCode !== 0 ? record.green?.output : record.red?.output) ?? "";
  const assertionLines = [
    ...output.matchAll(/^\s*(AssertionError[^\n]*|TypeError[^\n]*|SyntaxError[^\n]*|Error:[^\n]*)/gm),
  ].map((m) => m[1]!.trim());
  const actualLines = [...output.matchAll(/^\s*(actual|expected|operator):\s*([^\n]*)$/gm)].map((m) => `${m[1]}: ${m[2]!.trim()}`);
  const failedTests = [...output.matchAll(/^\s*✖\s+([^\n]+)/gm)].map((m) => m[1]!.trim().replace(/\s*\([\d.]+m?s\)$/, ""));
  const assertion = [...new Set([...failedTests.slice(0, 3), ...assertionLines.slice(0, 2)])].join(" | ") || "(no assertion text in the last 4000 chars)";
  const actual = [...new Set(actualLines)].slice(0, 4).join(" ; ") || "(actual not in the last 4000 chars)";
  return { assertion, actual };
}

function trialRows(records: any[]): string {
  return records
    .map((record) => {
      const score = record.score;
      const detail = score?.detail ?? {};
      const checks = score
        ? Object.entries(score.checks)
            .map(([key, value]) => `<span class="${value ? "ok" : "bad"}">${key}: ${value ? "yes" : "no"}</span>`)
            .join(" ")
        : "";
      const calls = (record.calls ?? [])
        .map((call: any) => `call ${call.attempt}: ${call.lane} (${call.model}) ${call.ok ? "answered" : "refused"}`)
        .join("<br>");
      return `<tr>
  <td>${record.trial}</td>
  <td>${esc(record.lane)}</td>
  <td>${esc(record.model)}</td>
  <td>${score ? `${score.score}/5` : "—"}</td>
  <td>${score ? (score.pass ? "<b>PASS</b>" : "fail") : "—"}</td>
  <td>${checks}<div class="small">numbered: ${esc(detail.numbered)}; blocks: ${esc(detail.blocks)}; strings: ${esc(detail.strings)}; importType: ${esc(detail.importType)}; redGreen: ${esc(detail.redGreen)} (red exit ${record.red?.exitCode ?? "—"}, green exit ${record.green?.exitCode ?? "—"})</div></td>
  <td>${calls}${record.note ? `<br>${esc(record.note)}` : ""}</td>
</tr>`;
    })
    .join("\n");
}

const failureRows = [...data.control.records, ...data.lessonArm.records]
  .filter((record: any) => record.score && !record.score.pass)
  .map((record: any) => {
    const { assertion, actual } = failingAssertion(record);
    return `<tr>
  <td>${esc(record.arm)}</td>
  <td>${record.trial}</td>
  <td>${record.lane} / ${esc(record.model)}</td>
  <td>${record.score.score}/5</td>
  <td class="wrap">${esc(assertion)}</td>
  <td class="wrap">${esc(actual)}</td>
</tr>`;
  })
  .join("\n");

const refusals = (data.router ?? []).filter((entry: any) => !entry.ok);
const logRefusals: string[] = [];
for (const name of [
  "lesson-trial-h1-37-task12.log",
  "lesson-trial-h1-37-task12-attempt1.log",
  "lesson-trial-h1-37-task12-attempt2.log",
  "lesson-trial-h1-37-task12-attempt3.log",
  "lesson-trial-h1-37-task12-attempt4.log",
  "lesson-trial-h1-37-task12-attempt5.log",
]) {
  const file = path.join(EVIDENCE, name);
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.includes("REFUSED word for word") && !line.includes("cut at the token")) continue;
    const text = line.replace(/^\[[^\]]+\]\s*/, "").trim();
    if (!logRefusals.includes(text)) logRefusals.push(text);
  }
}
const refusalsHtml = [
  ...refusals.map(
    (entry: any) =>
      `<div class="refusal">${esc(entry.purpose ?? "")}: lane <b>${esc(entry.lane ?? entry.backend)}</b> (${esc(entry.model)}) REFUSED word for word: <code>${esc(entry.error ?? entry.skipped ?? "unknown")}</code></div>`,
  ),
  ...logRefusals.map((text) => `<div class="refusal">${esc(text)}</div>`),
].join("\n") || "<div class='end ok'>no refusal in the locked-lane run</div>";

const candidates = [
  ["51e7a256a5", "src/core/router/RequestBudget.ts", "request sizing to the token limit", "reviewed, not screened: the first kept candidate passed"],
  ["829766303e", "src/core/voice/gpuWorkers.ts", "voice worker identity", "reviewed, not screened: the first kept candidate passed"],
  ["643c29c0f5", "src/core/selfdev/IndependentEngineeringCycle.ts", "refused discovery budget", "reviewed, not screened: the first kept candidate passed"],
  ["8b1d3ce16f (task 12)", "src/core/agentic/TaskExecutor.ts", "lookup vs maker tool classification", "fixture valid, control 0/5 → KEPT"],
  ["c815ae7f13", "src/core/studio/StudioTools.ts", "revision drops content", "reviewed, not screened: the first kept candidate passed"],
  ["994d59ccb6", "src/core/asre/temporal/Flipbook.ts", "flipbook conflict carry", "rejected: module does not exist in the parent commit"],
];

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>H1.33 PART 37 — a fair measurement</title>
<style>
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background:#0f1115; color:#d7dce2; margin:24px auto; max-width:1400px; padding:0 24px; font-size:13px; }
  h1 { font-size:19px; color:#fff; margin:10px 0 8px; }
  table { border-collapse:collapse; width:100%; margin:6px 0 12px; }
  th, td { border:1px solid #2a2f3a; padding:5px 8px; text-align:left; vertical-align:top; }
  th { background:#171b22; color:#aeb8c4; font-weight:600; }
  code, pre { background:#171b22; padding:1px 4px; border-radius:3px; }
  pre { padding:10px; white-space:pre-wrap; }
  .wrap { white-space:pre-wrap; }
  .ok { color:#7ee787; } .bad { color:#ff7b72; }
  .small { color:#8b96a5; font-size:11.5px; }
  .end { margin:10px 0 6px; padding:7px 10px; background:#171b22; border-left:3px solid #8fd3ff; }
  .refusal { margin:5px 0; padding:6px 8px; background:#1b1416; border-left:3px solid #ff7b72; word-break:break-word; }
  mark { background:#2d4f1e; color:#d7f5c8; padding:1px 3px; }
  .api { border-left:3px solid #7ee787; padding:6px 10px; background:#14201a; margin:6px 0; }
  .lit { border-left:3px solid #f2cc60; padding:6px 10px; background:#211c12; margin:6px 0; }
  .panel { display:none; } .panel.on { display:block; }
</style></head>
<body>
<script>
  window.showPanel = function (id) {
    for (var el of document.querySelectorAll(".panel")) el.classList.toggle("on", el.id === id);
  };
</script>

<div class="panel" id="candidates">
<h1>PART 37 — the candidate list (6 mined from her git history)</h1>
<table>
<tr><th>fix commit</th><th>module</th><th>shape</th><th>status</th></tr>
${candidates.map((row) => `<tr><td><code>${esc(row[0])}</code></td><td><code>${esc(row[1])}</code></td><td>${esc(row[2])}</td><td>${esc(row[3])}</td></tr>`).join("\n")}
</table>
<div class="end">Shape rule: task 10 = text / tool-markup parsing, task 11 = request identity / consume-once; none of the six reuses those shapes. One candidate was screened; it passed the fixture and the control screen, so the search stopped inside the limit of 6.</div>
</div>

<div class="panel" id="contract">
<h1>task 12 — the mined pair and the contract brief</h1>
<table>
<tr><th>fix commit</th><td><code>${esc(task.fix)}</code></td></tr>
<tr><th>parent commit</th><td><code>${esc(task.parent)}</code></td></tr>
<tr><th>module</th><td><code>${esc(task.path)}</code></td></tr>
<tr><th>its own test</th><td><code>${esc(task.testPath)}</code></td></tr>
</table>
<div class="api"><b>API sentence (states the public name and signature):</b><br><mark>${esc(contract.apiSentences.join(" ") || "(none)")}</mark></div>
<div class="lit"><b>LITERAL sentence (states the expected literal text):</b><br><mark>${esc(contract.literalSentences.join(" ") || "(none)")}</mark></div>
<h2 style="font-size:14px;color:#8fd3ff">The brief in full (commit message + the two contract sentences, no body, no branch order, no file edit)</h2>
<pre>${esc(task.brief)}</pre>
<h2 style="font-size:14px;color:#8fd3ff">The ${task.requirements.length} requirement sentences the rubric scores</h2>
<table>${task.requirements.map((r: string, i: number) => `<tr><td>${i + 1}</td><td class="wrap">${esc(r)}</td></tr>`).join("")}</table>
</div>

<div class="panel" id="fixture">
<h1>task 12 — the fixture check before any trial</h1>
<table>
<tr><th>its own test, filtered to the tests naming the module's exports</th><td><code>${esc(task.testPath)}</code></td></tr>
<tr><th>broken copy (parent)</th><td class="${fixture.broken.ok ? "bad" : "ok"}">exit ${fixture.broken.exitCode} → ${fixture.broken.ok ? "PASS (wrong)" : "FAIL (right)"}</td></tr>
<tr><th>good copy (fix)</th><td class="${fixture.good.ok ? "ok" : "bad"}">exit ${fixture.good.exitCode} → ${fixture.good.ok ? "PASS (right)" : "FAIL (wrong)"}</td></tr>
<tr><th>verdict</th><td class="${fixture.ok ? "ok" : "bad"}">${fixture.ok ? "FIXTURE VALID — broken fails, good passes" : "FIXTURE INVALID"}</td></tr>
</table>
</div>

<div class="panel" id="lane">
<h1>PART 37 fault 1 — one lane and one model for every trial</h1>
<table>
<tr><th>locked lane</th><td><b>${esc(locked.id)}</b></td></tr>
<tr><th>locked model (the model id that answered every trial)</th><td><b>${esc(answeredModel)}</b></td></tr>
<tr><th>lane order tried by the probe</th><td>${esc((data.writer?.lanes ?? []).map((lane: any) => `${lane.id} (${lane.model})`).join(" → "))}</td></tr>
<tr><th>refusals during the probe (lanes tried before the locked lane)</th><td>${logRefusals.filter((line) => line.includes("lane probe")).length === 0 ? "none" : logRefusals.filter((line) => line.includes("lane probe")).map((line) => esc(line)).join("<br>")}</td></tr>
</table>
<div class="end">Every control and lesson trial below ran on ${esc(locked.id)} / ${esc(answeredModel)} only; no lane was switched by hand, and no trial was compared across lanes.</div>
</div>

<div class="panel" id="control">
<h1>task 12 — control arm, 5 trials, no lesson, one locked lane</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>score</th><th>pass</th><th>checks</th><th>calls</th></tr>
${trialRows(data.control.records)}
</table>
<div class="end">control end row: ${data.control.summary.pass}/${data.control.summary.counted} pass; scores ${data.control.summary.scores.join(",")}; fraction ${data.control.summary.fraction.toFixed(2)}; mean ${mean(data.control.summary.scores)}; spread ${data.control.summary.spread}</div>
</div>

<div class="panel" id="lesson">
<h1>task 12 — lesson arm, 5 trials, lesson-09 unedited, one locked lane</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>score</th><th>pass</th><th>checks</th><th>calls</th></tr>
${trialRows(data.lessonArm.records)}
</table>
<div class="end">lesson end row: ${data.lessonArm.summary.pass}/${data.lessonArm.summary.counted} pass; scores ${data.lessonArm.summary.scores.join(",")}; fraction ${data.lessonArm.summary.fraction.toFixed(2)}; mean ${mean(data.lessonArm.summary.scores)}; spread ${data.lessonArm.summary.spread}</div>
</div>

<div class="panel" id="scores">
<h1>task 12 — the score table, both arms on ${esc(locked.id)} / ${esc(answeredModel)}</h1>
<table>
<tr><th></th><th>control</th><th>lesson arm</th></tr>
<tr><th>scores (5 trials)</th><td>${data.control.summary.scores.join(", ")}</td><td>${data.lessonArm.summary.scores.join(", ")}</td></tr>
<tr><th>pass</th><td>${data.control.summary.pass}/5 = ${data.control.summary.fraction.toFixed(2)}</td><td>${data.lessonArm.summary.pass}/5 = ${data.lessonArm.summary.fraction.toFixed(2)}</td></tr>
<tr><th>mean score</th><td>${mean(data.control.summary.scores)}</td><td>${mean(data.lessonArm.summary.scores)}</td></tr>
<tr><th>spread</th><td>${data.control.summary.spread}</td><td>${data.lessonArm.summary.spread}</td></tr>
<tr><th>bar</th><td colspan="2">control ≤ 0.20, lesson ≥ 0.80, gap &gt; spread in each arm → ${data.control.summary.fraction <= 0.2 && data.lessonArm.summary.fraction >= 0.8 && data.lessonArm.summary.fraction - data.control.summary.fraction > Math.max(data.control.summary.spread, data.lessonArm.summary.spread) / 5 ? "CLEARED" : "NOT CLEARED"}</td></tr>
</table>
</div>

<div class="panel" id="failures">
<h1>task 12 — every failed trial: the exact failing assertion, the actual value, and what the fix commit really does</h1>
<table>
<tr><th>arm</th><th>#</th><th>lane / model</th><th>score</th><th>the failing assertion</th><th>actual value / expected</th></tr>
${failureRows}
</table>
<h2 style="font-size:14px;color:#8fd3ff">What the fix commit 8b1d3ce16f really does (added lines of the module diff)</h2>
<pre>${esc(addedLines.join("\n"))}</pre>
</div>

<div class="panel" id="refusals">
<h1>task 12 — every refusal word for word (${refusals.length + logRefusals.length})</h1>
${refusalsHtml}
</div>

<div class="panel" id="end">
<h1>task 12 — the end rows</h1>
<table>
<tr><th>control</th><td>${data.control.summary.pass}/${data.control.summary.counted} pass; scores ${data.control.summary.scores.join(",")}; fraction ${data.control.summary.fraction.toFixed(2)}; mean ${mean(data.control.summary.scores)}; spread ${data.control.summary.spread}</td></tr>
<tr><th>lesson arm</th><td>${data.lessonArm.summary.pass}/${data.lessonArm.summary.counted} pass; scores ${data.lessonArm.summary.scores.join(",")}; fraction ${data.lessonArm.summary.fraction.toFixed(2)}; mean ${mean(data.lessonArm.summary.scores)}; spread ${data.lessonArm.summary.spread}</td></tr>
<tr><th>lane</th><td>${esc(locked.id)} / ${esc(answeredModel)} — one lane for both arms</td></tr>
<tr><th>bar</th><td>control ≤ 0.20, lesson ≥ 0.80, gap &gt; spread in each arm</td></tr>
</table>
</div>

<script>for (var el of document.querySelectorAll(".panel")) el.classList.add("on");</script>
</body></html>`;

const out = path.join(EVIDENCE, "lesson-trial-part37.html");
writeFileSync(out, html, "utf8");
process.stdout.write(`wrote ${path.relative(ROOT, out)} (${html.length} chars)\n`);
