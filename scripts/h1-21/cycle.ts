/**
 * ==========================================================
 * H1.21 — THE AUTONOMOUS ENGINEERING CYCLE
 *
 * Freebuff-authored INSTRUMENTATION for the pathway LÉLU already owns. It
 * wires the existing components into one run and records each transition;
 * it does not choose the objective, write the change or approve anything.
 *
 *   discover    her cognition (AutonomousEngineeringCognition.run) reads the
 *               real workspace through the filesystem rung and selects an
 *               objective from her own findings
 *   engineer    runInternalEngineering writes her change into an ISOLATED
 *               COPY, runs the project's own checks there, and stops at
 *               `awaiting-approval`
 *   authorize   the owner's out-of-band grant is required. Without it the run
 *               stops here, having changed nothing.
 *   apply       applyPersistedRun writes her diff to the real tree, with a
 *               backup and a stale-hash refusal
 *   verify      the project's own typecheck + the tests that cover the
 *               changed files run against the real tree
 *   memory      the outcome is written to her durable engineering memory
 *
 * FAILURE POLICY: a failed verification REVERTS her change (revertAppliedRun)
 * and records the failure. A green run is never manufactured by skipping a
 * check, and a red one is never left in the tree.
 *
 * RESUME: stage outcomes are written to `.mission/h1-21/cycle.json` after
 * each stage. `--resume` continues from the first incomplete stage without
 * repeating a completed one, and `--interrupt-after=<stage>` exits at a
 * checkpoint so recovery can be measured across a real process boundary.
 *
 * Run:
 *   npx tsx scripts/h1-21/cycle.ts [--resume] [--interrupt-after=engineer] [--rungs=groq,local]
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

import AutonomousEngineeringCognition from "../../src/core/selfdev/AutonomousEngineeringCognition.ts";
import EngineeringMemory from "../../src/core/selfdev/EngineeringMemory.ts";
import { installWorkspace } from "../../src/core/selfdev/headlessWorkspace.ts";
import { installHeadlessMemory } from "../../src/core/persistence/headlessMemory.ts";
import { runInternalEngineering, type InternalRunResult } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import { loadEnvFilesIntoProcess } from "../../plugins/loadEnvFiles.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { applyPersistedRun, fileDigest, revertAppliedRun } from "../../plugins/engineeringApply.ts";

const ROOT = process.cwd();
const MISSION = path.join(ROOT, ".mission", "h1-21");
const PERSIST_ROOT = path.join(MISSION, "engineering");
const EVIDENCE = path.join(ROOT, "docs/missions/h1-21/evidence");
const STATE_FILE = path.join(MISSION, "cycle.json");
const MEMORY_FILE = path.join(MISSION, "memory.json");

const STAGES = ["discover", "engineer", "authorize", "apply", "verify", "memory"] as const;
type StageId = (typeof STAGES)[number];

function flag(name: string, fallback: string): string {
  const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}
const RESUME = process.argv.includes("--resume");
const INTERRUPT_AFTER = flag("interrupt-after", "");

interface StageRecord {
  status: "complete" | "blocked" | "failed";
  at: string;
  detail: string;
  data?: unknown;
}

interface CycleState {
  mission: "H1.21";
  startedAt: string;
  updatedAt: string;
  stages: Partial<Record<StageId, StageRecord>>;
  objective?: string;
  runId?: string;
  stageStatus?: string;
  applied?: string[];
  verification?: { ok: boolean; detail: string };
  memoryEntryId?: string;
}

function load(): CycleState {
  if (RESUME && existsSync(STATE_FILE)) {
    return JSON.parse(readFileSync(STATE_FILE, "utf8")) as CycleState;
  }
  return { mission: "H1.21", startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), stages: {} };
}

function save(state: CycleState): void {
  mkdirSync(MISSION, { recursive: true });
  state.updatedAt = new Date().toISOString();
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 1), "utf8");
}

/** Record a stage, persist, and honour an interruption checkpoint. */
function finish(state: CycleState, stage: StageId, record: StageRecord): void {
  state.stages[stage] = record;
  save(state);
  process.stdout.write(`[h1.21] ${stage}: ${record.status} — ${record.detail}\n`);
  if (INTERRUPT_AFTER === stage) {
    mkdirSync(EVIDENCE, { recursive: true });
    writeFileSync(
      path.join(EVIDENCE, `interrupt-after-${stage}.json`),
      JSON.stringify({ interruptedAt: new Date().toISOString(), stage, state }, null, 1),
      "utf8",
    );
    process.stdout.write(`[h1.21] INTERRUPTED after "${stage}" by request; state is on disk. Resume with --resume.\n`);
    process.exit(99);
  }
}

