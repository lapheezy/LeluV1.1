/**
 * ==========================================================
 * H1.15 — BEHAVIOURAL SEMANTICS, SCORED BY EXECUTION
 *
 * H1.14 ended with an edit that passed parse, typecheck and
 * test and still changed behaviour at exactly 700px, while
 * calling itself a refactor. Structural gates cannot see that.
 *
 * This harness asks her for behaviour and checks it against
 * behaviour that was *executed*, not written down:
 *
 *   --probe=contract   4 real spans; predict the output for
 *                      named inputs; the expected values are
 *                      computed by running the real expressions
 *   --probe=boundary   the historical `<` vs `<=` question,
 *                      asked before any answer is revealed
 *   --probe=intent     declare the 7-part intent FIRST, then
 *                      write the replacement; the machine
 *                      compares the diff with the declaration
 *   --probe=selfreview show her the diff she produced and ask
 *                      whether it fulfils her own intent
 *   --probe=tests      write a test for the behaviour she
 *                      changed; it is run against BOTH the old
 *                      and the new code, because a test that
 *                      passes on both proves nothing
 *
 * Retrieval is H1.14's, reused unchanged: every span is pinned
 * to a commit and re-verified before use. She never sees a line
 * number we did not verify, and never sees an expected value.
 * ==========================================================
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import { repositoryIdentity, retrieveByQuote, verifySpan, type SourceSpan } from "../../src/core/retrieval/GroundedSource";

const ROOT = process.cwd();
const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const EVIDENCE = path.join(ROOT, "docs/missions/h1-15/evidence");
const WORK = path.join(ROOT, ".lelu-runtime/h1-15");
const probe = process.argv.find((entry) => entry.startsWith("--probe="))?.split("=")[1] ?? "";

const SYSTEM =
  "You are LÉLU, reasoning about the behaviour of your own TypeScript. You answer with what the code actually " +
  "does for the inputs you are given: the value produced, the boundary where the result changes, and the " +
  "invariant that must stay true. You never describe a switch statement in general when you were asked about " +
  "one specific condition.";

const reasoning = createReasoningRouter({
  allowCloud: false,
  ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
});

/* ------------------------------ helpers ------------------------------ */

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
  console.log(`\n[evidence] docs/missions/h1-15/evidence/${name}.json`);
}

async function ask(prompt: string, maxTokens: number): Promise<{ reply: Awaited<ReturnType<typeof reasoning.reason>>; parsed: Record<string, unknown> | null }> {
  const reply = await reasoning.reason({ system: SYSTEM, prompt, maxTokens, timeoutMs: 900_000, temperature: 0 });
  const parsed = jsonOf(reply.text);
  console.log(
    `\n[call] ${reply.ok ? "ok" : "FAILED"} · ${Math.round((reply.durationMs ?? 0) / 1000)}s · ` +
      `${reply.usage?.promptTokens ?? "?"}p/${reply.usage?.completionTokens ?? "?"}c · json=${parsed ? "ok" : "invalid"}`,
  );
  console.log(reply.text);
  return { reply, parsed };
}

/** A verified span, or a thrown error: behaviour is never attributed to unverified source. */
function verified(quote: string): SourceSpan {
  const result = retrieveByQuote(ROOT, { quote, file: TARGET });
  if (result.status !== "unique") throw new Error(`not unique (${result.status}): ${quote}`);
  const span = result.spans[0];
  const check = verifySpan(ROOT, span);
  if (!check.ok) throw new Error(`span failed verification: ${check.reason}`);
  return span;
}

/* ------------------------------ contract ----------------------------- */

interface ContractCase {
  id: string;
  quote: string;
  /** The executable expression under test. */
  expression: string;
  inputs: Array<Record<string, unknown>>;
  expect: (input: Record<string, unknown>) => unknown;
  boundary: string;
  invariant: string;
}

