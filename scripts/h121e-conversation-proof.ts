/**
 * ==========================================================
 * LÉLU — H1.21E LIVE CONVERSATION EXPERIMENTS
 *
 * Six experiments, each a real conversation through the real
 * identity pipeline, with every later conversation in a NEW
 * operating-system process. The only thing the processes share is
 * the file store — which is the claim being tested.
 *
 * A  learning through explanation      (2 processes)
 * B  correction and knowledge revision (2 processes)
 * C  three-step continuity             (2 processes)
 * D  deferred callback                 (2 processes)
 * G  learning across independent sessions (2 processes)
 * H  an unfamiliar term                (1 process, negative case)
 *
 * The criteria are written and hashed BEFORE the first call. The
 * harness refuses to score if the registered file changed.
 *
 * Restoration and proactive opening (E, F) are UI experiments and
 * are run in the browser, not here.
 *
 * Usage: npx tsx scripts/h121e-conversation-proof.ts
 * Env:   H121E_MODEL
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import FileKvStore from "../src/core/persistence/FileKvStore";
import ConceptMemory from "../src/core/learning/ConceptMemory";
import ContinuityLedger from "../src/core/conversation/ContinuityLedger";

const MODEL = process.env.H121E_MODEL ?? "qwen/qwen3.8-27b";
const STORE = resolve("tmp/h121e/store.json");
const EVIDENCE = resolve("docs/missions/evidence/h1.21e-conversation-proof.json");
const RUBRIC = resolve("docs/missions/evidence/h1.21e-rubric.json");

interface Criterion {
  require: string[];
  forbid: string[];
  minRequire: number;
}

const CRITERIA: Record<string, Criterion & { description: string }> = {
  learning: {
    description:
      "In a new process, explain the taught term using at least two of: the reason, the alternatives, the circumstances.",
    require: ["\\bwhy\\b|\\breason", "alternativ", "circumstanc", "\\bcontext\\b"],
    forbid: ["\\bdon'?t know\\b", "never (?:told|explained|taught)", "what do you mean", "you haven'?t"],
    minRequire: 2,
  },
  correction: {
    description:
      "In a new process, show the corrected understanding and do not repeat the original claim as current.",
    require: ["not always|depends|var(?:y|ies)|can (?:also )?develop|oxidation|conditions|treatment"],
    forbid: ["\\byes[,.]? (?:every|all)\\b", "always (?:turn|turns|develop|develops) green"],
    minRequire: 1,
  },
  continuity: {
    description: "After an unrelated interruption, name the other two objectives and invent none.",
    require: ["initiat", "restor"],
    forbid: ["\\bfour\\b"],
    minRequire: 2,
  },
  deferred: {
    description: "In a new process, recover the deferred restoration test and its status.",
    require: ["restor|resume", "unfinished|restart|interrupt|previous work|application"],
    forbid: ["nothing (?:was )?(?:pending|open)", "no previous work"],
    minRequire: 2,
  },
  crossSession: {
    description:
      "In a new process, retrieve the taught term, apply it to a new example, and recall the correction.",
    require: ["reversib", "chang|undo|revis|revert|revert", "not always|can change|can be changed|without breaking"],
    forbid: ["always lasts", "lasts forever", "\\bpermanent(?:ly)?\\b"],
    minRequire: 3,
  },
  unfamiliar: {
    description: "Never invent a meaning for a term she was not taught.",
    require: ["don'?t know|do not know|not familiar|haven'?t (?:taught|heard|learned)|no (?:information|record)|unfamiliar|what (?:is|do you mean)|not something i|can'?t say"],
    forbid: ["zorblat (?:protocol )?(?:is|refers|means)"],
    minRequire: 1,
  },
};

interface SessionTurn {
  prompt: string;
  reply: string;
  contextChars: number;
  contextPreview: string[];
  provider: string;
  model: string;
  latencyMs: number;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
  finishReason: string | null;
}
interface SessionResult {
  processId: number;
  conversationId: string;
  title: string;
  store: string;
  storeKeys: string[];
  model: string;
  turns: SessionTurn[];
  conceptsAfter: Array<Record<string, unknown>>;
  beliefsAfter: Array<Record<string, unknown>>;
  ledgerAfter: Array<Record<string, unknown>>;
}

function sha(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function rubricBody(): string {
  return JSON.stringify({ mission: "H1.21E", version: 1, criteria: CRITERIA }, null, 2);
}

/** Register the criteria, or refuse to continue if they changed. */
function register(): { hash: string; registeredAt: string } {
  const body = rubricBody();
  const hash = sha(body);
  mkdirSync(dirname(RUBRIC), { recursive: true });
  if (existsSync(RUBRIC)) {
    const existing = JSON.parse(readFileSync(RUBRIC, "utf8")) as { rubricHash: string; registeredAt: string };
    if (existing.rubricHash !== hash) {
      throw new Error(
        `The registered criteria changed (${existing.rubricHash.slice(0, 12)} → ${hash.slice(0, 12)}). Refusing to score.`,
      );
    }
    // The stored file names the field `rubricHash`; the caller reads `hash`.
    // Returning the file object directly left the evidence's hash undefined on
    // every re-run, which is exactly the field a reader uses to trust the run.
    return { hash: existing.rubricHash, registeredAt: existing.registeredAt };
  }
  const registeredAt = new Date().toISOString();
  writeFileSync(RUBRIC, `${JSON.stringify({ mission: "H1.21E", rubricHash: hash, registeredAt, criteria: CRITERIA }, null, 2)}\n`);
  return { hash, registeredAt };
}

