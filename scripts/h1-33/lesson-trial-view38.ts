/**
 * H1.33 PART 38 — render the stated-lines measurement as panels for pictures:
 * the mined task and its stated lines, the prompt check, the fixture check,
 * the locked Groq lane, each arm's trials with pass/fail per stated line and
 * minutes, the score table, the per-line detail, the refusals word for word
 * and the end rows.
 *
 *   tsx scripts/h1-33/lesson-trial-view38.ts
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");
const LABEL = "h1-38-task13";
const FILE = path.join(EVIDENCE, `lesson-trial-${LABEL}.json`);
if (!existsSync(FILE)) throw new Error(`no ${LABEL} evidence yet`);
const data = JSON.parse(readFileSync(FILE, "utf8"));
const task = data.task;
const contract = data.contract ?? { apiSentences: [], expectedLines: [] };
const fixture = data.fixture;
const locked = data.writer?.lockedLane ?? { id: "(none)", model: "(none)" };
const answeredModel: string = data.control?.records?.[0]?.model ?? data.lessonArm?.records?.[0]?.model ?? locked.model;
const stated: string[] = task.expectedLines ?? contract.expectedLines ?? [];
const promptCheck = data.promptCheck ?? { lines: [], controlAll: false, lessonAll: false };
const stopped = data.stopped ?? null;

const esc = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const mean = (scores: number[]): string => (scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : "0.00");
const c = data.control.summary;
const l = data.lessonArm.summary;
const gap = l.fraction - c.fraction;
const maxSpreadFraction = Math.max(c.spreadFraction ?? 0, l.spreadFraction ?? 0);
const controlOk = c.fraction <= 0.2;
const lessonOk = l.fraction >= 0.8;
const spreadOk = gap > maxSpreadFraction;
const barOk = c.counted === 5 && l.counted === 5 && controlOk && lessonOk && spreadOk;
const wall = data.wall ?? { startedAt: "", endedAt: "", minutes: 0 };

/* The fix commit's own words: the added lines of the module diff. */
let addedLines: string[] = [];
try {
  const diff = String(execFileSync("git", ["show", task.fix, "--", task.path], { cwd: ROOT, encoding: "utf8" }));
  addedLines = diff
    .split("\n")
    .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
    .map((line) => line.slice(1));
} catch {
  addedLines = [];
}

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
      const lineCells = (score?.lines ?? [])
        .map((line: any) => `<span class="${line.passed ? "ok" : "bad"}">${esc(line.line)}: ${line.passed ? "pass" : "fail"}</span>`)
        .join("<br>");
      const calls = (record.calls ?? [])
        .map((call: any) => `call ${call.attempt}: ${esc(call.lane)} (${esc(call.model)}) ${call.ok ? "answered" : "refused"}${call.error ? ` — ${esc(call.error).slice(0, 160)}` : ""}`)
        .join("<br>");
      return `<tr>
  <td>${record.trial}</td>
  <td>${esc(record.lane)}</td>
  <td>${esc(record.model)}</td>
  <td class="wrap">${lineCells || "—"}</td>
  <td>${score ? `${score.score}/${score.total}` : "—"}</td>
  <td>${score ? (score.pass ? "<b>PASS</b>" : "fail") : "—"}</td>
  <td>${record.minutes ?? "—"}</td>
  <td>red exit ${record.red?.exitCode ?? "—"}, green exit ${record.green?.exitCode ?? "—"}</td>
  <td>${calls}${record.note ? `<br>${esc(record.note)}` : ""}</td>
</tr>`;
    })
    .join("\n");
}

