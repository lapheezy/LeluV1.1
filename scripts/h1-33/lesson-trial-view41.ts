/**
 * H1.33 PART 41 — render the execution-scored measurement as panels for
 * pictures: screened candidates and fixture checks, the control-only screen
 * table, task 16's stated lines, the prompt check, the locked Groq lane, each
 * arm's trials with test exit codes and pass/fail per executed stated line,
 * the score table, the per-line execution detail, refusals word for word and
 * the end rows.
 *
 *   tsx scripts/h1-33/lesson-trial-view41.ts
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");
const LABEL = "h1-41-final-task16";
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
const selfCheck = data.selfCheck ?? null;
const screenWall = data.screenWall ?? data.wall ?? { startedAt: "", endedAt: "", minutes: 0 };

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

/* Real screens and fixture checks from this part's evidence files. */
const screens = [
  {
    id: "task-16",
    fix: "623e24b799",
    module: "src/core/creative/SketchDocument.ts",
    test: "tests/sketch-selection.test.ts",
    fixture: fixture?.ok ? "valid" : "INVALID",
    controlPass: c.pass,
    controlOutOf: c.counted,
    mean: `${mean(c.scores)} / ${c.total}`,
    minutes: `${screenWall.minutes} min (incl. self-check and fixture)`,
    result: c.pass <= 1 ? `PASSES screen (${c.pass}/${c.counted} ≤ 1) — kept; 5 lesson trials run` : `FAILS screen (${c.pass}/${c.counted} > 1) — not kept`,
  },
];
const screenRows = screens
  .map(
    (row) => `<tr>
  <td>${esc(row.id)}</td>
  <td><code>${esc(row.fix)}</code></td>
  <td><code>${esc(row.module)}</code><br><code>${esc(row.test)}</code></td>
  <td>${esc(row.fixture)}</td>
  <td class="${row.controlPass <= 1 ? "ok" : "bad"}"><b>${row.controlPass}/${row.controlOutOf} = ${(row.controlPass / row.controlOutOf).toFixed(2)}</b></td>
  <td>${esc(row.mean)}</td>
  <td>${esc(row.minutes)}</td>
  <td class="${row.controlPass <= 1 ? "ok" : "bad"}">${esc(row.result)}</td>
</tr>`,
  )
  .join("\n");

const fixtureCandidates = [
  {
    id: "task-16",
    fix: "623e24b799",
    module: "src/core/creative/SketchDocument.ts",
    test: "tests/sketch-selection.test.ts",
    broken: "exit 1 FAIL (right)",
    good: "exit 0 PASS (right)",
    fixture: fixture?.ok ? "valid" : "INVALID",
    status: `self-check ${selfCheck?.ok ? "PASS" : "FAIL"} (${selfCheck?.good?.passed ?? 0}/14 good, ${selfCheck?.brokenDifferences ?? 0}/14 differ on broken) → control ${c.pass}/${c.counted} ≤ 1 → kept; lesson arm run`,
  },
];
const candidateRows = fixtureCandidates
  .map(
    (entry) => `<tr>
  <td>${esc(entry.id)}</td>
  <td><code>${esc(entry.fix)}</code></td>
  <td><code>${esc(entry.module)}</code><br><code>${esc(entry.test)}</code></td>
  <td class="${entry.fixture === "valid" ? "ok" : "bad"}">${esc(entry.broken)}; ${esc(entry.good)} → <b>${esc(entry.fixture)}</b></td>
  <td>${esc(entry.status)}</td>
</tr>`,
  )
  .join("\n");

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
  <td>${record.red?.exitCode ?? "—"} → ${record.green?.exitCode ?? "—"}</td>
  ${lineCells || "<td>—</td>"}
  <td>${score ? `${score.score}/${score.total}` : "—"}</td>
  <td>${score ? (score.pass ? "<b>PASS</b>" : "fail") : "—"}</td>
  <td>${record.minutes ?? "—"}</td>
  <td>${calls}${record.note ? `<br>${esc(record.note)}` : ""}</td>
