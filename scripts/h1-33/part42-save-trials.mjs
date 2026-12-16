/**
 * PART 42 — save the 10 generated trial tests and logs, count assertions in
 * each test, and say per trial whether each passing test calls at least one
 * stated function and compares its returned value.
 *
 *   node scripts/h1-33/part42-save-trials.mjs <final-evidence.json> <lines.json> <out-dir>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [evidenceFile, linesFile, outDir] = process.argv.slice(2);
if (!evidenceFile || !linesFile || !outDir) {
  throw new Error("usage: node scripts/h1-33/part42-save-trials.mjs <final-evidence.json> <lines.json> <out-dir>");
}
const data = JSON.parse(readFileSync(evidenceFile, "utf8"));
const lines = JSON.parse(readFileSync(linesFile, "utf8"));
const statedFns = [...new Set(lines.map((line) => /^([A-Za-z_$][\w$]*)\s*\(/.exec(line)?.[1]).filter(Boolean))];
mkdirSync(outDir, { recursive: true });

const compareMethods = new Set([
  "equal",
  "strictEqual",
  "notEqual",
  "notStrictEqual",
  "deepEqual",
  "deepStrictEqual",
  "notDeepEqual",
  "notDeepStrictEqual",
  "ok",
  "match",
  "doesNotMatch",
]);

function balanced(text, openIndex) {
  let depth = 0;
  let quote = null;
  let escape = false;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return text.slice(openIndex + 1, i);
    }
  }
  return "";
}

function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let escape = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    else if (ch === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function analyze(testText) {
  const assertionRe = /\b(?:assert|t\.assert)\s*\.\s*([A-Za-z_$][\w$]*)\s*\(/g;
  const assertions = [];
  let match;
  while ((match = assertionRe.exec(testText))) {
    const open = testText.indexOf("(", match.index + match[0].length - 1);
    const argsText = balanced(testText, open);
    assertions.push({ method: match[1], args: splitTopLevel(argsText) });
  }
  const assigned = [];
  const assignRe = new RegExp(
    `(?:const|let|var)\\s+([A-Za-z_$][\\w$]*)\\s*=\\s*(?:await\\s+)?(${statedFns.map((n) => n.replace(/\$/g, "\\$")).join("|")})\\s*\\(`,
    "g",
  );
  while ((match = assignRe.exec(testText))) assigned.push({ name: match[1], fn: match[2] });

  const directCall = (text) => statedFns.find((fn) => new RegExp(`\\b${fn}\\s*\\(`).test(text));
  const assignedCall = (text) => assigned.find((entry) => new RegExp(`\\b${entry.name}\\b`).test(text));
  let callsStated = false;
  let comparesReturn = false;
  const calledNames = new Set();
  const compareUsed = new Set();
  for (const assertion of assertions) {
    const first = assertion.args[0] ?? "";
    const direct = directCall(first);
    const viaVar = assignedCall(first);
    const fn = direct ?? viaVar?.fn;
    if (!fn) continue;
    callsStated = true;
    calledNames.add(fn);
    if (compareMethods.has(assertion.method)) {
      comparesReturn = true;
      compareUsed.add(assertion.method);
    }
  }
  return {
    assertions: assertions.length,
    methods: [...new Set(assertions.map((a) => a.method))],
    callsStated,
    comparesReturn,
    calledNames: [...calledNames],
    compareUsed: [...compareUsed],
  };
}

const records = [...(data.control?.records ?? []), ...(data.lessonArm?.records ?? [])];
const rows = [];
for (const record of records) {
  const arm = record.arm;
  const n = record.trial;
  const base = `${arm}-${n}`;
  const testFile = record.testFile ?? "";
  const analysis = analyze(testFile);
  const passed = record.green?.exitCode === 0 && record.red?.exitCode !== 0;
  const redExit = record.red?.exitCode ?? "—";
  const greenExit = record.green?.exitCode ?? "—";
  writeFileSync(path.join(outDir, `${base}.test.ts`), testFile, "utf8");
  const log = [
    `PART 42 trial ${arm} ${n}`,
    `lane: ${record.lane} / ${record.model}`,
    `test exit broken: ${redExit} (${record.red?.ok ? "PASS" : "FAIL"})`,
    `test exit good: ${greenExit} (${record.green?.ok ? "PASS" : "FAIL"})`,
    `trial result (red/green test exit only): ${passed ? "pass" : "fail"}`,
    `minutes: ${record.minutes ?? "—"}`,
    `assertions: ${analysis.assertions} (${analysis.methods.join(", ") || "none"})`,
    `passing test calls stated function: ${passed ? (analysis.callsStated ? `yes (${analysis.calledNames.join(", ")})` : "no") : "n/a (test did not pass)"}`,
    `passing test compares returned value: ${passed ? (analysis.comparesReturn ? `yes (${analysis.compareUsed.join(", ")})` : "no") : "n/a (test did not pass)"}`,
    `test file: ${base}.test.ts`,
    "",
    "--- red (broken copy) output ---",
    record.red?.output ?? "",
    "",
    "--- green (good copy) output ---",
    record.green?.output ?? "",
    "",
  ].join("\n");
  writeFileSync(path.join(outDir, `${base}.log`), log, "utf8");
  rows.push({
    arm,
    trial: n,
    lane: record.lane,
    model: record.model,
    redExit,
    greenExit,
    passed,
    minutes: record.minutes,
    assertions: analysis.assertions,
    methods: analysis.methods,
    callsStated: analysis.callsStated,
    comparesReturn: analysis.comparesReturn,
    calledNames: analysis.calledNames,
    compareUsed: analysis.compareUsed,
    testFile: `${base}.test.ts`,
    logFile: `${base}.log`,
  });
}

const runLog = [
  "PART 42 — generated trial tests and logs (5 control + 3 lesson generated; lesson trials 4–5 stopped by Groq 429 before generation)",
  `stated functions: ${statedFns.join(", ")}`,
  "trial result is the red or green test exit only; stated lines are not scored",
  "",
  "arm      trial  test exit broken -> good  result  assertions  passing test calls stated fn / compares returned value",
  ...rows.map(
    (r) =>
      `${r.arm.padEnd(8)} ${String(r.trial).padEnd(6)} ${String(r.redExit).padStart(2)} -> ${String(r.greenExit).padEnd(2)}              ${r.passed ? "pass" : "fail"}    ${String(r.assertions).padStart(2)}          ${
        r.passed
          ? `${r.callsStated ? `yes (${r.calledNames.join(", ")})` : "no"} / ${r.comparesReturn ? `yes (${r.compareUsed.join(", ")})` : "no"}`
          : "n/a (test did not pass)"
      }`,
  ),
  "",
  ...rows.flatMap((r) => [
    `${r.arm}-${r.trial}: assertions ${r.assertions}; passing test calls stated function: ${
      r.passed ? (r.callsStated ? `yes (${r.calledNames.join(", ")})` : "no") : "n/a (test did not pass)"
    }; compares returned value: ${
      r.passed ? (r.comparesReturn ? `yes (${r.compareUsed.join(", ")})` : "no") : "n/a (test did not pass)"
    }`,
  ]),
  "",
].join("\n");
writeFileSync(path.join(outDir, "run-log.txt"), runLog, "utf8");
writeFileSync(path.join(outDir, "trial-analysis.json"), JSON.stringify({ statedFns, rows }, null, 2) + "\n", "utf8");
process.stdout.write(runLog);