const allRecords = [...(data.control?.records ?? []), ...(data.lessonArm?.records ?? [])];
const lineRows = allRecords
  .map((record: any) => {
    const score = record.score;
    if (!score) return "";
    const lines = (score.lines ?? [])
      .map((line: any, index: number) => `<div class="${line.passed ? "ok" : "bad"}">line ${index + 1}: ${esc(line.line)} — ${line.passed ? "pass" : "fail"}${line.passed ? "" : ` (${esc(line.detail)})`}</div>`)
      .join("");
    const { assertion, actual } = failingAssertion(record);
    return `<tr>
  <td>${esc(record.arm)}</td>
  <td>${record.trial}</td>
  <td>${esc(record.lane)} / ${esc(record.model)}</td>
  <td>${score.score}/${score.total} ${score.pass ? "PASS" : "fail"}</td>
  <td>${lines}<div class="small">redGreen: ${score.redGreen ? "yes" : "no"}; minutes ${record.minutes ?? "—"}; ${record.red?.exitCode !== 0 && record.green?.exitCode === 0 ? "red then green" : esc(assertion)} ${record.score.pass ? "" : `; ${esc(actual)}`}</div></td>
</tr>`;
  })
  .join("\n");

const refusals = (data.router ?? []).filter((entry: any) => !entry.ok);
const logRefusals: string[] = [];
const logFile = path.join(EVIDENCE, `lesson-trial-${LABEL}.log`);
if (existsSync(logFile)) {
  for (const line of readFileSync(logFile, "utf8").split("\n")) {
    if (!line.includes("REFUSED word for word") && !line.includes("STOPPED") && !line.includes("cut at the token")) continue;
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

const promptRows = (promptCheck.lines ?? [])
  .map(
    (entry: any, index: number) =>
      `<tr><td>${index + 1}</td><td class="wrap"><code>${esc(entry.line)}</code></td><td class="${entry.control ? "ok" : "bad"}">${entry.control ? "present" : "MISSING"}</td><td class="${entry.lesson ? "ok" : "bad"}">${entry.lesson ? "present" : "MISSING"}</td></tr>`,
  )
  .join("\n");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>H1.33 PART 38 — the stated red/green lines, one locked Groq lane</title>
<style>
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background:#0f1115; color:#d7dce2; margin:24px auto; max-width:1400px; padding:0 24px; font-size:13px; }
  h1 { font-size:19px; color:#fff; margin:10px 0 8px; }
  h2 { font-size:14px; color:#8fd3ff; }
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

<div class="panel" id="stated">
<h1>PART 38 — the fresh candidate (task 13) mined from her git history</h1>
<table>
<tr><th>fix commit</th><td><code>${esc(task.fix)}</code></td></tr>
<tr><th>parent commit</th><td><code>${esc(task.parent)}</code></td></tr>
<tr><th>module</th><td><code>${esc(task.path)}</code></td></tr>
<tr><th>its own test</th><td><code>${esc(task.testPath)}</code></td></tr>
<tr><th>shape</th><td>duration rounding at the sixty-second boundary (not task 10 tool-markup, task 11 request identity, task 12 lookup/maker classification)</td></tr>
</table>
<div class="api"><b>API sentence:</b><br><mark>${esc(contract.apiSentences.join(" ") || "(none)")}</mark></div>
<div class="lit"><b>STATED LINES (${stated.length}) — literal arguments -&gt; expected return value on the good copy, copied from the fix commit's own test:</b><br>${stated.map((line, index) => `<mark>${index + 1}. ${esc(line)}</mark>`).join("<br>")}</div>
<h2>The brief in full (commit message + API sentence + stated lines)</h2>
<pre>${esc(task.brief)}</pre>
<h2>Added lines of the fix commit's module diff (what the good copy does)</h2>
<pre>${esc(addedLines.join("\n") || "(no added lines)")}</pre>
</div>

<div class="panel" id="promptcheck">
<h1>PART 38 — the stated lines are in the writer's prompt (checked before the trials)</h1>
<table>
<tr><th>#</th><th>stated line</th><th>control prompt</th><th>lesson prompt</th></tr>
${promptRows}
</table>
<div class="end ${promptCheck.controlAll && promptCheck.lessonAll ? "ok" : "bad"}">prompt check: control ${promptCheck.controlAll ? "PASS" : "FAIL"}, lesson ${promptCheck.lessonAll ? "PASS" : "FAIL"} — every stated line appears exactly in both prompts. Lesson-09 injected: ${esc(String(data.lesson?.chars ?? "?"))} chars (unedited, under the 900 ceiling).</div>
</div>

<div class="panel" id="fixture">
<h1>task 13 — the fixture check before any trial</h1>
<table>
<tr><th>its own test, filtered to the tests naming the module's exports</th><td><code>${esc(task.testPath)}</code></td></tr>
<tr><th>broken copy (parent)</th><td class="${fixture.broken.ok ? "bad" : "ok"}">exit ${fixture.broken.exitCode} → ${fixture.broken.ok ? "PASS (wrong)" : "FAIL (right)"}</td></tr>
<tr><th>good copy (fix)</th><td class="${fixture.good.ok ? "ok" : "bad"}">exit ${fixture.good.exitCode} → ${fixture.good.ok ? "PASS (right)" : "FAIL (wrong)"}</td></tr>
<tr><th>verdict</th><td class="${fixture.ok ? "ok" : "bad"}">${fixture.ok ? "FIXTURE VALID — broken fails, good passes" : "FIXTURE INVALID"}</td></tr>
</table>
</div>

<div class="panel" id="lane">
<h1>PART 38 — one lane, locked: Groq, no fallback</h1>
<table>
<tr><th>locked lane</th><td><b>${esc(locked.id)}</b></td></tr>
<tr><th>model</th><td><b>${esc(answeredModel)}</b></td></tr>
<tr><th>how locked</th><td>--lane ${esc(locked.id)}; every call of all ten trials on this lane only; no other lane is in the router policy</td></tr>
<tr><th>refusals during the run</th><td>${refusals.length === 0 && logRefusals.length === 0 ? "none" : refusals.map((entry: any) => esc(entry.error ?? "")).join("<br>")}</td></tr>
<tr><th>stopped mid-run</th><td>${stopped ? `YES — ${esc(stopped.arm)} trial ${stopped.trial}: ${esc(stopped.error)}` : "no"}</td></tr>
</table>
<div class="end">One lane, locked. If Groq had refused in the middle, the run would stop whole and keep the refusal word for word; no lane switch was allowed.</div>
</div>

<div class="panel" id="control">
<h1>task 13 — control arm, 5 trials, no lesson, lane Groq locked</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>pass or fail per stated line</th><th>total</th><th>result</th><th>minutes</th><th>red / green copy</th><th>calls</th></tr>
${trialRows(data.control?.records ?? [])}
</table>
<div class="end">control end row: ${c.pass}/${c.counted} pass (${c.fraction.toFixed(2)}); total scores ${c.scores.join(", ") || "(none)"}; mean ${mean(c.scores)}/${c.total}; spread ${c.spread} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)} of ${c.total}; control fail rate ${c.counted ? (1 - c.fraction).toFixed(2) : "—"}</div>
</div>

<div class="panel" id="lesson">
<h1>task 13 — lesson arm, 5 trials, lesson-09 unedited, lane Groq locked</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>pass or fail per stated line</th><th>total</th><th>result</th><th>minutes</th><th>red / green copy</th><th>calls</th></tr>
${trialRows(data.lessonArm?.records ?? [])}
</table>
<div class="end">lesson end row: ${l.pass}/${l.counted} pass (${l.fraction.toFixed(2)}); total scores ${l.scores.join(", ") || "(none)"}; mean ${mean(l.scores)}/${l.total}; spread ${l.spread} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)} of ${l.total}</div>
</div>

