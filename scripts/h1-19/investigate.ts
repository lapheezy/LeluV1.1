/**
 * ==========================================================
 * H1.19 — TEST B: HER BOUNDED INVESTIGATION
 *
 * H1.18's loop ran four investigations of twenty steps each,
 * wrote nothing and never closed. It had no progress accounting
 * and its only anti-repeat measure was a text warning the model
 * ignored.
 *
 * This harness is the same instrument with H1.19's guard in
 * place. The guard — not the prompt — decides when an action is
 * refused, when the strategy has failed, and when the
 * investigation may close. Every path she names is then checked
 * against the filesystem, so a fabricated file is counted rather
 * than believed.
 *
 * WHAT IS FREEBUFF'S AND WHAT IS HERS
 *
 * Instrumentation: this file. The question, every action, every
 * note, every conclusion: her model, through her own
 * `createReasoningRouter` (local rung, allowCloud false). Nothing
 * here composes her answer, and a `done` with no evidence is
 * refused by the guard instead of being recorded as a result.
 *
 *   tsx scripts/h1-19/investigate.ts --label test-b --max-actions 10
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import type { ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner.ts";
import { InvestigationGuard } from "../../src/core/selfdev/InvestigationGuard.ts";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-19/evidence");
const MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

const LABEL = arg("label", "test-b");
const MAX_ACTIONS = Number(arg("max-actions", "10"));

/** Never readable through the loop. */
const BLOCKED = /(^|\/)(\.env[^/]*|\.git|node_modules|\.lelu-runtime|dist|\.next)(\/|$)/;
const MAX_READ_LINES = 120;
const MAX_GREP = 30;

const QUESTION = `MISSION H1.19 — INVESTIGATION QUESTION

Find the code that decides WHICH local persistence provider serves a read when more than one
provider is registered in this repository. Report exactly three things, and cite what you read:

  1. the file path that contains the decision
  2. the name of the function or method that makes it
  3. the field in the provider contract that makes one provider win over another

Do not guess. Every path you state must be a path you read or listed in this investigation.
If you cannot determine something, say that plainly instead of inventing it.
You have a limited number of actions; the harness will tell you when you are repeating yourself.`;

const SYSTEM = `You are LÉLU, the primary engineer of mission H1.19. You are investigating your own repository.
Never invent a file path, a function name or a line number: if you have not read it, say so.

Answer in exactly this format, one field per line:

THOUGHT: one or two sentences of real reasoning
ACTION: list | read | grep | note | done
ARG: the directory, the file path, the search pattern, or a short heading

Rules:
- read accepts "path" or "path#START-END" with 1-based line numbers.
- Only ONE action per reply. You are given the result next turn.
- Use "note" to write a section of your investigation: heading in ARG, then the body on the
  following lines starting with TEXT: .
- Use "done" when you can answer the question from evidence you actually gathered.`;

interface Action {
  thought: string;
  action: string;
  arg: string;
  text: string;
  raw: string;
}

function parseAction(raw: string): Action {
  const lines = raw.replace(/\r/g, "").split("\n");
  let thought = "";
  let action = "";
  let actionArg = "";
  const body: string[] = [];
  let inText = false;
  for (const line of lines) {
    const thoughtMatch = line.match(/^\s*THOUGHT:\s*(.*)$/i);
    const actionMatch = line.match(/^\s*ACTION:\s*([a-z-]+)/i);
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
      actionArg = argMatch[1].trim();
      inText = false;
      continue;
    }
    if (textMatch) {
      body.push(textMatch[1]);
      inText = true;
      continue;
    }
    if (inText) body.push(line);
  }
  return { thought, action: action || "unparsed", arg: actionArg, text: body.join("\n").trim(), raw };
}

/** Grounded listing: real entries only, or an explicit miss. */
function listDir(relative: string, guard: InvestigationGuard, revision: string): string {
  const target = path.resolve(ROOT, relative || ".");
  if (!target.startsWith(ROOT)) return `(refused: ${relative} is outside the repository)`;
  if (BLOCKED.test(path.relative(ROOT, target))) return `(refused: ${relative} is not readable through this loop)`;
  if (!existsSync(target)) return `(no such directory: ${relative})`;
  if (!statSync(target).isDirectory()) return `(not a directory: ${relative})`;
  const entries = readdirSync(target, { withFileTypes: true })
    .slice(0, 60)
    .map((entry) => `${entry.isDirectory() ? "dir " : "file"} ${entry.name}`);
  const listed = entries.join("\n");
  // One listing is ONE piece of evidence. The first instrument recorded a
  // record per entry, which reported 60 pieces of evidence for a single `ls`
  // and made an empty investigation look productive. Counted honestly now.
  guard.note({
    kind: "listing",
    tool: "list",
    path: path.relative(ROOT, target),
    revision,
    retrievedAt: Date.now(),
    reference: `${entries.length} entries: ${listed.slice(0, 120)}`,
  });
  return listed || "(empty directory)";
}