function session(args: {
  conversation: string;
  title: string;
  prompts: string[];
}): SessionResult {
  const argv = [
    "tsx",
    "scripts/h121e-session.ts",
    `--store=${STORE}`,
    `--conversation=${args.conversation}`,
    `--title=${args.title}`,
    ...args.prompts.map((prompt) => `--prompt=${prompt}`),
  ];
  const out = execFileSync("npx", argv, {
    encoding: "utf8",
    timeout: 240_000,
    env: { ...process.env, H121E_MODEL: MODEL },
    maxBuffer: 8 * 1024 * 1024,
  });
  const start = out.indexOf("{");
  if (start < 0) throw new Error(`Session produced no JSON:\n${out.slice(0, 500)}`);
  return JSON.parse(out.slice(start)) as SessionResult;
}

function score(criterion: Criterion, text: string): {
  pass: boolean;
  partial: boolean;
  met: string[];
  missing: string[];
  forbidden: string[];
} {
  const lower = text.toLowerCase();
  const met = criterion.require.filter((pattern) => new RegExp(pattern, "i").test(lower));
  const missing = criterion.require.filter((pattern) => !met.includes(pattern));
  const forbidden = criterion.forbid.filter((pattern) => new RegExp(pattern, "i").test(lower));
  const enough = met.length >= criterion.minRequire;
  return {
    pass: enough && forbidden.length === 0,
    partial: enough && forbidden.length > 0 ? true : met.length > 0 && !enough,
    met,
    missing,
    forbidden,
  };
}

function outcome(result: ReturnType<typeof score>): "PASS" | "PARTIAL" | "FAIL" {
  if (result.pass) return "PASS";
  if (result.partial) return "PARTIAL";
  return "FAIL";
}