<div class="panel" id="scores">
<h1>task 13 — the score table, both arms on ${esc(locked.id)} / ${esc(answeredModel)}</h1>
<table>
<tr><th></th><th>control</th><th>lesson arm</th></tr>
<tr><th>trials counted</th><td>${c.counted}</td><td>${l.counted}</td></tr>
<tr><th>pass</th><td>${c.pass}/${c.counted} = ${c.fraction.toFixed(2)}</td><td>${l.pass}/${l.counted} = ${l.fraction.toFixed(2)}</td></tr>
<tr><th>scores (lines passed / ${c.total})</th><td>${c.scores.join(", ") || "(none)"}</td><td>${l.scores.join(", ") || "(none)"}</td></tr>
<tr><th>mean score</th><td>${mean(c.scores)} / ${c.total}</td><td>${mean(l.scores)} / ${l.total}</td></tr>
<tr><th>spread</th><td>${c.spread} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)}</td><td>${l.spread} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)}</td></tr>
<tr><th>bar</th><td colspan="2">control ≤ 0.20 ${controlOk ? "✓" : "✗"} (${c.fraction.toFixed(2)}); lesson ≥ 0.80 ${lessonOk ? "✓" : "✗"} (${l.fraction.toFixed(2)}); gap ${gap.toFixed(2)} &gt; spread in each arm ${spreadOk ? "✓" : "✗"} (${maxSpreadFraction.toFixed(2)}) → <b class="${barOk ? "ok" : "bad"}">${barOk ? "CLEARED" : "NOT CLEARED"}</b></td></tr>
<tr><th>wall clock</th><td colspan="2">${wall.startedAt} → ${wall.endedAt} = ${wall.minutes} min (cap 60 min)</td></tr>
</table>
</div>