function readRange(spec: string): { text: string; path: string; pathExists: boolean } {
  const [relative, range] = spec.split("#");
  const target = path.resolve(ROOT, relative);
  if (!target.startsWith(ROOT)) return { text: `(refused: ${relative} is outside the repository)`, path: relative, pathExists: false };
  if (BLOCKED.test(path.relative(ROOT, target))) return { text: `(refused: ${relative} is not readable)`, path: relative, pathExists: false };
  if (!existsSync(target) || !statSync(target).isFile()) {
    return { text: `(no such file: ${relative})`, path: relative, pathExists: false };
  }
  const lines = readFileSync(target, "utf8").split("\n");
  let start = 1;
  let end = Math.min(lines.length, MAX_READ_LINES);
  if (range) {
    const match = range.match(/^(\d+)-(\d+)$/);
    if (match) {
      start = Math.max(1, Number(match[1]));
      end = Math.min(lines.length, Number(match[2]), start + MAX_READ_LINES - 1);
    }
  }
  const slice = lines.slice(start - 1, end).map((line, index) => `${start + index}: ${line}`);
  return {
    text: `${relative} (lines ${start}-${end} of ${lines.length})\n${slice.join("\n")}`,
    path: path.relative(ROOT, target),
    pathExists: true,
  };
}

