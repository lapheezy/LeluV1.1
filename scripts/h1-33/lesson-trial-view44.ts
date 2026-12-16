import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-33/evidence");
const data = JSON.parse(readFileSync(path.join(EVIDENCE, "lesson-trial-h1-44-final-task10.json"), "utf8"));
const analysis = JSON.parse(readFileSync(path.join(EVIDENCE, "part44-trials/trial-analysis.json"), "utf8"));
const lines = JSON.parse(readFileSync(path.join(ROOT, "scripts/h1-33/task10-stated-lines-44.json"), "utf8")) as string[];
const selfCheck = data.selfCheck;
const c = data.control?.summary ?? { pass: 0, counted: 0, fraction: 0, scores: [], total: lines.length };
const l = data.lessonArm?.summary ?? { pass: 0, counted: 0, fraction: 0, scores: [], total: lines.length };
const locked = data.writer?.lockedLane ?? { id: "groq:gpt-oss-120b", model: "openai/gpt-oss-120b" };
const answeredModel = locked.model ?? "openai/gpt-oss-120b";
const wall = data.wall ?? { minutes: 0 };
const esc = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const selfGoodRows = (selfCheck?.good?.results ?? [])
  .map(
    (r: any) =>
      `<tr><td>${r.index}</td><td class="wrap"><code>${esc(r.line)}</code></td><td class="${r.passed ? "ok" : "bad"}">${r.passed ? "PASS" : "FAIL"}</td><td class="wrap">${esc(r.detail)}</td></tr>`,
  )
  .join("\n");
const selfBrokenRows = (selfCheck?.broken?.results ?? [])
  .map(
    (r: any) =>
      `<tr><td>${r.index}</td><td class="wrap"><code>${esc(r.line)}</code></td><td class="${r.passed ? "bad" : "ok"}">${r.passed ? "SAME PASS" : "DIFFERS"}</td><td class="wrap">${esc(r.detail)}</td></tr>`,
  )
  .join("\n");

function trialRows(records: any[]): string {
  return records
    .map((r) => {
      const a = (analysis.rows ?? []).find((row: any) => row.arm === r.arm && row.trial === r.trial);
      const passed = r.green?.exitCode === 0 && r.red?.exitCode !== 0;
      return `<tr><td>${r.trial}</td><td>${esc(r.lane)} / ${esc(r.model)}</td><td>${r.red?.exitCode ?? "—"} → ${r.green?.exitCode ?? "—"}</td><td class="${passed ? "ok" : "bad"}">${passed ? "PASS" : "FAIL"}</td><td>${a?.assertions ?? "—"}</td><td>${r.minutes ?? "—"}</td></tr>`;
    })
    .join("\n");
}

const refusals: any[] = data.control?.refusals ?? [];
const lessonRefusals: any[] = data.lessonArm?.refusals ?? [];
const refusalLines = [...refusals, ...lessonRefusals]
  .map((item: any) => item.error ?? item.message ?? "")
  .filter(Boolean);
const refusalHtml = refusalLines.length
  ? refusalLines.map((text: string) => `<div class="refusal">${esc(text)}</div>`).join("\n")
  : `<div class="end ok">no refusal in the final locked-lane run (recorded refusals: 0)</div>`;