<div class="panel" id="details">
<h1>task 13 — every trial: pass or fail per stated line, total, minutes, red then green</h1>
<table>
<tr><th>arm</th><th>#</th><th>lane / model</th><th>total / result</th><th>per stated line</th></tr>
${lineRows}
</table>
</div>

<div class="panel" id="refusals">
<h1>task 13 — refusals word for word (${refusals.length + logRefusals.length})</h1>
${refusalsHtml}
<div class="end">wall clock start ${esc(wall.startedAt)}; end ${esc(wall.endedAt)}; elapsed ${esc(String(wall.minutes))} min. stopped mid-run: ${stopped ? esc(JSON.stringify(stopped)) : "no"}.</div>
</div>

<div class="panel" id="end">
<h1>task 13 — the end rows</h1>
<table>
<tr><th>verdict</th><td class="${barOk ? "ok" : "bad"}"><b>${barOk ? "PASS" : "NOT PASS"}</b></td></tr>
<tr><th>control</th><td>${c.pass}/${c.counted} pass = ${c.fraction.toFixed(2)}; scores ${c.scores.join(", ") || "(none)"}; mean ${mean(c.scores)}/${c.total}; spread ${c.spread} (${Number(c.spreadFraction ?? 0).toFixed(2)})</td></tr>
<tr><th>lesson arm</th><td>${l.pass}/${l.counted} pass = ${l.fraction.toFixed(2)}; scores ${l.scores.join(", ") || "(none)"}; mean ${mean(l.scores)}/${l.total}; spread ${l.spread} (${Number(l.spreadFraction ?? 0).toFixed(2)})</td></tr>
<tr><th>lane / model</th><td>${esc(locked.id)} / ${esc(answeredModel)} — one lane for all ten trials, locked</td></tr>
<tr><th>bar</th><td>control ≤ 0.20, lesson ≥ 0.80, gap ${gap.toFixed(2)} &gt; spread (${maxSpreadFraction.toFixed(2)}) → ${barOk ? "CLEARED" : "NOT CLEARED"}</td></tr>
<tr><th>wall clock</th><td>${wall.minutes} min of 60 min cap</td></tr>
<tr><th>stopped mid-run</th><td>${stopped ? esc(`${stopped.arm} trial ${stopped.trial}: ${stopped.error}`) : "no"}</td></tr>
</table>
</div>

<script>for (var el of document.querySelectorAll(".panel")) el.classList.add("on");</script>
</body></html>`;

const out = path.join(EVIDENCE, "lesson-trial-part38.html");
writeFileSync(out, html, "utf8");
process.stdout.write(`wrote ${path.relative(ROOT, out)} (${html.length} chars)\n`);