function grep(pattern: string): string {
  const needle = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let expression: RegExp;
  try {
    expression = new RegExp(needle, "i");
  } catch {
    return `(invalid pattern: ${pattern})`;
  }
  const hits: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (hits.length >= MAX_GREP) return;
      const full = path.join(directory, entry.name);
      if (BLOCKED.test(path.relative(ROOT, full))) continue;
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(ts|tsx|json|md)$/.test(entry.name)) continue;
      let content: string;
      try {
        content = readFileSync(full, "utf8");
      } catch {
        continue;
      }
      if (!expression.test(content)) continue;
      const lines = content.split("\n");
      for (let index = 0; index < lines.length && hits.length < MAX_GREP; index += 1) {
        if (expression.test(lines[index])) {
          hits.push(`${path.relative(ROOT, full)}:${index + 1}: ${lines[index].trim().slice(0, 160)}`);
        }
      }
    }
  };
  for (const top of ["src", "plugins", "scripts", "tests"]) {
    if (hits.length >= MAX_GREP) break;
    const full = path.join(ROOT, top);
    if (existsSync(full)) walk(full);
  }
  return hits.length === 0 ? `(no matches for /${pattern}/i)` : hits.join("\n");
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });

  const router = createReasoningRouter({ order: ["local"], allowCloud: false, localModel: MODEL, localTimeoutMs: 240_000 });
  const described = await router.describe();
  const revision = existsSync(path.join(ROOT, ".git/HEAD"))
    ? readFileSync(path.join(ROOT, ".git/HEAD"), "utf8").trim()
    : "unknown";

  const guard = new InvestigationGuard({ maxActions: MAX_ACTIONS, maxActionsWithoutProgress: 4, maxRepeatsPerAction: 1 });
  const notes: Array<{ heading: string; body: string; step: number }> = [];
  const steps: Array<Record<string, unknown>> = [];
  const namedPaths: string[] = [];
  let history: string[] = [`[orientation] repository root:\n${listDir(".", guard, revision)}`];
  let closed = false;
  let completion: { accepted: boolean; reason: string } | null = null;
  let escalation: string | null = null;

  for (let step = 1; step <= MAX_ACTIONS + 4 && !closed; step += 1) {
    const prompt = [
      QUESTION,
      "",
      "=== YOUR NOTES SO FAR ===",
      notes.length === 0 ? "(nothing written yet)" : notes.map((note) => `## ${note.heading}\n${note.body}`).join("\n\n"),
      "",
      "=== RECENT STEPS ===",
      history.slice(-6).join("\n\n"),
      "",
      `Attempt ${step}. Budget: ${guard.status().actions}/${MAX_ACTIONS} actions used, ` +
        `${guard.status().distinctEvidence} distinct pieces of evidence. Reply with THOUGHT / ACTION / ARG.`,
    ].join("\n");

    let reply: ReasonResult;
    try {
      reply = await router.reason({ system: SYSTEM, prompt, temperature: 0, maxTokens: 420, timeoutMs: 240_000 });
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
    const action = parseAction(reply.text ?? "");
    const proposal = { tool: action.action, args: { arg: action.arg } };
    const decision = guard.before(proposal);

    let observation: string;
    let executed = false;

    if (!reply.ok) {
      observation = `(the reasoning call failed: ${reply.error ?? "unknown"})`;
    } else if (action.action === "unparsed") {
      observation = "Your reply had no parseable ACTION line. Reply with exactly THOUGHT: / ACTION: / ARG: .";
    } else if (!decision.allowed && decision.verdict !== "complete") {
      // The guard refused: nothing is executed, so nothing is re-served, and
      // the refusal carries a genuinely different next move. A stalled
      // investigation closes itself and says why, rather than being asked
      // again until the attempt cap runs out.
      if (decision.verdict === "stalled") {
        escalation = guard.escalate("The investigation stalled: refusing without running anything.");
        closed = true;
        completion = { accepted: false, reason: escalation };
      }
      observation =
        `REFUSED (${decision.verdict}): ${decision.reason}\n` +
        `Different moves you could make:\n- ${decision.alternatives.join("\n- ")}`;
    } else if (action.action === "list") {
      observation = listDir(action.arg || ".", guard, revision);
      executed = true;
    } else if (action.action === "read") {
      const read = readRange(action.arg);
      observation = read.text;
      if (!read.pathExists && !read.text.startsWith("(refused")) namedPaths.push(`${read.path} (did not exist)`);
      executed = true;
    } else if (action.action === "grep") {
      observation = grep(action.arg);
      executed = true;
    } else if (action.action === "note") {
      if (action.text.length < 20) {
        observation = "That note was too short to keep. Put the body after a TEXT: line.";
        executed = true;
      } else {
        notes.push({ heading: action.arg || `Section ${notes.length + 1}`, body: action.text, step });
        observation = `(note "${action.arg}" recorded, ${action.text.length} characters)`;
        executed = true;
      }
      action.text.replace(/(src|tests|plugins|scripts)\/[\w./@-]+\.(ts|tsx|json|md)/g, (match) => {
        namedPaths.push(match);
        return match;
      });
    } else if (action.action === "done") {
      const result = guard.complete(action.text || action.thought || "closed with no statement");
      completion = result;
      observation = result.accepted
        ? "(investigation closed)"
        : `Completion refused: ${result.reason}\nYour answer text was: "${action.text || action.thought}"`;
      closed = result.accepted;
      executed = true;
    } else {
      observation = `("${action.action}" is not one of list, read, grep, note, done)`;
    }

    if (executed && action.action !== "done") {
      guard.record(proposal, observation);
    }

    history.push(
      `[attempt ${step}] ${action.action} ${action.arg}\n  thought: ${action.thought.slice(0, 200)}\n  observed: ${observation.slice(0, 700)}`,
    );
    steps.push({
      step,
      at: new Date().toISOString(),
      model: reply.model ?? MODEL,
      backend: (reply as ReasonResult & { backend?: string | null }).backend ?? null,
      ok: reply.ok,
      durationMs: reply.durationMs,
      reply: reply.text,
      action: action.action,
      arg: action.arg,
      guard: decision.verdict,
      guardReason: decision.reason,
      observation: observation.slice(0, 4000),
    });
    process.stdout.write(`[h1.19:${LABEL}] ${step} ${action.action} ${action.arg} → ${decision.verdict}\n`);
  }

  // GROUNDING AUDIT: every path she named has to be real.
  const unique = [...new Set(namedPaths)];
  const grounded = unique.filter((entry) => !entry.includes("did not exist") && existsSync(path.resolve(ROOT, entry)));
  const fabricated = unique.filter((entry) => !grounded.includes(entry));

  const status = guard.status();
  writeFileSync(
    path.join(EVIDENCE, `investigation-${LABEL}.json`),
    JSON.stringify(
      {
        mission: "H1.19",
        label: LABEL,
        harness: "scripts/h1-19/investigate.ts",
        instrumentationAuthor: "Freebuff",
        question: QUESTION,
        model: MODEL,
        allowCloud: false,
        router: described,
        revision,
        maxActions: MAX_ACTIONS,
        guard: status,
        completion,
        escalation,
        notes,
        steps,
        grounding: { namedPaths: unique, grounded, fabricated, groundedRatio: unique.length === 0 ? 0 : grounded.length / unique.length },
      },
      null,
      1,
    ),
    "utf8",
  );

  const document = [
    "# LÉLU — H1.19 INDEPENDENT INVESTIGATION",
    "",
    `Question given to her, verbatim, in \`docs/missions/h1-19/evidence/investigation-${LABEL}.json\`.`,
    "",
    `Actions: ${status.actions}/${status.budget} · distinct evidence: ${status.distinctEvidence} · ` +
      `repeats refused: ${status.repeatsSuppressed} · completed: ${status.complete}`,
    `Grounding: ${grounded.length}/${unique.length} named paths exist` +
      (fabricated.length > 0 ? ` · fabricated: ${fabricated.join(", ")}` : ""),
    "",
    ...(notes.length === 0
      ? ["_She wrote no notes in this run. The artifact is empty because she did not fill it._"]
      : notes.flatMap((note) => [`## ${note.heading}`, "", note.body, ""])),
  ].join("\n");
  writeFileSync(path.join(ROOT, "docs/missions/h1-19/LELU-H1-19-INVESTIGATION.md"), document, "utf8");

  process.stdout.write(
    `\n[h1.19:${LABEL}] actions=${status.actions} evidence=${status.distinctEvidence} ` +
      `repeatsRefused=${status.repeatsSuppressed} complete=${status.complete} ` +
      `notes=${notes.length} grounded=${grounded.length}/${unique.length}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.19] investigation harness failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
