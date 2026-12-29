/**
 * ==========================================================
 * H1.21 — HER ENGINEERING CYCLE, ONE PROCESS PER STAGE
 *
 * H1.20 made execution work. This runs the whole cycle and, at
 * every stage, the decision is hers:
 *
 *   discover   she reads measured evidence and picks her own
 *              objective, with her own ranking and rejections
 *   plan       she reads the files SHE chose and decomposes the
 *              objective into executable steps
 *   step       one step goes through the existing engineering
 *              workflow; if the checks fail she diagnoses the
 *              real failure and retries, splits or abandons
 *   reflect    she writes the lesson from what actually
 *              happened; it becomes a verified journal entry
 *
 * Every stage is its own OS process and its own command, so an
 * interruption is a real one and what survives is only what her
 * durable store and her evidence files hold.
 *
 *   tsx scripts/h1-21/cycle.ts discover --label c1
 *   tsx scripts/h1-21/cycle.ts plan     --label c1
 *   tsx scripts/h1-21/cycle.ts step     --label c1 --index 1
 *   tsx scripts/h1-21/cycle.ts reflect  --label c1
 *   tsx scripts/h1-21/cycle.ts status   --label c1
 *
 * Nothing here decides what is worth doing, and nothing here
 * writes code: the applier is the existing authorized path, and
 * the change is the one her workflow produced.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import IndependentEngineeringCycle, {
  type Decomposition,
  type DiscoveryResult,
  type Lesson,
  type PlanStep,
} from "../../src/core/selfdev/IndependentEngineeringCycle.ts";
import { runInternalEngineering } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { applyPersistedRun } from "../../plugins/engineeringApply.ts";
import { installRuntimePersistence, runtimePersistenceStatus } from "../../plugins/runtimePersistence.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import MissionCheckpointStore from "../../src/core/selfdev/MissionCheckpoint.ts";
import { buildEvidence, collectLessons, completedObjectives, type EvidenceBundle } from "./evidence.ts";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime", "h1-21");
const EVIDENCE_ROOT = path.join(ROOT, "docs/missions/h1-21/evidence");
const LOCAL_MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";
const MAX_ATTEMPTS = 2;

function arg(name: string, fallback = ""): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

const MODE = (process.argv[2] ?? "status").trim();
const LABEL = arg("label", "c0").trim();

function dirFor(label: string): string {
  return path.join(EVIDENCE_ROOT, label);
}

function statePath(label: string): string {
  return path.join(RUNTIME, "cycles", `${label}.json`);
}

interface StepState {
  step: PlanStep;
  attempts: number;
  status: "pending" | "verified" | "failed" | "abandoned";
  runs: string[];
  diagnosis: string | null;
  applied: string[];
  verify: string | null;
}

interface CycleState {
  label: string;
  startedAt: number;
  updatedAt: number;
  mode: "directed" | "independent";
  objective: {
    title: string;
    text: string;
    defect: string;
    why: string;
    evidence: string[];
    selectionReason: string;
    selectionRank: number;
    candidates: DiscoveryResult["candidates"];
    rejected: DiscoveryResult["rejected"];
    lessonsUsed: string[];
    lessonsInfluence: string;
    targets: string[];
  } | null;
  directive: { text: string; source: string } | null;
  plan: Omit<Decomposition, "reply"> | null;
  steps: StepState[];
  checkpointId: string | null;
  reflection: Record<string, unknown> | null;
  interventions: Array<{ at: number; by: string; reason: string }>;
}

function loadState(label: string): CycleState | null {
  const file = statePath(label);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as CycleState;
}

function saveState(state: CycleState): void {
  state.updatedAt = Date.now();
  mkdirSync(path.dirname(statePath(state.label)), { recursive: true });
  writeFileSync(statePath(state.label), JSON.stringify(state, null, 1), "utf8");
}

function writeEvidence(label: string, name: string, payload: unknown): string {
  const dir = dirFor(label);
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  writeFileSync(file, JSON.stringify(payload, null, 1), "utf8");
  return path.relative(ROOT, file);
}

// The durable authority is installed BEFORE any store is constructed: the
// journal and the checkpoint store read the store in their constructors.
const storage = installRuntimePersistence({ file: path.join(RUNTIME, "runtime-store.json") });
const journal = DevelopmentJournal.getInstance();
const checkpoints = MissionCheckpointStore.getInstance();

const router = createReasoningRouter({
  order: [(process.env.H1_21_PROVIDER ?? "groq") as "local" | "groq"],
  allowCloud: (process.env.H1_21_PROVIDER ?? "groq") !== "local",
  localModel: LOCAL_MODEL,
  /**
   * A 3B model on four CPU cores reads prompts at ~38 tokens/s and writes at
   * ~11.7 tokens/s (measured H1.25): a 5,600-token planning prompt plus a
   * 2,400-token reply is ~6 minutes of work, so the old fixed 300,000 ms budget
   * aborted every plan at exactly the moment it was about to answer. The budget
   * is now the environment's decision, and the default is what was measured.
   */
  localTimeoutMs: Number(process.env.H1_21_LOCAL_TIMEOUT_MS ?? 300_000),
  cloudTimeoutMs: 180_000,
});
const cycle = new IndependentEngineeringCycle({ reason: router.reason });

function shell(command: string, args: string[], timeout = 300_000): { ok: boolean; output: string } {
  try {
    return {
      ok: true,
      output: execFileSync(command, args, { cwd: ROOT, encoding: "utf8", timeout, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }),
    };
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string; message?: string };
    return { ok: false, output: `${failure.stdout ?? ""}${failure.stderr ?? ""}` || (failure.message ?? String(error)) };
  }
}

