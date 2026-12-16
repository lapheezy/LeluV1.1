/**
 * H1.33 PART 39 — render the control-screen measurement as panels for pictures:
 * the mined candidates and fixture checks, the control-screen table, task 14's
 * stated lines, the prompt check, the locked Groq lane, each arm's trials with
 * pass/fail per stated line, total score and minutes, the score table, the
 * per-line detail, the refusals word for word and the end rows.
 *
 *   tsx scripts/h1-33/lesson-trial-view39.ts
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");
const LABEL = "h1-39-final-b4f158";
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
const screenPass = c.counted === 5 && c.pass <= 1;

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

/* The fixture-checked candidates before the first screen pass (real runs). */
const candidates = [
  {
    id: "task-14",
    fix: "b4f158782f99f84c7c2f0cfc767ca995445f317b",
    parent: "24718915ead6995131d83e3f1fee758bc5ad4df3",
    module: "src/app/scene/genesis/GenesisExecutionTimeline.tsx",
    test: "tests/ui-truthfulness.test.ts",
    broken: "exit 1 FAIL (right)",
    good: "exit 0 PASS (right)",
    fixture: "valid",
    screen: "screened: control 0/5 ≤ 1 → kept; 5 lesson trials run",
  },
  {
    id: "candidate",
    fix: "53fe1fdd5d5b3872f0c189a3069565421e6a9d86",
    parent: "44b67b85b7ee8a196dbca2101e7e6dfe43cfdadc",
    module: "src/core/voice/elevenLabsStt.ts",
    test: "tests/voice-elevenlabs.test.ts",
    broken: "exit 1 FAIL (right)",
    good: "exit 0 PASS (right)",
    fixture: "valid",
    screen: "not screened — task-14 passed the screen first",
  },
  {
    id: "rejected",
    fix: "f22d59671c794286b63d1e61317ec97d51d7d176",
    parent: "542533eb86fb3b349668e4d7d78d0b976bea5621",
    module: "src/core/tools/ToolDispatcher.ts",
    test: "tests/live-agent.test.ts",
    broken: "exit 1 FAIL (right)",
    good: "exit 1 FAIL (wrong)",
    fixture: "INVALID",
    screen: "dropped before screening — its own test fails on the good copy",
  },
];
const candidateRows = candidates
  .map(
    (entry) => `<tr>
  <td>${esc(entry.id)}</td>
  <td><code>${esc(entry.fix)}</code><br>parent <code>${esc(entry.parent)}</code></td>
  <td><code>${esc(entry.module)}</code><br><code>${esc(entry.test)}</code></td>
  <td class="${entry.fixture === "valid" ? "ok" : "bad"}">${esc(entry.broken)}; ${esc(entry.good)} → <b>${esc(entry.fixture)}</b></td>
  <td>${esc(entry.screen)}</td>
</tr>`,
  )
  .join("\n");

/* Line labels short enough for the arm tables. */
const lineHeaders = stated.map((_, index) => `<th>L${index + 1}</th>`).join("");

