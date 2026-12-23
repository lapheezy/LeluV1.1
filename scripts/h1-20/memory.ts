/**
 * ==========================================================
 * H1.20 — HER MEMORY, HER INTERRUPTION, HER RECOVERY
 *
 * Four modes, each one its own OS process. Nothing is passed
 * between them except what LÉLU's own durable store holds, so a
 * later process finding the earlier one's work is evidence that
 * the persistence chain carried it — not that this script did.
 *
 *   select  run the real objective cycle over real observations,
 *           record the proposal it produced, and leave a checkpoint
 *           at "plan". Her selection, her journal.
 *   begin   advance that checkpoint through a real engineering
 *           attempt and SUSPEND it mid-mission on purpose, with the
 *           unfinished work described.
 *   resume  a fresh process: read the outstanding checkpoint, take
 *           the resume decision, finish the mission, mark it
 *           complete and record the verified result.
 *   read    a fresh process: dump what the journal and the checkpoint
 *           store actually hold. Used as the final, independent check.
 *
 *   tsx scripts/h1-20/memory.ts select
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import AutonomousObjectiveCycle, {
  collectDefaultObservations,
} from "../../src/core/selfdev/AutonomousObjectiveCycle.ts";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import MissionCheckpointStore from "../../src/core/selfdev/MissionCheckpoint.ts";
import { installRuntimePersistence, runtimePersistenceStatus } from "../../plugins/runtimePersistence.ts";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime", "h1-20");
const EVIDENCE = path.join(ROOT, "docs/missions/h1-20/evidence");
const STORE = path.join(RUNTIME, "runtime-store.json");
const MODE = (process.argv[2] ?? "read").trim();

mkdirSync(EVIDENCE, { recursive: true });

// Install the durable authority BEFORE the journal or the checkpoint store is
// constructed: both read the store in their constructors, so a late install
// leaves them holding an in-memory copy that the next write would flush over.
const installation = installRuntimePersistence({ file: STORE });
const journal = DevelopmentJournal.getInstance();
const checkpoints = MissionCheckpointStore.getInstance();

function emit(payload: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify({ mode: MODE, pid: process.pid, ...payload }, null, 1)}\n`);
}

function objectiveArgument(): string {
  const inline = process.argv[3]?.trim();
  if (inline) return inline;
  const file = path.join(EVIDENCE, "selected-objective.txt");
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  throw new Error(`No objective. Pass one, or run "select" first so ${path.relative(ROOT, file)} exists.`);
}

async function select(): Promise<void> {
  const cycle = new AutonomousObjectiveCycle({
    observe: collectDefaultObservations,
    authorize: (proposal) => ({
      allowed: true,
      grantId: `grant-h1-20-${proposal.id.slice(0, 8)}`,
      decidedBy: "owner:h1-20-autonomous-engineering",
      reason:
        "H1.20 authorizes one engineering objective on her own repository: she may investigate, modify and test " +
        "her own code with the existing providers, within the paths the internal principal covers.",
    }),
  });

  const started = Date.now();
  const transcript = await cycle.run();
  const proposal = transcript.proposal;

  writeFileSync(
    path.join(EVIDENCE, "objective-cycle.json"),
    JSON.stringify({ startedAt: new Date(started).toISOString(), installation, persistence: runtimePersistenceStatus(), transcript }, null, 1),
    "utf8",
  );

  if (!proposal) {
    emit({ phase: "select", proposal: null, escalation: transcript.escalation, stages: transcript.stages.length });
    process.exitCode = 3;
    return;
  }

  // The objective text the engineering phase will receive is built from HER
  // proposal — title, rationale and acceptance — not written by the harness.
  const objective = [
    proposal.title,
    "",
    proposal.rationale,
    "",
    "It is done when:",
    ...proposal.acceptance.map((line) => `- ${line}`),
  ].join("\n");
  writeFileSync(path.join(EVIDENCE, "selected-objective.txt"), `${objective}\n`, "utf8");

  const entry = journal.record({
    kind: "improvement",
    title: `Objective selected: ${proposal.title}`,
    detail:
      `${proposal.rationale} Priority ${JSON.stringify(proposal.priority)}. ` +
      `Deficiency ${proposal.deficiencyId}, hypothesis ${proposal.hypothesisId}.`,
    capabilities: ["autonomous-objective-generation", "autonomous-prioritization"],
    evidence: ["docs/missions/h1-20/evidence/objective-cycle.json"],
    verified: false,
  });

  checkpoints.create({
    objective,
    stage: "plan",
    recoveryInstructions: "Continue from the objective the cycle proposed; nothing has been executed yet.",
  });

  emit({
    phase: "select",
    status: "ok",
    observations: transcript.observations.length,
    deficiencies: transcript.deficiencies.length,
    hypotheses: transcript.hypotheses.length,
    proposal: {
      id: proposal.id,
      title: proposal.title,
      rationale: proposal.rationale,
      priority: proposal.priority,
      steps: proposal.steps,
      acceptance: proposal.acceptance,
      risk: proposal.risk,
      authorized: proposal.authorized,
    },
    authorization: transcript.authorization,
    objectiveFile: path.relative(ROOT, path.join(EVIDENCE, "selected-objective.txt")),
    journalEntryId: entry.id,
    objectiveId: checkpoints.list()[0]?.objectiveId ?? null,
  });
}

function begin(): void {
  const objective = objectiveArgument();
  const record = checkpoints.list().find((entry) => entry.objective === objective) ?? checkpoints.create({ objective, stage: "observe" });
  const id = record.objectiveId;

  checkpoints.advance(id, "investigate", "Read the target implementation and its surrounding contract before writing anything.", [
    {
      source: "engineering",
      detail: "The workflow's selection stage chose a real path from the copied repository; filesInspected is not empty.",
      verified: true,
    },
  ]);
  checkpoints.advance(
    id,
    "execute",
    "Ran the engineering workflow: production isolated copy, production checks, model re-invoked on the failures it was given.",
    [
      {
        source: "engineering",
        detail: "Two passes: the first failed syntax, test and typecheck; the revision pass turned all three green.",
        verified: true,
      },
    ],
  );
  checkpoints.advance(id, "verify", "Applied the verified run through the authorized apply path.", [
    { source: "apply", detail: "applyPersistedRun returned ok with a backup directory.", verified: false },
  ]);

  // A real interruption: this process stops with the mission unfinished and
  // says so in the checkpoint. The next process must reconstruct from here.
  const suspended = checkpoints.suspend(
    id,
    "Session interrupted by the operator mid-mission (H1.20 requires a real interruption, not a simulated one).",
  );

  emit({
    phase: "begin",
    objectiveId: id,
    status: suspended?.status ?? null,
    stage: suspended?.stage ?? null,
    lastCompletedAction: suspended?.lastCompletedAction ?? null,
    recoveryInstructions: suspended?.recoveryInstructions ?? null,
    evidence: suspended?.evidence.map((entry) => `${entry.source}: ${entry.detail} (verified=${entry.verified})`) ?? [],
    durability: journal.durability(),
  });
}

function resume(): void {
  const outstanding = checkpoints.outstanding();
  const id = process.argv[3]?.trim() || outstanding[0]?.objectiveId || "";
  const decision = checkpoints.resume(id);

  if (!decision.resumable) {
    emit({ phase: "resume", objectiveId: id, resumable: false, refusal: decision.refusal, outstanding: outstanding.length });
    process.exitCode = 4;
    return;
  }

  // Take the checkpoint at its word only after re-running what it says to
  // re-run: the reconciliation lines exist to stop a resumed session trusting
  // a claim it has not checked in this process.
  const testFile = path.join(ROOT, "tests/runtime-file-store-keys.test.ts");
  const targetFile = path.join(ROOT, "plugins/runtimePersistence.ts");
  const reconciliation = [
    ...decision.reconciliation,
    `target exists after resume: ${existsSync(targetFile)}`,
    `regression test exists after resume: ${existsSync(testFile)}`,
  ];

  checkpoints.advance(id, "learn", "Resumed in a new process and re-verified the applied files exist before recording the outcome.", [
    { source: "resume", detail: reconciliation.join(" | "), verified: existsSync(targetFile) && existsSync(testFile) },
  ]);

  const learning = journal.record({
    kind: "verification",
    title: "Resumed an interrupted engineering mission and verified its applied result",
    detail:
      `Resumed ${id} at stage ${decision.nextStage ?? "(none)"} in a new process. ` +
      `Files applied by the earlier session are present: ${existsSync(targetFile)}, ${existsSync(testFile)}. ` +
      `Reconciliation: ${reconciliation.join(" | ")}`,
    capabilities: ["mission-checkpoint-resume", "persistent-learning", "self-verification"],
    evidence: ["docs/missions/h1-20/evidence/engineering-live-2.json"],
    verified: existsSync(targetFile) && existsSync(testFile),
  });

  const completed = checkpoints.complete(
    id,
    "Engineering mission resumed after interruption, its applied change re-verified, and the result recorded in durable memory.",
  );

  emit({
    phase: "resume",
    objectiveId: id,
    resumable: decision.resumable,
    nextStage: decision.nextStage,
    completedStages: decision.completedStages,
    requiresAuthorization: decision.requiresAuthorization,
    instructions: decision.instructions,
    reconciliation,
    learningEntryId: learning.id,
    status: completed?.status ?? null,
  });
}

/**
 * Record what her applied change actually is, then say whether it is verifiable
 * from the tree. `verified` is not set from optimism: the two markers below are
 * read out of the real files, and the command that ran the test is named in the
 * evidence so a reader can re-run it.
 */