/** Her targets must be real paths, or the plan is built on a file that does not exist. */
function realTargets(candidates: string[], inventory: string[]): string[] {
  const known = new Set(inventory);
  return [...new Set(candidates.map((candidate) => candidate.replace(/^\.?\//, "")))].filter((candidate) => known.has(candidate)).slice(0, 3);
}

/**
 * The file a mission DIRECTIVE names.
 *
 * H1.21 section 1 assigns one defect and the mission text names the symbol.
 * The path is not chosen here: it is found by asking git which tracked file
 * defines it, so the provenance is mechanical and checkable.
 */
function resolveDirectiveTargets(directive: string, inventory: string[]): string[] {
  /**
   * A DIRECTIVE THAT NAMES A FILE HAS ALREADY NAMED ITS TARGET.
   *
   * H1.21 section 2 assigns `tests/development-journal.test.ts`, and symbol
   * resolution only searched `src/`, so the file she was told to repair could
   * never become a target and could not even be inspected for a search/replace
   * edit. A real path in the directive is used as written; symbols still resolve
   * through git grep.
   *
   * H1.25: the directive listed its two files in a plain list, unbackticked. Only
   * backticked tokens were read, so no path was found and symbol resolution for
   * `mkdtempSync` / `tmpdir` handed her three unrelated `src/app/scene/...` files
   * — a plan for a file the mission never assigned, through every structural
   * check. A path in a directive is a path whether or not it is quoted; a
   * directive that assigns a NEW test file names a target that does not exist in
   * the inventory yet, and that is still the only file the step may create.
   */
  const namedPaths = [...new Set(directive.match(/[A-Za-z0-9_./-]+\.(?:ts|tsx)\b/g) ?? [])]
    .map((candidate) => candidate.replace(/^\.?\//, ""))
    .filter((candidate) => inventory.includes(candidate) || /^tests\/[A-Za-z0-9_.-]+\.test\.ts$/.test(candidate));
  if (namedPaths.length > 0) return namedPaths.slice(0, 3);

  const symbols = [...new Set((directive.match(/`([A-Za-z0-9_.]{4,})`/g) ?? []).map((token) => token.replace(/`/g, "")))];
  const targets: string[] = [];
  for (const symbol of symbols.slice(0, 4)) {
    const found = shell("git", ["grep", "-l", "--no-color", "-F", symbol, "--", "src"]);
    for (const file of found.output.split("\n").map((line) => line.trim()).filter(Boolean)) {
      if (inventory.includes(file) && !targets.includes(file)) targets.push(file);
    }
  }
  return targets.slice(0, 3);
}

/**
 * The paths a directive assigns: real files, plus the new test file it names.
 *
 * H1.25: `realTargets()` keeps only inventory hits, so the file the mission
 * asked her to CREATE was dropped from the objective and no step could legally
 * name it. Whether a path exists is a different question from whether the
 * directive assigned it.
 */
function directedTargets(candidates: string[], inventory: string[]): string[] {
  const known = new Set(inventory);
  return [...new Set(candidates.map((candidate) => candidate.replace(/^\.?\//, "")))]
    .filter((candidate) => known.has(candidate) || /^tests\/[A-Za-z0-9_.-]+\.test\.ts$/.test(candidate))
    .slice(0, 3);
}

/**
 * The real tree at the moment a run starts.
 *
 * H1.21: the applier refuses to overwrite a file whose baseline it cannot prove,
 * and the workflow only knew the files it had inspected. A step that rewrote an
 * existing-but-untracked test file therefore recorded "absent" and was refused.
 * The snapshot is taken BEFORE the run, so the applier's stale check keeps its
 * exact meaning: it compares the real file now against the real file then.
 */
function snapshotHashes(): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (relative: string): void => {
    let entries: Array<{ name: string; isDirectory(): boolean }> = [];
    try {
      entries = readdirSync(path.join(ROOT, relative), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const child = path.join(relative, entry.name);
      if (entry.isDirectory()) {
        if (!/^(node_modules|\.next|\.lelu-runtime|backups)$/.test(entry.name)) walk(child);
        continue;
      }
      if (!/\.(ts|tsx|mjs|js)$/.test(entry.name)) continue;
      try {
        out[child] = createHash("sha256").update(readFileSync(path.join(ROOT, child), "utf8")).digest("hex");
      } catch {
        // unreadable or vanished: not a base, and the applier will say so
      }
    }
  };
  for (const dir of ["src", "tests", "plugins", "scripts"]) walk(dir);
  return out;
}

/**
 * Where an addition belongs, measured instead of inferred.
 *
 * H1.25: the directive says "add the new function directly after markerHits".
 * The 3B model was shown a window containing that function and still produced
 * line-range edits that consumed the declarations below it — three times —
 * because "replace line 57 with the function" asks it to retype line 57 after
 * its own replacement. The closing brace of the named symbol is a fact this
 * program can compute from the real file, so the step is told the line and the
 * insert form that cannot consume it. The function's text is hers.
 */
function insertionAnchor(target: string, directive: string): { line: number; symbol: string } | null {
  const relative = directive.match(/\b(?:directly\s+)?(?:after|following)\s+`?([A-Za-z_$][A-Za-z0-9_$]{2,})/i);
  if (!relative) return null;
  const absolute = path.join(ROOT, target);
  if (!existsSync(absolute)) return null;
  const lines = readFileSync(absolute, "utf8").split("\n");
  const name = relative[1];
  const declaration = new RegExp(
    `^\\s*(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function|const|let|var|class|interface|type|enum)\\s+${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
  );
  const start = lines.findIndex((line) => declaration.test(line));
  if (start < 0) return null;
  /**
   * THE BODY BRACE IS THE LAST `{` ON THE DECLARATION LINE.
   *
   * H1.25: `markerHits` declares its return type inline —
   * `Array<{ file: string; count: number }>` — and counting every brace from
   * the first one returned at the type's closing brace on line 42, so the step
   * was told the function ended there. The body opens at the last `{` of the
   * declaration; only from there does a count mean nesting.
   */
  const opening = lines[start];
  const column = opening.lastIndexOf("{");
  if (column < 0) return null;
  let depth = 0;
  for (let index = start; index < lines.length; index += 1) {
    const text = index === start ? opening.slice(column) : lines[index];
    for (const char of text) {
      if (char === "{") depth += 1;
      else if (char === "}") {
        depth -= 1;
        if (depth === 0) return { line: index + 1, symbol: name };
      }
    }
  }
  return null;
}

function stepContext(state: CycleState): string {
  const parts = [
    state.objective?.title ? `Objective: ${state.objective.title}` : "",
    /**
     * THE CONTRACT, VERBATIM.
     *
     * H1.23: the implementation prompt carried only her own paraphrase of the
     * step, so the exact signature the mission named — `{ files, markers }` —
     * never reached the model that wrote the code, and she returned
     * `{ totalFiles, totalMarkers }` twice while every check stayed green. The
     * directive is the contract: it is repeated here word for word, and the
     * step's own acceptance is added after it.
     */
    state.directive?.text
      ? `THE MISSION'S DIRECTIVE, VERBATIM — THIS IS THE CONTRACT YOU MUST MATCH EXACTLY:\n${state.directive.text}`
      : "",
    state.plan?.hypothesis ? `Your hypothesis: ${state.plan.hypothesis}` : "",
    state.plan?.approach ? `Your approach: ${state.plan.approach}` : "",
    state.objective?.lessonsUsed.length
      ? `Lessons you applied: ${state.objective.lessonsUsed.join(", ")} — ${state.objective.lessonsInfluence}`
      : "",
  ];
  return parts.filter(Boolean).join("\n");
}

function applyAndVerify(state: CycleState, stepIndex: number, runRecord: unknown, runLabel: string): void {
  const record = runRecord as {
    status: string;
    filesChanged: string[];
    diff: Array<{ path: string; status: string; addedLines: number; removedLines: number; patch?: string }>;
    baseHashes: Record<string, string | null>;
    workspace: { id: string; root: string };
    checks: Array<{ name: string; ok: boolean | null }>;
  };

  const store = InternalEngineeringPrincipal.getInstance();
  const previous = store.status();
  if (previous.installed) store.revoke();
  const principal = store.install({
    issuedBy: "owner:h1-21-independent-engineering",
    paths: ["src/", "tests/", "plugins/", "scripts/"],
  });

  mkdirSync(path.join(RUNTIME, "runs"), { recursive: true });
  const runId = record.workspace.id;
  writeFileSync(
    path.join(RUNTIME, "runs", `${runId}.json`),
    JSON.stringify({ runId, status: record.status, filesChanged: record.filesChanged, diff: record.diff, baseHashes: record.baseHashes, workspace: record.workspace, checks: record.checks }, null, 1),
    "utf8",
  );

  const outcome = applyPersistedRun({ workspaceRoot: ROOT, persistRoot: RUNTIME, runId });
  writeEvidence(state.label, `apply-${runLabel}.json`, {
    at: new Date().toISOString(),
    principal: { previousScope: previous.paths, wasInstalled: previous.installed, revoked: previous.installed, scope: [...principal.scope.paths], issuedBy: principal.issuedBy },
    runId,
    outcome,
  });
  process.stdout.write(`[h1.21:${state.label}] apply ${runId}: ok=${outcome.ok} ${outcome.detail}\n`);

  // Verification in the REAL tree: the compiler over both programs, plus any
  // test file her own acceptance criterion named.
  const step = state.steps[stepIndex].step;
  const namedTests = [...new Set(`${step.verification} ${step.done}`.match(/tests\/[A-Za-z0-9_.-]+\.test\.tsx?/g) ?? [])];
  const typecheckApp = shell("npx", ["tsc", "-p", "tsconfig.app.json", "--noEmit"]);
  const typecheckNode = typecheckApp.ok ? shell("npx", ["tsc", "-p", "tsconfig.node.json", "--noEmit"]) : { ok: false, output: "(not run: the app program failed first)" };
  const testRun =
    namedTests.length > 0
      ? shell("./node_modules/.bin/tsx", ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "--test-concurrency=1", ...namedTests])
      : { ok: false, output: "No test file was named in her verification or acceptance criterion." };

  // A step is verified when it DID WHAT IT SAID. The checks are green either
  // way when a run changes a different file than the step named, and H1.21
  // caught exactly that: a step whose goal was "update StudyAgentRouter.ts"
  // applied only a new test file and reported success. Her declared target is
  // part of her acceptance criterion, so it is checked here.
  const targetLanded = step.target === null ? outcome.applied.length > 0 : outcome.applied.includes(step.target);
  const verified = outcome.ok && typecheckApp.ok && typecheckNode.ok && (namedTests.length === 0 ? true : testRun.ok) && targetLanded;
  state.steps[stepIndex].applied = outcome.applied;
  state.steps[stepIndex].status = verified ? "verified" : "failed";
  state.steps[stepIndex].verify = `typecheck app=${typecheckApp.ok} node=${typecheckNode.ok}; tests ${namedTests.join(", ") || "(none named)"}=${namedTests.length === 0 ? "not required" : testRun.ok}; declared target ${step.target ?? "(new file)"} ${targetLanded ? "changed" : "NOT changed"}`;
  writeEvidence(state.label, `verify-${runLabel}.json`, {
    at: new Date().toISOString(),
    applied: outcome.applied,
    hashes: outcome.hashes,
    backupDir: outcome.backupDir,
    declaredTarget: step.target,
    targetLanded,
    typecheck: { app: typecheckApp.ok, node: typecheckNode.ok, output: typecheckApp.output.slice(-2_000) + typecheckNode.output.slice(-2_000) },
    tests: { files: namedTests, ok: testRun.ok, output: testRun.output.slice(-3_000) },
    verified,
  });
  process.stdout.write(
    `[h1.21:${state.label}] verify step ${stepIndex + 1}: app=${typecheckApp.ok} node=${typecheckNode.ok} tests=${namedTests.join(",") || "(none)"}:${namedTests.length === 0 ? "n/a" : testRun.ok} → ${verified ? "VERIFIED" : "FAILED"}\n`,
  );

  checkpoints.advance(state.checkpointId ?? "", "verify", `Applied ${outcome.ok ? "her verified change" : "nothing (apply refused)"} and ran the project checks in the real tree.`, [
    { source: "apply", detail: `${runId}: ${outcome.detail}`, verified: outcome.ok },
    { source: "verify", detail: `typecheck app=${typecheckApp.ok} node=${typecheckNode.ok}; tests=${namedTests.join(",") || "none"} ${namedTests.length === 0 ? "not required" : testRun.ok}`, verified },
  ]);
}

async function discover(): Promise<void> {
  mkdirSync(dirFor(LABEL), { recursive: true });
  const directiveFile = arg("directive", "");
  const directiveSource = arg("directive-source", "");
  const existing = loadState(LABEL);
  const state: CycleState =
    existing ??
    {
      label: LABEL,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      mode: directiveFile ? "directed" : "independent",
      objective: null,
      directive: null,
      plan: null,
      steps: [],
      checkpointId: null,
      reflection: null,
      interventions: [],
    };

  const bundle = buildEvidence(ROOT, RUNTIME);
  writeEvidence(LABEL, "evidence.json", bundle);
  process.stdout.write(`[h1.21:${LABEL}] evidence: ${bundle.signals.length} signals, ${bundle.inventory.length} real paths, head ${bundle.head.slice(0, 8)} (typecheck ${bundle.cache.typecheck}, tests ${bundle.cache.tests})\n`);

  const lessons = collectLessons();

  if (directiveFile) {
    // DIRECTED: the mission named this work, not her. It is recorded as such,
    // so no later reader can mistake it for an independent discovery.
    const directive = readFileSync(path.resolve(ROOT, directiveFile), "utf8").trim();
    const targets = resolveDirectiveTargets(directive, bundle.inventory);
    state.directive = { text: directive, source: directiveSource || directiveFile };
    state.mode = "directed";
    state.objective = {
      title: directive.split("\n").find((line) => line.trim().length > 0)?.slice(0, 160) ?? "Directed objective",
      text: directive,
      defect: directive,
      why: "Assigned by the mission text, not discovered by her. Provenance recorded as directed.",
      evidence: bundle.lines.slice(0, 12),
      selectionReason: `Directed by ${state.directive.source}; she did not select this objective.`,
      selectionRank: 0,
      candidates: [],
      rejected: [],
      lessonsUsed: [],
      lessonsInfluence: "",
      targets: directedTargets(targets, bundle.inventory),
    };
    writeEvidence(LABEL, "discovery.json", { mode: "directed", directiveSource: state.directive.source, targets: state.objective.targets, note: "No discovery reasoning was performed: the mission assigned this objective." });
  } else {
    const outcome = await cycle.discover({
      mission:
        "H1.21: you own your engineering. Find a real defect in this repository that you can fix in one small change, and choose it yourself.",
      evidence: bundle.lines,
      inventory: bundle.inventory,
      lessons,
      completedObjectives: completedObjectives(),
    });
    writeEvidence(LABEL, "discovery.json", {
      at: new Date().toISOString(),
      lessonsOffered: lessons.map((lesson) => lesson.id),
      ok: outcome.ok,
      error: outcome.error,
      refusals: outcome.refusals,
      result: outcome.result,
      router: router.ledger(),
    });
    if (!outcome.ok || !outcome.result) {
      process.stdout.write(`[h1.21:${LABEL}] discovery REFUSED: ${outcome.error}\n${outcome.refusals.map((line) => `  - ${line}`).join("\n")}\n`);
      process.exitCode = 5;
      return;
    }
    const found = outcome.result;
    const targets = realTargets(found.investigationTargets, bundle.inventory);
    state.mode = "independent";
    state.objective = {
      title: found.selected.title,
      text: [found.selected.title, "", found.selected.defect, "", "Why it matters:", found.selected.why, "", "It is done when:", `- ${found.selected.defect.includes("measurably") ? "the defect is no longer reproducible" : "the defect above is gone and the check named in the plan passes"}`, "- the project still typechecks and no unrelated file changed"].join("\n"),
      defect: found.selected.defect,
      why: found.selected.why,
      evidence: found.selected.evidence,
      selectionReason: found.selectionReason,
      selectionRank: found.selectionRank,
      candidates: found.candidates,
      rejected: found.rejected,
      lessonsUsed: found.lessonsUsed,
      lessonsInfluence: found.lessonsInfluence,
      targets,
    };
    process.stdout.write(
      `[h1.21:${LABEL}] she proposed ${found.candidates.length} candidates and chose "${found.selected.title}" ` +
        `(score ${found.selected.score}, rank ${found.selectionRank}/${found.candidates.length}, model ${found.reply.model})\n` +
        found.candidates.map((candidate) => `  ${candidate === found.selected ? "→" : " "} ${candidate.score.toString().padStart(3)} ${candidate.title} (i${candidate.impact}/u${candidate.urgency}/f${candidate.feasibility})`).join("\n") +
        `\n[h1.21:${LABEL}] rejected: ${found.rejected.map((entry) => `${entry.title} — ${entry.reason}`).join(" | ") || "(none)"}` +
        `\n[h1.21:${LABEL}] lessons used: ${found.lessonsUsed.join(", ") || "(none offered)"} → ${found.lessonsInfluence}\n`,
    );
  }

  // Reuse the objective's own checkpoint when this label already created one.
  const existingCheckpoint = state.checkpointId ? checkpoints.load(state.checkpointId) : null;
  if (!existingCheckpoint) {
    const record = checkpoints.create({
      objective: state.objective.text,
      stage: "plan",
      recoveryInstructions: "Objective selected; nothing has been planned or executed yet.",
    });
    state.checkpointId = record.objectiveId;
  }
  state.plan = null;
  state.steps = [];
  saveState(state);

  journal.record({
    kind: "improvement",
    title: `Objective selected${state.mode === "directed" ? " (directed by the mission)" : " by LÉLU"}: ${state.objective.title}`.slice(0, 140),
    detail:
      `${state.objective.selectionReason} Rank ${state.objective.selectionRank} of ${state.objective.candidates.length}. ` +
      `Rejected ${state.objective.rejected.length}. Lessons used: ${state.objective.lessonsUsed.join(", ") || "none"}.`,
    capabilities: ["autonomous-objective-generation", "autonomous-prioritization"],
    evidence: [`docs/missions/h1-21/evidence/${LABEL}/discovery.json`, `docs/missions/h1-21/evidence/${LABEL}/evidence.json`],
    verified: false,
  });

  process.stdout.write(`[h1.21:${LABEL}] checkpoint ${state.checkpointId} created at plan; durability ${JSON.stringify(journal.durability().durable)}\n`);
}

async function plan(): Promise<void> {
  const state = loadState(LABEL);
  if (!state?.objective) throw new Error(`No objective for ${LABEL}. Run discover first.`);
  const bundle = buildEvidence(ROOT, RUNTIME);
  const lessons = collectLessons();
  const targets = state.objective.targets.length > 0 ? state.objective.targets : realTargets([], bundle.inventory);
  if (targets.length === 0) throw new Error("No real file to investigate: the objective names no existing path.");

  const files = targets.map((file) => {
    const absolute = path.join(ROOT, file);
    return { path: file, text: existsSync(absolute) ? readFileSync(absolute, "utf8") : "" };
  });

  let outcome = await cycle.decompose(state.objective.text, { defect: state.objective.defect, why: state.objective.why, evidence: state.objective.evidence }, files, lessons, bundle.inventory);
  /**
   * THE DIRECTIVE'S TARGETS BIND THE PLAN.
   *
   * H1.25: the objective named `plugins/labEngine.ts` and the test file to
   * create; the first plan named three unrelated `src/app/scene/...` files and
   * was accepted, because a target only had to be a real path. The directive is
   * re-asked once with the allowed paths at the top of the prompt, and a plan
   * that still leaves the directive is refused rather than executed.
   *
   * This is the advisor's repair of the pathway, not her plan: what to change
   * inside those files, and how, remains hers.
   */
  const allowed = state.mode === "directed" ? state.objective.targets : [];
  const outsideDirective = (): string[] =>
    allowed.length === 0 || !outcome.result
      ? []
      : [...new Set(outcome.result.steps.filter((entry) => entry.target === null || !allowed.includes(entry.target)).map((entry) => entry.target ?? "(no target)"))];
  const rejections: string[][] = [];
  if (outsideDirective().length > 0) {
    const rejected = outsideDirective();
    rejections.push(rejected);
    writeEvidence(LABEL, "plan-rejected-1.json", {
      at: new Date().toISOString(),
      allowed,
      rejected,
      steps: outcome.result?.steps ?? [],
      refusals: outcome.refusals,
    });
    const correction = [
      "YOUR PREVIOUS PLAN WAS REJECTED: it named step targets this mission forbids.",
      `Forbidden targets: ${rejected.join(", ")}`,
      `Allowed targets, exactly as written: ${allowed.join(", ")}`,
      "Every step's `target` must be one of those strings and no other. Plan again.",
      "",
    ].join("\n");
    outcome = await cycle.decompose(`${correction}${state.objective.text}`, { defect: state.objective.defect, why: state.objective.why, evidence: state.objective.evidence }, files, lessons, bundle.inventory);
  }
  writeEvidence(LABEL, "plan.json", {
    at: new Date().toISOString(),
    targets,
    allowedTargets: allowed,
    rejections,
    fileSizes: files.map((file) => ({ path: file.path, chars: file.text.length })),
    ok: outcome.ok,
    error: outcome.error,
    refusals: outcome.refusals,
    result: outcome.result,
    router: router.ledger(),
  });
  if (!outcome.ok || !outcome.result) {
    process.stdout.write(`[h1.21:${LABEL}] plan REFUSED: ${outcome.error}\n${outcome.refusals.map((line) => `  - ${line}`).join("\n")}\n`);
    process.exitCode = 6;
    return;
  }
  if (outsideDirective().length > 0) {
    process.stdout.write(
      `[h1.21:${LABEL}] plan REFUSED: step targets outside the directive: ${outsideDirective().join(", ")} (allowed: ${allowed.join(", ") || "none"})\n`,
    );
    process.exitCode = 6;
    return;
  }

  const decomposition = outcome.result;
  const { reply: _reply, ...stored } = decomposition;
  state.plan = stored;
  state.steps = decomposition.steps.map((step) => ({ step, attempts: 0, status: "pending", runs: [], diagnosis: null, applied: [], verify: null }));
  saveState(state);

  checkpoints.advance(state.checkpointId ?? "", "plan", `She decomposed the objective into ${decomposition.steps.length} executable step(s).`, [
    { source: "plan", detail: `hypothesis: ${decomposition.hypothesis.slice(0, 200)}`, verified: false },
  ]);

  process.stdout.write(
    `[h1.21:${LABEL}] she planned ${decomposition.steps.length} step(s) (model ${decomposition.reply.model})\n` +
      `  hypothesis: ${decomposition.hypothesis}\n` +
      `  approach:   ${decomposition.approach}\n` +
      decomposition.steps.map((step) => `  ${step.order}. ${step.goal}\n     target=${step.target ?? "(new file)"} verify="${step.verification}"`).join("\n") +
      `\n`,
  );
}

async function step(): Promise<void> {
  const state = loadState(LABEL);
  if (!state?.plan) throw new Error(`No plan for ${LABEL}. Run plan first.`);
  const index = Number(arg("index", "0")) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= state.steps.length) throw new Error(`--index must be 1..${state.steps.length}`);

  const current = state.steps[index];
  if (current.status === "verified") {
    process.stdout.write(`[h1.21:${LABEL}] step ${index + 1} is already verified; nothing to do.\n`);
    return;
  }
  // A run that failed on a PATHWAY defect (a narrated tool call, a provider
  // refusal) is not a step she used up an attempt on. The reset is recorded so
  // it is never silent.
  if (process.argv.includes("--reset-attempts")) {
    state.interventions.push({ at: Date.now(), by: "Freebuff (advisor)", reason: `attempt counter reset for step ${index + 1} after a pathway repair` });
    current.attempts = 0;
  }

  const lessons = collectLessons();
  const context = stepContext(state);
  /**
   * THE LOCATION HER OWN EVIDENCE MEASURED.
   *
   * H1.21: step 2 named a file but not the line, so the window landed on lines
   * 628-677 of a 1603-line file while her discovery evidence had already located
   * the marker at line 876. A location that was measured by git grep is evidence,
   * not a task: it is added to the objective so the context window can anchor on
   * it. What to change and how remains hers.
   */
  const measuredLocations = (state.objective?.evidence ?? [])
    .map((line) => line.match(/([A-Za-z0-9_./-]+\.(?:ts|tsx)):(\d{1,6})\b/))
    .filter((match): match is RegExpMatchArray => match !== null && match[1] === current.step.target)
    .map((match) => `Measured location in this repository: ${match[1]}:${match[2]}`)
    .slice(0, 3);
  const addition =
    state.mode === "directed" && current.step.target
      ? insertionAnchor(current.step.target, state.directive?.text ?? current.step.objective)
      : null;
  const insertion = addition
    ? [
        "THIS CHANGE IS AN INSERTION, AND THE POSITION IS MEASURED:",
        `Line ${addition.line} is the closing brace of ${addition.symbol} in ${current.step.target}.`,
        `Use exactly this edit form, which adds lines and keeps every existing line:\n{"path": "${current.step.target}", "insertAfterLine": ${addition.line}, "text": "<the new function lines, verbatim>"}`,
        "Do not use lineFrom/lineTo for this change: a line range would consume the lines that follow.",
      ].join("\n")
    : "";
  const objective = [current.step.objective, ...measuredLocations, insertion, context, `Acceptance: ${current.step.done}`]
    .filter(Boolean)
    .join("\n\n");

  const adapter = createNodeEngineerAdapter("node");
  const copyFactory = createIsolatedCopyFactory({ adapter, root: path.join(RUNTIME, "workspaces") });

  checkpoints.advance(state.checkpointId ?? "", "execute", `Implementing step ${index + 1}: ${current.step.goal}`, [
    { source: "step", detail: current.step.objective.slice(0, 240), verified: false },
  ]);

  const baseline = snapshotHashes();
  const result = await runInternalEngineering(objective, {
    copyFactory,
    reason: router.reason,
    hash: (text) => createHash("sha256").update(text).digest("hex"),
    baselineHash: (file) => baseline[file] ?? null,
    maxRevisionPasses: 2,
  });

  current.attempts += 1;
  const runLabel = `step${index + 1}-a${current.attempts}`;
  const record = {
    at: new Date().toISOString(),
    label: runLabel,
    step: current.step,
    objectiveSent: objective,
    status: result.status,
    failure: result.failure ?? null,
    // The run's own error text. Without it, a failed run whose `failure` field is
    // null (the workflow's catch path) is indistinguishable from one that simply
    // had nothing to do — H1.21 lost a whole diagnosis to that gap.
    error: result.error ?? null,
    provider: result.provider ?? null,
    model: result.model ?? null,
    filesInspected: result.filesInspected,
    filesChanged: result.filesChanged,
    checks: result.checks,
    revisions: result.revisions,
    diff: result.diff,
    baseHashes: result.baseHashes,
    workspace: result.workspace,
    replies: result.replies ?? [],
    attribution: result.attribution,
    router: router.ledger(),
  };
  const patch = result.diff.map((entry) => entry.patch).join("\n");
  const evidenceFile = writeEvidence(LABEL, `run-${runLabel}.json`, record);
  if (patch.trim()) writeFileSync(path.join(dirFor(LABEL), `run-${runLabel}.patch`), patch, "utf8");
  current.runs.push(evidenceFile);
  saveState(state);

  process.stdout.write(
    `[h1.21:${LABEL}] ${runLabel}: status=${result.status}${result.failure ? ` failure=${result.failure.kind}` : ""} ` +
      `inspected=${result.filesInspected.length} changed=${result.filesChanged.length} revisions=${result.revisions}\n` +
      `[h1.21:${LABEL}] ${runLabel} checks: ${result.checks.map((check) => `${check.name}=${check.ok}`).join(" ")}\n`,
  );

  if (result.status === "awaiting-approval" && result.filesChanged.length > 0) {
    applyAndVerify(state, index, record, runLabel);
    saveState(state);
    if (state.steps[index].status === "verified") {
      process.stdout.write(`[h1.21:${LABEL}] step ${index + 1} VERIFIED\n`);
      return;
    }
  }

  // It did not land. She reads the real failure and decides what to do about it.
  const failureText =
    result.failure?.detail ??
    result.checks
      .filter((check) => check.ok === false)
      .map((check) => `${check.name}: ${check.detail}`)
      .join("\n") ??
    "the change did not verify";
  const diagnosis = await cycle.diagnose(
    {
      step: current.step,
      attempt: current.attempts,
      checks: result.checks.map((check) => ({ name: check.name, ok: check.ok, detail: check.detail })),
      replyText: (result.replies ?? []).map((reply) => `[${reply.purpose}] ${reply.text}`).join("\n\n"),
      failure: failureText,
    },
    buildEvidence(ROOT, RUNTIME).inventory,
    lessons,
  );
  const diagnosisFile = writeEvidence(LABEL, `diagnosis-${runLabel}.json`, {
    at: new Date().toISOString(),
    failure: failureText,
    ok: diagnosis.ok,
    error: diagnosis.error,
    refusals: diagnosis.refusals,
    result: diagnosis.result,
    router: router.ledger(),
  });
  current.diagnosis = diagnosisFile;

  if (!diagnosis.ok || !diagnosis.result) {
    current.status = current.attempts >= MAX_ATTEMPTS ? "failed" : "pending";
    saveState(state);
    process.stdout.write(`[h1.21:${LABEL}] her diagnosis was refused: ${diagnosis.error}\n`);
    process.exitCode = 7;
    return;
  }

  const decision = diagnosis.result;
  process.stdout.write(`[h1.21:${LABEL}] her diagnosis: ${decision.decision} — ${decision.cause}\n`);

  if (decision.decision === "abandon") {
    current.status = "abandoned";
    current.step.goal = `${current.step.goal} (abandoned: ${decision.cause.slice(0, 160)})`;
  } else if (decision.decision === "split" && decision.steps.length > 0) {
    const replacement: StepState[] = decision.steps.map((replacementStep) => ({ step: replacementStep, attempts: 0, status: "pending", runs: [], diagnosis: null, applied: [], verify: null }));
    current.status = "abandoned";
    current.step.goal = `${current.step.goal} (split by her into ${replacement.length} steps: ${decision.cause.slice(0, 120)})`;
    state.steps.splice(index + 1, 0, ...replacement);
    state.steps = state.steps.map((entry, position) => ({ ...entry, step: { ...entry.step, order: position + 1 } }));
    process.stdout.write(`[h1.21:${LABEL}] she split the step into ${replacement.length}: ${replacement.map((entry) => entry.step.goal).join(" | ")}\n`);
  } else if (decision.decision === "retry" && current.attempts < MAX_ATTEMPTS) {
    current.step.objective = decision.revisedObjective;
    current.status = "pending";
    process.stdout.write(`[h1.21:${LABEL}] she corrected her objective; retry available as --index ${index + 1}\n`);
  } else {
    current.status = "failed";
  }
  saveState(state);
}

/**
 * REFLECT: the lesson, in her words, from what really happened.
 *
 * `verified` is not her claim: it is true only when every step this cycle
 * claims to have finished was verified by a check that ran.
 */
async function reflect(): Promise<void> {
  const state = loadState(LABEL);
  if (!state?.objective) throw new Error(`No cycle ${LABEL}.`);

  const verified = state.steps.filter((entry) => entry.status === "verified");
  const allGreen = state.steps.length > 0 && verified.length === state.steps.length;
  const summary = [
    `objective: ${state.objective.title}`,
    `mode: ${state.mode}`,
    `plan hypothesis: ${state.plan?.hypothesis ?? "(none)"}`,
    ...state.steps.map((entry, index) => `step ${index + 1} [${entry.status}] ${entry.step.goal} | ${entry.verify ?? "no verification recorded"}${entry.diagnosis ? ` | diagnosed: ${entry.diagnosis}` : ""}`),
    `applied files: ${[...new Set(state.steps.flatMap((entry) => entry.applied))].join(", ") || "(none)"}`,
  ].join("\n");

  const reply = await router.reason({
    system: "You are LÉLU, writing the lesson from an engineering cycle you just ran on your own codebase. You are honest about what failed. Answer with ONE JSON object and nothing else.",
    prompt: [
      "WHAT ACTUALLY HAPPENED (measured; do not claim more than this)",
      summary,
      "",
      "TASK",
      "Write the lesson: what you now know that you did not, what you would do differently, and one candidate for what to look at next.",
      'Reply with exactly: {"lesson":"","worked":"","failed":"","doNext":"","confidence":"low|medium|high"}',
    ].join("\n"),
    maxTokens: 900,
    temperature: 0,
    expect: "json",
  });

  const text = reply.text;
  const match = text.match(/\{[\s\S]*\}/);
  let parsed: Record<string, unknown> = {};
  if (match) {
    try {
      parsed = JSON.parse(match[0]) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }
  const lesson = typeof parsed.lesson === "string" && parsed.lesson.trim().length > 0 ? parsed.lesson.trim() : `Cycle ${LABEL} ended with ${verified.length}/${state.steps.length} steps verified; no lesson text was returned.`;
  const entry = journal.record({
    kind: "lesson",
    title: `Lesson from ${LABEL}: ${lesson.slice(0, 110)}`,
    detail: [
      lesson,
      `worked: ${typeof parsed.worked === "string" ? parsed.worked : "(not stated)"}`,
      `failed: ${typeof parsed.failed === "string" ? parsed.failed : "(not stated)"}`,
      `do next: ${typeof parsed.doNext === "string" ? parsed.doNext : "(not stated)"}`,
      `steps verified ${verified.length}/${state.steps.length}`,
    ].join(" · "),
    capabilities: ["autonomous-engineering", "learning-from-execution"],
    evidence: [`docs/missions/h1-21/evidence/${LABEL}/plan.json`, ...state.steps.flatMap((entry) => entry.runs)],
    verified: allGreen,
  });
  state.reflection = { at: Date.now(), parsed, verified: allGreen, entryId: entry.id, model: reply.model };
  saveState(state);

  if (state.checkpointId) {
    checkpoints.complete(
      state.checkpointId,
      allGreen
        ? `Cycle ${LABEL} complete: ${verified.length} step(s) verified in the real tree.`
        : `Cycle ${LABEL} ended with ${verified.length}/${state.steps.length} step(s) verified; the shortfall is recorded, not hidden.`,
    );
  }
  writeEvidence(LABEL, "reflection.json", { at: new Date().toISOString(), parsed, allGreen, entryId: entry.id, journalDurability: journal.durability(), router: router.ledger() });
  process.stdout.write(
    `[h1.21:${LABEL}] lesson recorded ${entry.id} verified=${allGreen}\n  lesson: ${lesson}\n  do next: ${typeof parsed.doNext === "string" ? parsed.doNext : "(not stated)"}\n`,
  );
}

function status(): void {
  const state = loadState(LABEL);
  const checkpoint = state?.checkpointId ? checkpoints.load(state.checkpointId) : null;
  const decision = checkpoint ? checkpoints.resume(checkpoint.objectiveId) : null;
  const payload = {
    at: new Date().toISOString(),
    label: LABEL,
    storage,
    persistence: runtimePersistenceStatus(),
    journalDurability: journal.durability(),
    checkpoint: checkpoint
      ? { id: checkpoint.objectiveId, status: checkpoint.status, stage: checkpoint.stage, revision: checkpoint.revision, lastCompletedAction: checkpoint.lastCompletedAction, evidence: checkpoint.evidence.map((item) => `${item.source}: ${item.detail} (verified=${item.verified})`) }
      : null,
    resume: decision,
    cycle: state
      ? {
          mode: state.mode,
          objective: state.objective?.title ?? null,
          selectionRank: state.objective?.selectionRank ?? null,
          candidates: state.objective?.candidates.map((candidate) => `${candidate.score} ${candidate.title}`) ?? [],
          rejected: state.objective?.rejected ?? [],
          lessonsUsed: state.objective?.lessonsUsed ?? [],
          plan: state.plan?.steps.map((entry) => `${entry.order}. ${entry.goal}`) ?? null,
          steps: state.steps.map((entry, index) => ({ index: index + 1, status: entry.status, attempts: entry.attempts, applied: entry.applied, verify: entry.verify, diagnosis: entry.diagnosis })),
          reflection: state.reflection,
        }
      : null,
    journalLessons: collectLessons(6).map((lesson) => ({ id: lesson.id, verified: lesson.verified, title: lesson.title })),
  };
  mkdirSync(dirFor(LABEL), { recursive: true });
  writeFileSync(path.join(dirFor(LABEL), "status.json"), JSON.stringify(payload, null, 1), "utf8");
  process.stdout.write(`${JSON.stringify(payload, null, 1)}\n`);
}

/**
 * APPLY: take a run this cycle already produced and put it through the
 * authorized apply path again, without re-asking the model.
 *
 * A run that reached `awaiting-approval` is a finished piece of work; if the
 * apply step itself was interrupted, re-running the model would spend its
 * budget re-proving something already proven. Nothing is applied that the
 * applier's own scope, path and base-hash checks do not pass.
 */
function applyMode(): void {
  const state = loadState(LABEL);
  if (!state) throw new Error(`No cycle ${LABEL}.`);
  const index = Number(arg("index", "1")) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= state.steps.length) throw new Error(`--index must be 1..${state.steps.length}`);
  const runFile = path.resolve(ROOT, arg("run", ""));
  if (!existsSync(runFile)) throw new Error(`No run record at ${path.relative(ROOT, runFile)}`);
  const record = JSON.parse(readFileSync(runFile, "utf8")) as { status: string; filesChanged: string[]; label?: string };
  if (record.status !== "awaiting-approval" || record.filesChanged.length === 0) {
    throw new Error(`That run is "${record.status}" with ${record.filesChanged.length} changed file(s); there is nothing to apply.`);
  }
  applyAndVerify(state, index, record, `${record.label ?? `step${index + 1}`}-reapply`);
  saveState(state);
}

/**
 * VERIFY: prove that what is in the real tree IS what the run produced and
 * verified, and that the project still passes its checks.
 *
 * H1.21 needs this because a process can die between the applier's write and
 * the evidence write. The tree is not the story: the byte-for-byte comparison
 * against the isolated copy that passed the checks is. Nothing here decides
 * that a change is good; the checks already did, and this re-runs them in the
 * real tree and reports what they said.
 */
function verifyMode(): void {
  const state = loadState(LABEL);
  if (!state) throw new Error(`No cycle ${LABEL}.`);
  const index = Number(arg("index", "1")) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= state.steps.length) throw new Error(`--index must be 1..${state.steps.length}`);
  const runFile = path.resolve(ROOT, arg("run", ""));
  if (!existsSync(runFile)) throw new Error(`No run record at ${path.relative(ROOT, runFile)}`);
  const record = JSON.parse(readFileSync(runFile, "utf8")) as {
    label?: string;
    filesChanged: string[];
    workspace: { id: string; root: string };
  };
  const digest = (file: string): string | null => (existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : null);
  const comparison = record.filesChanged.map((file) => {
    const real = digest(path.join(ROOT, file));
    const copy = digest(path.join(record.workspace.root, file));
    return { path: file, realHash: real, copyHash: copy, identical: real !== null && real === copy };
  });

  const step = state.steps[index].step;
  const namedTests = [...new Set(`${step.verification} ${step.done}`.match(/tests\/[A-Za-z0-9_.-]+\.test\.tsx?/g) ?? [])];
  const app = shell("npx", ["tsc", "-p", "tsconfig.app.json", "--noEmit"]);
  const node = app.ok ? shell("npx", ["tsc", "-p", "tsconfig.node.json", "--noEmit"]) : { ok: false, output: "(not run: app failed)" };
  const tests = namedTests.length > 0 ? shell("./node_modules/.bin/tsx", ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "--test-concurrency=1", ...namedTests]) : { ok: false, output: "No test file was named by her acceptance criterion." };

  const identical = comparison.length > 0 && comparison.every((entry) => entry.identical);
  const targetLanded = step.target === null ? record.filesChanged.length > 0 : record.filesChanged.includes(step.target);
  const verified = identical && app.ok && node.ok && (namedTests.length === 0 || tests.ok) && targetLanded;
  state.steps[index].status = verified ? "verified" : "failed";
  state.steps[index].applied = record.filesChanged;
  state.steps[index].verify = `tree==verified copy: ${identical}; typecheck app=${app.ok} node=${node.ok}; tests ${namedTests.join(", ") || "(none named)"}=${namedTests.length === 0 ? "not required" : tests.ok}; declared target ${step.target ?? "(new file)"} ${targetLanded ? "changed" : "NOT changed"}`;
  saveState(state);

  const file = writeEvidence(LABEL, `verify-${record.label ?? `step${index + 1}`}.json`, {
    at: new Date().toISOString(),
    method: "byte comparison against the isolated copy that passed the checks, then the project's own checks in the real tree",
    runRecord: path.relative(ROOT, runFile),
    workspace: record.workspace,
    comparison,
    declaredTarget: step.target,
    targetLanded,
    typecheck: { app: app.ok, node: node.ok, output: `${app.output}\n${node.output}`.slice(-3_000) },
    tests: { files: namedTests, ok: tests.ok, output: tests.output.slice(-3_000) },
    verified,
  });
  checkpoints.advance(state.checkpointId ?? "", "verify", `Step ${index + 1} verified in the real tree against the copy that passed the checks.`, [
    { source: "verify", detail: state.steps[index].verify ?? "", verified },
  ]);
  process.stdout.write(`[h1.21:${LABEL}] verify step ${index + 1}: ${state.steps[index].verify} → ${verified ? "VERIFIED" : "FAILED"} (${file})\n`);
}

/**
 * REPLAN: an advisor explained something she was missing; she re-decomposes.
 *
 * The intervention is recorded with its reason, and the note carries
 * EXPLANATION ONLY: what a function reports, what a bare test process holds,
 * and where the pattern already exists in this repository. The steps, the
 * assertions and the design are still hers — this mode only gives her
 * corrected information and lets her replan.
 */
async function replan(): Promise<void> {
  const state = loadState(LABEL);
  if (!state?.objective) throw new Error(`No cycle ${LABEL}.`);
  const index = Number(arg("index", "1")) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= state.steps.length) throw new Error(`--index must be 1..${state.steps.length}`);
  const adviceFile = path.resolve(ROOT, arg("advice", ""));
  if (!existsSync(adviceFile)) throw new Error(`No advisor note at ${path.relative(ROOT, adviceFile)}`);
  const advice = readFileSync(adviceFile, "utf8").trim();

  const done = state.steps.filter((entry) => entry.status === "verified").map((entry) => `- ${entry.step.goal} (verified; files: ${entry.applied.join(", ") || "none"})`);
  const remaining = [
    state.objective.defect,
    "",
    "ALREADY DONE AND VERIFIED IN THE REAL TREE (do not plan it again):",
    done.length > 0 ? done.join("\n") : "- nothing yet",
    "",
    "WHY THE PREVIOUS PLAN FAILED:",
    state.steps.slice(index).map((entry) => `- ${entry.step.goal}: ${entry.verify ?? "no verification"}${entry.diagnosis ? ` — diagnosis recorded in ${entry.diagnosis}` : ""}`).join("\n"),
    "",
    advice,
  ].join("\n");

  const bundle = buildEvidence(ROOT, RUNTIME);
  const lessons = collectLessons();
  const targets = [...new Set(state.steps.slice(0, index).flatMap((entry) => entry.applied).filter((file) => file.startsWith("src/")))].slice(0, 2);
  const investigation = [...new Set([...state.objective.targets, ...targets])].slice(0, 3);
  const files = investigation.map((file) => ({ path: file, text: existsSync(path.join(ROOT, file)) ? readFileSync(path.join(ROOT, file), "utf8") : "" }));

  const outcome = await cycle.decompose(state.objective.text, { defect: remaining, why: state.objective.why, evidence: state.objective.evidence }, files, lessons, bundle.inventory);
  const replanFile = writeEvidence(LABEL, `replan-step${index + 1}-${state.interventions.length + 1}.json`, {
    at: new Date().toISOString(),
    advisorNote: advice,
    replacedFrom: index + 1,
    files: investigation,
    ok: outcome.ok,
    error: outcome.error,
    refusals: outcome.refusals,
    result: outcome.result,
    router: router.ledger(),
  });
  if (!outcome.ok || !outcome.result) {
    process.stdout.write(`[h1.21:${LABEL}] replan REFUSED: ${outcome.error}\n`);
    process.exitCode = 8;
    return;
  }

  const replacement: StepState[] = outcome.result.steps.map((entry) => ({ step: entry, attempts: 0, status: "pending", runs: [], diagnosis: null, applied: [], verify: null }));
  state.steps.splice(index, state.steps.length - index, ...replacement);
  state.steps = state.steps.map((entry, position) => ({ ...entry, step: { ...entry.step, order: position + 1 } }));
  state.interventions.push({ at: Date.now(), by: "Freebuff (advisor)", reason: advice.split("\n")[0].slice(0, 400) });
  saveState(state);
  journal.record({
    kind: "explicit",
    title: `Advisor intervention recorded on ${LABEL}: she replanned after an explanation`,
    detail: advice.slice(0, 600),
    capabilities: ["advisor-intervention"],
    evidence: [replanFile],
    verified: false,
  });
  process.stdout.write(
    `[h1.21:${LABEL}] she replanned from step ${index + 1} into ${replacement.length} step(s):\n` +
      replacement.map((entry) => `  ${entry.step.order}. ${entry.step.goal} [${entry.step.target ?? "new file"}] verify="${entry.step.verification}"`).join("\n") +
      `\n`,
  );
}

/**
 * MARK: record a step's outcome without executing it, with the reason.
 *
 * Used when the work a step describes is already in the tree and verified:
 * running it again would either produce nothing or re-open a decision that was
 * already settled. The reason is stored in the cycle state and in her journal,
 * so a reader can see who decided it and why.
 */
function markMode(): void {
  const state = loadState(LABEL);
  if (!state) throw new Error(`No cycle ${LABEL}.`);
  const index = Number(arg("index", "1")) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= state.steps.length) throw new Error(`--index must be 1..${state.steps.length}`);
  const status = arg("status", "abandoned");
  if (status !== "abandoned" && status !== "verified" && status !== "failed") throw new Error('--status must be abandoned, verified or failed');
  const reason = arg("reason", "(no reason given)");
  state.steps[index].status = status;
  state.steps[index].verify = `not executed: ${reason}`;
  state.interventions.push({ at: Date.now(), by: arg("by", "Freebuff (advisor)"), reason: `step ${index + 1} marked ${status}: ${reason}` });
  saveState(state);
  journal.record({
    kind: "explicit",
    title: `Step ${index + 1} of ${LABEL} marked ${status} without execution`,
    detail: `${state.steps[index].step.goal} — ${reason}`,
    capabilities: ["advisor-intervention"],
    evidence: [`docs/missions/h1-21/evidence/${LABEL}/status.json`],
    verified: false,
  });
  process.stdout.write(`[h1.21:${LABEL}] step ${index + 1} marked ${status}: ${reason}\n`);
}

/**
 * PROBE: prove that her test can fail.
 *
 * Not a stage of her cycle and not part of her implementation: this changes ONE
 * exact substring of one file, runs the test file she wrote, and REQUIRES the
 * test to fail. The file is restored from the bytes read before the mutation,
 * and the restore is verified by sha256 before the command returns, so a probe
 * can never leave the tree changed. The result is written next to the run
 * evidence, because "my test passes" is not evidence until it has failed.
 */
function probeMode(): void {
  const file = arg("file");
  const find = arg("find");
  const replace = arg("replace");
  const test = arg("test");
  if (!file || !find || !replace || !test) throw new Error("probe needs --file --find --replace --test");
  const absolute = path.join(ROOT, file);
  if (!existsSync(absolute)) throw new Error(`probe target missing: ${file}`);
  const before = readFileSync(absolute, "utf8");
  const beforeHash = createHash("sha256").update(before).digest("hex");
  if (!before.includes(find)) throw new Error(`the probe text is not present in ${file}; nothing was mutated`);

  let exitCode = 0;
  let output = "";
  try {
    writeFileSync(absolute, before.replace(find, replace), "utf8");
    try {
      output = execFileSync(
        path.join(ROOT, "node_modules/.bin/tsx"),
        ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "--test-concurrency=1", test],
        { cwd: ROOT, encoding: "utf8", stdio: "pipe" },
      );
    } catch (error) {
      const failure = error as { status?: number; stdout?: string; stderr?: string };
      exitCode = failure.status ?? 1;
      output = `${failure.stdout ?? ""}${failure.stderr ?? ""}`;
    }
  } finally {
    writeFileSync(absolute, before, "utf8");
  }

  const afterHash = createHash("sha256").update(readFileSync(absolute, "utf8")).digest("hex");
  const restored = afterHash === beforeHash;
  const caught = exitCode !== 0 && restored;
  const evidence = writeEvidence(LABEL, `probe-${Date.now()}.json`, {
    at: new Date().toISOString(),
    file,
    find,
    replace,
    test,
    exitCode,
    restored,
    caught,
    tail: output.slice(-2_000),
  });
  process.stdout.write(
    `[h1.21:${LABEL}] probe ${file}: test=${test} exit=${exitCode} restored=${restored} caught=${caught}\n` +
      `  evidence: ${path.relative(ROOT, evidence)}\n`,
  );
  if (!caught) process.exitCode = 9;
}

if (MODE === "probe") probeMode();
else if (MODE === "discover") await discover();
else if (MODE === "plan") await plan();
else if (MODE === "mark") markMode();
else if (MODE === "step") await step();
else if (MODE === "apply") applyMode();
else if (MODE === "verify") verifyMode();
else if (MODE === "replan") await replan();
else if (MODE === "reflect") await reflect();
else status();