const controlOk = c.fraction <= 0.2;
const lessonOk = l.fraction >= 0.8;
const gap = Math.abs(l.fraction - c.fraction);
const maxSpread = Math.max(Number(c.spreadFraction ?? 0), Number(l.spreadFraction ?? 0));
const spreadOk = gap > maxSpread;
const barOk = controlOk && lessonOk && spreadOk;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>H1.33 PART 44 — task 10 on the frozen harness and lesson-09</title>
<style>
body{margin:0;background:#0d1117;color:#e6edf3;font:14px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace}
.panel{display:none;padding:22px 26px;max-width:1500px}.panel.on{display:block}
h1{font-size:19px;margin:0 0 14px;color:#f0f6fc}h2{font-size:15px;margin:18px 0 8px;color:#9ecbff}
table{border-collapse:collapse;width:100%;margin:8px 0 14px}th,td{border:1px solid #30363d;padding:6px 8px;vertical-align:top;text-align:left}
th{background:#161b22;color:#9ecbff;font-weight:600}.ok{color:#3fb950}.bad{color:#f85149}.small{font-size:12px;color:#8b949e}
.wrap{max-width:900px;word-break:break-word}.end{margin:10px 0;padding:9px 12px;border:1px solid #30363d;background:#161b22;border-radius:6px}
.refusal{margin:6px 0;padding:8px 10px;border:1px solid #6e2b2b;background:#2d1515;border-radius:6px;word-break:break-word}
code{color:#d2a8ff;word-break:break-word}
</style></head><body>

<div class="panel" id="selfcheck">
<h1>PART 44 — task 10 frozen rerun: self-check before any trial, 14 stated lines on GOOD and BROKEN copies</h1>
<table>
<tr><th>self-check</th><td class="${selfCheck?.ok ? "ok" : "bad"}"><b>${selfCheck?.ok ? "PASS" : "FAIL"}</b></td></tr>
<tr><th>module path</th><td><code>${esc(data.task?.path ?? "src/core/router/ToolMarkup.ts")}</code></td></tr>
<tr><th>fix commit</th><td><code>${esc(data.task?.fix ?? "0b576c3a0aa15466a26c7a95d86380a37e763e8f")}</code></td></tr>
<tr><th>exported names each line calls</th><td>${esc((selfCheck?.calledExports ?? []).join(", "))}</td></tr>
<tr><th>GOOD copy</th><td>module import ${selfCheck?.good?.moduleImported ? "loaded" : "FAILED"}; ${selfCheck?.good?.passed ?? 0}/${selfCheck?.good?.total ?? 14} lines return the stated value; probe exit ${selfCheck?.good?.exitCode ?? "—"} → <b class="${selfCheck?.goodOk ? "ok" : "bad"}">${selfCheck?.goodOk ? "PASS" : "FAIL"}</b></td></tr>
<tr><th>BROKEN copy</th><td>module import ${selfCheck?.broken?.moduleImported ? "loaded" : "FAILED"}; ${selfCheck?.broken?.passed ?? 0}/${selfCheck?.broken?.total ?? 14} lines still pass; ${selfCheck?.brokenDifferences ?? 0} line(s) differ; probe exit ${selfCheck?.broken?.exitCode ?? "—"} → <b class="${selfCheck?.brokenOk ? "ok" : "bad"}">${selfCheck?.brokenOk ? "PASS" : "FAIL"}</b></td></tr>
<tr><th>writer prompt check</th><td>control lines all present: ${data.promptCheck?.controlAll ? "PASS" : "FAIL"}; lesson lines all present: ${data.promptCheck?.lessonAll ? "PASS" : "FAIL"}</td></tr>
<tr><th>lesson</th><td>${esc(String(data.lesson?.chars ?? "?"))} chars; task 10 fill; lesson-09 unedited</td></tr>
</table>
<h2>GOOD copy — every line must return the stated value</h2>
<table><tr><th>#</th><th>stated line</th><th>result</th><th>executed value / error</th></tr>${selfGoodRows}</table>
<h2>BROKEN copy — at least one line must differ</h2>
<table><tr><th>#</th><th>stated line</th><th>result</th><th>executed value / error</th></tr>${selfBrokenRows}</table>
</div>

<div class="panel" id="control">
<h1>PART 44 — task 10 control arm, 5 trials, no lesson, lane Groq locked</h1>
<table><tr><th>#</th><th>lane / model</th><th>test exit (broken → good)</th><th>result (test exit only)</th><th>assertions</th><th>minutes</th></tr>
${trialRows(data.control?.records ?? [])}
</table>
<div class="end">Trial result is the red or green test exit only; the 14 stated lines are not scored. control end row: ${c.pass}/${c.counted} pass = ${Number(c.fraction).toFixed(2)}.</div>
</div>

<div class="panel" id="lesson">
<h1>PART 44 — task 10 lesson arm, 5 trials, lesson-09 unedited (${esc(String(data.lesson?.chars ?? "?"))} chars), lane Groq locked</h1>
<table><tr><th>#</th><th>lane / model</th><th>test exit (broken → good)</th><th>result (test exit only)</th><th>assertions</th><th>minutes</th></tr>
${trialRows(data.lessonArm?.records ?? [])}
</table>
<div class="end">Trial result is the red or green test exit only; the 14 stated lines are not scored. lesson end row: ${l.pass}/${l.counted} pass = ${Number(l.fraction).toFixed(2)}.</div>
</div>

<div class="panel" id="scores">
<h1>PART 44 — task 10 score table, both arms on ${esc(locked.id)} / ${esc(answeredModel)}</h1>
<table>
<tr><th></th><th>control</th><th>lesson arm</th></tr>
<tr><th>trials counted</th><td>${c.counted}</td><td>${l.counted}</td></tr>
<tr><th>pass (red/green test exit)</th><td>${c.pass}/${c.counted} = ${Number(c.fraction).toFixed(2)}</td><td>${l.pass}/${l.counted} = ${Number(l.fraction).toFixed(2)}</td></tr>
<tr><th>raw scores</th><td>${esc((c.scores ?? []).join(", "))}</td><td>${esc((l.scores ?? []).join(", "))}</td></tr>
<tr><th>spread</th><td>${c.spread ?? 0} point(s) = ${Number(c.spreadFraction ?? 0).toFixed(2)}</td><td>${l.spread ?? 0} point(s) = ${Number(l.spreadFraction ?? 0).toFixed(2)}</td></tr>
<tr><th>gap</th><td colspan="2">${gap.toFixed(2)} (lesson − control)</td></tr>
<tr><th>wall clock</th><td colspan="2">${esc(String(wall.minutes))} min of 60 min cap</td></tr>
<tr><th>stopped mid-run</th><td colspan="2">${data.stopped ? esc(`${data.stopped.arm} trial ${data.stopped.trial}: ${data.stopped.error}`) : "no"}</td></tr>
</table>
</div>

<div class="panel" id="refusals">
<h1>PART 44 — task 10 refusals word for word and wall clock</h1>
${refusalHtml}
<div class="end">wall: ${esc(String(wall.minutes))} min of 60 min cap; stopped mid-run: ${data.stopped ? "yes" : "no"}; lane locked to ${esc(locked.id)} / ${esc(answeredModel)}; no fallback.</div>
</div>

<div class="panel" id="end">
<h1>PART 44 — task 10 end rows and verdict</h1>
<table>
<tr><th>verdict</th><td class="${barOk ? "ok" : "bad"}"><b>${barOk ? "PASS" : "NOT PASS"}</b></td></tr>
<tr><th>frozen harness</th><td><code>12085ed1</code> (LessonTrial.ts unchanged to HEAD; lesson-09 body unchanged since <code>86ff439d</code>); task 10 fill ${esc(String(data.lesson?.chars ?? "?"))} chars</td></tr>
<tr><th>task</th><td><code>${esc(data.task?.id ?? "task-10")}</code> — <code>${esc(data.task?.path ?? "src/core/router/ToolMarkup.ts")}</code> (fix <code>${esc(String(data.task?.fix ?? "0b576c3a0aa15466a26c7a95d86380a37e763e8f"))}</code>)</td></tr>
<tr><th>control</th><td>${c.pass}/${c.counted} pass = ${Number(c.fraction).toFixed(2)} (red/green test exit only)</td></tr>
<tr><th>lesson arm</th><td>${l.pass}/${l.counted} pass = ${Number(l.fraction).toFixed(2)} (red/green test exit only)</td></tr>
<tr><th>lane / model</th><td>${esc(locked.id)} / ${esc(answeredModel)} — one lane for all trials, locked</td></tr>
<tr><th>bar</th><td>control ≤ 0.20 ${controlOk ? "✓" : "✗"}; lesson ≥ 0.80 ${lessonOk ? "✓" : "✗"}; gap ${gap.toFixed(2)} &gt; spread ${maxSpread.toFixed(2)} ${spreadOk ? "✓" : "✗"} → ${barOk ? "CLEARED" : "NOT CLEARED"}</td></tr>
<tr><th>wall clock</th><td>${esc(String(wall.minutes))} min of 60 min cap</td></tr>
<tr><th>stopped mid-run</th><td>${data.stopped ? esc(`${data.stopped.arm} trial ${data.stopped.trial}: ${data.stopped.error}`) : "no"}</td></tr>
</table>
</div>

<script>for (var el of document.querySelectorAll(".panel")) el.classList.add("on");</script>
</body></html>`;
const out = path.join(EVIDENCE, "lesson-trial-part44.html");
writeFileSync(out, html, "utf8");
process.stdout.write(`wrote ${path.relative(ROOT, out)} (${html.length} chars)\n`);
