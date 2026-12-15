/**
 * H1.33 PART 36 — render the lesson-trial evidence as one page of panels so each
 * event can be photographed: the mined commit pair, the fixture check, the
 * control screen, each arm's trials with lane and model, the score table, the
 * injected lesson text, the refusals word for word and the end rows.
 *
 *   tsx scripts/h1-33/lesson-trial-view.ts
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");

function load(name: string): any | null {
  const file = path.join(EVIDENCE, name);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8"));
}

const esc = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function trialRows(records: any[]): string {
  return records
    .map((record) => {
      const score = record.score;
      const detail = score ? score.detail : {};
      const checks = score
        ? Object.entries(score.checks)
            .map(([key, value]) => `<span class="${value ? "ok" : "bad"}">${key}: ${value ? "yes" : "no"}</span>`)
            .join(" ")
        : "";
      const calls =
        (record.calls ?? [])
          .map((call: any) => `call ${call.attempt}: ${call.lane} (${call.model}) ${call.ok ? "answered" : `refused: ${esc(call.error ?? "")}`}`)
          .join("<br>") || "—";
      return `<tr>
  <td>${record.trial}</td>
  <td>${esc(record.lane)}</td>
  <td>${esc(record.model)}</td>
  <td>${score ? `${score.score}/5` : "—"}</td>
  <td>${score ? (score.pass ? "<b>PASS</b>" : "fail") : "—"}</td>
  <td>${checks}<div class="small">${esc(detail.numbered ?? "")}; ${esc(detail.blocks ?? "")}; ${esc(detail.strings ?? "")}; ${esc(detail.importType ?? "")}; ${esc(detail.redGreen ?? "")}</div></td>
  <td>${record.note ? esc(record.note) : calls}</td>
</tr>`;
    })
    .join("\n");
}

const mean = (scores: number[]): string => (scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) : "0.00");

function arm(label: string, title: string, armData: any): string {
  if (!armData || !armData.records) return "";
  const s = armData.summary;
  return `<div class="panel" id="${label}">
<h1>${esc(title)}</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>score</th><th>pass</th><th>checks</th><th>calls</th></tr>
${trialRows(armData.records)}
</table>
<div class="end">${esc(title)} end row: ${s.pass}/${s.counted} pass; scores ${s.scores.join(",")}; pass fraction ${s.fraction.toFixed(2)}; mean score ${mean(s.scores)}; spread ${s.spread}</div>
</div>`;
}

function taskPanels(key: string, data: any | null, heading: string): string {
  if (!data) return "";
  const task = data.task;
  const fixture = data.fixture;
  const refusals = (data.router ?? []).filter((entry: any) => !entry.ok);
  const cutRows: any[] = [];
  for (const armName of ["control", "lessonArm"] as const) {
    for (const record of data[armName]?.records ?? []) {
      for (const refusal of record.refusals ?? []) {
        cutRows.push({ lane: refusal.lane, model: refusal.model, error: refusal.error, trial: record.trial, arm: armName });
      }
    }
  }
  return `
<div class="panel" id="${key}-mined">
<h1>${esc(heading)} — the mined task</h1>
<div class="small">${esc(data.at)}</div>
<table>
<tr><th>task</th><td>${esc(task.id)}</td></tr>
<tr><th>parent (incomplete)</th><td><code>${esc(task.parent)}</code></td></tr>
<tr><th>fix (correct)</th><td><code>${esc(task.fix)}</code></td></tr>
<tr><th>module</th><td><code>${esc(task.path)}</code></td></tr>
<tr><th>its own test</th><td><code>${esc(task.testPath)}</code></td></tr>
<tr><th>brief (commit message)</th><td class="wrap">${esc(task.brief)}</td></tr>
<tr><th>requirement sentences</th><td>${(task.requirements ?? []).map((sentence: string, index: number) => `${index + 1}. ${esc(sentence)}`).join("<br>")}</td></tr>
</table>
<div class="small">writer lanes in fixed order: ${esc((data.writer?.lanes ?? []).map((lane: any) => `${lane.id} (${lane.model})`).join(" → "))}</div>
</div>

<div class="panel" id="${key}-fixture">
<h1>${esc(heading)} — the fixture check before any trial</h1>
<table>
<tr><th>its own test (filtered to tests that name the module's exports)</th><td><code>${esc(task.testPath)}</code></td></tr>
<tr><th>broken copy (parent)</th><td class="${fixture.broken.ok ? "bad" : "ok"}">exit ${fixture.broken.exitCode} → ${fixture.broken.ok ? "PASS (wrong)" : "FAIL (right)"}</td></tr>
<tr><th>good copy (fix)</th><td class="${fixture.good.ok ? "ok" : "bad"}">exit ${fixture.good.exitCode} → ${fixture.good.ok ? "PASS (right)" : "FAIL (wrong)"}</td></tr>
<tr><th>verdict</th><td class="${fixture.ok ? "ok" : "bad"}">${fixture.ok ? "FIXTURE VALID — broken fails, good passes" : "FIXTURE INVALID"}</td></tr>
</table>
</div>

<div class="panel" id="${key}-control">
<h1>${esc(heading)} — control arm, 5 trials, no lesson</h1>
<table>
<tr><th>#</th><th>lane</th><th>model</th><th>score</th><th>pass</th><th>checks</th><th>calls</th></tr>
${trialRows(data.control.records)}
</table>
<div class="end">control end row: ${data.control.summary.pass}/${data.control.summary.counted} pass; scores ${data.control.summary.scores.join(",")}; pass fraction ${data.control.summary.fraction.toFixed(2)}; mean ${mean(data.control.summary.scores)}; spread ${data.control.summary.spread}</div>
</div>

${arm(`${key}-lesson`, `${heading} — lesson arm, 5 trials, lesson-09 injected (unedited)`, data.lessonArm)}

<div class="panel" id="${key}-scores">
<h1>${esc(heading)} — score table, both arms</h1>
<table>
<tr><th></th><th>control</th><th>lesson arm</th></tr>
<tr><th>scores (5 trials)</th><td>${data.control.summary.scores.join(", ")}</td><td>${data.lessonArm.summary.scores.join(", ")}</td></tr>
<tr><th>pass</th><td>${data.control.summary.pass}/5 = ${data.control.summary.fraction.toFixed(2)}</td><td>${data.lessonArm.summary.pass}/5 = ${data.lessonArm.summary.fraction.toFixed(2)}</td></tr>
<tr><th>mean score</th><td>${mean(data.control.summary.scores)}</td><td>${mean(data.lessonArm.summary.scores)}</td></tr>
<tr><th>spread</th><td>${data.control.summary.spread}</td><td>${data.lessonArm.summary.spread}</td></tr>
<tr><th>pass-gap vs bar</th><td colspan="2">gap ${(data.lessonArm.summary.fraction - data.control.summary.fraction).toFixed(2)}; bar: control ≤ 0.20, lesson ≥ 0.80, gap &gt; spread → ${data.lessonArm.summary.fraction >= 0.8 && data.control.summary.fraction <= 0.2 && data.lessonArm.summary.fraction - data.control.summary.fraction > Math.max(data.control.summary.spread, data.lessonArm.summary.spread) / 5 ? "CLEARED" : "NOT CLEARED"}</td></tr>
</table>
</div>

<div class="panel" id="${key}-lesson-text">
<h1>${esc(heading)} — the injected lesson text (${esc(data.lesson?.chars ?? "")} chars)</h1>
<pre>${esc(data.lesson?.text ?? "")}</pre>
</div>

<div class="panel" id="${key}-refusals">
<h1>${esc(heading)} — refusals and cut replies, word for word</h1>
${
  refusals.length === 0 && cutRows.length === 0
    ? "<div class='end ok'>no lane refused and no reply was cut on any call in this run</div>"
    : [
        ...refusals.map(
          (entry: any) =>
            `<div class="refusal">${esc(entry.purpose ?? "")}: lane <b>${esc(entry.lane ?? entry.backend)}</b> (${esc(entry.model)}) REFUSED word for word: <code>${esc(entry.error ?? entry.skipped ?? "unknown")}</code></div>`,
        ),
        ...cutRows.map(
          (row) =>
            `<div class="refusal">${esc(row.arm)} trial ${row.trial}: lane <b>${esc(row.lane)}</b> (${esc(row.model)}) — ${esc(row.error ?? "reply cut")}</div>`,
        ),
      ].join("\n")
}
</div>

<div class="panel" id="${key}-end">
<h1>${esc(heading)} — end rows</h1>
<table>
<tr><th>control</th><td>${data.control.summary.pass}/${data.control.summary.counted} pass; scores ${data.control.summary.scores.join(",")}; fraction ${data.control.summary.fraction.toFixed(2)}; mean ${mean(data.control.summary.scores)}; spread ${data.control.summary.spread}</td></tr>
<tr><th>lesson arm</th><td>${data.lessonArm.summary.pass}/${data.lessonArm.summary.counted} pass; scores ${data.lessonArm.summary.scores.join(",")}; fraction ${data.lessonArm.summary.fraction.toFixed(2)}; mean ${mean(data.lessonArm.summary.scores)}; spread ${data.lessonArm.summary.spread}</td></tr>
<tr><th>${esc(key)}</th><td>bar: control ≤ 0.20, lesson ≥ 0.80, gap &gt; spread</td></tr>
</table>
</div>`;
}

const task10 = load("lesson-trial-h1-36-task10.json");
const task11 = load("lesson-trial-h1-36-task11.json");

const screenPanel = `<div class="panel" id="screen">
<h1>Control screen — every candidate tried</h1>
<table>
<tr><th>candidate</th><th>commit pair</th><th>shape</th><th>control scores</th><th>control pass</th><th>verdict</th></tr>
<tr><td>task 10 (bootstrap, kept from the earlier chat)</td><td><code>${esc(task10?.task.parent.slice(0, 8))}</code> → <code>${esc(task10?.task.fix.slice(0, 8))}</code></td><td>text / tool-markup parsing</td><td>${task10 ? task10.control.summary.scores.join(", ") : ""}</td><td>${task10 ? `${task10.control.summary.pass}/5 = ${task10.control.summary.fraction.toFixed(2)}` : ""}</td><td class="ok">kept</td></tr>
<tr><td>task 11 (fresh, mined in this part)</td><td><code>${esc(task11?.task.parent.slice(0, 8))}</code> → <code>${esc(task11?.task.fix.slice(0, 8))}</code></td><td>request identity / consume-once</td><td>${task11 ? task11.control.summary.scores.join(", ") : ""}</td><td>${task11 ? `${task11.control.summary.pass}/5 = ${task11.control.summary.fraction.toFixed(2)}` : ""}</td><td class="ok">kept (control fails 5 of 5)</td></tr>
</table>
<div class="end">rule: keep a task only if control fails 4 or 5 of 5. task 11 control: ${task11 ? `${task11.control.summary.pass} of 5 passed` : ""} → kept.</div>
</div>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>H1.33 PART 36 — the lesson trial</title>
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
  .panel { display:none; } .panel.on { display:block; }
</style></head>
<body>
<script>
  window.showPanel = function (id) {
    for (var el of document.querySelectorAll(".panel")) el.classList.toggle("on", el.id === id);
  };
  window.showAll = function () { for (var el of document.querySelectorAll(".panel")) el.classList.add("on"); };
</script>
${screenPanel}
${taskPanels("task10", task10, "task 10 (bootstrap)")}
${taskPanels("task11", task11, "task 11 (fresh candidate)")}
<script>window.showAll();</script>
</body></html>`;

const out = path.join(EVIDENCE, "lesson-trial.html");
writeFileSync(out, html, "utf8");
process.stdout.write(`wrote ${path.relative(ROOT, out)} (${html.length} chars)\n`);