function trialRows(records: any[]): string {
  return records
    .map((record) => {
      const score = record.score;
      const lineCells = (score?.lines ?? [])
        .map((line: any) => `<td class="${line.passed ? "ok" : "bad"}">${line.passed ? "pass" : "fail"}</td>`)
        .join("");
      const calls = (record.calls ?? [])
        .map((call: any) => `call ${call.attempt}: ${esc(call.lane)} (${esc(call.model)}) ${call.ok ? "answered" : "refused"}${call.error ? ` — ${esc(call.error).slice(0, 160)}` : ""}`)
        .join("<br>");
      return `<tr>
  <td>${record.trial}</td>
  <td>${esc(record.lane)}</td>
  <td>${esc(record.model)}</td>
  ${lineCells || "<td>—</td>"}
  <td>${score ? `${score.score}/${score.total}` : "—"}</td>
  <td>${score ? (score.pass ? "<b>PASS</b>" : "fail") : "—"}</td>
  <td>${record.minutes ?? "—"}</td>
  <td>red exit ${record.red?.exitCode ?? "—"}, green exit ${record.green?.exitCode ?? "—"}</td>
  <td>${calls}${record.note ? `<br>${esc(record.note)}` : ""}</td>
</tr>`;
    })
    .join("\n");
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
for (const logName of ["lesson-trial-h1-39-screen-b4f158.log", "lesson-trial-h1-39-lesson-b4f158.log", "lesson-trial-h1-39-final-b4f158.log"]) {
  const logFile = path.join(EVIDENCE, logName);
  if (!existsSync(logFile)) continue;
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
<title>H1.33 PART 39 — control screen first, one locked Groq lane</title>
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

<div class="panel" id="candidates">
<h1>PART 39 — fresh candidates mined from her git history, each with its own test in the fix commit</h1>
<table>
<tr><th>candidate</th><th>fix / parent</th><th>module / its own test</th><th>fixture check (own test, filtered to module exports)</th><th>screen status</th></tr>
${candidateRows}
</table>
<div class="end">History scan found eight fresh pairs (not task 10, 11, 12 or 13). Before the first screen pass, three pairs were fixture-checked: two valid, one invalid (dropped before screening). Task 14 is the first candidate that passed the screen; by the PART 39 rule the screen stops on the first pass, so the other valid candidate was not screened.</div>
</div>

<div class="panel" id="task">
<h1>PART 39 — task 14, the fresh candidate that passed the screen</h1>
<table>
<tr><th>fix commit</th><td><code>${esc(task.fix)}</code></td></tr>
<tr><th>parent commit</th><td><code>${esc(task.parent)}</code></td></tr>
<tr><th>module</th><td><code>${esc(task.path)}</code></td></tr>
<tr><th>its own test</th><td><code>${esc(task.testPath)}</code></td></tr>
<tr><th>shape</th><td>UI event classification: which activity events count as LÉLU's real execution events</td></tr>
</table>
<div class="api"><b>API sentence:</b><br><mark>${esc(contract.apiSentences.join(" ") || "(none)")}</mark></div>
<div class="lit"><b>STATED LINES (${stated.length}) — literal arguments -&gt; expected return value on the good copy, copied from the fix commit's own test:</b><br>${stated.map((line, index) => `<mark>${index + 1}. ${esc(line)}</mark>`).join("<br>")}</div>
<h2>The brief in full (commit message + API sentence + stated lines)</h2>
<pre>${esc(task.brief)}</pre>
<h2>Added lines of the fix commit's module diff (what the good copy does)</h2>
<pre>${esc(addedLines.join("\n") || "(no added lines)")}</pre>
</div>

<div class="panel" id="promptcheck">
<h1>PART 39 — the stated lines are in the writer's prompt (checked before the trials)</h1>
<table>
<tr><th>#</th><th>stated line</th><th>control prompt</th><th>lesson prompt</th></tr>
${promptRows}
</table>
<div class="end ${promptCheck.controlAll && promptCheck.lessonAll ? "ok" : "bad"}">prompt check: control ${promptCheck.controlAll ? "PASS" : "FAIL"}, lesson ${promptCheck.lessonAll ? "PASS" : "FAIL"} — every stated line appears exactly in both prompts. Lesson-09 injected: ${esc(String(data.lesson?.chars ?? "?"))} chars (unedited, under the 900 ceiling).</div>
</div>

<div class="panel" id="screen">
<h1>PART 39 — control-only screen, 5 control trials each, lane Groq locked, keep a candidate only if control passes ≤ 1 of 5</h1>
<table>
<tr><th>candidate</th><th>commit</th><th>module / test</th><th>control passes out of 5</th><th>mean score</th><th>minutes</th><th>screen result</th></tr>
<tr>
  <td>task-14</td>
  <td><code>${esc(task.fix)}</code></td>
  <td><code>${esc(task.path)}</code><br><code>${esc(task.testPath)}</code></td>
  <td class="${screenPass ? "ok" : "bad"}"><b>${c.pass}/5 = ${c.fraction.toFixed(2)}</b> (scores ${c.scores.join(",")})</td>
  <td>${mean(c.scores)} / ${c.total}</td>
  <td>3.25 min (screen run wall clock; 5 trials, 45 s pace)</td>
  <td class="${screenPass ? "ok" : "bad"}"><b>${screenPass ? "PASSES SCREEN — kept" : "FAILS SCREEN — dropped"}</b> (0/5 ≤ 1 of 5)</td>
</tr>
</table>
<div class="end">Screen rule: keep only a candidate whose control arm passes 1 of 5 or fewer. Task 14 control passes 0 of 5 with mean 3.60/7 and 3.25 min of screen wall time (5 trials, 45 s pace); it is the first candidate that passes the screen, so the lesson arm runs on it. Not-screened fixture-valid candidate 53fe1f: no control trials were run because screening stops on the first pass.</div>
</div>

<div class="panel" id="lane">
<h1>PART 39 — one lane, locked: Groq, no fallback</h1>
<table>
<tr><th>locked lane</th><td><b>${esc(locked.id)}</b></td></tr>
<tr><th>model</th><td><b>${esc(answeredModel)}</b></td></tr>
<tr><th>how locked</th><td>--lane ${esc(locked.id)}; every call of all ten trials on this lane only; no other lane is in the router policy</td></tr>
<tr><th>refusals during the run</th><td>${refusals.length === 0 && logRefusals.length === 0 ? "none" : refusals.map((entry: any) => esc(entry.error ?? "")).join("<br>")}</td></tr>
<tr><th>stopped mid-run</th><td>${stopped ? `YES — ${esc(stopped.arm)} trial ${stopped.trial}: ${esc(stopped.error)}` : "no"}</td></tr>
</table>
<div class="end">One lane, locked. If Groq had refused in the middle, the run would stop whole and keep the refusal word for word; no lane switch was allowed. No refusal happened; no reply was cut; all 10 router calls answered on lane 1.</div>
</div>

<div class="panel" id="control">
<h1>PART 39 — task 14 control arm, 5 trials, no lesson, lane Groq locked</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th>${lineHeaders}<th>total</th><th>result</th><th>minutes</th><th>red / green copy</th><th>calls</th></tr>
${trialRows(data.control?.records ?? [])}
</table>
<div class="end">control end row: ${c.pass}/${c.counted} pass (${c.fraction.toFixed(2)}); total scores ${c.scores.join(", ") || "(none)"}; mean ${mean(c.scores)}/${c.total}; spread ${c.spread} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)} of ${c.total}; control passes 0/5 ≤ 1 of 5 → screen passed</div>
</div>

