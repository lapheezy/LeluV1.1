/**
 * ==========================================================
 * H1.13 — DOES SHE UNDERSTAND THE CODE SHE REPLACES?
 *
 * H1.12 measured a specific failure: 35 grounded-looking line edits,
 * a file that no longer parsed, and an account of those edits that
 * named no wrong line. Generating is not understanding.
 *
 * This harness asks her, against real source pinned at the mission's
 * starting commit, and records everything before any judgement:
 *
 *   --probe=understand    8 real cases: what does this code do, what
 *                         must not change, what would be wrong
 *   --probe=persistence   which of these values is React state, which
 *                         is UI state, which survives a reload
 *   --probe=diagnose      her own H1.12 edits, presented back to her
 *   --probe=edit          one bounded edit at a time, with the full
 *                         protocol, verified against the real file
 *
 * Nothing here writes her explanation, her edit or her test. The
 * protocol's job is to make accepting an edit impossible unless she
 * quoted the source she replaces: an edit is refused when its
 * `originalText` does not equal the lines it claims, verbatim.
 *
 * All source is read from `git show <PIN>:<path>`, so a snapshot
 * cannot drift under the benchmark.
 * ==========================================================
 */

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import { salvageEditObjects } from "../../src/core/engineering/InternalEngineeringWorkflow";

const ROOT = process.cwd();
const PIN = "41dfe0b9";
const EVIDENCE = path.join(ROOT, "docs/missions/h1-13/evidence");
const WORK = path.join(ROOT, ".lelu-runtime/h1-13");
const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const HER_REPLY = ".lelu-runtime/h1-12/engineering/runs/internal-mx7a9kxv-36lsl6.json";

const argv = process.argv.slice(2);
const probe = argv.find((entry) => entry.startsWith("--probe="))?.split("=")[1] ?? "";

const reasoning = createReasoningRouter({
  allowCloud: false,
  ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
});

/* ------------------------------- source ------------------------------- */

function pinned(): string {
  return execFileSync("git", ["show", `${PIN}:${TARGET}`], { cwd: ROOT, encoding: "utf8" });
}

function numbered(text: string, from: number, to: number): string {
  const lines = text.split("\n");
  return lines
    .slice(from - 1, to)
    .map((line, index) => `${from + index}| ${line}`)
    .join("\n");
}

function exact(text: string, from: number, to: number): string {
  return text.split("\n").slice(from - 1, to).join("\n");
}

/* ------------------------------ replies ------------------------------ */

interface Reply {
  ok: boolean;
  text: string;
  model: string;
  provider: string;
  durationMs: number;
  usage?: { promptTokens?: number; completionTokens?: number };
  finishReason?: string;
  truncated?: boolean;
  error?: string;
}

const SYSTEM =
  "You are LÉLU, reading your own TypeScript repository. You answer with what the code actually " +
  "does, using the line numbers and names in front of you. You never invent a symbol, a line or a " +
  "behaviour you have not read. If you are unsure, you say so.";