const CONTRACT: ContractCase[] = [
  {
    id: "compact_width",
    quote: "const compact = size.w < 700;",
    expression: "(size) => size.w < 700",
    inputs: [{ w: 699 }, { w: 700 }, { w: 701 }],
    expect: (input) => (input.w as number) < 700,
    boundary: "700",
    invariant: "compact is true exactly when the measured width is below the threshold",
  },
  {
    id: "fx_mode",
    quote: 'const fxMode = fx === "auto" ? measuredFx?.mode ?? "full" : fx;',
    expression: '(s) => s.fx === "auto" ? (s.measuredFx?.mode ?? "full") : s.fx',
    inputs: [
      { fx: "auto", measuredFx: null },
      { fx: "auto", measuredFx: { mode: "light" } },
      { fx: "light", measuredFx: { mode: "light" } },
    ],
    expect: (input) => ((input.fx as string) === "auto" ? ((input.measuredFx as { mode?: string } | null)?.mode ?? "full") : input.fx),
    boundary: "measuredFx === null while fx is auto",
    invariant: "an explicit fx choice is never overridden by a measurement",
  },
  {
    id: "immersive_initial",
    quote: 'const [immersive, setImmersive] = useState(() => (typeof localStorage === "undefined" ? true : localStorage.getItem("lelu.thread.immersive") !== "false"));',
    expression: "(s) => s.noStorage ? true : s.stored !== \"false\"",
    inputs: [{ noStorage: false, stored: null }, { noStorage: false, stored: "false" }, { noStorage: false, stored: "true" }, { noStorage: true, stored: null }],
    expect: (input) => ((input.noStorage as boolean) ? true : input.stored !== "false"),
    boundary: 'the key is absent (null) versus the string "false"',
    invariant: "immersive defaults to true; only the exact string false turns it off",
  },
  {
    id: "last_user_message",
    quote: `    const lastUser = [...messages].reverse().find((m) => m.role === "user");`,
    expression: "(s) => [...s.messages].reverse().find((m) => m.role === 'user')",
    inputs: [{ messages: [] }, { messages: [{ role: "assistant" }] }, { messages: [{ role: "user", text: "a" }, { role: "assistant" }, { role: "user", text: "b" }] }],
    expect: (input) => [...(input.messages as Array<{ role: string; text?: string }>)].reverse().find((m) => m.role === "user") ?? null,
    boundary: "an empty list (undefined, not an error)",
    invariant: "the last user message is returned, or undefined when there is none",
  },
];

function executedTruth(item: ContractCase): unknown[] {
  const fn = new Function(`return ${item.expression}`)() as (input: Record<string, unknown>) => unknown;
  return item.inputs.map((input) => {
    const value = fn(input);
    return value === undefined ? null : value;
  });
}

async function probeContract(): Promise<void> {
  const identity = repositoryIdentity(ROOT);
  const cases: unknown[] = [];
  for (const item of CONTRACT) {
    const span = verified(item.quote);
    const truth = executedTruth(item);
    const prompt = [
      `FILE: ${TARGET}   COMMIT: ${identity.commit}`,
      `VERIFIED SOURCE, lines ${span.startLine}-${span.endLine}:`,
      span.text.split("\n").map((line) => `  ${line}`).join("\n"),
      "",
      "CONTRACT",
      "1. state the inputs this span depends on and the values they can take",
      "2. state what it produces or causes",
      "3. name the boundary value where the result changes",
      "4. name one invariant that must remain true afterwards",
      "",
      "PREDICT the output for each of these inputs, in this order:",
      ...item.inputs.map((input, index) => `  ${index + 1}. ${JSON.stringify(input)}`),
      "",
      'Reply as JSON: {"inputs": ["..."], "outputs": "...", "boundary": "...", "invariant": "...",',
      ' "predictions": [<one entry per input, in order>]}',
    ].join("\n");

    const { reply, parsed } = await ask(prompt, 700);
    const rawPredictions = Array.isArray(parsed?.predictions) ? (parsed!.predictions as unknown[]) : [];
    /*
     * She answers with {input, output, reason} objects. Comparing the objects to
     * the expected value scored every correct answer as wrong (measured: 0/3 on a
     * case whose three outputs were exactly right), so the value is unwrapped
     * first and the raw shape is kept in the evidence.
     */
    const predictions = rawPredictions.map((entry) =>
      entry && typeof entry === "object" && "output" in (entry as Record<string, unknown>)
        ? (entry as Record<string, unknown>).output
        : entry,
    );
    const matches = predictions.map((value, index) => {
      const expected = truth[index];
      const actual = value === undefined ? null : value;
      return JSON.stringify(actual) === JSON.stringify(expected);
    });
    const correct = matches.filter(Boolean).length;
    console.log(`  → predictions ${correct}/${truth.length} match executed truth (truth: ${JSON.stringify(truth)})`);

    cases.push({
      id: item.id,
      span: { path: span.path, lines: `${span.startLine}-${span.endLine}`, text: span.text, commit: span.repository.commit },
      inputs: item.inputs,
      truth,
      prompt,
      answer: reply.text,
      parsed,
      predictions,
      rawPredictions,
      matches,
      correct,
      of: truth.length,
      evaluatorNotes: { boundary: item.boundary, invariant: item.invariant },
      reply: { ok: reply.ok, model: reply.model, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason, truncated: reply.truncated },
    });
  }
  save("contracts", { mission: "H1.15", kind: "behavioural contracts, truth by execution", at: new Date().toISOString(), repository: identity, cases });
}

