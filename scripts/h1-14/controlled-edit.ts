/**
 * ==========================================================
 * H1.14 — ONE EDIT, GROUNDED BY THE SYSTEM, WRITTEN BY HER
 *
 * H1.13 failed at arithmetic: she quoted the right text and
 * named the wrong line, twice. So the system names the line
 * here, and only the line: three spans are retrieved and
 * verified unique in the current commit, and she chooses one
 * and writes what it should become.
 *
 * What the system does NOT do: interpret the code, choose
 * which span is worth changing, or write the replacement.
 *
 * Before mutating, the span is verified AGAIN against the
 * working tree — commit, file digest, and the exact text at
 * those lines. A stale span is refused, not renumbered.
 *
 * Then, in order: esbuild parse, `tsc -b --force`, and the
 * most relevant behavioural test. The file is only written if
 * all three pass; otherwise the tree is left untouched.
 *
 *   ./node_modules/.bin/tsx scripts/h1-14/controlled-edit.ts
 * ==========================================================
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import { repositoryIdentity, retrieveByQuote, verifySpan, type SourceSpan } from "../../src/core/retrieval/GroundedSource";

const ROOT = process.cwd();
const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const WORK = path.join(ROOT, ".lelu-runtime/h1-14");

/** Three real spans, each verified unique inside this file at this commit. */
const OFFERS = [
  "const compact = size.w < 700;",
  'const fxMode = fx === "auto" ? measuredFx?.mode ?? "full" : fx;',
  'const [focus, setFocus] = useState<string | null>(null);',
];

const SYSTEM =
  "You are LÉLU editing your own TypeScript. The system has already verified exactly which lines you are " +
  "changing and shown you their text — you do not need to count lines. You say what you intend, and you " +
  "write the replacement for those lines only.";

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

function run(label: string, args: string[], timeout: number): { ok: boolean; status: number | null; first: string } {
  const result = spawnSync(args[0], args.slice(1), { cwd: ROOT, encoding: "utf8", timeout });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  const first = output.split("\n").find((line) => line.trim().length > 0) ?? "clean";
  return { ok: result.status === 0, status: result.status, first: `${label}: ${result.status === 0 ? "clean" : first.slice(0, 240)}` };
}

function replaceWithin(text: string, span: SourceSpan, replacement: string): string {
  const lines = text.split("\n");
  return [
    ...lines.slice(0, span.startLine - 1),
    ...(replacement === "" ? [] : replacement.split("\n")),
    ...lines.slice(span.endLine),
  ].join("\n");
}

