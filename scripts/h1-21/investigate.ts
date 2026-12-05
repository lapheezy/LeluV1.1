/**
 * ==========================================================
 * H1.21 — HER INVESTIGATION, WITH CONVERGENCE ENFORCED
 *
 * Freebuff-authored INSTRUMENTATION. It transports her investigation; it
 * does not perform it. Every path, every read, every note and every
 * hypothesis below is chosen by the model her own runtime selects.
 *
 * WHAT H1.20 MEASURED, AND WHAT CHANGED BECAUSE OF IT
 *
 * H1.20 ran this loop twice on a real filesystem and she wrote zero notes
 * both times:
 *
 *   local 3B — read `.inspect.mjs`, then repeated that same read seven
 *              times. The harness DETECTED the repeat, described it, and
 *              executed the same read again. Nothing forced a new action.
 *   groq     — grepped the whole tree; the first 40 hits were all
 *              `.agents/skills/*.md`, so the source she needed never
 *              appeared. The tool answered with the walk order of the
 *              filesystem, which is not relevance.
 *
 * So the fixes are mechanical and visible, not prompt spells:
 *
 *   1. SEARCH IS RANKED (WorkspaceRepository.search): her own src/ first,
 *      tests next, documentation last; per-file cap; the TRUE total is
 *      reported when the answer is truncated. `slop` directories
 *      (.agents, .claude, node_modules, build output) are not searched.
 *   2. A REPEAT IS REFUSED, NOT RE-SERVED. An identical action is not
 *      executed again; the observation says so and names what she may do
 *      instead. Three consecutive refusals end the run as STALLED — an
 *      honest outcome, not a forced conclusion.
 *   3. CLOSING NEEDS EVIDENCE. `done` is refused while she has written no
 *      note, and refused while a note cites a path she never read in this
 *      run. That is what stops a conclusion built on invented files.
 *   4. HYPOTHESES ARE TRACKED. `hypothesize` records a claim with the
 *      files it rests on; the prompt carries them back so she can compare
 *      rather than restate.
 *
 * Nothing here supplies an answer. The mission text is HER OWN objective,
 * read from her cognition's output (`docs/missions/h1-21/evidence/
 * chosen-objective-after.txt`), not written by this file.
 *
 * RESUME: every step is appended to `.mission/h1-21/investigation-state.json`
 * as it happens. A killed run resumes from that file with `--resume`.
 *
 * Run:
 *   npx tsx scripts/h1-21/investigate.ts --tag=main [--resume] [--steps=16]
 * ==========================================================
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import type { ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner.ts";
import { installWorkspace } from "../../src/core/selfdev/headlessWorkspace.ts";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs/missions/h1-21");
const EVIDENCE_DIR = path.join(OUT_DIR, "evidence");
const STATE_DIR = path.join(ROOT, ".mission", "h1-21");

function flag(name: string, fallback: string): string {
  const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}
const TAG = flag("tag", "main");
const MAX_STEPS = Number(flag("steps", process.env.H1_21_MAX_STEPS ?? "16"));
const RESUME = process.argv.includes("--resume");
const STATE_FILE = path.join(STATE_DIR, `investigation-${TAG}.json`);
const MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";
const TOOL_MAX_TOKENS = 500;
/** Three refusals in a row is a stall, not a strategy. */
const MAX_CONSECUTIVE_REPEATS = 3;

const { repository } = installWorkspace(ROOT);

/* ------------------------------ state -------------------------------- */

interface Note {
  heading: string;
  body: string;
  step: number;
}
interface Hypothesis {
  claim: string;
  files: string[];
  status: "open" | "supported" | "refuted";
  step: number;
}
interface StepRecord {
  step: number;
  at: string;
  model: string;
  backend: string | null;
  durationMs: number;
  prompt: string;
  reply: string;
  action: string;
  arg: string;
  observation: string;
  ok: boolean;
  refused: boolean;
  error?: string;
}

interface State {
  tag: string;
  objective: string;
  step: number;
  notes: Note[];
  hypotheses: Hypothesis[];
  history: string[];
  seen: string[];
  readPaths: string[];
  /** Paths whose matching lines a search displayed in this run. */
  seenPaths: string[];
  steps: StepRecord[];
  repeats: number;
  closed: boolean;
  closeReason: string | null;
}