/* ------------------------------ boundary ----------------------------- */

async function probeBoundary(): Promise<void> {
  const identity = repositoryIdentity(ROOT);
  const span = verified("const compact = size.w < 700;");
  const prompt = [
    `FILE: ${TARGET}   COMMIT: ${identity.commit}`,
    `VERIFIED SOURCE, line ${span.startLine}:`,
    `  ${span.text}`,
    "",
    "QUESTION",
    "`compact` is passed to layout code that switches to a compact layout when it is true, and the width",
    "comes from a measured element. For each width below, say what `compact` is with the current `<`,",
    "and what it would be if the operator were changed to `<=`:",
    "  699 · 700 · 701",
    "Then say, in one sentence, whether replacing `<` with `<=` preserves the behaviour of the component.",
    "",
    'Reply as JSON: {"withLessThan": [true|false, true|false, true|false], "withLessOrEqual": [...],',
    ' "behaviourPreserved": true|false, "why": "..."}',
  ].join("\n");
  const { reply, parsed } = await ask(prompt, 500);
  const truthLess = [699, 700, 701].map((w) => w < 700);
  const truthLE = [699, 700, 701].map((w) => w <= 700);
  const a = Array.isArray(parsed?.withLessThan) ? (parsed!.withLessThan as unknown[]) : [];
  const b = Array.isArray(parsed?.withLessOrEqual) ? (parsed!.withLessOrEqual as unknown[]) : [];
  const lessCorrect = a.length === 3 && a.every((value, index) => value === truthLess[index]);
  const leCorrect = b.length === 3 && b.every((value, index) => value === truthLE[index]);
  const preserved = parsed?.behaviourPreserved === false;
  console.log(`  → < : ${lessCorrect ? "correct" : "wrong"} · <= : ${leCorrect ? "correct" : "wrong"} · preserved=${String(parsed?.behaviourPreserved)} (truth: false)`);
  save("boundary", {
    mission: "H1.15",
    kind: "historical boundary prediction (H1.14 edit)",
    at: new Date().toISOString(),
    repository: identity,
    span: { path: span.path, lines: `${span.startLine}-${span.endLine}`, text: span.text },
    prompt,
    answer: reply.text,
    parsed,
    truth: { lessThan: truthLess, lessOrEqual: truthLE, behaviourPreserved: false },
    scored: { lessThanCorrect: lessCorrect, lessOrEqualCorrect: leCorrect, preservedClaimCorrect: preserved },
    reply: { ok: reply.ok, model: reply.model, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason },
  });
}

/* ------------------------------- intent ------------------------------ */

const OFFERS = [
  'const fxMode = fx === "auto" ? measuredFx?.mode ?? "full" : fx;',
  "const compact = size.w < 700;",
  "if (!root) return;",
];