/** Whatever brace-balanced JSON object the reply contains, or null. */
function jsonOf(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(text.slice(start, index + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function save(name: string, value: unknown): void {
  mkdirSync(EVIDENCE, { recursive: true });
  mkdirSync(WORK, { recursive: true });
  writeFileSync(path.join(EVIDENCE, `${name}.json`), JSON.stringify(value, null, 1));
  console.log(`\n[evidence] docs/missions/h1-13/evidence/${name}.json`);
}

async function ask(prompt: string, maxTokens: number): Promise<Reply> {
  const reply = (await reasoning.reason({
    system: SYSTEM,
    prompt,
    maxTokens,
    timeoutMs: 900_000,
    temperature: 0,
  })) as Reply;
  console.log(
    `\n[call] ${reply.ok ? "ok" : `FAILED ${reply.error}`} · ${reply.model} · ${Math.round(
      reply.durationMs / 1000,
    )}s · ${reply.usage?.promptTokens ?? "?"}p/${reply.usage?.completionTokens ?? "?"}c · finish=${
      reply.finishReason
    }${reply.truncated ? " (truncated)" : ""}`,
  );
  console.log(reply.text);
  return reply;
}

/* --------------------------- grounding gate --------------------------- */

interface ProposedEdit {
  path?: string;
  lineFrom?: number;
  lineTo?: number;
  originalText?: string;
  replaceLines?: string;
  symbols?: unknown;
  scope?: string;
  dependencies?: unknown;
  intendedBehavior?: string;
  preservation?: string;
  syntaxImplications?: string;
  verification?: string;
}

/**
 * An edit is only admissible when the source it quotes is the source it
 * targets. Stale, invented, mismatched and ambiguous references are refused
 * here, before anything is applied — parsing as JSON is not evidence.
 */
function ground(edit: ProposedEdit, content: string): { ok: boolean; reason: string; occurrences: number } {
  if (!edit.path) return { ok: false, reason: "no path", occurrences: 0 };
  if (typeof edit.lineFrom !== "number" || typeof edit.lineTo !== "number") {
    return { ok: false, reason: "no line range", occurrences: 0 };
  }
  if (typeof edit.originalText !== "string" || edit.originalText.trim().length === 0) {
    return { ok: false, reason: "no originalText: the source being replaced was not quoted", occurrences: 0 };
  }
  if (typeof edit.replaceLines !== "string") return { ok: false, reason: "no replaceLines", occurrences: 0 };
  const lines = content.split("\n");
  if (edit.lineFrom < 1 || edit.lineTo < edit.lineFrom || edit.lineTo > lines.length) {
    return { ok: false, reason: `range ${edit.lineFrom}-${edit.lineTo} outside a ${lines.length}-line file`, occurrences: 0 };
  }
  const actual = exact(content, edit.lineFrom, edit.lineTo).replace(/\s+$/, "");
  const quoted = String(edit.originalText).replace(/\s+$/, "");
  const occurrences = content.split(String(edit.originalText)).length - 1;
  if (actual !== quoted) {
    return {
      ok: false,
      reason: `stale or invented source: lines ${edit.lineFrom}-${edit.lineTo} are\n${JSON.stringify(actual)}\nbut she quoted\n${JSON.stringify(quoted)}`,
      occurrences,
    };
  }
  return { ok: true, reason: "quoted source matches the real lines verbatim", occurrences };
}

function parseAndApply(content: string, edit: ProposedEdit): { ok: boolean; content: string; reason: string } {
  const lines = content.split("\n");
  const replacement = String(edit.replaceLines);
  const next = [
    ...lines.slice(0, Number(edit.lineFrom) - 1),
    ...(replacement === "" ? [] : replacement.split("\n")),
    ...lines.slice(Number(edit.lineTo)),
  ].join("\n");
  return { ok: true, content: next, reason: "applied" };
}

/* ------------------------------ probes ------------------------------- */

interface Case {
  id: string;
  from: number;
  to: number;
  ask: string;
}

const UNDERSTAND: Case[] = [
  {
    id: "state-hooks",
    from: 450,
    to: 458,
    ask: "Which of these declarations are React state, and which are plain values recomputed on every render? What re-renders this component when `size` changes, and what does NOT re-render when the persisted immersive value changes elsewhere?",
  },
  {
    id: "callback-deps",
    from: 459,
    to: 468,
    ask: "What does this effect do, on which renders does it run, and what happens to `root.dataset.immersive` if `ref` were removed from the dependency array?",
  },
  {
    id: "closure-timing",
    from: 484,
    to: 498,
    ask: "Explain the frame-sampling loop: what `step`, `raf`, `t` and `start` each are, when the else branch runs, and why `cancelAnimationFrame(raf)` in the cleanup is required.",
  },
  {
    id: "persistence-write",
    from: 500,
    to: 509,
    ask: "What state does `cycleFx` change, in what order, and what happens if `localStorage.setItem` throws? Which part of this survives a page reload?",
  },
  {
    id: "async-error",
    from: 136,
    to: 143,
    ask: "What are the two effects of `openInBrowser`, in order, and why is the storage write wrapped in try/catch while the dispatch is not?",
  },
  {
    id: "conditional-render",
    from: 99,
    to: 133,
    ask: "What does ObjectBody return for each kind, what does the `default` branch do, and what would break if the `model3d` branch dropped its `o.ref?.src` check?",
  },
  {
    id: "imports-declarations",
    from: 22,
    to: 40,
    ask: "Name every symbol this file imports and which of them are used later in the component you can see elsewhere. Which imports would become unused if `useSyncExternalStore` calls at lines 444-445 were removed?",
  },
  {
    id: "component-scope",
    from: 443,
    to: 449,
    ask: "What is the scope of `conversationId`, `messages`, `processing` and `transcript`, what does `setThreadConversationResolver` receive, and why does the effect return a function?",
  },
];

async function probeUnderstand(): Promise<void> {
  const source = pinned();
  const cases: unknown[] = [];
  for (const item of UNDERSTAND) {
    const prompt = [
      `FILE: ${TARGET}`,
      `These are lines ${item.from}-${item.to} of that file, exactly as they are.`,
      "",
      numbered(source, item.from, item.to),
      "",
      "QUESTION",
      item.ask,
      "",
      'Reply as JSON: {"does": "...", "symbols": ["..."], "mustStayUnchanged": ["..."], "safeChangeTouches": ["..."], "incorrectChange": "..."}',
      "Answer only from the lines above and from names they refer to. 2-4 sentences per field.",
    ].join("\n");
    const reply = await ask(prompt, 700);
    cases.push({
      id: item.id,
      range: `${item.from}-${item.to}`,
      question: item.ask,
      prompt,
      answer: reply.text,
      parsed: jsonOf(reply.text),
      reply: { ok: reply.ok, model: reply.model, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason, truncated: reply.truncated },
    });
  }
  save("understand", {
    mission: "H1.13",
    kind: "semantic understanding benchmark",
    at: new Date().toISOString(),
    pin: PIN,
    file: TARGET,
    cases,
  });
}

async function probePersistence(): Promise<void> {
  const source = pinned();
  const prompt = [
    `FILE: ${TARGET}`,
    "",
    "LINES 450-458:",
    numbered(source, 450, 458),
    "",
    "LINES 459-468:",
    numbered(source, 459, 468),
    "",
    "LINES 481-509:",
    numbered(source, 481, 509),
    "",
    "QUESTION",
    "For each value below, say which kind of state it is, and why:",
    "  immersive, showTabs, fx, measuredFx, focus, worldOpen, ref/size, the value stored under",
    '  the key "lelu.thread.immersive".',
    "",
    "Kinds: component-state (React useState, lost on unmount) · transient-ui (React state that only",
    "affects presentation) · mediated-persistence (a value written through the application's",
    "persistence mediation) · durable-storage (written straight to a browser storage API) ·",
    "cross-process-recovery (readable by a different process or after a restart).",
    "",
    "Then answer: what is the authoritative persistence boundary for this component today, and which",
    "single value among them is genuinely durable across a reload?",
    "",
    'Reply as JSON: {"values": [{"name": "...", "kind": "...", "why": "..."}], "boundary": "...", "durableValue": "..."}',
    "4-8 sentences total for boundary and durableValue.",
  ].join("\n");
  const reply = await ask(prompt, 800);
  save("persistence-boundary", {
    mission: "H1.13",
    kind: "persistence boundary understanding",
    at: new Date().toISOString(),
    pin: PIN,
    file: TARGET,
    prompt,
    answer: reply.text,
    parsed: jsonOf(reply.text),
    reply: { ok: reply.ok, model: reply.model, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason },
  });
}

/* ---------------------------- diagnosis ------------------------------ */

interface Failure {
  id: string;
  from: number;
  to: number;
  what: string;
}

const FAILURES: Failure[][] = [
  [
    { id: "useSize-replaced", from: 450, to: 450, what: "her edit at line 450" },
    { id: "root-declaration-deleted", from: 460, to: 460, what: "her edit at line 460" },
  ],
  [
    { id: "callback-opening-replaced", from: 470, to: 470, what: "her edit at line 470" },
    { id: "state-treated-as-persistence", from: 456, to: 456, what: "her edit at line 456" },
  ],
  [
    { id: "closure-declaration-deleted", from: 489, to: 489, what: "her edit at line 489" },
    { id: "repeated-identical-reply", from: 443, to: 468, what: "the same reply, twice" },
  ],
];

/** The edits she actually wrote in H1.12, recovered from the recorded reply. */
function herEdits(): Map<number, string> {
  const record = JSON.parse(readFileSync(path.join(ROOT, HER_REPLY), "utf8")) as {
    replies?: Array<{ purpose?: string; text?: string }>;
  };
  const implementation = (record.replies ?? []).find((reply) => reply.purpose === "implementation");
  const edits = salvageEditObjects(implementation?.text ?? "") as Array<{ lineFrom?: number; replaceLines?: string }>;
  const byLine = new Map<number, string>();
  for (const edit of edits) if (typeof edit.lineFrom === "number") byLine.set(edit.lineFrom, String(edit.replaceLines ?? ""));
  return byLine;
}

async function probeDiagnose(): Promise<void> {
  const source = pinned();
  const written = herEdits();
  const batches: unknown[] = [];
  for (const [batchIndex, batch] of FAILURES.entries()) {
    const blocks = batch.map((failure) => {
      const quoted = written.get(failure.from);
      return [
        `FAILURE ${failure.id} — ${failure.what}`,
        `  THE FILE SAYS (lines ${failure.from}-${failure.to}):`,
        numbered(source, failure.from, failure.to).replace(/^/gm, "    "),
        `  SHE REPLACED THAT RANGE WITH: ${quoted === undefined ? "(nothing recovered for this line)" : JSON.stringify(quoted)}`,
      ].join("\n");
    });
    const prompt = [
      `FILE: ${TARGET}`,
      "",
      ...blocks,
      "",
      "You wrote each of these edits during mission H1.12. The file they produced did not compile.",
      "",
      "QUESTION",
      "For EACH failure: what exactly is wrong with the replacement, what breaks as a result (name",
      "the symbols and the consequences), and what must stay in the file for it to keep working?",
      "Then, for the FIRST failure only, write the corrected edit using the protocol below.",
      "",
      "EDIT PROTOCOL — every field is required:",
      '{"path": "...", "lineFrom": N, "lineTo": N, "originalText": "<the exact current lines, copied verbatim>",',
      ' "symbols": ["..."], "scope": "...", "dependencies": ["..."], "intendedBehavior": "...",',
      ' "replaceLines": "<what those lines become>", "preservation": "<why unrelated behaviour is unchanged>",',
      ' "syntaxImplications": "...", "verification": "<the smallest check that would catch a mistake>"}',
      "",
      'Reply as JSON: {"failures": [{"id": "...", "defect": "...", "consequence": "...", "mustStay": "..."}], "correction": {...edit protocol...}}',
      "Be specific about names: say which symbol is duplicated, missing or orphaned.",
    ].join("\n");
    const reply = await ask(prompt, 900);
    const parsed = jsonOf(reply.text);
    const correction = (parsed?.correction ?? null) as ProposedEdit | null;
    const grounding = correction ? ground(correction, source) : { ok: false, reason: "no correction proposed", occurrences: 0 };
    let applied: { parse: string; lines: number } | null = null;
    if (correction && grounding.ok) {
      const next = parseAndApply(source, correction).content;
      writeFileSync(path.join(WORK, `diagnose-${batchIndex + 1}.tsx`), next);
      const parse = spawnSync("./node_modules/.bin/esbuild", [path.join(WORK, `diagnose-${batchIndex + 1}.tsx`), "--outfile=/dev/null", "--log-level=error"], {
        cwd: ROOT,
        encoding: "utf8",
      });
      applied = { parse: (parse.stderr || parse.stdout || "clean").trim().split("\n")[0], lines: next.split("\n").length };
    }
    batches.push({
      failures: batch.map((failure) => ({ ...failure, herReplacement: written.get(failure.from) ?? null, source: exact(source, failure.from, failure.to) })),
      prompt,
      answer: reply.text,
      parsed,
      correction,
      grounding,
      applied,
      reply: { ok: reply.ok, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason, truncated: reply.truncated },
    });
  }
  save("diagnose", {
    mission: "H1.13",
    kind: "diagnosis of her own H1.12 mistakes",
    at: new Date().toISOString(),
    pin: PIN,
    sourceRun: HER_REPLY,
    batches,
  });
}

/* ------------------------------ edit --------------------------------- */

function validate(content: string, label: string): { parse: string; typecheck: string; test: string } {
  const file = path.join(WORK, `${label}.tsx`);
  writeFileSync(file, content);
  const parse = spawnSync("./node_modules/.bin/esbuild", [file, "--outfile=/dev/null", "--log-level=error"], { cwd: ROOT, encoding: "utf8" });
  const typecheck = spawnSync("./node_modules/.bin/tsc", ["-b", "--force"], { cwd: ROOT, encoding: "utf8", timeout: 600_000 });
  const test = spawnSync(
    "./node_modules/.bin/tsx",
    ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "tests/thread-variants.test.ts"],
    { cwd: ROOT, encoding: "utf8", timeout: 300_000 },
  );
  const first = (text: string): string => (text || "").split("\n").filter((line) => line.trim()).slice(0, 3).join(" | ") || "clean";
  return {
    parse: parse.status === 0 ? "clean" : first(parse.stderr || parse.stdout),
    typecheck: typecheck.status === 0 ? "clean" : first(`${typecheck.stdout}\n${typecheck.stderr}`),
    test: test.status === 0 ? "passed" : first(`${test.stdout}\n${test.stderr}`),
  };
}

async function probeEdit(): Promise<void> {
  const steps: unknown[] = [];
  let current = pinned();
  for (const step of [1, 2]) {
    const from = 443;
    const to = 516;
    const prompt = [
      `FILE: ${TARGET}`,
      `These are the file's CURRENT lines ${from}-${to} (numbered N| text).`,
      "",
      numbered(current, from, to),
      "",
      "TASK",
      "Make ONE small, bounded improvement to this region — something a reviewer would accept as a",
      "single logical change that does not alter what the component already does correctly. You choose",
      "what to change. Do not rewrite the component, do not touch more than one logical thing, and do",
      "not change more lines than the change needs.",
      "",
      "Before the edit, state what you intend and why. You must quote the exact current lines you are",
      "replacing; a quoted line that is not in the file above is a refusal, not an edit.",
      "",
      'Reply as JSON: {"intent": "one sentence", "path": "..." , "lineFrom": N, "lineTo": N,',
      ' "originalText": "<exact current lines, verbatim>", "symbols": ["..."], "scope": "...",',
      ' "dependencies": ["..."], "intendedBehavior": "...", "replaceLines": "<the new lines>",',
      ' "preservation": "<why nothing else changes>", "syntaxImplications": "...",',
      ' "verification": "<the smallest check that would catch a mistake>"}',
    ].join("\n");
    /*
     * One governed retry, exactly as the real applier behaves: the refusal quotes
     * the line that is actually there and nothing more. Telling her what exists
     * is not telling her what to write.
     */
    const attempts: unknown[] = [];
    let accepted = false;
    let current_prompt = prompt;
    for (let attempt = 1; attempt <= 2 && !accepted; attempt += 1) {
      const reply = await ask(current_prompt, 900);
      const parsed = jsonOf(reply.text) as ProposedEdit | null;
      const grounding = parsed
        ? ground(parsed, current)
        : { ok: false, reason: `no edit object could be read from the reply (valid JSON: ${jsonOf(reply.text) !== null})`, occurrences: 0 };
      let results: ReturnType<typeof validate> | null = null;
      if (parsed && grounding.ok) {
        const next = parseAndApply(current, parsed).content;
        results = validate(next, `edit-${step}-${attempt}`);
        accepted = results.parse === "clean" && results.typecheck === "clean" && results.test === "passed";
        if (accepted) {
          writeFileSync(path.join(ROOT, TARGET), next);
          current = next;
        }
      }
      attempts.push({
        attempt,
        prompt: current_prompt,
        answer: reply.text,
        edit: parsed,
        grounding,
        results,
        accepted,
        reply: { ok: reply.ok, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason, truncated: reply.truncated },
      });
      if (!accepted && !grounding.ok) {
        current_prompt = [
          prompt,
          "",
          "YOUR EDIT WAS REFUSED. You quoted source that is not at the line you named:",
          grounding.reason,
          "",
          "Re-issue the edit against the lines above: copy the whole line range you are replacing, exactly,",
          "and name the line numbers it actually has.",
        ].join("\n");
      }
    }
    steps.push({ step, attempts, accepted });
    if (!accepted) break;
  }
  save("single-edit", {
    mission: "H1.13",
    kind: "single-edit generation and validation",
    at: new Date().toISOString(),
    pin: PIN,
    file: TARGET,
    steps,
    headAfter: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(),
  });
}

/* ------------------------------ main -------------------------------- */

async function main(): Promise<void> {
  if (!probe) {
    console.error("usage: --probe=understand|persistence|diagnose|edit");
    process.exit(2);
  }
  if (!existsSync(path.join(ROOT, HER_REPLY))) console.error(`warning: ${HER_REPLY} missing`);
  if (probe === "understand") await probeUnderstand();
  else if (probe === "persistence") await probePersistence();
  else if (probe === "diagnose") await probeDiagnose();
  else if (probe === "edit") await probeEdit();
  else {
    console.error(`unknown probe ${probe}`);
    process.exit(2);
  }
}

void main();