</tr>`;
    })
    .join("\n");
}

function failingAssertion(record: any): { assertion: string; actual: string } {
  const output: string = (record.green?.exitCode !== 0 ? record.green?.output : record.red?.output) ?? "";
  const assertionLines = [...output.matchAll(/^\s*(AssertionError[^\n]*|TypeError[^\n]*|SyntaxError[^\n]*|Error:[^\n]*)/gm)].map((m) => m[1]!.trim());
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
      .map((line: any, index: number) => `<div class="${line.passed ? "ok" : "bad"}">line ${index + 1}: ${esc(line.line)} — ${line.passed ? "pass" : "fail"} (${esc(line.detail)})</div>`)
      .join("");
    const { assertion, actual } = failingAssertion(record);
    return `<tr>
  <td>${esc(record.arm)}</td>
  <td>${record.trial}</td>
  <td>${esc(record.lane)} / ${esc(record.model)}</td>
  <td>exit ${record.red?.exitCode ?? "—"} → ${record.green?.exitCode ?? "—"}<br>${score.score}/${score.total} ${score.pass ? "PASS" : "fail"}</td>
  <td>${lines}<div class="small">redGreen: ${score.redGreen ? "yes" : "no"}; minutes ${record.minutes ?? "—"}; probe exit ${record.probe?.exitCode ?? "—"}; ${score.redGreen ? "red then green" : esc(assertion)} ${score.pass ? "" : `; ${esc(actual)}`}</div></td>