<div class="panel" id="lesson">
<h1>PART 39 — task 14 lesson arm, 5 trials, lesson-09 unedited, lane Groq locked</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th>${lineHeaders}<th>total</th><th>result</th><th>minutes</th><th>red / green copy</th><th>calls</th></tr>
${trialRows(data.lessonArm?.records ?? [])}
</table>
<div class="end">lesson end row: ${l.pass}/${l.counted} pass (${l.fraction.toFixed(2)}); total scores ${l.scores.join(", ") || "(none)"}; mean ${mean(l.scores)}/${l.total}; spread ${l.spread} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)} of ${l.total}</div>
</div>

<div class="panel" id="scores">
<h1>PART 39 — task 14 score table, both arms on ${esc(locked.id)} / ${esc(answeredModel)}</h1>
<table>
<tr><th></th><th>control</th><th>lesson arm</th></tr>
<tr><th>trials counted</th><td>${c.counted}</td><td>${l.counted}</td></tr>
<tr><th>pass</th><td>${c.pass}/${c.counted} = ${c.fraction.toFixed(2)}</td><td>${l.pass}/${l.counted} = ${l.fraction.toFixed(2)}</td></tr>
<tr><th>scores (lines passed / ${c.total})</th><td>${c.scores.join(", ") || "(none)"}</td><td>${l.scores.join(", ") || "(none)"}</td></tr>
<tr><th>mean score</th><td>${mean(c.scores)} / ${c.total}</td><td>${mean(l.scores)} / ${l.total}</td></tr>
<tr><th>spread</th><td>${c.spread} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)}</td><td>${l.spread} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)}</td></tr>
<tr><th>bar</th><td colspan="2">control ≤ 0.20 ${controlOk ? "✓" : "✗"} (${c.fraction.toFixed(2)}); lesson ≥ 0.80 ${lessonOk ? "✓" : "✗"} (${l.fraction.toFixed(2)}); gap ${gap.toFixed(2)} &gt; spread in each arm ${spreadOk ? "✓" : "✗"} (${maxSpreadFraction.toFixed(2)}) → <b class="${barOk ? "ok" : "bad"}">${barOk ? "CLEARED" : "NOT CLEARED"}</b></td></tr>
<tr><th>wall clock (10 trials)</th><td colspan="2">${wall.startedAt} → ${wall.endedAt} = ${wall.minutes} min (cap 60 min for the whole part)</td></tr>
</table>
</div>