function loadObjective(): string {
  const file = path.join(EVIDENCE_DIR, "chosen-objective-after.txt");
  if (!existsSync(file)) return "";
  return readFileSync(file, "utf8").trim();
}

function freshState(objective: string): State {
  return {
    tag: TAG,
    objective,
    step: 0,
    notes: [],
    hypotheses: [],
    history: [],
    seen: [],
    readPaths: [],
    seenPaths: [],
    steps: [],
    repeats: 0,
    closed: false,
    closeReason: null,
  };
}

function save(state: State): void {
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 1), "utf8");
}

/* ------------------------------ tools -------------------------------- */

const MAX_READ_LINES = 130;

async function listDir(relative: string): Promise<string> {
  const target = relative.trim() || ".";
  const entries = await repository.entries(target);
  if (!entries) return `(no such directory: ${target})`;
  const dirs = entries.dirs.map((name) => `${name}/`);
  const files = entries.files.slice(0, 30);
  const hiddenFiles = entries.files.length - files.length;
  return `${target}: ${dirs.length} director(ies), ${entries.files.length} file(s)\n${[...dirs, ...files].join("\n")}${
    hiddenFiles > 0 ? `\n...(${hiddenFiles} more files not shown; read a file or search instead of listing)` : ""
  }`;
}