const complete = (state: CycleState, stage: StageId): boolean => state.stages[stage]?.status === "complete";

/** Tests that cover a changed file, by the project's naming convention. */
function coveringTests(changed: string[]): string[] {
  const tests = new Set<string>();
  for (const file of changed) {
    const base = path.basename(file).replace(/\.(ts|tsx)$/, "");
    const candidates = [
      `tests/${base}.test.ts`,
      `tests/${base}.test.tsx`,
    ];
    for (const candidate of candidates) {
      if (existsSync(path.join(ROOT, candidate))) tests.add(candidate);
    }
  }
  return [...tests];
}

function run(command: string, args: string[]): { ok: boolean; exitCode: number | null; output: string } {
  const outcome = spawnSync(command, args, { cwd: ROOT, encoding: "utf8", timeout: 900_000, maxBuffer: 16 * 1024 * 1024 });
  return {
    ok: outcome.status === 0,
    exitCode: outcome.status,
    output: `${outcome.stdout ?? ""}\n${outcome.stderr ?? ""}`.trim(),
  };
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });

  /*
   * The project's OWN env loader (plugins/loadEnvFiles.ts), the same one the
   * standalone runtime server uses, with the same precedence: a shell export
   * wins, then .env.local, then .env.
   *
   * H1.21 runs 3-4 reached the engineering stage with no usable provider and
   * blamed the provider: the reasoning router resolved zero credentials
   * because nothing in this harness had read the project's environment files.
   * Reported by NAME only — no value is ever printed.
   */
  const env = loadEnvFilesIntoProcess([
    "GROQ_API_KEY",
    "GROQ_API_KEY_1",
    "GROQ_API_KEY_2",
    "GROQ_API_KEY_3",
    "OPENROUTER_API_KEY",
    "OPENROUTER_API_KEY_2",
    "OPENROUTER_API_KEY_7",
  ]);
  process.stdout.write(
    `[h1.21] env files read: ${env.filesLoaded.join(", ") || "none"}; credential names present: ${
      Object.entries(env.keys)
        .filter(([, present]) => present)
        .map(([name]) => name)
        .join(", ") || "none"
    }\n`,
  );

  const workspace = installWorkspace(ROOT);
  installHeadlessMemory(MEMORY_FILE);

  const state = load();
  process.stdout.write(
    `[h1.21] cycle ${RESUME ? "resuming" : "starting"} at ${state.startedAt}; completed stages: ${
      STAGES.filter((stage) => complete(state, stage)).join(", ") || "none"
    }\n`,
  );

  /* --------------------------- discover ---------------------------- */
  if (!complete(state, "discover")) {
    const run = await new AutonomousEngineeringCognition().run({ persist: true, commit: process.env.H1_21_COMMIT ?? null });
    const objective = (run.hypothesis.proposedSolution || "").trim();
    writeFileSync(
      path.join(EVIDENCE, "cycle-discover.json"),
      JSON.stringify({ instrumentation: "scripts/h1-21/cycle.ts", resultAuthor: "LÉLU", inspection: run.inspection, selected: run.selected, hypothesis: run.hypothesis, plan: run.plan, objective }, null, 1),
      "utf8",
    );
    if (objective.length < 20) {
      finish(state, "discover", { status: "blocked", at: new Date().toISOString(), detail: "her cognition produced no usable objective; nothing is invented here" });
      return;
    }
    state.objective = objective;
    writeFileSync(path.join(EVIDENCE, "cycle-objective.txt"), `${objective}\n`, "utf8");
    finish(state, "discover", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `${run.inspection.repository.files} source + ${run.inspection.repository.tests} test file(s) read; ${run.findings.length} finding(s); selected ${run.selected}`,
      data: {
        selected: run.selected,
        objective,
        repository: run.inspection.repository,
        // Her plan's own affected files, carried to the mutation stage so the
        // file selection cannot lose them (see WorkflowDeps.focusFiles).
        affectedFiles: run.plan.affectedFiles.map((file) => file.path),
      },
    });
  }

  const objective = state.objective;
  if (!objective) {
    process.stderr.write("[h1.21] no objective recorded; stopping.\n");
    process.exitCode = 1;
    return;
  }

  /* --------------------------- engineer ---------------------------- */
  if (!complete(state, "engineer")) {
    const rungs = flag("rungs", process.env.H1_21_RUNGS ?? "groq,local")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean) as Array<"local" | "groq" | "openrouter">;
    const router = createReasoningRouter({
      order: rungs,
      allowCloud: rungs.some((rung) => rung !== "local"),
      ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
      localTimeoutMs: 240_000,
    });
    const adapter = createNodeEngineerAdapter("h1-21-cycle");
    const discovered = state.stages.discover?.data as { selected?: string; affectedFiles?: string[] } | undefined;
    const focusFiles = [
      ...(discovered?.selected ? [discovered.selected.split("@").slice(1).join("@")] : []),
      ...(discovered?.affectedFiles ?? []),
    ].filter((entry) => entry.length > 0);
    const result: InternalRunResult = await runInternalEngineering(objective, {
      copyFactory: createIsolatedCopyFactory({ adapter, root: path.join(MISSION, "workspaces") }),
      reason: router.reason,
      hash: fileDigest,
      focusFiles,
      maxRevisionPasses: Number(flag("revisions", "2")),
      maxFiles: 2,
    });

    mkdirSync(path.join(PERSIST_ROOT, "runs"), { recursive: true });
    writeFileSync(path.join(PERSIST_ROOT, "runs", `${result.runId}.json`), JSON.stringify(result, null, 1), "utf8");
    writeFileSync(path.join(EVIDENCE, "cycle-engineer.json"), JSON.stringify(result, null, 1), "utf8");

    state.runId = result.runId;
    state.stageStatus = result.status;

    if (result.status !== "awaiting-approval") {
      finish(state, "engineer", {
        status: "blocked",
        at: new Date().toISOString(),
        detail: `workflow returned "${result.status}": ${result.summary}`,
        data: { runId: result.runId, failure: result.failure ?? null },
      });
      return;
    }

    // VERIFICATION GATE. Reaching `awaiting-approval` means the change is
    // well-formed and its checks are green; it does NOT mean the change
    // addresses the objective. The first H1.21 run proved why this gate has
    // to exist: a green change was produced that added three new direct
    // storage wrappers to a session module and never touched the file her
    // own selection named, leaving all five bypass sites exactly as they
    // were. An approval-ready change that misses the selected file is a
    // FAILED engineering stage, not a completed one.
    const selectedPath = (state.stages.discover?.data as { selected?: string } | undefined)?.selected?.split("@").slice(1).join("@") ?? "";
    const touched = selectedPath.length > 0 ? result.filesChanged.includes(selectedPath) : true;
    if (!touched) {
      finish(state, "engineer", {
        status: "failed",
        at: new Date().toISOString(),
        detail: `the change does not touch the file her own selection named (${selectedPath || "none"}). It changed ${result.filesChanged.join(", ") || "nothing"} instead, so the ${result.diff.reduce((total, entry) => total + entry.addedLines, 0)} added line(s) leave the selected defect in place.`,
        data: {
          runId: result.runId,
          selectedPath,
          filesChanged: result.filesChanged,
          provider: result.provider,
          model: result.model,
          diff: result.diff.map((entry) => ({ path: entry.path, added: entry.addedLines, removed: entry.removedLines })),
        },
      });
      return;
    }

    finish(state, "engineer", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `${result.filesChanged.length} file(s) changed in isolated copy ${result.workspace?.id}; checks: ${result.checks.map((check) => `${check.name}=${check.ok}`).join(", ")}`,
      data: { runId: result.runId, filesChanged: result.filesChanged, provider: result.provider, model: result.model, diff: result.diff.map((entry) => ({ path: entry.path, added: entry.addedLines, removed: entry.removedLines })) },
    });
  }

  const engineer = state.stages.engineer?.data as { runId?: string } | undefined;
  const runId = state.runId ?? engineer?.runId;
  if (!runId) {
    process.stderr.write("[h1.21] no engineering run id; stopping.\n");
    process.exitCode = 1;
    return;
  }

  /* -------------------------- authorize ---------------------------- */
  if (!complete(state, "authorize")) {
    // AUTHORIZATION IS OUT OF BAND. The program cannot grant it to itself: an
    // env var set by the owner is the only thing that turns this stage green.
    const grant = process.env.H1_21_OWNER_APPROVAL ?? "";
    if (grant !== "apply" && grant !== runId) {
      finish(state, "authorize", {
        status: "blocked",
        at: new Date().toISOString(),
        detail: `awaiting owner authorization: run ${runId} is "awaiting-approval" and H1_21_OWNER_APPROVAL is not set to "apply". Nothing was written to the real project.`,
        data: { runId, requestedApproval: true },
      });
      return;
    }
    // The principal is the durable record of what the owner allows her to
    // write. `applyPersistedRun` refuses every path it does not cover, so it
    // is installed here, at the moment of the owner's grant, and with a scope
    // no wider than the files her own plan named.
    let scope: string[] = [];
    if (!InternalEngineeringPrincipal.getInstance().enabled()) {
      const discovered = state.stages.discover?.data as { selected?: string; affectedFiles?: string[] } | undefined;
      const named = [
        ...(discovered?.selected ? [discovered.selected.split("@").slice(1).join("@")] : []),
        ...(discovered?.affectedFiles ?? []),
      ];
      const directories = [...new Set(named.map((file) => `${file.split("/").slice(0, -1).join("/")}/`))].filter((entry) => entry !== "/");
      scope = directories.length > 0 ? [...directories, "tests/"] : ["src/app/", "tests/"];
      InternalEngineeringPrincipal.getInstance().install({
        paths: scope,
        issuedBy: "owner:h1-21-directive",
      });
    } else {
      scope = [...InternalEngineeringPrincipal.getInstance().current()!.scope.paths];
    }

    finish(state, "authorize", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `owner authorized run ${runId} out of band (H1_21_OWNER_APPROVAL=${grant === runId ? "<runId>" : "apply"}); principal scope: ${scope.join(", ")}`,
      data: { runId, grant: grant === runId ? "run-id" : "apply", scope },
    });
  }

  /* ----------------------------- apply ----------------------------- */
  if (!complete(state, "apply")) {
    const outcome = applyPersistedRun({ workspaceRoot: ROOT, persistRoot: PERSIST_ROOT, runId });
    writeFileSync(path.join(EVIDENCE, "cycle-apply.json"), JSON.stringify(outcome, null, 1), "utf8");
    if (!outcome.ok) {
      finish(state, "apply", {
        status: "blocked",
        at: new Date().toISOString(),
        detail: `apply refused: ${outcome.detail}`,
        data: outcome,
      });
      return;
    }
    state.applied = outcome.applied;
    finish(state, "apply", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `applied ${outcome.applied.length} file(s): ${outcome.applied.join(", ")}; backup ${outcome.backupDir ?? "none"}`,
      data: outcome,
    });
  }

  /* ---------------------------- verify ----------------------------- */
  if (!complete(state, "verify")) {
    const changed = state.applied ?? [];
    const typecheck = run("npx", ["tsc", "-b", "--force"]);
    const tests = coveringTests(changed);
    const testRun = tests.length > 0
      ? run("npx", ["tsx", "--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", ...tests])
      : { ok: true, exitCode: null, output: "(no test file covers the changed modules)" };

    const ok = typecheck.ok && testRun.ok;
    const detail = `typecheck exit ${typecheck.exitCode}; tests ${tests.join(", ") || "none"} exit ${testRun.exitCode}`;
    state.verification = { ok, detail };
    writeFileSync(
      path.join(EVIDENCE, "cycle-verify.json"),
      JSON.stringify({ ok, detail, changed, tests, typecheck: { exitCode: typecheck.exitCode, output: typecheck.output.slice(-6000) }, testRun: { exitCode: testRun.exitCode, output: testRun.output.slice(-6000) } }, null, 1),
      "utf8",
    );

    if (!ok) {
      // Her change is not left in the tree when it does not hold.
      const revert = revertAppliedRun({ workspaceRoot: ROOT, persistRoot: PERSIST_ROOT, runId });
      finish(state, "verify", {
        status: "failed",
        at: new Date().toISOString(),
        detail: `${detail}; change reverted: ${revert.ok ? "yes" : `NO — ${revert.detail}`}`,
        data: { typecheckExit: typecheck.exitCode, testExit: testRun.exitCode, revert },
      });
      return;
    }
    finish(state, "verify", { status: "complete", at: new Date().toISOString(), detail, data: { tests, typecheckExit: typecheck.exitCode } });
  }

  /* ---------------------------- memory ----------------------------- */
  if (!complete(state, "memory")) {
    const verified = state.verification?.ok === true;
    const entry = EngineeringMemory.getInstance().record({
      kind: verified ? "upgrade" : "lesson",
      topic: `h1-21-${(state.stages.discover?.data as { selected?: string } | undefined)?.selected?.replace(/[^a-z0-9]+/gi, "-").toLowerCase() ?? "cycle"}`.slice(0, 80),
      summary: verified
        ? `Applied and verified her own change to ${(state.applied ?? []).join(", ")}.`
        : `Cycle stopped before a verified change: ${state.verification?.detail ?? "no verification recorded"}.`,
      outcome: verified ? "success" : "failure",
      detail: JSON.stringify({ runId, applied: state.applied ?? [], verification: state.verification ?? null, objective }).slice(0, 4000),
    });
    state.memoryEntryId = entry.id;
    finish(state, "memory", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `memory entry ${entry.id} written through ${entry.provenance?.provider ?? "?"} (durable=${String(entry.provenance?.durable ?? false)})`,
      data: entry,
    });
  }

  process.stdout.write(`[h1.21] cycle complete. State: ${STATE_FILE}\n`);
}

main().catch((error) => {
  process.stderr.write(`[h1.21] cycle failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  process.exitCode = 1;
});