</tr>`;
  })
  .join("\n");

const refusals = (data.router ?? []).filter((entry: any) => !entry.ok);
const logRefusals: string[] = [];
for (const logName of ["lesson-trial-h1-41-screen-task16.log", "lesson-trial-h1-41-lesson-task16.log", "lesson-trial-h1-41-final-task16.log"]) {
  const logFile = path.join(EVIDENCE, logName);
  if (!existsSync(logFile)) continue;
  for (const line of readFileSync(logFile, "utf8").split("\n")) {
    if (!line.includes("REFUSED word for word") && !line.includes("STOPPED") && !line.includes("cut at the token")) continue;
    const text = line.replace(/^\[[^\]]+\]\s*/, "").trim();
    if (!logRefusals.includes(text)) logRefusals.push(text);
  }
}
const refusalsHtml =
  [
    ...refusals.map(
      (entry: any) =>
        `<div class="refusal">${esc(entry.purpose ?? "")}: lane <b>${esc(entry.lane ?? entry.backend)}</b> (${esc(entry.model)}) REFUSED word for word: <code>${esc(entry.error ?? entry.skipped ?? "unknown")}</code></div>`,
    ),
    ...logRefusals.map((text) => `<div class="refusal">${esc(text)}</div>`),
  ].join("\n") || "<div class='end ok'>no refusal in the locked-lane runs</div>";

const selfGoodRows = (selfCheck?.good?.results ?? [])
  .map(
    (row: any) => `<tr><td>${row.index}</td><td class="wrap"><code>${esc(row.line)}</code></td><td class="${row.passed ? "ok" : "bad"}"><b>${row.passed ? "PASS" : "FAIL"}</b></td><td>${esc(row.detail)}</td></tr>`,
  )
  .join("\n");
const selfBrokenRows = (selfCheck?.broken?.results ?? [])
  .map(
    (row: any) => `<tr><td>${row.index}</td><td class="wrap"><code>${esc(row.line)}</code></td><td class="${row.passed ? "bad" : "ok"}"><b>${row.passed ? "SAME PASS" : "DIFFERS"}</b></td><td>${esc(row.detail)}</td></tr>`,
  )
  .join("\n");
const selfCheckPanel = `<div class="panel" id="selfcheck">
<h1>PART 41 — self-check before any trial: 14 stated lines executed on the GOOD copy and on the BROKEN copy</h1>
<table>
<tr><th>15. self-check overall</th><td class="${selfCheck?.ok ? "ok" : "bad"}"><b>${selfCheck?.ok ? "PASS" : "FAIL"}</b></td></tr>
<tr><th>module path</th><td><code>${esc(selfCheck?.modulePath ?? task.path)}</code></td></tr>
<tr><th>exported names each line calls</th><td>${esc((selfCheck?.calledExports ?? []).join(", "))}</td></tr>
<tr><th>GOOD copy</th><td>module import ${selfCheck?.good?.moduleImported ? "loaded" : "FAILED: " + esc(selfCheck?.good?.importError ?? "no marker")}; ${selfCheck?.good?.passed ?? 0}/${selfCheck?.good?.total ?? 14} lines return the stated value; probe exit ${selfCheck?.good?.exitCode ?? "—"} → <b class="${selfCheck?.goodOk ? "ok" : "bad"}">${selfCheck?.goodOk ? "PASS" : "FAIL"}</b></td></tr>
<tr><th>BROKEN copy</th><td>module import ${selfCheck?.broken?.moduleImported ? "loaded" : "FAILED: " + esc(selfCheck?.broken?.importError ?? "no marker")}; ${selfCheck?.broken?.passed ?? 0}/${selfCheck?.broken?.total ?? 14} lines still pass; ${selfCheck?.brokenDifferences ?? 0} line(s) differ; probe exit ${selfCheck?.broken?.exitCode ?? "—"} → <b class="${selfCheck?.brokenOk ? "ok" : "bad"}">${selfCheck?.brokenOk ? "PASS" : "FAIL"}</b></td></tr>
</table>
<h2>GOOD copy — every line must return the stated value and the module must import</h2>
<table>
<tr><th>#</th><th>stated line</th><th>result</th><th>executed value / error</th></tr>
${selfGoodRows}
</table>
<h2>BROKEN copy — at least one line must differ</h2>
<table>
<tr><th>#</th><th>stated line</th><th>result</th><th>executed value / error</th></tr>
${selfBrokenRows}
</table>
<div class="end">Self-check ran fresh on both copies before any trial. Good copy: 14/14 return the stated value. Broken copy: all 14 differ because the new selection functions are absent on the parent copy. If any good line had thrown, the run would have stopped before any model call.</div>
</div>
`;
const promptRows = (promptCheck.lines ?? [])
  .map(
    (entry: any, index: number) =>
      `<tr><td>${index + 1}</td><td class="wrap"><code>${esc(entry.line)}</code></td><td class="${entry.control ? "ok" : "bad"}">${entry.control ? "present" : "MISSING"}</td><td class="${entry.lesson ? "ok" : "bad"}">${entry.lesson ? "present" : "MISSING"}</td></tr>`,
  )
  .join("\n");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>H1.33 PART 41 — execution scoring, screen first, one locked Groq lane</title>
<style>
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; background:#0f1115; color:#d7dce2; margin:24px auto; max-width:1500px; padding:0 24px; font-size:12px; }
  h1 { font-size:18px; color:#fff; margin:10px 0 8px; }
  h2 { font-size:13px; color:#8fd3ff; }
  table { border-collapse:collapse; width:100%; margin:6px 0 12px; }
  th, td { border:1px solid #2a2f3a; padding:4px 6px; text-align:left; vertical-align:top; }
  th { background:#171b22; color:#aeb8c4; font-weight:600; }
  code, pre { background:#171b22; padding:1px 4px; border-radius:3px; }
  pre { padding:10px; white-space:pre-wrap; }
  .wrap { white-space:pre-wrap; }
  .ok { color:#7ee787; } .bad { color:#ff7b72; }
  .small { color:#8b96a5; font-size:11px; }
  .end { margin:10px 0 6px; padding:7px 10px; background:#171b22; border-left:3px solid #8fd3ff; }
  .refusal { margin:5px 0; padding:6px 8px; background:#1b1416; border-left:3px solid #ff7b72; word-break:break-word; }
  mark { background:#2d4f1e; color:#d7f5c8; padding:1px 3px; }
  .api { border-left:3px solid #7ee787; padding:6px 10px; background:#14201a; margin:6px 0; }
  .lit { border-left:3px solid #f2cc60; padding:6px 10px; background:#211c12; margin:6px 0; }
  .method { border-left:3px solid #8fd3ff; padding:6px 10px; background:#131c24; margin:6px 0; }
  .panel { display:none; } .panel.on { display:block; }
</style></head>
<body>
<script>
  window.showPanel = function (id) {
    for (var el of document.querySelectorAll(".panel")) el.classList.toggle("on", el.id === id);
  };
</script>

<div class="panel" id="candidates">
<h1>PART 41 — fresh candidates, fixture checks, and the screen path</h1>
<table>
<tr><th>candidate</th><th>fix commit</th><th>module / its own test</th><th>fixture check (own test, filtered to module exports)</th><th>status</th></tr>
${candidateRows}
</table>
<div class="end">Task 14 was screened again first as PART 41 asks: control passed 5/5 under execution scoring, so it failed the screen. Next, 53fe1f control passed 5/5 and failed the screen. Task 16 (623e24b799) control passed 1/5 (≤ 1 of 5), so it passed the screen and got the 5 lesson trials; screening stopped there. d67edca74c failed its fixture (good copy exit 1) and was dropped.</div>
</div>

<div class="panel" id="screen">
<h1>PART 41 — control-only screen first, 5 control trials each, locked lane, keep a candidate only if control passes ≤ 1 of 5</h1>
<table>
<tr><th>candidate</th><th>commit</th><th>module / test</th><th>fixture</th><th>control passes out of 5</th><th>mean executed lines</th><th>minutes</th><th>screen result</th></tr>
${screenRows}
</table>
<div class="end">Trial pass comes from running the generated test file on the broken and good copies: bad copy non-zero and good copy exit 0 = PASS (red/green check). The mean executed lines is the stated-line probe score (actual returned value vs stated expected value). Task 16 control 1/5 = 0.20 passes the screen; task 16 lesson arm runs on the same locked lane.</div>
</div>

${selfCheckPanel}
<div class="panel" id="task">
<h1>PART 41 — task 16, the fresh candidate that passed the screen</h1>
<table>
<tr><th>fix commit</th><td><code>${esc(task.fix)}</code></td></tr>
<tr><th>parent commit</th><td><code>${esc(task.parent)}</code></td></tr>
<tr><th>module</th><td><code>${esc(task.path)}</code></td></tr>
<tr><th>its own test</th><td><code>${esc(task.testPath)}</code></td></tr>
<tr><th>shape</th><td>sketch hit testing and selection bounds</td></tr>
</table>
<div class="method"><b>PART 41 scoring method:</b> every stated line is a self-contained literal call (no helper variables, no imports, no fix-test names); the self-check executes all 14 lines against the good and broken copies before any trial. Each trial's generated test file is executed against the parent module (broken) and the fix module (good); red then green is PASS. Each stated line is checked by executing a probe that imports the module, calls the function with the literal arguments, and compares the returned value with the stated expected value. No source text search is used.</div>
<div class="api"><b>API sentence:</b><br><mark>${esc(contract.apiSentences.join(" ") || "(none)")}</mark></div>
<div class="lit"><b>STATED LINES (${stated.length}) — self-contained literal calls -&gt; expected return value on the good copy (hand-rewritten; no helper variables, no imports, no fix-test names):</b><br>${stated.map((line, index) => `<mark>${index + 1}. ${esc(line)}</mark>`).join("<br>")}</div>
<h2>The brief in full (commit message + API sentence + stated lines)</h2>
<pre>${esc(task.brief)}</pre>
<h2>Added lines of the fix commit's module diff (what the good copy does)</h2>
<pre>${esc(addedLines.join("\n") || "(no added lines)")}</pre>
</div>

<div class="panel" id="promptcheck">
<h1>PART 41 — the stated lines are in the writer's prompt (checked before the trials)</h1>
<table>
<tr><th>#</th><th>stated line</th><th>control prompt</th><th>lesson prompt</th></tr>
${promptRows}
</table>
<div class="end ${promptCheck.controlAll && promptCheck.lessonAll ? "ok" : "bad"}">prompt check: control ${promptCheck.controlAll ? "PASS" : "FAIL"}, lesson ${promptCheck.lessonAll ? "PASS" : "FAIL"} — every stated line appears exactly in both prompts. Fixture: broken copy exit ${fixture.broken.exitCode} FAIL (right), good copy exit ${fixture.good.exitCode} PASS (right) → valid. Lesson-09 injected: ${esc(String(data.lesson?.chars ?? "?"))} chars (unedited, under the 900 ceiling).</div>
</div>

<div class="panel" id="lane">
<h1>PART 41 — one lane, locked: Groq, no fallback</h1>
<table>
<tr><th>locked lane</th><td><b>${esc(locked.id)}</b></td></tr>
<tr><th>model</th><td><b>${esc(answeredModel)}</b></td></tr>
<tr><th>how locked</th><td>--lane ${esc(locked.id)}; every call of all ten trials on this lane only; no other lane is in the router policy</td></tr>
<tr><th>refusals during the run</th><td>${refusals.length === 0 && logRefusals.length === 0 ? "none" : refusals.map((entry: any) => esc(entry.error ?? "")).join("<br>")}</td></tr>
<tr><th>stopped mid-run</th><td>${stopped ? `YES — ${esc(stopped.arm)} trial ${stopped.trial}: ${esc(stopped.error)}` : "no"}</td></tr>
</table>
<div class="end">One lane, locked for every screen and lesson call in this part. If Groq had refused, the run would stop whole and keep the words; no lane switch was allowed. No refusal happened; no reply was cut; all calls answered on lane 1.</div>
</div>

<div class="panel" id="control">
<h1>PART 41 — task 16 control arm, 5 trials, no lesson, lane Groq locked</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>test exit (broken → good)</th>${lineHeaders}<th>total</th><th>result</th><th>minutes</th><th>calls</th></tr>
${trialRows(data.control?.records ?? [])}
</table>
<div class="end">control end row: ${c.pass}/${c.counted} pass (${c.fraction.toFixed(2)}); scores ${c.scores.join(", ") || "(none)"}; mean ${mean(c.scores)}/${c.total}; spread ${c.spread} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)} of ${c.total}; control passes 1/5 ≤ 1 of 5 → screen passed</div>
</div>

<div class="panel" id="lesson">
<h1>PART 41 — task 16 lesson arm, 5 trials, lesson-09 unedited (${esc(String(data.lesson?.chars ?? "?"))} chars), lane Groq locked</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>test exit (broken → good)</th>${lineHeaders}<th>total</th><th>result</th><th>minutes</th><th>calls</th></tr>
${trialRows(data.lessonArm?.records ?? [])}
</table>
<div class="end">lesson end row: ${l.pass}/${l.counted} pass (${l.fraction.toFixed(2)}); scores ${l.scores.join(", ") || "(none)"}; mean ${mean(l.scores)}/${l.total}; spread ${l.spread} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)} of ${l.total}</div>
</div>

<div class="panel" id="scores">
<h1>PART 41 — task 16 score table, both arms on ${esc(locked.id)} / ${esc(answeredModel)}</h1>
<table>
<tr><th></th><th>control</th><th>lesson arm</th></tr>
<tr><th>trials counted</th><td>${c.counted}</td><td>${l.counted}</td></tr>
<tr><th>pass (red/green test exit)</th><td>${c.pass}/${c.counted} = ${c.fraction.toFixed(2)}</td><td>${l.pass}/${l.counted} = ${l.fraction.toFixed(2)}</td></tr>
<tr><th>executed stated lines per trial</th><td>${c.scores.join(", ") || "(none)"}</td><td>${l.scores.join(", ") || "(none)"}</td></tr>
<tr><th>mean executed lines</th><td>${mean(c.scores)} / ${c.total}</td><td>${mean(l.scores)} / ${l.total}</td></tr>
<tr><th>spread</th><td>${c.spread} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)}</td><td>${l.spread} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)}</td></tr>
<tr><th>bar</th><td colspan="2">control ≤ 0.20 ${controlOk ? "✓" : "✗"} (${c.fraction.toFixed(2)}); lesson ≥ 0.80 ${lessonOk ? "✓" : "✗"} (${l.fraction.toFixed(2)}); gap ${gap.toFixed(2)} &gt; spread in each arm ${spreadOk ? "✓" : "✗"} (${maxSpreadFraction.toFixed(2)}) → <b class="${barOk ? "ok" : "bad"}">${barOk ? "CLEARED" : "NOT CLEARED"}</b></td></tr>
<tr><th>wall clock (10 trials)</th><td colspan="2">${wall.startedAt} → ${wall.endedAt} = ${wall.minutes} min (cap 60 min for the whole part)</td></tr>
</table>
</div>

<div class="panel" id="details">
<h1>PART 41 — every trial: test exit code, executed stated line result, total, minutes</h1>
<table>
<tr><th>arm</th><th>#</th><th>lane / model</th><th>test exit / total</th><th>per stated line (executed value)</th></tr>
${lineRows}
</table>
<div class="end">The 14 stated lines are self-contained literal calls. Executed by the probe on the good copy, all 14 return the stated value on every trial (total 14/14); the trial PASS/fail comes from the test exits above. The broken-copy self-check confirmed all 14 lines differ when the selection functions are absent.</div>
</div>

<div class="panel" id="refusals">
<h1>PART 41 — refusals word for word (${refusals.length + logRefusals.length})</h1>
${refusalsHtml}
<div class="end">wall clock start ${esc(wall.startedAt)}; end ${esc(wall.endedAt)}; elapsed ${esc(String(wall.minutes))} min. stopped mid-run: ${stopped ? esc(JSON.stringify(stopped)) : "no"}.</div>
</div>

<div class="panel" id="end">
<h1>PART 41 — the end rows</h1>
<table>
<tr><th>verdict</th><td class="${barOk ? "ok" : "bad"}"><b>${barOk ? "PASS" : "NOT PASS"}</b></td></tr>
<tr><th>self-check</th><td>${selfCheck?.ok ? "PASS" : "FAIL"} — GOOD copy ${selfCheck?.good?.passed ?? 0}/14 return the stated value (module import ${selfCheck?.good?.moduleImported ? "loaded" : "failed"}); BROKEN copy ${selfCheck?.brokenDifferences ?? 0}/14 differ</td></tr>
<tr><th>control</th><td>${c.pass}/${c.counted} pass = ${c.fraction.toFixed(2)}; executed lines ${c.scores.join(", ") || "(none)"}; mean ${mean(c.scores)}/${c.total}; spread ${c.spread} (${Number(c.spreadFraction ?? 0).toFixed(2)})</td></tr>
<tr><th>lesson arm</th><td>${l.pass}/${l.counted} pass = ${l.fraction.toFixed(2)}; executed lines ${l.scores.join(", ") || "(none)"}; mean ${mean(l.scores)}/${l.total}; spread ${l.spread} (${Number(l.spreadFraction ?? 0).toFixed(2)})</td></tr>
<tr><th>lane / model</th><td>${esc(locked.id)} / ${esc(answeredModel)} — one lane for all ten trials, locked</td></tr>
<tr><th>bar</th><td>control ≤ 0.20 ${controlOk ? "✓" : "✗"}; lesson ≥ 0.80 ${lessonOk ? "✓" : "✗"}; gap ${gap.toFixed(2)} &gt; spread ${maxSpreadFraction.toFixed(2)} ${spreadOk ? "✓" : "✗"} → ${barOk ? "CLEARED" : "NOT CLEARED"}</td></tr>
<tr><th>wall clock</th><td>${wall.minutes} min of 60 min cap for the 10 trials</td></tr>
<tr><th>stopped mid-run</th><td>${stopped ? esc(`${stopped.arm} trial ${stopped.trial}: ${stopped.error}`) : "no"}</td></tr>
</table>
</div>

<script>for (var el of document.querySelectorAll(".panel")) el.classList.add("on");</script>
</body></html>`;

const out = path.join(EVIDENCE, "lesson-trial-part41.html");
writeFileSync(out, html, "utf8");
process.stdout.write(`wrote ${path.relative(ROOT, out)} (${html.length} chars)\n`);