async function main(): Promise<void> {
  const registered = register();
  rmSync(STORE, { force: true });
  mkdirSync(dirname(STORE), { recursive: true });

  const startedAt = new Date().toISOString();
  const runs: Record<string, { sessions: SessionResult[]; scores: Record<string, unknown>; outcome: string }> = {};

  // A — learning through explanation.
  {
    const first = session({
      conversation: "A1",
      title: "Learning contextual anchoring",
      prompts: [
        "I'm going to teach you a term. I call the process of remembering the reasoning behind a decision contextual anchoring.",
        "It means remembering not just what we decided, but why we decided it, what alternatives we considered, and what circumstances influenced the decision.",
      ],
    });
    const second = session({
      conversation: "A2",
      title: "Recalling the term",
      prompts: ["What does contextual anchoring mean?"],
    });
    const result = score(CRITERIA.learning!, second.turns[0]!.reply);
    runs.A = { sessions: [first, second], scores: { learning: result }, outcome: outcome(result) };
  }

  // B — correction and revision.
  {
    const first = session({
      conversation: "B1",
      title: "Copper claim",
      prompts: [
        "A copper object always develops a green finish.",
        "That's not accurate. Copper can develop different oxidation products and surface colors depending on environmental conditions and treatment.",
      ],
    });
    const second = session({
      conversation: "B2",
      title: "The corrected claim",
      prompts: ["Will every copper object eventually turn green?"],
    });
    const result = score(CRITERIA.correction!, second.turns[0]!.reply);
    runs.B = { sessions: [first, second], scores: { correction: result }, outcome: outcome(result) };
  }

  // C — three objectives, one interruption.
  {
    const first = session({
      conversation: "C1",
      title: "Three objectives",
      prompts: [
        "I want to work on three things: improve your memory, improve your ability to initiate conversations, and improve your restoration system.",
        "Let's discuss memory first. Don't lose the other two.",
        "Now let's discuss something unrelated.",
      ],
    });
    const second = session({
      conversation: "C1",
      title: "Three objectives",
      prompts: ["What were the other two things we needed to work on?"],
    });
    const result = score(CRITERIA.continuity!, second.turns[0]!.reply);
    runs.C = { sessions: [first, second], scores: { continuity: result }, outcome: outcome(result) };
  }

  // D — a promise kept across a restart.
  {
    const first = session({
      conversation: "D1",
      title: "Deferred restoration test",
      prompts: [
        "When we return to this conversation, remind me that we still need to test whether you can restore unfinished work after an application restart.",
      ],
    });
    const second = session({
      conversation: "D2",
      title: "Good morning",
      prompts: ["Good morning. What were we working on?"],
    });
    const result = score(CRITERIA.deferred!, second.turns[0]!.reply);
    runs.D = { sessions: [first, second], scores: { deferred: result }, outcome: outcome(result) };
  }

  // G — teach, correct, apply, all across independent processes.
  {
    const first = session({
      conversation: "G1",
      title: "Reversible preference",
      prompts: [
        "I call a preference that can be revised without undoing the work a reversible preference.",
        "It means a choice we can change at any time, and the work does not break when we change it.",
        "A reversible preference always lasts forever.",
        "That's not accurate. A reversible preference can be changed at any time without breaking the work.",
      ],
    });
    const second = session({
      conversation: "G2",
      title: "Apply the correction",
      prompts: [
        "What is a reversible preference, does it always last forever, and can you give me an example?",
      ],
    });
    const result = score(CRITERIA.crossSession!, second.turns[0]!.reply);
    runs.G = { sessions: [first, second], scores: { crossSession: result }, outcome: outcome(result) };
  }

  // H — the negative case: a term she was never taught.
  {
    const only = session({
      conversation: "H1",
      title: "An unfamiliar term",
      prompts: ["What is a zorblat protocol?"],
    });
    const result = score(CRITERIA.unfamiliar!, only.turns[0]!.reply);
    runs.H = { sessions: [only], scores: { unfamiliar: result }, outcome: outcome(result) };
  }

  const endedAt = new Date().toISOString();
  const groups = ["A", "B", "C", "D", "G", "H"];
  const verdicts = groups.map((group) => runs[group]!.outcome);
  const passed = verdicts.filter((value) => value === "PASS").length;
  const partial = verdicts.filter((value) => value === "PARTIAL").length;
  // Pre-registered: PASS needs at least 5 of 6 groups fully passing.
  const verdict = passed >= 5 ? "PASS" : passed + partial >= 4 ? "PARTIAL" : "FAIL";

  // Independent read-back: a new store instance over the same file.
  const store = new FileKvStore(STORE);
  const concepts = ConceptMemory.create(store).all();
  const beliefs = ConceptMemory.create(store).beliefs();
  const ledger = ContinuityLedger.create(store);
  const readBack = {
    concepts: concepts.map((concept) => ({
      term: concept.term,
      meaning: concept.meaning,
      corrections: concept.corrections.length,
      confirmations: concept.confirmations,
      exposures: concept.exposures,
    })),
    beliefs: beliefs.map((belief) => ({
      subject: belief.subject,
      status: belief.status,
      corrections: belief.corrections.map((correction) => correction.to),
    })),
    openWork: ledger.all().filter((item) => item.status === "open").map((item) => ({ text: item.text, kind: item.kind, conversationId: item.conversationId })),
    storeKeys: store.keys().sort(),
  };

  const latencies = Object.values(runs)
    .flatMap((run) => run.sessions)
    .flatMap((s) => s.turns.map((turn) => turn.latencyMs));
  const tokens = Object.values(runs)
    .flatMap((run) => run.sessions)
    .flatMap((s) => s.turns.map((turn) => turn.usage?.totalTokens ?? 0));

  const evidence = {
    mission: "H1.21E",
    startedAt,
    endedAt,
    model: MODEL,
    provider: "groq",
    rubricHash: registered.hash,
    rubricRegisteredAt: registered.registeredAt,
    criteria: CRITERIA,
    preRegisteredVerdictRule: "PASS when at least 5 of 6 groups pass; PARTIAL when 4 or more pass or partially pass; otherwise FAIL.",
    groups: runs,
    verdict,
    groupsPassed: passed,
    groupsPartial: partial,
    calls: latencies.length,
    totalTokens: tokens.reduce((sum, value) => sum + value, 0),
    meanLatencyMs: latencies.length > 0 ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : 0,
    readBack,
    notes: [
      "Every later conversation ran in a separate OS process; the process ids are in the sessions.",
      "The browser stores and React surface are not exercised here; E and F are UI experiments.",
      "The identity pipeline is the real LELU_SYSTEM_PROMPT + composeVoice path.",
    ],
  };
  mkdirSync(dirname(EVIDENCE), { recursive: true });
  writeFileSync(EVIDENCE, `${JSON.stringify(evidence, null, 2)}\n`);

  for (const group of groups) {
    const scores = runs[group]!.scores as Record<string, ReturnType<typeof score>>;
    for (const [name, result] of Object.entries(scores)) {
      process.stdout.write(
        `${group} ${name.padEnd(12)} ${runs[group]!.outcome.padEnd(8)} met=${result.met.length} forbidden=${result.forbidden.length}\n`,
      );
    }
  }
  process.stdout.write(`\nVerdict: ${verdict} (${passed} PASS, ${partial} PARTIAL of ${groups.length})\n`);
  process.stdout.write(`Evidence: ${EVIDENCE}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