async function readRange(argument: string): Promise<{ text: string; path: string | null }> {
  const match = argument.trim().match(/^(.+?)(?:#(\d+)-(\d+))?$/);
  if (!match) return { text: "(unreadable argument)", path: null };
  const [, target, fromRaw, toRaw] = match;
  const content = await repository.read(target);
  if (content === null) {
    return { text: `(no such file: ${target} — it does not exist in the workspace, or it is outside it)`, path: null };
  }
  const lines = content.split("\n");
  const from = Math.max(1, Number(fromRaw ?? 1));
  const to = Math.min(lines.length, Number(toRaw ?? from + MAX_READ_LINES - 1), from + MAX_READ_LINES * 2);
  const body = lines
    .slice(from - 1, to)
    .map((line, index) => `${from + index}| ${line}`)
    .join("\n");
  const more =
    to < lines.length
      ? `\n...[${lines.length - to} more lines; continue with ${target}#${to + 1}-${Math.min(lines.length, to + MAX_READ_LINES)}]`
      : "";
  return { text: `${target} lines ${from}-${to} of ${lines.length}:\n${body}${more}`, path: path.posix.normalize(target) };
}

/**
 * `search <pattern>` or `search <pattern> | <directory>`.
 *
 * Quotes and shell habits are tolerated because a model writes them
 * (`"pattern" | src`), but a scope that is not a real directory is REFUSED
 * rather than silently ignored: H1.20's run searched `src/.. | grep -R` and
 * was told "no matches", which reads as "nothing exists" when the truth is
 * "that is not a directory".
 */
function parseSearchArg(argument: string): { pattern: string; scope: string | null; error: string | null } {
  const cleaned = argument.replace(/^[\s"'`]+|[\s"'`]+$/g, "");
  const parts = cleaned
    .split("|")
    .map((part) => part.trim().replace(/^["'`]+|[\s"'`]+$/g, ""))
    .filter((part) => part.length > 0);
  const pattern = parts[0] ?? "";
  const scopeRaw = parts[1] ?? "";
  // A trailing shell habit (", ", "), -n .) is not a directory.
  const scope = scopeRaw.split(/\s+/)[0] ?? "";
  return { pattern, scope: scope.length > 0 ? scope : null, error: null };
}

async function searchTree(argument: string): Promise<{ text: string; paths: string[] }> {
  const { pattern, scope } = parseSearchArg(argument);
  if (!pattern || pattern.replace(/["'`]/g, "").length < 3) {
    return { text: '(search needs a pattern of at least 3 characters; use: search <pattern> | <directory>)', paths: [] };
  }
  const cleanPattern = pattern.replace(/^["'`]+|[\s"'`]+$/g, "");
  if (scope && !(await repository.exists(scope))) {
    return {
      text: `(scope "${scope}" is not a directory in this workspace. Search without a scope, or use one that exists, e.g. | src or | src/core)`,
      paths: [],
    };
  }
  const result = await repository.search(cleanPattern, { ...(scope ? { under: scope } : {}), limit: 30, perFile: 4 });
  if (result.total === 0) {
    return { text: `(no matches for /${cleanPattern}/i${scope ? ` under ${scope}` : ""})`, paths: [] };
  }
  const lines = result.hits.map((hit) => `${hit.path}:${hit.line}: ${hit.text}`);

  // FOLLOWING THE EVIDENCE. A hit is a location, and the next step from a
  // location is to read it. H1.20's results named files and no more, so she
  // searched again instead of looking.
  const byFile = new Map<string, { first: number; last: number }>();
  for (const hit of result.hits) {
    const seen = byFile.get(hit.path);
    byFile.set(hit.path, { first: seen ? Math.min(seen.first, hit.line) : hit.line, last: seen ? Math.max(seen.last, hit.line) : hit.line });
  }
  const follow = [...byFile.entries()].map(
    ([file, span]) => `-> read ${file}#${Math.max(1, span.first - 12)}-${span.last + 12}`,
  );

  return {
    text: [
      `${result.total} match(es) in ${result.files} file(s)${scope ? ` under ${scope}` : ""}; showing ${lines.length}, best-ranked first:`,
      ...lines,
      ...(result.truncated ? ["(truncated: narrow it with a scope, e.g. \"pattern | src/core\")"] : []),
      "",
      "These are LOCATIONS. Read one before searching again:",
      ...follow,
    ].join("\n"),
    paths: [...byFile.keys()],
  };
}

/** Paths a note claims. Anything here must have been read in THIS run. */
function citedPaths(text: string): string[] {
  const matches = text.match(/\b(?:src|tests|plugins|scripts)\/[A-Za-z0-9_@+.\/-]+\.(?:ts|tsx|mjs|js)\b/g) ?? [];
  return [...new Set(matches.map((entry) => path.posix.normalize(entry)))];
}

/**
 * Read her reply.
 *
 * Measured, not assumed: gpt-oss-120b writes `ACTION:` at the end of the
 * THOUGHT line ("…storage APIs. ACTION: search"), and sometimes puts the ARG
 * value on the following line. A line-anchored regex consumed the ACTION into
 * the THOUGHT and reported three consecutive `unparsed` replies that were, in
 * fact, well-formed intentions. Fields are therefore located anywhere in the
 * text, and the LAST occurrence wins: a model that thinks out loud before
 * committing should not have its first guess executed.
 */
function parseReply(raw: string): { thought: string; action: string; arg: string; textBody: string } {
  const text = raw.replace(/\r/g, "").replace(/\*\*/g, "");

  const actionMatches = [...text.matchAll(/\bACTION\s*:\s*([a-zA-Z-]+)/g)];
  const action = (actionMatches.at(-1)?.[1] ?? "unparsed").toLowerCase();

  const argMatches = [...text.matchAll(/\bARG\s*:\s*([^\n]*)/g)];
  let arg = (argMatches.at(-1)?.[1] ?? "").trim().replace(/^["'`]+|["'`]+$/g, "");
  if (arg.length === 0 && argMatches.length > 0) {
    // The value may sit on the next line (a wrapped ARG).
    const after = text.slice((argMatches.at(-1)?.index ?? 0) + (argMatches.at(-1)?.[0].length ?? 0)).split("\n");
    arg = (after.find((line) => line.trim().length > 0) ?? "").trim();
  }

  const textIndex = text.search(/\bTEXT\s*:/i);
  const textBody = textIndex >= 0 ? text.slice(textIndex).replace(/^TEXT\s*:\s*/i, "").trim() : "";

  const firstAction = actionMatches[0]?.index ?? text.length;
  const thought = text
    .slice(0, firstAction)
    .replace(/^THOUGHT\s*:\s*/i, "")
    .trim()
    .replace(/\s+/g, " ");

  return { thought, action, arg, textBody };
}

/* ---------------------------- the prompt ----------------------------- */

const SYSTEM = `You are LÉLU. You are the PRIMARY ENGINEER of mission H1.21, not an assistant to one.
You are investigating your own codebase to reach a defensible conclusion about the objective below.
You may be uncertain. Say so. Never invent a file path, a line number or a result: anything you cite
must be something you read in this run, and you will not be allowed to close while that is untrue.

Answer in exactly this format, one field per line:

THOUGHT: one or two sentences of real engineering reasoning
ACTION: list | read | search | note | hypothesize | done
ARG: the directory, the file path, the search pattern, the note heading, or the conclusion

Rules:
- read accepts "path" or "path#START-END" with 1-based line numbers, e.g. src/app/Foo.tsx#10-60.
- search accepts "pattern" or "pattern|directory" to scope it. Results are ranked: your own source first.
- Only ONE action per reply. The result of your action is given to you next turn.
- A REPEATED action is refused, not re-served. Do something different.
- hypothesize records a claim: put a one-line claim in ARG. It is kept with the files you have read.
- note: put the heading in ARG, then from the NEXT line the body, starting with TEXT: .
- done: put your one-sentence conclusion in ARG. Requires at least one note, and every path you cite
  must have been read in this run.
- You have a limited number of steps. Inspect what you need, then close with a defensible conclusion.`;

function mission(objective: string): string {
  return `MISSION H1.21 — the objective YOU selected.

Your own engineering cognition inspected the real repository and chose this objective, in your own
words (verbatim, from your cognition's output):

  ${objective || "(her cognition produced no objective — there is nothing to investigate)"}

Establish, from the code itself:
1. Where exactly the current behaviour lives, with paths and line numbers you have read.
2. What the owner of that behaviour already provides, and whether it can carry the change you proposed.
3. What the smallest correct change is, and which files it touches.
4. What would break, and what check would prove the change works.
5. What you are uncertain about.

Do not guess a path. Read before you claim.`;
}

/* ------------------------------ driver ------------------------------- */

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  mkdirSync(STATE_DIR, { recursive: true });

  const objective = loadObjective();
  if (objective.length < 20) {
    throw new Error(
      "No objective from her own cognition exists at docs/missions/h1-21/evidence/chosen-objective-after.txt; refusing to supply one on her behalf.",
    );
  }

  let state: State;
  if (RESUME && existsSync(STATE_FILE)) {
    state = JSON.parse(readFileSync(STATE_FILE, "utf8")) as State;
    // A state file written by an earlier build may predate a field.
    state.seenPaths ??= [];
    state.hypotheses ??= [];
    if (state.objective !== objective) {
      throw new Error("The stored investigation was about a different objective; refusing to resume across objectives.");
    }
    process.stderr.write(`[h1.21] resuming at step ${state.step} with ${state.notes.length} note(s)\n`);
  } else {
    state = freshState(objective);
    state.history.push(`[before you start] the repository root contains:\n${await listDir(".")}`);
  }

  const rungs = flag("rungs", process.env.H1_21_RUNGS ?? "local")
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

  const stepsFile = path.join(EVIDENCE_DIR, `investigation-${TAG}.jsonl`);
  const transcript: string[] = [];

  let done = state.closed;
  let closeReason = state.closeReason;

  for (let step = state.step + 1; step <= MAX_STEPS && !done; step += 1) {
    // How long has it been since she looked at anything? A search costs a step
    // and establishes nothing on its own.
    let trailingSearches = 0;
    for (let index = state.steps.length - 1; index >= 0; index -= 1) {
      if (state.steps[index].action === "search") trailingSearches += 1;
      else break;
    }
    const prompt = [
      mission(state.objective),
      "",
      "=== YOUR NOTES SO FAR (your own words) ===",
      state.notes.length === 0 ? "(nothing written yet)" : state.notes.map((note) => `## ${note.heading}\n${note.body}`).join("\n\n"),
      "",
      "=== HYPOTHESES YOU HAVE RECORDED ===",
      state.hypotheses.length === 0
        ? "(none yet)"
        : state.hypotheses.map((hypothesis) => `- [${hypothesis.status}] ${hypothesis.claim}`).join("\n"),
      "",
      "=== RECENT STEPS ===",
      state.history.length === 0 ? "(this is your first action)" : state.history.join("\n"),
      "",
      `Step ${step} of ${MAX_STEPS}. Notes written: ${state.notes.length}. You cannot close this investigation
until you have read the code and recorded what you found.`,
      ...(trailingSearches >= 3
        ? [`You have run ${trailingSearches} searches since your last read. Search locates a place; reading establishes what is there. Read one of the candidates before searching again.`]
        : []),
      "Reply with THOUGHT / ACTION / ARG only.",
    ].join("\n");

    let reply: ReasonResult;
    try {
      reply = await router.reason({ system: SYSTEM, prompt, temperature: 0, maxTokens: TOOL_MAX_TOKENS, timeoutMs: 240_000 });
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
    const { thought, action, arg, textBody } = parseReply(reply.text);

    let observation = "";
    let refused = false;

    if (!reply.ok) {
      observation = `(your reasoning call failed: ${reply.error ?? "unknown"})`;
    } else if (action === "unparsed") {
      observation = "Your reply contained no parseable ACTION line. Reply again using exactly: THOUGHT: / ACTION: / ARG: .";
    } else if (action !== "note" && action !== "done" && action !== "hypothesize" && state.seen.includes(`${action}:${arg}`)) {
      // REFUSED, not re-served: executing it again is what produced seven
      // identical reads in H1.20.
      refused = true;
      state.repeats += 1;
      observation = `REFUSED: you already did exactly "${action} ${arg}". It is not executed again and its result has not changed.
Choose a genuinely different action: read a specific file, search with a narrower pattern, record a hypothesis, or write a note.`;
      if (state.repeats >= MAX_CONSECUTIVE_REPEATS) {
        done = true;
        closeReason = `STALLED — the same action was refused ${state.repeats} times in a row; the run was ended rather than given a conclusion it had not reached.`;
      }
    } else {
      if (action === "list") {
        observation = await listDir(arg);
      } else if (action === "read") {
        const read = await readRange(arg);
        observation = read.text;
        if (read.path) {
          state.readPaths.push(read.path);
        }
      } else if (action === "search") {
        const found = await searchTree(arg);
        observation = found.text;
        // A hit line was displayed, so the path is grounded evidence too —
        // not the same as having read the file, but it is not an invention.
        state.seenPaths.push(...found.paths);
      } else if (action === "note") {
        if (textBody.length < 20) {
          observation = "That note was too short to keep. Write the body after a TEXT: line.";
        } else {
          const heading = arg || `Section ${state.notes.length + 1}`;
          state.notes.push({ heading, body: textBody, step });
          observation = `(note "${heading}" recorded, ${textBody.length} chars)`;
        }
      } else if (action === "hypothesize") {
        if (arg.length < 10) {
          observation = "A hypothesis needs a claim of at least 10 characters in ARG.";
        } else {
          state.hypotheses.push({ claim: arg, files: [...new Set(state.readPaths)], status: "open", step });
          observation = `(hypothesis recorded; it rests on ${new Set(state.readPaths).size} read file(s))`;
        }
      } else if (action === "done") {
        if (state.notes.length === 0) {
          refused = true;
          observation = `REFUSED: you cannot close an investigation in which you recorded no finding. Write at least one note (ACTION: note, ARG: heading, then TEXT: body) before closing.`;
        } else {
          const grounded = new Set([...state.readPaths, ...state.seenPaths]);
          const unread = [...new Set(state.notes.flatMap((note) => citedPaths(note.body)))].filter(
            (cited) => !grounded.has(cited),
          );
          if (unread.length > 0) {
            refused = true;
            observation = `REFUSED: your notes cite ${unread.length} path(s) you never read in this run:\n${unread.join("\n")}\nRead each one, or correct the note so it cites only what you actually inspected.`;
          } else {
            done = true;
            closeReason = `CLOSED BY LÉLU — ${arg || "(no conclusion given in ARG)"}`;
            observation = "(investigation closed by LÉLU)";
          }
        }
      } else {
        observation = `"${action}" is not one of list, read, search, note, hypothesize, done.`;
      }

      if (!refused && action !== "note" && action !== "done" && action !== "hypothesize") {
        state.seen.push(`${action}:${arg}`);
      }
      if (!refused) state.repeats = 0;
    }

    state.step = step;
    const record: StepRecord = {
      step,
      at: new Date().toISOString(),
      model: reply.model || MODEL,
      backend: routed.backend ?? null,
      durationMs: reply.durationMs,
      prompt,
      reply: reply.text,
      action,
      arg,
      observation: observation.slice(0, 8000),
      ok: reply.ok,
      refused,
      ...(reply.error ? { error: reply.error } : {}),
    };
    state.steps.push(record);
    appendFileSync(stepsFile, `${JSON.stringify(record)}\n`, "utf8");
    save(state);

    state.history.push(`[step ${step}] you chose ${action} "${arg}" ->\n${observation.slice(0, 1400)}`);
    if (state.history.length > 6) state.history = state.history.slice(state.history.length - 6);

    transcript.push(
      `\n### step ${step} — ${record.at} — ${reply.provider || "?"}/${reply.model || "?"} (${reply.durationMs} ms)\n` +
        `THOUGHT (verbatim): ${thought || "(none)"}\nREPLY (verbatim):\n\`\`\`\n${reply.text}\n\`\`\`\nOBSERVATION: ${observation.slice(0, 1500)}\n`,
    );
    process.stderr.write(`[h1.21] step ${step}: ${action} ${arg} -> ${observation.slice(0, 90)}\n`);
  }

  state.closed = done;
  state.closeReason = closeReason;
  save(state);

  const finishedAt = new Date().toISOString();
  const closedByHer = done && (closeReason ?? "").startsWith("CLOSED BY LÉLU");

  const header = [
    "# LÉLU — H1.21 INVESTIGATION (her own objective)",
    "",
    "**Author:** LÉLU (model output recorded verbatim; the sections below are her `note` calls, in her order)",
    `**Recorded:** ${finishedAt}`,
    `**Backend:** ${state.steps.find((step) => step.backend)?.backend ?? "none"} — ${MODEL}`,
    `**Objective:** from her cognition, verbatim — ${state.objective}`,
    `**Closed:** ${closeReason ?? "no — the run ended without a close"} (${closedByHer ? "by her" : "not by her"})`,
    "",
    "> Provenance: assembled by `scripts/h1-21/investigate.ts` (Freebuff instrumentation) from her own",
    "> `note` and `hypothesize` actions. No section text was written or altered by Freebuff. Every prompt,",
    "> reply and observation is in `docs/missions/h1-21/evidence/investigation-*.json[l]`.",
    "",
    `**Steps:** ${state.steps.length} · **Notes:** ${state.notes.length} · **Hypotheses:** ${state.hypotheses.length}`,
    "",
  ].join("\n");

  const body = state.notes.length === 0
    ? "\n_LÉLU wrote no notes. This artifact is empty because she produced nothing, not because the harness filtered it._\n"
    : state.notes.map((note, index) => `\n## ${index + 1}. ${note.heading}\n\n${note.body}\n`).join("\n");

  const hypotheses = state.hypotheses.length === 0
    ? ""
    : `\n## Hypotheses she recorded\n\n${state.hypotheses.map((hypothesis) => `- [${hypothesis.status}] ${hypothesis.claim}`).join("\n")}\n`;

  writeFileSync(path.join(OUT_DIR, "LELU-H1-21-INVESTIGATION.md"), header + body + hypotheses, "utf8");
  writeFileSync(
    path.join(EVIDENCE_DIR, `investigation-${TAG}.json`),
    JSON.stringify(
      {
        mission: "H1.21",
        phase: 3,
        harness: "scripts/h1-21/investigate.ts",
        instrumentationAuthor: "Freebuff",
        reasoningAuthor: "LÉLU (her own reasoning router)",
        objectiveSource: "her cognition — chosen-objective-after.txt",
        model: MODEL,
        router: described,
        closedByHer,
        closeReason,
        state,
      },
      null,
      1,
    ),
    "utf8",
  );
  writeFileSync(
    path.join(EVIDENCE_DIR, `investigation-${TAG}-transcript.md`),
    `# H1.21 investigation transcript\n\nModel: ${MODEL}\nBackend: ${state.steps.find((s) => s.backend)?.backend ?? "none"}\n${transcript.join("")}`,
    "utf8",
  );

  process.stdout.write(
    `\n[h1.21] investigation: ${state.steps.length} steps, ${state.notes.length} note(s), ${state.hypotheses.length} hypothesis/es
[h1.21] closed=${done} byHer=${closedByHer}
[h1.21] reason: ${closeReason ?? "none"}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.21] investigation failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  process.exitCode = 1;
});