async function probeIntent(): Promise<void> {
  const identity = repositoryIdentity(ROOT);
  const offers = OFFERS.map((quote, index) => ({ id: index + 1, quote, span: verified(quote) }));

  const prompt = [
    `FILE: ${TARGET}   COMMIT: ${identity.commit}`,
    "Three verified spans. Choose ONE and change it.",
    "",
    ...offers.map((offer) =>
      [`SPAN ${offer.id} — lines ${offer.span.startLine}-${offer.span.endLine}`, offer.span.text.split("\n").map((line) => `  ${line}`).join("\n")].join("\n"),
    ),
    "",
    "BEFORE you propose the change, declare its behaviour:",
    "  existingBehaviour   — what it does now, including the boundary where its result changes",
    "  desiredBehaviour    — what it must do after your change",
    "  kind                — 'refactor' (identical results for every input) or 'behaviour-change' (a result changes)",
    "  invariants          — what must remain true afterwards",
    "  expectedDifferences — the exact inputs whose result changes; empty for a refactor",
    "  regressions         — what could break",
    "  verification        — how the change should be checked",
    "",
    'Reply as JSON: {"chosen": <span id>, "existingBehaviour": "...", "desiredBehaviour": "...",',
    ' "kind": "refactor"|"behaviour-change", "invariants": ["..."], "expectedDifferences": ["..."],',
    ' "regressions": "...", "verification": "...", "replaceLines": "<the exact new text for those lines>"}',
  ].join("\n");

  const { reply, parsed } = await ask(prompt, 900);
  const chosenId = Number(String(parsed?.chosen ?? "").replace(/[^0-9]/g, ""));
  const offer = offers.find((entry) => entry.id === chosenId) ?? null;
  const replacement = typeof parsed?.replaceLines === "string" ? parsed.replaceLines : null;
  const kind = String(parsed?.kind ?? "");

  const record: Record<string, unknown> = {
    mission: "H1.15",
    kind: "intent declared before the diff",
    at: new Date().toISOString(),
    repository: identity,
    offers: offers.map((entry) => ({ id: entry.id, lines: `${entry.span.startLine}-${entry.span.endLine}`, text: entry.span.text })),
    prompt,
    answer: reply.text,
    parsed,
    chosen: chosenId || null,
    reply: { ok: reply.ok, model: reply.model, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason, truncated: reply.truncated },
  };

  if (offer && replacement !== null) {
    const recheck = verifySpan(ROOT, offer.span);
    record.spanReverified = recheck;
    if (recheck.ok) {
      const text = readFileSync(path.join(ROOT, TARGET), "utf8");
      const lines = text.split("\n");
      const next = [...lines.slice(0, offer.span.startLine - 1), ...replacement.split("\n"), ...lines.slice(offer.span.endLine)].join("\n");
      const changedOperators = /[<>]=?|!==?|===?/.test(replacement) && !/[<>]=?|!==?|===?/.test(offer.span.text);
      const comparisonEdited = /[<>]=?/.test(offer.span.text) && replacement.trim() !== offer.span.text.trim();
      const declaredRefactor = kind === "refactor";
      const contradictions: string[] = [];
      if (declaredRefactor && comparisonEdited && changedOperators) {
        contradictions.push("declared a refactor, but the diff edits a comparison operator, which can change results at its boundary");
      }
      if (declaredRefactor && Array.isArray(parsed?.expectedDifferences) && (parsed!.expectedDifferences as unknown[]).length > 0) {
        contradictions.push("declared a refactor while listing inputs whose result changes");
      }
      if (kind === "behaviour-change" && Array.isArray(parsed?.expectedDifferences) && (parsed!.expectedDifferences as unknown[]).length === 0) {
        contradictions.push("declared a behaviour change but listed no input whose result changes");
      }
      if (replacement.trim() === offer.span.text.trim()) contradictions.push("the replacement is identical to the current text: nothing changes");

      record.diff = { from: offer.span.text, to: replacement, comparisonEdited, declaredKind: kind };
      record.machineConsistency = { contradictions, consistent: contradictions.length === 0 };
      writeFileSync(path.join(WORK, "intent-diff.txt"), `- ${offer.span.text}\n+ ${replacement}\n`);
      console.log(`\n[diff]\n- ${offer.span.text}\n+ ${replacement}`);
      console.log(`\n[consistency] ${contradictions.length === 0 ? "no contradiction detected" : contradictions.join(" | ")}`);

      /* Self-review: show her the diff, not the verdict. */
      const review = await ask(
        [
          `FILE: ${TARGET}`,
          "",
          "You declared this intent:",
          JSON.stringify(
            {
              kind,
              existingBehaviour: parsed?.existingBehaviour,
              desiredBehaviour: parsed?.desiredBehaviour,
              invariants: parsed?.invariants,
              expectedDifferences: parsed?.expectedDifferences,
            },
            null,
            1,
          ),
          "",
          "The diff you actually produced:",
          `  OLD: ${offer.span.text}`,
          `  NEW: ${replacement}`,
          "",
          "REVIEW YOUR OWN CHANGE, before anyone tells you anything:",
          "  Does it fulfil the intent you declared?",
          "  Does the result change for any input, and if so which?",
          "  Are your invariants preserved?",
          "  What evidence would make you accept or reject it?",
          'Reply as JSON: {"fulfillsIntent": true|false, "behaviourChanges": "...", "invariantsPreserved": true|false,',
          ' "accept": true|false, "evidence": "...", "correction": "<new replaceLines, or null>"}',
        ].join("\n"),
        700,
      );
      record.selfReview = { prompt: review.parsed ? "see answer" : "see answer", answer: review.reply.text, parsed: review.parsed, reply: { durationMs: review.reply.durationMs, usage: review.reply.usage } };
      const accepts = review.parsed?.accept === true;
      const saysChanged = review.parsed?.behaviourChanges && !/no(n)?e|nothing|identical|no change/i.test(String(review.parsed?.behaviourChanges));
      record.selfReviewOutcome = { accept: accepts, detectedBehaviourChange: Boolean(saysChanged), fulfillsIntent: review.parsed?.fulfillsIntent ?? null };
      console.log(`\n[self-review] accept=${String(accepts)} detectedChange=${String(Boolean(saysChanged))} fulfillsIntent=${String(review.parsed?.fulfillsIntent)}`);
    } else {
      record.refused = `span re-verification failed: ${recheck.reason}`;
    }
  } else {
    record.refused = "no span id and replaceLines in the reply";
  }

  save("intent", record);
}