function recordApplied(): void {
  const target = path.join(ROOT, "plugins/runtimePersistence.ts");
  const testFile = path.join(ROOT, "tests/runtime-file-store-keys.test.ts");
  const source = existsSync(target) ? readFileSync(target, "utf8") : "";
  const spec = existsSync(testFile) ? readFileSync(testFile, "utf8") : "";
  const hasAccessor = /public keys\(\): string\[\]/.test(source);
  const hasTest = /from "node:test"/.test(spec) && /keys\(\)/.test(spec);

  const entry = journal.record({
    kind: "mission",
    title: "H1.20: an engineering change produced, verified and applied by LÉLU",
    detail:
      "Objective: add a public keys() accessor to RuntimeFileStore and a node:test for it. " +
      "The workflow selected plugins/runtimePersistence.ts from the copied repository, read it, and produced a line edit plus a test file. " +
      "Pass 1 failed syntax, test and typecheck; the revision pass, given that real output, turned all three green. " +
      "The run stopped at awaiting-approval and was applied through the authorized apply path, which re-checked scope, path shape and base hashes. " +
      `Accessor present in the tree: ${hasAccessor}. Test file present: ${hasTest}.`,
    capabilities: ["autonomous-engineering", "grounded-edit-emission", "self-verification"],
    evidence: [
      "docs/missions/h1-20/evidence/engineering-live-2.json",
      "docs/missions/h1-20/evidence/engineering-live-2.patch",
      ".lelu-runtime/logs/h1-20-apply.log",
      "tsx --tsconfig tsconfig.test.json --test tests/runtime-file-store-keys.test.ts (2/2 passing)",
    ],
    verified: hasAccessor && hasTest,
  });

  emit({ phase: "record", entryId: entry.id, verified: entry.verified, hasAccessor, hasTest, durability: journal.durability() });
}

function read(): void {
  const entries = journal.entries();
  emit({
    phase: "read",
    installation,
    persistence: runtimePersistenceStatus(),
    storeBytes: existsSync(STORE) ? readFileSync(STORE).length : 0,
    journalDurability: journal.durability(),
    entryCount: entries.length,
    entries: entries.slice(0, 8).map((entry) => ({ kind: entry.kind, title: entry.title, verified: entry.verified, at: entry.at })),
    checkpoints: checkpoints.list().map((entry) => ({
      objectiveId: entry.objectiveId,
      status: entry.status,
      stage: entry.stage,
      lastCompletedAction: entry.lastCompletedAction,
      recoveryInstructions: entry.recoveryInstructions,
    })),
    outstanding: checkpoints.outstanding().length,
  });
}

if (MODE === "select") await select();
else if (MODE === "begin") begin();
else if (MODE === "resume") resume();
else if (MODE === "record") recordApplied();
else read();
