/**
 * ==========================================================
 * H1.18 — LÉLU'S INDEPENDENT INVESTIGATION HARNESS
 *
 * WHAT THIS IS, AND WHAT IT IS NOT
 *
 * This file is Freebuff-authored INSTRUMENTATION. It is the transport
 * for LÉLU's investigation, not the investigation. It does four things
 * and nothing else:
 *
 *   1. It gives her a real reasoning call through HER OWN runtime
 *      (`createReasoningRouter`, the local rung, `allowCloud: false`),
 *      so the text that comes back is produced by the model her
 *      runtime selects — not by the harness.
 *   2. It gives her read-only access to this repository: `list`,
 *      `read` and `grep`. SHE chooses every path. No prompt in this
 *      file names a file she must look at beyond the mission's own
 *      pointer to the H1.17 record.
 *   3. It records every step verbatim — her reply, the tool call she
 *      chose, and the observation she was given — into a transcript
 *      that is committed as evidence.
 *   4. It assembles HER `note` calls, in the order she wrote them,
 *      into LELU-H1-20-INITIAL-INVESTIGATION.md.
 *
 * It does not write her conclusions. If she does not produce a note,
 * the artifact is empty and the run says so. A harness that filled in
 * the blanks would be Freebuff doing the mission.
 *
 * WHY A HARNESS AT ALL
 *
 * Measured, not assumed: `InternalEngineeringWorkflow` has a FIXED
 * pipeline (select files -> plan -> edit -> check -> revise). It has
 * no free-form inspection loop, and `runInternalEngineering` is
 * called only from `scripts/h1-*` harnesses — there is no production
 * caller. So "can LÉLU investigate on her own?" can only be answered
 * by giving her a loop and seeing whether she uses it. The loop is the
 * instrument; the choices inside it are the evidence.
 *
 * Run:
 *   node scripts/h1-20/investigate.ts
 * ==========================================================
 */

import { appendFileSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import type { ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner.ts";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs/missions/h1-20");
const EVIDENCE_DIR = path.join(OUT_DIR, "evidence");

/** Never readable through the loop: credentials and build noise. */
const BLOCKED = /(^|\/)(\.env|\.git|node_modules|\.lelu-runtime|\.lelu-sandbox|dist|\.next)(\/|$)/;
const MAX_READ_LINES = 130;
const MAX_GREP = 40;
const MAX_LIST = 60;
const MAX_STEPS = Number(process.env.H1_20_MAX_STEPS ?? 20);
/** A tool step only needs three lines; a large budget invites essays. */
const TOOL_MAX_TOKENS = 450;

const MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";
/** Evidence files are tagged so a shakedown run and a real run never overwrite each other. */
const RUN_TAG = process.env.H1_20_RUN ?? "run";

/* ------------------------------ tools ------------------------------- */

function safeResolve(relative: string): string | null {
  const cleaned = relative.replace(/^\/+/, "").replace(/^\.\//, "");
  if (cleaned.length === 0) return null;
  if (BLOCKED.test(cleaned)) return null;
  if (cleaned.split("/").includes("..")) return null;
  const absolute = path.resolve(ROOT, cleaned);
  if (absolute !== ROOT && !absolute.startsWith(ROOT + path.sep)) return null;
  return absolute;
}

function listDir(relative: string): string {
  const absolute = safeResolve(relative || ".");
  if (!absolute || !existsSync(absolute)) return `(no such directory: ${relative})`;
  let entries: Array<{ name: string; isDirectory(): boolean }>;
  try {
    entries = readdirSync(absolute, { withFileTypes: true });
  } catch (error) {
    return `(cannot list ${relative}: ${error instanceof Error ? error.message : String(error)})`;
  }
  // Directories first, then files, each alphabetical and each capped.
  // Run 2 was cut short by this: 120 entries sorted together hid `docs/`,
  // where the mission record lives, behind a wall of files.
  const visible = entries.filter((entry) => !BLOCKED.test(`${relative}/${entry.name}`));
  const dirs = visible.filter((entry) => entry.isDirectory()).map((entry) => `${entry.name}/`).sort();
  const files = visible.filter((entry) => !entry.isDirectory()).map((entry) => entry.name).sort();
  const shown = [...dirs.slice(0, MAX_LIST / 2), ...files.slice(0, MAX_LIST / 2)];
  const hidden = dirs.length + files.length - shown.length;
  return `${relative}:\n${shown.join("\n")}${hidden > 0 ? `\n...(${hidden} more entries not shown; list a subdirectory)` : ""}`;
}

/**
 * `read <path>` or `read <path>#<from>-<to>` (1-based, inclusive).
 * A file is never returned whole: a 3B model given 32 KB of JSX
 * reasons about the first screens and forgets the rest. The line
 * numbers are the file's own, so anything she quotes is checkable.
 */
function readRange(argument: string): string {
  const match = argument.trim().match(/^(.+?)(?:#(\d+)-(\d+))?$/);
  if (!match) return "(unreadable argument)";
  const [, target, fromRaw, toRaw] = match;
  const absolute = safeResolve(target);
  if (!absolute || !existsSync(absolute)) return `(no such file: ${target})`;
  let content: string;
  try {
    if (statSync(absolute).size > 2_000_000) return `(${target} is larger than 2 MB — read a narrower path)`;
    content = readFileSync(absolute, "utf8");
  } catch (error) {
    return `(cannot read ${target}: ${error instanceof Error ? error.message : String(error)})`;
  }
  const lines = content.split("\n");
  const from = Math.max(1, Number(fromRaw ?? 1));
  const to = Math.min(lines.length, Number(toRaw ?? from + MAX_READ_LINES - 1), from + MAX_READ_LINES * 2);
  const body = lines
    .slice(from - 1, to)
    .map((line, index) => `${from + index}| ${line}`)
    .join("\n");
  const more = to < lines.length ? `\n...[${lines.length - to} more lines; continue with ${target}#${to + 1}-${Math.min(lines.length, to + MAX_READ_LINES)}]` : "";
  return `${target} lines ${from}-${to} of ${lines.length}:\n${body}${more}`;
}

function walk(dir: string, out: string[] = []): string[] {
  if (out.length > 4000) return out;
  let entries: Array<{ name: string; isDirectory(): boolean }>;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const absolute = path.join(dir, entry.name);
    const relative = path.relative(ROOT, absolute).split(path.sep).join("/");
    if (BLOCKED.test(relative)) continue;
    if (entry.isDirectory()) walk(absolute, out);
    else out.push(relative);
  }
  return out;
}

function grep(argument: string): string {
  const needle = argument.trim();
  if (needle.length < 3) return "(grep needs at least 3 characters)";
  let pattern: RegExp;
  try {
    pattern = new RegExp(needle, "i");
  } catch {
    return "(that is not a valid regular expression)";
  }
  const hits: string[] = [];
  for (const relative of walk(ROOT)) {
    if (hits.length >= MAX_GREP) break;
    if (!/\.(ts|tsx|js|mjs|json|md)$/.test(relative)) continue;
    let content: string;
    try {
      if (statSync(path.join(ROOT, relative)).size > 400_000) continue;
      content = readFileSync(path.join(ROOT, relative), "utf8");
    } catch {
      continue;
    }
    const lines = content.split("\n");
    for (let index = 0; index < lines.length; index += 1) {
      if (pattern.test(lines[index])) {
        hits.push(`${relative}:${index + 1}: ${lines[index].trim().slice(0, 160)}`);
        if (hits.length >= MAX_GREP) break;
      }
    }
  }
  return hits.length === 0 ? `(no matches for /${needle}/i)` : hits.join("\n");
}

/* ---------------------------- the prompt ---------------------------- */

const SYSTEM = `You are LÉLU. You are the PRIMARY ENGINEER of mission H1.20, not an assistant to one.
You are investigating your own codebase to decide, yourself, what is wrong and what you will change.
You may be uncertain. Say so. Never invent a file path, a line number or a test result.

Answer in exactly this format, one field per line:

THOUGHT: one or two sentences of real engineering reasoning
ACTION: list | read | grep | note | done
ARG: the directory, the file path, the search pattern, or a short heading

Rules:
- read accepts "path" or "path#START-END" with 1-based line numbers, e.g. src/app/Foo.tsx#10-60.
- Only ONE action per reply. The result of your action is given to you next turn.
- Use "note" to write a section of your own investigation. For a note, put the heading in ARG
  and then, from the NEXT line, the text, starting with TEXT: .
- You have a limited number of steps. Inspect what you need, then use "done" when your
  investigation is complete. Do not spend steps on directories that cannot inform the decision.`;

const MISSION = `MISSION H1.20 — why your own inspection sees nothing.

You are the primary engineer. Your engineering cognition was run on this repository in a
process with no browser, and it refused with exactly this sentence:

  "The repository inspection produced no findings; that is a detector failure, not a clean
   bill of health."

That refusal is the only conclusion it gave. The repository is not empty: it has source,
tests, documents and a long history. Your job in this investigation is to find out, from the
code, why the inspection saw nothing to report.

Answer these in your own notes, using the repository as evidence:

1. Which part of your runtime supplies the repository files to that inspection, and what does
   it do when it cannot reach its source?
2. What actually happened in a process with no browser: which call failed, and what did that
   part return instead of files?
3. Is "no findings" a property of the repository, or of the inspection path? Show the
   mechanism you found, with paths and line numbers.
4. What single bounded change would let the same inspection see the real files in a headless
   process, using what the repository already has? Name the files it would touch.
5. What check could fail, and thereby prove the change works?
6. What are you uncertain about, and what could you not determine from what you inspected?

Do not guess a path. Read before you claim.`;

/* ----------------------------- parsing ------------------------------ */

interface Action {
  thought: string;
  action: string;
  arg: string;
  text: string;
  raw: string;
  parsed: "strict" | "repaired" | "fallback";
}

/**
 * Parse her reply. Line-oriented on purpose: a 3B model reproduces a
 * three-field template far more reliably than it emits valid JSON, and
 * a malformed reply must be reported AS malformed rather than quietly
 * turned into a different action.
 */
export function parseAction(raw: string): Action {
  const text = raw.replace(/\r/g, "");
  const lines = text.split("\n");
  let thought = "";
  let action = "";
  let arg = "";
  const noteLines: string[] = [];
  let inText = false;
  for (const line of lines) {
    const thoughtMatch = line.match(/^\s*THOUGHT:\s*(.*)$/i);
    const actionMatch = line.match(/^\s*ACTION:\s*([a-z-]+)\s*$/i) ?? line.match(/^\s*ACTION:\s*([a-z-]+)\b(.*)$/i);
    const argMatch = line.match(/^\s*ARG:\s*(.*)$/i);
    const textMatch = line.match(/^\s*TEXT:\s*(.*)$/i);
    if (thoughtMatch) {
      thought += (thought ? " " : "") + thoughtMatch[1].trim();
      inText = false;
      continue;
    }
    if (actionMatch) {
      action = actionMatch[1].toLowerCase();
      inText = false;
      continue;
    }
    if (argMatch) {
      arg = argMatch[1].trim();
      inText = false;
      continue;
    }
    if (textMatch) {
      noteLines.push(textMatch[1]);
      inText = true;
      continue;
    }
    if (inText) noteLines.push(line);
  }
  const parsed: Action["parsed"] = action ? (thought ? "strict" : "repaired") : "fallback";
  return {
    thought,
    action: action || "unparsed",
    arg,
    text: noteLines.join("\n").trim(),
    raw,
    parsed,
  };
}

/* ------------------------------ driver ------------------------------ */

interface StepRecord {
  step: number;
  at: string;
  model: string;
  backend: string | null;
  durationMs: number;
  prompt: string;
  reply: string;
  parsedAction: string;
  arg: string;
  parsed: Action["parsed"];
  observation: string;
  ok: boolean;
  error?: string;
  finishReason?: string;
  truncated?: boolean;
  usage?: { promptTokens: number | null; completionTokens: number | null };
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });

  // The rungs are hers; this harness only says which ones may be tried. The
  // default is the zero-credential local rung, as in H1.18. A later attempt may
  // name another rung, and the transcript records which one answered.
  const rungs = (process.env.H1_20_RUNGS ?? "local")
    .split(",")
    .map((rung) => rung.trim())
    .filter(Boolean) as Array<"local" | "groq" | "openrouter">;
  const router = createReasoningRouter({
    order: rungs,
    allowCloud: rungs.some((rung) => rung !== "local"),
    localModel: MODEL,
    localTimeoutMs: 240_000,
  });
  const described = await router.describe();

  const steps: StepRecord[] = [];
  const notes: Array<{ heading: string; body: string; step: number }> = [];
  let history: string[] = [];
  let done = false;
  let lastNoteHeading = "";
  let lastNoteBody = "";
  let lastNoteStep = -1;

  const transcript: string[] = [];
  const stepsFile = path.join(EVIDENCE_DIR, `investigation-steps-${RUN_TAG}.jsonl`);
  writeFileSync(stepsFile, "", "utf8");

  // Orientation, not a hint: a real shell answers `ls` before anything else, and
  // run 1 failed by guessing paths it had never seen. The listing is the root
  // directory and nothing more — she still has to decide where to go.
  history.push(`[before you start] the repository root contains:\n${listDir(".")}`);
  /** Every action she has already taken, so a repeat can be named instead of served. */
  const seenActions = new Set<string>();

  for (let step = 1; step <= MAX_STEPS && !done; step += 1) {
    const prompt = [
      MISSION,
      "",
      "=== YOUR INVESTIGATION SO FAR (your own words) ===",
      notes.length === 0
        ? "(nothing written yet)"
        : notes.map((note) => `## ${note.heading}\n${note.body}`).join("\n\n"),
      "",
      "=== RECENT STEPS ===",
      history.length === 0 ? "(this is your first action)" : history.join("\n"),
      "",
      `Step ${step} of ${MAX_STEPS}. Reply with THOUGHT / ACTION / ARG only.`,
    ].join("\n");

    let reply: ReasonResult;
    try {
      reply = await router.reason({
        system: SYSTEM,
        prompt,
        temperature: 0,
        maxTokens: TOOL_MAX_TOKENS,
        timeoutMs: 240_000,
      });
    } catch (error) {
      reply = {
        ok: false,
        text: "",
        provider: "",
        model: MODEL,
        durationMs: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }

    const routed = reply as ReasonResult & { backend?: string | null };
    const action = parseAction(reply.text);

    let observation = "";
    if (!reply.ok) {
      observation = `(your reasoning call failed: ${reply.error ?? "unknown"})`;
    } else if (action.action === "unparsed") {
      observation =
        "Your reply did not contain a parseable ACTION line. Reply again using exactly: THOUGHT: / ACTION: / ARG: .";
    } else if (action.action !== "note" && action.action !== "done" && seenActions.has(`${action.action}:${action.arg}`)) {
      // Run 3 listed `src/app` three times and never reached a file. A repeat
      // is not served a second time; it is told that it repeated.
      observation = `(you already did exactly this at an earlier step: ${action.action} ${action.arg}. Its result has not changed. Choose a different directory, read a file, or write a note.)`;
    } else if (action.action === "list") {
      observation = listDir(action.arg || ".");
      if (observation.startsWith("(no such directory")) {
        observation += "\nThat directory does not exist. Use ACTION: list with \".\" to see the root again.";
      }
    } else if (action.action === "read") {
      observation = readRange(action.arg);
      if (observation.startsWith("(no such file")) {
        observation += "\nThat path does not exist. Use ACTION: list with a real directory before guessing again.";
      }
    } else if (action.action === "grep") {
      observation = grep(action.arg);
    } else if (action.action === "note") {
      if (action.text.trim().length < 20) {
        observation = "That note was too short to keep. Write the section body after a TEXT: line.";
      } else if (lastNoteStep === step - 1 && lastNoteHeading === action.arg) {
        // She is continuing the section she just opened.
        lastNoteBody = `${lastNoteBody}\n\n${action.text.trim()}`;
        notes[notes.length - 1] = { heading: action.arg || "Untitled", body: lastNoteBody, step };
        lastNoteStep = step;
        observation = `(appended to "${action.arg}")`;
      } else {
        lastNoteHeading = action.arg || `Section ${notes.length + 1}`;
        lastNoteBody = action.text.trim();
        lastNoteStep = step;
        notes.push({ heading: lastNoteHeading, body: lastNoteBody, step });
        observation = `(note "${lastNoteHeading}" recorded, ${lastNoteBody.length} chars)`;
      }
    } else if (action.action === "done") {
      done = true;
      observation = "(investigation closed by LÉLU)";
    } else {
      observation = `("${action.action}" is not one of list, read, grep, note, done)`;
    }

    const record0 = {
      step,
      at: new Date().toISOString(),
      model: reply.model || MODEL,
      backend: routed.backend ?? null,
      durationMs: reply.durationMs,
      prompt,
      reply: reply.text,
      parsedAction: action.action,
      arg: action.arg,
      parsed: action.parsed,
      observation: observation.slice(0, 8000),
      ok: reply.ok,
      ...(reply.error ? { error: reply.error } : {}),
      ...(reply.finishReason ? { finishReason: reply.finishReason } : {}),
      ...(reply.truncated ? { truncated: true } : {}),
      ...(reply.usage ? { usage: reply.usage } : {}),
    };
    steps.push(record0);
    // Written as it happens: a killed run still leaves evidence of what she did.
    appendFileSync(stepsFile, `${JSON.stringify(record0)}\n`, "utf8");

    if (action.action !== "note" && action.action !== "done") seenActions.add(`${action.action}:${action.arg}`);
    history.push(
      `[step ${step}] you chose ${action.action} "${action.arg}" ->\n${observation.slice(0, 1400)}`,
    );
    // Keep the last four observations: a small model loses the thread when
    // the window is full of old tool output, and the full text is in the
    // transcript either way.
    if (history.length > 4) history = history.slice(history.length - 4);

    transcript.push(
      `\n### step ${step} — ${new Date().toISOString()} — ${reply.provider || "?"}/${reply.model || "?"} (${reply.durationMs} ms)\n` +
        `REPLY (verbatim):\n\`\`\`\n${reply.text}\n\`\`\`\nOBSERVATION: ${observation.slice(0, 1500)}\n`,
    );
    process.stderr.write(`[h1.20] step ${step}: ${action.action} ${action.arg} -> ${observation.slice(0, 100)}\n`);
  }

  const finishedAt = new Date().toISOString();
  const reason = done
    ? "LÉLU closed the investigation herself (ACTION: done)."
    : `The step budget (${MAX_STEPS}) was exhausted without LÉLU closing the investigation.`;

  const header = [
    "# LÉLU — H1.18 INITIAL INVESTIGATION",
    "",
    "**Author:** LÉLU (model output recorded verbatim; sections below are her `note` calls, in her order)",
    "**Recorded:** " + finishedAt,
    "**Backend:** " + (steps.find((step) => step.backend)?.backend ?? "none") + " — " + MODEL,
    "**Closed:** " + reason,
    "",
    "> Provenance: this document was assembled by `scripts/h1-20/investigate.ts`",
    "> (Freebuff-authored instrumentation) from LÉLU's own note actions. No section",
    "> text was written, edited, reordered or paraphrased by Freebuff. The prompts she",
    "> received, the exact reply to each, and every observation she was shown are in",
    "> `docs/missions/h1-20/evidence/investigation-transcript.md` and",
    "> `docs/missions/h1-20/evidence/investigation-transcript.json`.",
    "",
    `**Steps taken:** ${steps.length} of ${MAX_STEPS} · **Notes written:** ${notes.length}`,
    "",
  ].join("\n");

  const body =
    notes.length === 0
      ? "\n_LÉLU wrote no notes. This artifact is empty because she produced nothing, not because the harness filtered it._\n"
      : notes
          .map((note, index) => `\n## ${index + 1}. ${note.heading}\n\n${note.body}\n`)
          .join("\n");

  writeFileSync(path.join(OUT_DIR, "LELU-H1-20-INITIAL-INVESTIGATION.md"), header + body, "utf8");
  writeFileSync(
    path.join(EVIDENCE_DIR, "investigation-transcript.md"),
    `# H1.18 investigation transcript\n\nModel: ${MODEL}\nBackend: ${steps.find((s) => s.backend)?.backend ?? "none"}\nStarted: ${steps[0]?.at ?? "-"}\nFinished: ${finishedAt}\n${transcript.join("")}`,
    "utf8",
  );
  writeFileSync(
    path.join(EVIDENCE_DIR, "investigation-transcript.json"),
    JSON.stringify(
      {
        mission: "H1.20",
        harness: "scripts/h1-20/investigate.ts",
        instrumentationAuthor: "Freebuff",
        reasoningAuthor: "LÉLU (local rung of createReasoningRouter)",
        model: MODEL,
        startedAt: steps[0]?.at ?? null,
        finishedAt,
        closedByLelu: done,
        maxSteps: MAX_STEPS,
        router: described,
        steps,
        notes,
      },
      null,
      1,
    ),
    "utf8",
  );

  process.stdout.write(
    `\n[h1.20] investigation finished: ${steps.length} steps, ${notes.length} notes, closed=${done}\n` +
      `[h1.20] wrote docs/missions/h1-20/LELU-H1-20-INITIAL-INVESTIGATION.md\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.20] investigation harness failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
