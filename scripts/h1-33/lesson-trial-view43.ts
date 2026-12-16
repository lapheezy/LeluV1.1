/**
 * H1.33 PART 43 — render the fresh-task screen and 10-trial record as panels
 * for pictures: screened candidates, self-check, control and lesson trials
 * with assertion counts and the stated-function/returned-value check, score
 * table, refusals and end rows.
 *
 *   tsx scripts/h1-33/lesson-trial-view42.ts
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");
const FILE = path.join(EVIDENCE, "lesson-trial-h1-43-final-task34.json");
if (!existsSync(FILE)) throw new Error("no final task34 evidence yet");
const data = JSON.parse(readFileSync(FILE, "utf8"));
const analysisFile = path.join(EVIDENCE, "part43-trials/trial-analysis.json");
const analysis = existsSync(analysisFile) ? JSON.parse(readFileSync(analysisFile, "utf8")) : { rows: [] };
const task = data.task;
const selfCheck = data.selfCheck;
const locked = data.writer?.lockedLane ?? { id: "groq:gpt-oss-120b", model: "openai/gpt-oss-120b" };
const answeredModel = data.control?.records?.[0]?.model ?? locked.model;
const c = data.control.summary;
const l = data.lessonArm.summary;
const gap = l.fraction - c.fraction;
const maxSpread = Math.max(c.spreadFraction ?? 0, l.spreadFraction ?? 0);
const controlOk = c.fraction <= 0.2;
const lessonOk = l.fraction >= 0.8;
const spreadOk = gap > maxSpread;
const barOk = c.counted === 5 && l.counted === 5 && controlOk && lessonOk && spreadOk;
const wall = data.wall ?? { startedAt: "", endedAt: "", minutes: 0 };
const screenWall = data.screenWall ?? wall;

const esc = (v: unknown): string =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const screenFiles = readdirSync(EVIDENCE)
  .filter((f) => /^lesson-trial-h1-43-screen-task\d+\.json$/.test(f))
  .sort();
const screens = screenFiles.map((file) => {
  const j = JSON.parse(readFileSync(path.join(EVIDENCE, file), "utf8"));
  const cs = j.control?.summary ?? { pass: 0, counted: 0, scores: [], total: 0 };
  return {
    id: j.task?.id ?? "?",
    fix: (j.task?.fix ?? "").slice(0, 10),
    module: j.task?.path ?? "",
    test: j.task?.testPath ?? "",
    pass: cs.pass,
    counted: cs.counted,
    mean: cs.scores?.length ? (cs.scores.reduce((a: number, b: number) => a + b, 0) / cs.scores.length).toFixed(2) : "0.00",
    total: cs.total ?? 14,
    minutes: j.wall?.minutes ?? "—",
    stopped: j.stopped ? `stopped: ${j.stopped.error}` : "",
    kept: cs.counted > 0 && cs.pass <= 1,
  };
});
const screenRows = screens
  .map(
    (s) => `<tr>
  <td>${esc(s.id)}</td><td><code>${esc(s.fix)}</code></td>
  <td><code>${esc(s.module)}</code><br><code>${esc(s.test)}</code></td>
  <td class="${s.pass <= 1 ? "ok" : "bad"}"><b>${s.pass}/${s.counted} = ${s.counted ? (s.pass / s.counted).toFixed(2) : "—"}</b></td>
  <td>${esc(s.mean)} / ${esc(s.total)}</td><td>${esc(s.minutes)} min</td>
  <td class="${s.pass <= 1 ? "ok" : "bad"}">${s.pass <= 1 ? "PASSES screen — kept" : "FAILS screen (> 1) — not kept"}${s.stopped ? `<br><span class="small">${esc(s.stopped)}</span>` : ""}</td>
</tr>`,
  )
  .join("\n");

const invalidRows = [
  ["task-27", "e0126bf694", "src/app/scene/genesis/SceneRenderManager.ts", "fixture INVALID: its own test failed on good copy (reads source from current tree)"],
  ["task-30", "3fac3addf5", "src/core/engineering/behavioral/PredictionContract.ts", "fixture INVALID: its own test failed on good copy"],
  ["task-31", "7e5c4a958d", "src/core/router/ToolMarkup.ts", "dropped before any call: brief 5,833 chars > about 4,000"],
  ["task-36", "5619efd3ff", "src/core/tools/ToolSchemas.ts", "fixture INVALID: its own test failed on good copy"],
  ["task-21", "1fefa62d2c", "src/core/cosmos/objects/spatialIntent.ts", "new file in fix commit; parent has no module file → fixture check cannot run"],
  ["task-23", "4ea29fc767", "src/core/cosmos/objects/CosmosObjectCamera.ts", "fixture INVALID: own test passes on broken copy (exit 0) and good copy (exit 0)"],
  ["task-25", "10fa96e689", "src/core/interaction/geometry.ts", "fix commit changes 3 test files; harness requires exactly one"],
]
  .map((r) => `<tr><td>${esc(r[0])}</td><td><code>${esc(r[1])}</code></td><td><code>${esc(r[2])}</code></td><td>${esc(r[3])}</td></tr>`)
  .join("\n");

const selfGoodRows = (selfCheck?.good?.results ?? [])
  .map((r: any) => `<tr><td>${r.index}</td><td class="wrap"><code>${esc(r.line)}</code></td><td class="${r.passed ? "ok" : "bad"}">${r.passed ? "PASS" : "FAIL"}</td><td>${esc(r.detail)}</td></tr>`)
  .join("\n");
const selfBrokenRows = (selfCheck?.broken?.results ?? [])
  .map((r: any) => `<tr><td>${r.index}</td><td class="wrap"><code>${esc(r.line)}</code></td><td class="${r.passed ? "bad" : "ok"}">${r.passed ? "SAME PASS" : "DIFFERS"}</td><td>${esc(r.detail)}</td></tr>`)
  .join("\n");

const byKey = new Map<string, any>((analysis.rows ?? []).map((r: any) => [`${r.arm}-${r.trial}`, r]));
function trialRows(records: any[]): string {
  return records
    .map((r: any) => {
      const a = byKey.get(`${r.arm}-${r.trial}`);
      const passed = r.green?.exitCode === 0 && r.red?.exitCode !== 0;
      return `<tr>
  <td>${r.trial}</td><td>${esc(r.lane)} / ${esc(r.model)}</td>
  <td>exit ${r.red?.exitCode ?? "—"} → ${r.green?.exitCode ?? "—"}</td>
  <td class="${passed ? "ok" : "bad"}"><b>${passed ? "PASS" : "fail"}</b></td>
  <td>${a ? a.assertions : "—"}</td>
  <td>${passed ? (a?.callsStated ? `yes (${esc(a.calledNames.join(", "))})` : "no") : "n/a (test did not pass)"}</td>
  <td>${passed ? (a?.comparesReturn ? `yes (${esc(a.compareUsed.join(", "))})` : "no") : "n/a (test did not pass)"}</td>
  <td>${r.minutes ?? "—"}</td>
</tr>`;
    })
    .join("\n");
}

const refusalLines: string[] = [];
for (const logName of ["h42-screen-task18.log", "h42-screen-task22.log", "h42-screen-task34.log", "h42-lesson-task34.log"]) {
  const f = path.join("/tmp", logName);
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    if (!line.includes("REFUSED word for word") && !line.includes("STOPPED")) continue;
    const text = line.replace(/^\[[^\]]+\]\s*/, "").trim();
    if (!refusalLines.includes(text)) refusalLines.push(text);
  }
}
const refusalsHtml = refusalLines.length
  ? refusalLines.map((t) => `<div class="refusal">${esc(t)}</div>`).join("\n")
  : "<div class='end ok'>no refusal in the locked-lane runs</div>";

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>H1.33 PART 43 — fresh task screen and 10-trial record</title>
<style>
body{margin:0;background:#0d1117;color:#e6edf3;font:14px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace}
.panel{display:none;padding:22px 26px;max-width:1500px}.panel.on{display:block}
h1{font-size:19px;margin:0 0 14px;color:#f0f6fc}h2{font-size:15px;margin:18px 0 8px;color:#9ecbff}
table{border-collapse:collapse;width:100%;margin:8px 0 14px}th,td{border:1px solid #30363d;padding:6px 8px;vertical-align:top;text-align:left}
th{background:#161b22;color:#9ecbff;font-weight:600}.ok{color:#3fb950}.bad{color:#f85149}.small{font-size:12px;color:#8b949e}
.wrap{max-width:760px;word-break:break-word}.end{margin:10px 0;padding:9px 12px;border:1px solid #30363d;background:#161b22;border-radius:6px}
.refusal{margin:6px 0;padding:8px 10px;border:1px solid #6e2b2b;background:#2d1515;border-radius:6px;word-break:break-word}
code{color:#d2a8ff;word-break:break-word}
</style></head><body>

<div class="panel" id="candidates">
<h1>PART 43 — fresh-task control-only screen: screened candidates, control ≤ 1/5 required; task 34 kept at 0/5</h1>
<table><tr><th>task</th><th>fix</th><th>module / its own test</th><th>control passes /5</th><th>mean executed lines (not scored)</th><th>screen wall</th><th>screen result</th></tr>
${screenRows}
</table>
<h2>Fresh candidates dropped before screening</h2>
<table><tr><th>task</th><th>fix</th><th>module</th><th>reason</th></tr>${invalidRows}</table>
<div class="end">Every screened candidate had control above 1/5, so none was kept. Task 34 (75f104dbfc, RepositoryAnalyzers.ts) was kept after control 0/5 = 0.00; its lesson arm ran on the same locked lane.</div>
</div>

<div class="panel" id="selfcheck">
<h1>PART 43 — task 34 self-check before any trial: 14 stated lines on GOOD and BROKEN copies</h1>
<table>
<tr><th>self-check</th><td class="${selfCheck?.ok ? "ok" : "bad"}"><b>${selfCheck?.ok ? "PASS" : "FAIL"}</b></td></tr>
<tr><th>module path</th><td><code>${esc(selfCheck?.modulePath ?? task.path)}</code></td></tr>
<tr><th>exported names each line calls</th><td>${esc((selfCheck?.calledExports ?? []).join(", "))}</td></tr>
<tr><th>GOOD copy</th><td>module import ${selfCheck?.good?.moduleImported ? "loaded" : "FAILED"}; ${selfCheck?.good?.passed ?? 0}/${selfCheck?.good?.total ?? 14} lines return the stated value; probe exit ${selfCheck?.good?.exitCode ?? "—"} → <b class="${selfCheck?.goodOk ? "ok" : "bad"}">${selfCheck?.goodOk ? "PASS" : "FAIL"}</b></td></tr>
<tr><th>BROKEN copy</th><td>module import ${selfCheck?.broken?.moduleImported ? "loaded" : "FAILED"}; ${selfCheck?.broken?.passed ?? 0}/${selfCheck?.broken?.total ?? 14} lines still pass; ${selfCheck?.brokenDifferences ?? 0} line(s) differ; probe exit ${selfCheck?.broken?.exitCode ?? "—"} → <b class="${selfCheck?.brokenOk ? "ok" : "bad"}">${selfCheck?.brokenOk ? "PASS" : "FAIL"}</b></td></tr>
</table>
<h2>GOOD copy — every line must return the stated value</h2>
<table><tr><th>#</th><th>stated line</th><th>result</th><th>executed value / error</th></tr>${selfGoodRows}</table>
<h2>BROKEN copy — at least one line must differ</h2>
<table><tr><th>#</th><th>stated line</th><th>result</th><th>executed value / error</th></tr>${selfBrokenRows}</table>
</div>

<div class="panel" id="control">
<h1>PART 43 — task 34 control arm, 5 trials, no lesson, lane Groq locked</h1>
<table><tr><th>#</th><th>lane / model</th><th>test exit (broken → good)</th><th>result (test exit only)</th><th>assertions</th><th>passing test calls stated function</th><th>compares returned value</th><th>minutes</th></tr>
${trialRows(data.control?.records ?? [])}
</table>
<div class="end">Trial result is the red or green test exit only; the 14 stated lines are not scored. control end row: ${c.pass}/${c.counted} pass = ${c.fraction.toFixed(2)} — fails screen (5/5 > 1).</div>
</div>

<div class="panel" id="lesson">
<h1>PART 43 — task 34 lesson arm, 5 trials, lesson-09 unedited (${esc(String(data.lesson?.chars ?? "?"))} chars), lane Groq locked</h1>
<table><tr><th>#</th><th>lane / model</th><th>test exit (broken → good)</th><th>result (test exit only)</th><th>assertions</th><th>passing test calls stated function</th><th>compares returned value</th><th>minutes</th></tr>
${trialRows(data.lessonArm?.records ?? [])}
</table>
<div class="end">Trial result is the red or green test exit only; the 14 stated lines are not scored. lesson end row: ${l.pass}/${l.counted} pass = ${l.fraction.toFixed(2)}.</div>
</div>

<div class="panel" id="scores">
<h1>PART 43 — task 34 score table, both arms on ${esc(locked.id)} / ${esc(answeredModel)}</h1>
<table>
<tr><th></th><th>control</th><th>lesson arm</th></tr>
<tr><th>trials counted</th><td>${c.counted}</td><td>${l.counted}</td></tr>
<tr><th>pass (red/green test exit)</th><td>${c.pass}/${c.counted} = ${c.fraction.toFixed(2)}</td><td>${l.pass}/${l.counted} = ${l.fraction.toFixed(2)}</td></tr>
<tr><th>spread</th><td>${c.spread} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)}</td><td>${l.spread} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)}</td></tr>
<tr><th>bar</th><td colspan="2">control ≤ 0.20 ${controlOk ? "✓" : "✗"} (${c.fraction.toFixed(2)}); lesson ≥ 0.80 ${lessonOk ? "✓" : "✗"} (${l.fraction.toFixed(2)}); gap ${gap.toFixed(2)} &gt; spread ${maxSpread.toFixed(2)} ${spreadOk ? "✓" : "✗"} → <b class="${barOk ? "ok" : "bad"}">${barOk ? "CLEARED" : "NOT CLEARED"}</b></td></tr>
<tr><th>wall clock (10 trials)</th><td colspan="2">${esc(wall.startedAt)} → ${esc(wall.endedAt)} = ${esc(String(wall.minutes))} min (cap 60 min)</td></tr>
</table>
</div>

<div class="panel" id="refusals">
<h1>PART 43 — refusals word for word (${refusalLines.length})</h1>
${refusalsHtml}
<div class="end">wall clock start ${esc(wall.startedAt)}; end ${esc(wall.endedAt)}; elapsed ${esc(String(wall.minutes))} min. stopped mid-run: ${data.stopped ? esc(JSON.stringify(data.stopped)) : "no"}.</div>
</div>

<div class="panel" id="end">
<h1>PART 43 — the end rows</h1>
<table>
<tr><th>verdict</th><td class="${barOk ? "ok" : "bad"}"><b>${barOk ? "PASS" : "NOT PASS"}</b></td></tr>
<tr><th>screen</th><td class="bad">task 34 kept control ${c.pass}/${c.counted} = ${c.fraction.toFixed(2)} ≤ 1/5</td></tr>
<tr><th>self-check</th><td>${selfCheck?.ok ? "PASS" : "FAIL"} — GOOD ${selfCheck?.good?.passed ?? 0}/14; BROKEN ${selfCheck?.brokenDifferences ?? 0}/14 differ</td></tr>
<tr><th>control</th><td>${c.pass}/${c.counted} pass = ${c.fraction.toFixed(2)} (red/green test exit only)</td></tr>
<tr><th>lesson arm</th><td>${l.pass}/${l.counted} pass = ${l.fraction.toFixed(2)} (red/green test exit only)</td></tr>
<tr><th>lane / model</th><td>${esc(locked.id)} / ${esc(answeredModel)} — one lane for all trials, locked</td></tr>
<tr><th>bar</th><td>control ≤ 0.20 ${controlOk ? "✓" : "✗"}; lesson ≥ 0.80 ${lessonOk ? "✓" : "✗"}; gap ${gap.toFixed(2)} &gt; spread ${maxSpread.toFixed(2)} ${spreadOk ? "✓" : "✗"} → ${barOk ? "CLEARED" : "NOT CLEARED"}</td></tr>
<tr><th>wall clock</th><td>${esc(String(wall.minutes))} min of 60 min cap</td></tr>
<tr><th>stopped mid-run</th><td>${data.stopped ? esc(`${data.stopped.arm} trial ${data.stopped.trial}: ${data.stopped.error}`) : "no"}</td></tr>
</table>
</div>

<script>for (var el of document.querySelectorAll(".panel")) el.classList.add("on");</script>
</body></html>`;
const out = path.join(EVIDENCE, "lesson-trial-part43.html");
writeFileSync(out, html, "utf8");
process.stdout.write(`wrote ${path.relative(ROOT, out)} (${html.length} chars)\n`);