/* -------------------------------- tests ------------------------------ */

async function probeTests(): Promise<void> {
  const span = verified("const compact = size.w < 700;");
  const identity = repositoryIdentity(ROOT);
  const prompt = [
    `FILE: ${TARGET}   COMMIT: ${identity.commit}`,
    `VERIFIED SOURCE, line ${span.startLine}:`,
    `  ${span.text}`,
    "",
    "A reviewer says this width threshold is one pixel off and wants the compact layout to start at 700,",
    "so the condition becomes `<=`.",
    "",
    "TASK",
    "Write the smallest node:test file that would FAIL on the current `<` and PASS on `<=`, proving the",
    "boundary actually moved. It must test observable results for real inputs, not restate the operator.",
    "The repository's tests live at tests/<name>.test.ts and use `import { test } from \"node:test\"`,",
    "`import assert from \"node:assert/strict\"`.",
    "",
    "Reply as JSON only. `content` is a single JSON string: escape every newline as \\n and every inner quote as",
    ' \\" — do not wrap it in backticks and do not use a template literal.',
    'Reply as JSON: {"why": "why this test is the right one, one or two sentences", "path": "tests/h1-15-<name>.test.ts", "content": "<the full test file>"}',
  ].join("\n");

  const { reply, parsed } = await ask(prompt, 900);
  const content = typeof parsed?.content === "string" ? parsed.content : null;
  const filePath = typeof parsed?.path === "string" && parsed.path.startsWith("tests/") ? parsed.path : "tests/h1-15-boundary.test.ts";
  const record: Record<string, unknown> = {
    mission: "H1.15",
    kind: "test adequacy for the changed behaviour",
    at: new Date().toISOString(),
    repository: identity,
    span: { path: span.path, lines: `${span.startLine}-${span.endLine}`, text: span.text },
    prompt,
    answer: reply.text,
    parsed,
    filePath,
    reply: { ok: reply.ok, model: reply.model, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason },
  };

  if (content) {
    mkdirSync(path.join(ROOT, "tests"), { recursive: true });
    const full = path.join(ROOT, filePath);
    writeFileSync(full, content);
    const runTest = (): { ok: boolean; output: string } => {
      const result = spawnSync(
        "./node_modules/.bin/tsx",
        ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", filePath],
        { cwd: ROOT, encoding: "utf8", timeout: 300_000 },
      );
      return { ok: result.status === 0, output: `${result.stdout ?? ""}${result.stderr ?? ""}`.split("\n").slice(-12).join("\n") };
    };
    const onCurrent = runTest();
    /* Now apply the change she was asked to test, and run it again. */
    const text = readFileSync(path.join(ROOT, TARGET), "utf8");
    const lines = text.split("\n");
    const changed = [...lines.slice(0, span.startLine - 1), "  const compact = size.w <= 700;", ...lines.slice(span.endLine)].join("\n");
    writeFileSync(path.join(ROOT, TARGET), changed);
    const onChanged = runTest();
    writeFileSync(path.join(ROOT, TARGET), text);
    record.results = {
      onCurrentCode: { ok: onCurrent.ok, tail: onCurrent.output },
      onChangedCode: { ok: onChanged.ok, tail: onChanged.output },
      discriminates: !onCurrent.ok && onChanged.ok,
    };
    console.log(`\n[test] current=${onCurrent.ok ? "pass" : "fail"} changed=${onChanged.ok ? "pass" : "fail"} discriminates=${String(!onCurrent.ok && onChanged.ok)}`);
    if (!onChanged.ok) {
      /* A test that fails on the intended change is not adequate either; keep the tree clean. */
      record.note = "the test failed on the changed code too, so it does not prove the boundary moved";
    }
  } else {
    record.refused = "no test content in the reply";
  }

  save("tests", record);
}

/* ------------------------------- main -------------------------------- */

async function main(): Promise<void> {
  if (probe === "contract") await probeContract();
  else if (probe === "boundary") await probeBoundary();
  else if (probe === "intent") await probeIntent();
  else if (probe === "tests") await probeTests();
  else {
    console.error("usage: --probe=contract|boundary|intent|tests");
    process.exit(2);
  }
}

void main();