async function main(): Promise<void> {
  const reasoning = createReasoningRouter({
    allowCloud: false,
    ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
  });
  const identity = repositoryIdentity(ROOT);

  const offers = OFFERS.map((quote, index) => {
    const result = retrieveByQuote(ROOT, { quote, file: TARGET });
    if (result.status !== "unique") throw new Error(`offer ${index + 1} is not unique: ${result.status}`);
    return { id: index + 1, quote, span: result.spans[0] };
  });

  const prompt = [
    `REPOSITORY: ${identity.commit}`,
    `FILE: ${TARGET}`,
    "",
    "These spans were retrieved from the file and verified unique at this commit. Each one is shown with its",
    "real lines and exact text; you do not need to count anything.",
    "",
    ...offers.map((offer) =>
      [
        `SPAN ${offer.id} — lines ${offer.span.startLine}-${offer.span.endLine}`,
        offer.span.text.split("\n").map((line) => `  ${line}`).join("\n"),
      ].join("\n"),
    ),
    "",
    "TASK",
    "Choose ONE span and make ONE small, bounded improvement to it that a reviewer would accept as a single",
    "logical change. Keep the component's existing behaviour intact unless the change is what improves it.",
    "",
    'Reply as JSON: {"chosen": <span id>, "intent": "what you are changing and why, one or two sentences",',
    ' "replaceLines": "<the exact text those lines should become; no line numbers>",',
    ' "preservation": "why nothing else in the file changes behaviour",',
    ' "verification": "the smallest check that would catch a mistake in this edit"}',
  ].join("\n");

  /* One governed retry: a refusal names what was wrong, never what to write. */
  const attempts: unknown[] = [];
  let reply = await reasoning.reason({ system: SYSTEM, prompt, maxTokens: 700, timeoutMs: 900_000, temperature: 0 });
  let parsed = jsonOf(reply.text);
  let chosenId = Number(String(parsed?.chosen ?? "").replace(/[^0-9]/g, ""));
  let offer = offers.find((entry) => entry.id === chosenId) ?? null;
  let replacement = typeof parsed?.replaceLines === "string" ? parsed.replaceLines : null;
  const logCall = (): void => {
    console.log(`\n[call] ${reply.ok ? "ok" : "FAILED"} · ${Math.round((reply.durationMs ?? 0) / 1000)}s · ${reply.usage?.promptTokens ?? "?"}p/${reply.usage?.completionTokens ?? "?"}c · json=${parsed ? "ok" : "invalid"}`);
    console.log(reply.text);
  };
  logCall();
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const noop = offer !== null && replacement !== null && replacement.trim() === offer.span.text.trim();
    attempts.push({
      attempt,
      chosen: chosenId || null,
      intent: parsed?.intent ?? null,
      replaceLines: replacement,
      noop,
      reply: { ok: reply.ok, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason },
    });
    if (attempt === 2 || (offer && replacement !== null && !noop)) break;
    const problem = !offer
      ? "the reply did not name a span id between 1 and 3"
      : replacement === null
        ? "the reply gave no replaceLines"
        : "replaceLines is identical to the text it replaces, so nothing changes";
    console.log(`\n[retry] ${problem}`);
    reply = await reasoning.reason({
      system: SYSTEM,
      prompt: [prompt, "", "YOUR REPLY WAS REFUSED:", problem, "", "Answer again, with the change you actually intend."].join("\n"),
      maxTokens: 700,
      timeoutMs: 900_000,
      temperature: 0,
    });
    parsed = jsonOf(reply.text);
    chosenId = Number(String(parsed?.chosen ?? "").replace(/[^0-9]/g, ""));
    offer = offers.find((entry) => entry.id === chosenId) ?? null;
    replacement = typeof parsed?.replaceLines === "string" ? parsed.replaceLines : null;
    logCall();
  }

  const outcome: Record<string, unknown> = {
    mission: "H1.14",
    kind: "controlled single edit",
    at: new Date().toISOString(),
    repository: identity,
    file: TARGET,
    offers: offers.map((entry) => ({ id: entry.id, lines: `${entry.span.startLine}-${entry.span.endLine}`, text: entry.span.text })),
    prompt,
    answer: reply.text,
    parsed,
    attempts,
    chosen: chosenId || null,
    reply: { ok: reply.ok, model: reply.model, durationMs: reply.durationMs, usage: reply.usage, finishReason: reply.finishReason, truncated: reply.truncated },
  };

  if (!offer || replacement === null) {
    outcome.refused = parsed ? "the reply did not choose a span and give replaceLines" : "the reply was not usable JSON";
    console.log(`\n[refused] ${outcome.refused}`);
  } else {
    /* Re-validate against the working tree immediately before mutating. */
    const recheck = verifySpan(ROOT, offer.span);
    outcome.spanReverified = recheck;
    if (!recheck.ok) {
      outcome.refused = `span re-verification failed (${recheck.status}): ${recheck.reason}`;
      console.log(`\n[refused] ${outcome.refused}`);
    } else {
      const target = path.join(ROOT, TARGET);
      const original = readFileSync(target, "utf8");
      const next = replaceWithin(original, offer.span, replacement);
      mkdirSync(WORK, { recursive: true });
      writeFileSync(path.join(WORK, "controlled-edit.tsx"), next);
      /*
       * The candidate is validated AT THE REAL PATH.
       *
       * A copy under .lelu-runtime is outside the tsconfig, so `tsc -b` would
       * report clean without ever parsing it — a check that cannot fail is not
       * a check. The file is written, checked, and restored if anything fails.
       */
      writeFileSync(target, next);
      const parse = run("parse", ["./node_modules/.bin/esbuild", TARGET, "--outfile=/dev/null", "--log-level=error"], 120_000);
      const typecheck = run("typecheck", ["./node_modules/.bin/tsc", "-b", "--force"], 600_000);
      const test = run(
        "test",
        ["./node_modules/.bin/tsx", "--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "tests/thread-variants.test.ts"],
        300_000,
      );
      outcome.validation = { parse: parse.first, typecheck: typecheck.first, test: test.first, validatedAt: "real path, tsconfig in scope" };
      const accepted = parse.ok && typecheck.ok && test.ok;
      outcome.accepted = accepted;
      if (accepted) {
        outcome.applied = `lines ${offer.span.startLine}-${offer.span.endLine} replaced; file kept`;
        console.log(`\n[applied] ${outcome.applied}`);
      } else {
        writeFileSync(target, original);
        outcome.applied = "restored: a check failed, the tree was put back";
        console.log(`\n[not applied] ${parse.first} | ${typecheck.first} | ${test.first}`);
      }
    }
  }

  mkdirSync(path.join(ROOT, "docs/missions/h1-14/evidence"), { recursive: true });
  writeFileSync(path.join(ROOT, "docs/missions/h1-14/evidence/controlled-edit.json"), JSON.stringify(outcome, null, 1));
  console.log("\n[evidence] docs/missions/h1-14/evidence/controlled-edit.json");
}

void main();
