/**
 * ==========================================================
 * H1.22 — BOUNDED REPAIR, SAFELY APPLIED
 *
 * The pathway H1.21 built, run on ONE bounded objective at a time. It is
 * instrumentation: it chooses nothing, approves nothing and writes nothing to
 * the real project without the owner's out-of-band grant.
 *
 *   engineer    runInternalEngineering writes her change into an ISOLATED
 *               COPY, runs syntax + tests + typecheck there, and either
 *               reaches `awaiting-approval` or reports why not. Since H1.22
 *               the copy is where three guards live: a line edit may only
 *               cover lines the prompt printed, an exported declaration may
 *               not be deleted, and a hook may not be called at module scope.
 *   authorize   H1_22_OWNER_APPROVAL=<label> or "apply", out of band
 *   apply       applyPersistedRun writes the diff to the real tree with a
 *               backup and a stale-hash refusal
 *   verify      the project's own typecheck plus the named tests, on the real
 *               tree. A red result REVERTS the change.
 *   memory      the outcome goes into her durable engineering memory
 *
 * Run:
 *   npx tsx scripts/h1-22/cycle.ts --label=terminal --objective-file=.mission/h1-22/objective-terminal.txt \
 *     --focus=src/app/scene/genesis/home/RetroTerminal.tsx --verify-tests=tests/auth-nonblocking.test.ts
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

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

function flag(name: string, fallback: string): string {
  const hit = process.argv.find((entry) => entry.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

const LABEL = flag("label", "run");
const MISSION = path.join(ROOT, ".mission", "h1-22");
const PERSIST_ROOT = path.join(MISSION, "engineering");
const EVIDENCE = path.join(ROOT, "docs/missions/h1-22/evidence");
const STATE_FILE = path.join(MISSION, `${LABEL}.json`);
const MEMORY_FILE = path.join(MISSION, "memory.json");
const RESUME = process.argv.includes("--resume");
const INTERRUPT_AFTER = flag("interrupt-after", "");

type StageId = "engineer" | "authorize" | "apply" | "verify" | "memory";
const STAGES: StageId[] = ["engineer", "authorize", "apply", "verify", "memory"];

interface StageRecord {
  status: "complete" | "blocked" | "failed";
  at: string;
  detail: string;
  data?: unknown;
}

interface CycleState {
  mission: "H1.22";
  label: string;
  startedAt: string;
  updatedAt: string;
  objective?: string;
  stages: Partial<Record<StageId, StageRecord>>;
  runId?: string;
  applied?: string[];
  verification?: { ok: boolean; detail: string };
}

function load(): CycleState {
  if (RESUME && existsSync(STATE_FILE)) return JSON.parse(readFileSync(STATE_FILE, "utf8")) as CycleState;
  return {
    mission: "H1.22",
    label: LABEL,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    stages: {},
  };
}

function save(state: CycleState): void {
  mkdirSync(MISSION, { recursive: true });
  state.updatedAt = new Date().toISOString();
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 1), "utf8");
}

function finish(state: CycleState, stage: StageId, record: StageRecord): void {
  state.stages[stage] = record;
  save(state);
  process.stdout.write(`[h1.22] ${LABEL}/${stage}: ${record.status} — ${record.detail}\n`);
  if (INTERRUPT_AFTER === stage) {
    mkdirSync(EVIDENCE, { recursive: true });
    writeFileSync(
      path.join(EVIDENCE, `${LABEL}-interrupt-after-${stage}.json`),
      JSON.stringify({ interruptedAt: new Date().toISOString(), stage, state }, null, 1),
      "utf8",
    );
    process.stdout.write(`[h1.22] INTERRUPTED after "${stage}"; state is on disk. Resume with --resume.\n`);
    process.exit(99);
  }
}

const complete = (state: CycleState, stage: StageId): boolean => state.stages[stage]?.status === "complete";

function run(command: string, args: string[]): { ok: boolean; exitCode: number | null; output: string } {
  const outcome = spawnSync(command, args, { cwd: ROOT, encoding: "utf8", timeout: 900_000, maxBuffer: 32 * 1024 * 1024 });
  return {
    ok: outcome.status === 0,
    exitCode: outcome.status,
    output: `${outcome.stdout ?? ""}\n${outcome.stderr ?? ""}`.trim(),
  };
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });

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
    `[h1.22] env files read: ${env.filesLoaded.join(", ") || "none"}; credential names present: ${
      Object.entries(env.keys)
        .filter(([, present]) => present)
        .map(([name]) => name)
        .join(", ") || "none"
    }\n`,
  );

  installWorkspace(ROOT);
  installHeadlessMemory(MEMORY_FILE);

  const state = load();
  const objectiveFile = flag("objective-file", "");
  const objective = objectiveFile
    ? readFileSync(path.join(ROOT, objectiveFile), "utf8").trim()
    : flag("objective", "");
  if (objective.length < 20) {
    process.stderr.write("[h1.22] an objective of at least 20 characters is required (--objective or --objective-file).\n");
    process.exitCode = 1;
    return;
  }
  state.objective = objective;
  save(state);
  process.stdout.write(`[h1.22] ${LABEL}: objective = ${objective.split("\n")[0].slice(0, 160)}\n`);

  /* --------------------------- engineer ---------------------------- */
  if (!complete(state, "engineer")) {
    const rungs = flag("rungs", process.env.H1_22_RUNGS ?? "groq,openrouter,local")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean) as Array<"local" | "groq" | "openrouter">;
    const router = createReasoningRouter({
      order: rungs,
      allowCloud: rungs.some((rung) => rung !== "local"),
      ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
      localTimeoutMs: 240_000,
    });
    const adapter = createNodeEngineerAdapter(`h1-22-${LABEL}`);
    const focusFiles = flag("focus", "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);

    const result: InternalRunResult = await runInternalEngineering(objective, {
      copyFactory: createIsolatedCopyFactory({ adapter, root: path.join(MISSION, "workspaces") }),
      reason: router.reason,
      hash: fileDigest,
      focusFiles,
      maxRevisionPasses: Number(flag("revisions", "3")),
      maxFiles: Number(flag("max-files", "1")),
      // The owner's covering tests run in the copy too, so a change cannot be
      // called verified by a test it wrote for itself.
      requiredTests: flag("verify-tests", "").split(",").map((entry) => entry.trim()).filter(Boolean),
    });

    mkdirSync(path.join(PERSIST_ROOT, "runs"), { recursive: true });
    writeFileSync(path.join(PERSIST_ROOT, "runs", `${result.runId}.json`), JSON.stringify(result, null, 1), "utf8");
    writeFileSync(path.join(EVIDENCE, `${LABEL}-engineer.json`), JSON.stringify(result, null, 1), "utf8");

    state.runId = result.runId;
    if (result.status !== "awaiting-approval") {
      finish(state, "engineer", {
        status: result.status === "blocked" ? "blocked" : "failed",
        at: new Date().toISOString(),
        detail: `workflow returned "${result.status}": ${result.summary}`,
        data: {
          runId: result.runId,
          revisions: result.revisions,
          failure: result.failure ?? null,
          checks: result.checks.map((check) => ({ name: check.name, ok: check.ok, detail: check.detail })),
          attribution: result.attribution,
        },
      });
      return;
    }

    finish(state, "engineer", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `${result.filesChanged.length} file(s) changed in isolated copy ${result.workspace?.id}; ${result.revisions} revision(s); checks: ${result.checks
        .map((check) => `${check.name}=${check.ok}`)
        .join(", ")}`,
      data: {
        runId: result.runId,
        filesChanged: result.filesChanged,
        provider: result.provider,
        model: result.model,
        revisions: result.revisions,
        diff: result.diff.map((entry) => ({ path: entry.path, added: entry.addedLines, removed: entry.removedLines })),
      },
    });
  }

  const runId = state.runId;
  if (!runId) {
    process.stderr.write("[h1.22] no engineering run id; stopping.\n");
    process.exitCode = 1;
    return;
  }

  /* -------------------------- authorize ---------------------------- */
  if (!complete(state, "authorize")) {
    const grant = process.env.H1_22_OWNER_APPROVAL ?? "";
    if (grant !== "apply" && grant !== runId && grant !== LABEL) {
      finish(state, "authorize", {
        status: "blocked",
        at: new Date().toISOString(),
        detail: `awaiting owner authorization for ${LABEL}: H1_22_OWNER_APPROVAL is not "apply", "${LABEL}" or the run id. Nothing was written to the real project.`,
        data: { runId },
      });
      return;
    }
    let scope: string[] = [];
    const named = flag("focus", "").split(",").map((entry) => entry.trim()).filter(Boolean);
    const directories = [...new Set(named.map((file) => `${file.split("/").slice(0, -1).join("/")}/`))].filter((entry) => entry !== "/");
    const desired = directories.length > 0 ? [...directories, "tests/"] : ["src/app/", "tests/"];
    const principal = InternalEngineeringPrincipal.getInstance();
    // H1.25 measured why this re-issues the scope. The principal is durable and
    // its install() is idempotent, so a record written by an earlier mission
    // keeps its narrower paths (genesis/home/) and the apply guard then refuses
    // the very file this run's owner named. The named focus IS this run's
    // written authority, so a persisted scope that cannot cover it is revoked
    // and re-issued to exactly that focus rather than silently blocking apply.
    if (!principal.enabled() || !named.every((file) => principal.covers(file))) {
      if (principal.enabled()) principal.revoke();
      principal.install({ paths: desired, issuedBy: "owner:h1-22-directive" });
    }
    scope = [...(principal.current()?.scope.paths ?? desired)];
    finish(state, "authorize", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `owner authorized ${LABEL} out of band; principal scope: ${scope.join(", ")}`,
      data: { runId, grant: grant === runId ? "run-id" : grant, scope },
    });
  }

  /* ----------------------------- apply ----------------------------- */
  if (!complete(state, "apply")) {
    const outcome = applyPersistedRun({ workspaceRoot: ROOT, persistRoot: PERSIST_ROOT, runId });
    writeFileSync(path.join(EVIDENCE, `${LABEL}-apply.json`), JSON.stringify(outcome, null, 1), "utf8");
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
    const namedTests = flag("verify-tests", "").split(",").map((entry) => entry.trim()).filter(Boolean);
    const testRun = namedTests.length > 0
      ? run("npx", ["tsx", "--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", ...namedTests])
      : { ok: false, exitCode: null, output: "No covering test was named (--verify-tests); a green result would prove nothing about this change." };

    const ok = typecheck.ok && testRun.ok && changed.length > 0;
    const detail = `typecheck exit ${typecheck.exitCode}; tests ${namedTests.join(", ") || "none"} exit ${testRun.exitCode}`;
    state.verification = { ok, detail };
    writeFileSync(
      path.join(EVIDENCE, `${LABEL}-verify.json`),
      JSON.stringify(
        {
          ok,
          detail,
          changed,
          typecheck: { exitCode: typecheck.exitCode, output: typecheck.output.slice(-6000) },
          testRun: { exitCode: testRun.exitCode, output: testRun.output.slice(-6000) },
        },
        null,
        1,
      ),
      "utf8",
    );

    if (!ok) {
      const revert = revertAppliedRun({ workspaceRoot: ROOT, persistRoot: PERSIST_ROOT, runId });
      finish(state, "verify", {
        status: "failed",
        at: new Date().toISOString(),
        detail: `${detail}; change reverted: ${revert.ok ? "yes" : `NO — ${revert.detail}`}`,
        data: { typecheckExit: typecheck.exitCode, testExit: testRun.exitCode, revert },
      });
      return;
    }
    finish(state, "verify", { status: "complete", at: new Date().toISOString(), detail, data: { tests: namedTests } });
  }

  /* ---------------------------- memory ----------------------------- */
  if (!complete(state, "memory")) {
    const verified = state.verification?.ok === true;
    const entry = EngineeringMemory.getInstance().record({
      kind: verified ? "upgrade" : "lesson",
      topic: `h1-22-${LABEL}`.slice(0, 80),
      summary: verified
        ? `Applied and verified a bounded repair to ${(state.applied ?? []).join(", ")}.`
        : `Bounded repair ${LABEL} stopped before a verified change: ${state.verification?.detail ?? "no verification recorded"}.`,
      outcome: verified ? "success" : "failure",
      detail: JSON.stringify({ runId, applied: state.applied ?? [], verification: state.verification ?? null, objective }).slice(0, 4000),
    });
    finish(state, "memory", {
      status: "complete",
      at: new Date().toISOString(),
      detail: `memory entry ${entry.id} written (durable=${String(entry.provenance?.durable ?? false)})`,
      data: entry,
    });
  }

  process.stdout.write(`[h1.22] ${LABEL} complete. State: ${STATE_FILE}\n`);
}

main().catch((error) => {
  process.stderr.write(`[h1.22] cycle failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  process.exitCode = 1;
});