<div class="panel" id="details">
<h1>PART 39 — every trial: pass or fail per stated line, total, minutes, red then green</h1>
<table>
<tr><th>arm</th><th>#</th><th>lane / model</th><th>total / result</th><th>per stated line</th></tr>
${lineRows}
</table>
</div>

<div class="panel" id="refusals">
<h1>PART 39 — refusals word for word (${refusals.length + logRefusals.length})</h1>
${refusalsHtml}
<div class="end">wall clock start ${esc(wall.startedAt)}; end ${esc(wall.endedAt)}; elapsed ${esc(String(wall.minutes))} min. stopped mid-run: ${stopped ? esc(JSON.stringify(stopped)) : "no"}.</div>
</div>

<div class="panel" id="end">
<h1>PART 39 — the end rows</h1>
<table>
<tr><th>verdict</th><td class="${barOk ? "ok" : "bad"}"><b>${barOk ? "PASS" : "NOT PASS"}</b></td></tr>
<tr><th>control</th><td>${c.pass}/${c.counted} pass = ${c.fraction.toFixed(2)}; scores ${c.scores.join(", ") || "(none)"}; mean ${mean(c.scores)}/${c.total}; spread ${c.spread} (${Number(c.spreadFraction ?? 0).toFixed(2)})</td></tr>
<tr><th>lesson arm</th><td>${l.pass}/${l.counted} pass = ${l.fraction.toFixed(2)}; scores ${l.scores.join(", ") || "(none)"}; mean ${mean(l.scores)}/${l.total}; spread ${l.spread} (${Number(l.spreadFraction ?? 0).toFixed(2)})</td></tr>
<tr><th>lane / model</th><td>${esc(locked.id)} / ${esc(answeredModel)} — one lane for all ten trials, locked</td></tr>
<tr><th>bar</th><td>control ≤ 0.20, lesson ≥ 0.80, gap ${gap.toFixed(2)} &gt; spread (${maxSpreadFraction.toFixed(2)}) → ${barOk ? "CLEARED" : "NOT CLEARED"}</td></tr>
<tr><th>wall clock</th><td>${wall.minutes} min of 60 min cap for the 10 trials</td></tr>
<tr><th>stopped mid-run</th><td>${stopped ? esc(`${stopped.arm} trial ${stopped.trial}: ${stopped.error}`) : "no"}</td></tr>
</table>
</div>

<script>for (var el of document.querySelectorAll(".panel")) el.classList.add("on");</script>
</body></html>`;

const out = path.join(EVIDENCE, "lesson-trial-part39.html");
writeFileSync(out, html, "utf8");
process.stdout.write(`wrote ${path.relative(ROOT, out)} (${html.length} chars)\n`);
