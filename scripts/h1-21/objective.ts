/**
 * ==========================================================
 * H1.21 — HER OBJECTIVE, FROM THE REAL REPOSITORY
 *
 * Freebuff-authored INSTRUMENTATION. Nothing here decides anything on her
 * behalf: it installs the headless seams that were missing (real workspace,
 * durable memory), calls the engineering cognition LÉLU already has, and
 * writes its return value to disk without editing a field.
 *
 * The objective it reports is one of her own fields
 * (`hypothesis.proposedSolution`), verbatim. If that field is empty the run
 * is reported as having produced nothing rather than filled in.
 *
 * This is the Phase 2 acceptance measurement: the same call that returned
 * 0 source files and refused in H1.20 must now read the real tree.
 *
 * Run:
 *   npx tsx scripts/h1-21/objective.ts [--label before|after]
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { installHeadlessMemory } from "../../src/core/persistence/headlessMemory.ts";
import AutonomousEngineeringCognition from "../../src/core/selfdev/AutonomousEngineeringCognition.ts";
import { installWorkspace } from "../../src/core/selfdev/headlessWorkspace.ts";
import { headlessRepository, headlessRuntime } from "../../src/core/selfdev/HeadlessPorts.ts";

const ROOT = process.cwd();
const LABEL = (() => {
  const index = process.argv.indexOf("--label");
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : "run";
})();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-21/evidence");
const MEMORY = process.env.H1_21_MEMORY ?? path.join(ROOT, ".mission", "h1-21", "memory.json");

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });

  const workspace = installWorkspace(ROOT);
  installHeadlessMemory(MEMORY);

  const repository = headlessRepository();
  const runtime = headlessRuntime();
  const listed = repository ? await repository.list("src") : [];

  const started = Date.now();
  let run: Awaited<ReturnType<AutonomousEngineeringCognition["run"]>> | null = null;
  let failure: string | null = null;
  try {
    run = await new AutonomousEngineeringCognition().run({
      persist: true,
      commit: process.env.H1_21_COMMIT ?? null,
    });
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  }
  const finished = Date.now();

  const objective = (run?.hypothesis.proposedSolution ?? "").trim();

  const record = {
    mission: "H1.21",
    phase: 2,
    label: LABEL,
    instrumentation: "scripts/h1-21/objective.ts",
    instrumentationAuthor: "Freebuff",
    resultAuthor: "LÉLU (AutonomousEngineeringCognition.run) — recorded verbatim",
    modelCalls: 0,
    workspaceRoot: workspace.root,
    repositoryDescription: repository ? await repository.describe() : null,
    runtimeInstalled: runtime !== null,
    sourceFilesListedBeforeRun: listed.length,
    startedAt: new Date(started).toISOString(),
    finishedAt: new Date(finished).toISOString(),
    wallMs: finished - started,
    failed: failure,
    run,
  };

  writeFileSync(path.join(EVIDENCE, `cognition-${LABEL}.json`), JSON.stringify(record, null, 1), "utf8");

  if (failure !== null || run === null) {
    process.stderr.write(`[h1.21] her cognition did not complete: ${failure}\n`);
    process.exitCode = 1;
    return;
  }

  writeFileSync(path.join(EVIDENCE, `chosen-objective-${LABEL}.txt`), `${objective}\n`, "utf8");

  process.stdout.write(
    `${JSON.stringify(
      {
        label: LABEL,
        origin: run.inspection.repository.origin,
        filesInspected: run.inspection.repository.files,
        testsInspected: run.inspection.repository.tests,
        linesInspected: run.inspection.repository.lines,
        findings: run.findings.length,
        kinds: [...new Set(run.findings.map((finding) => finding.kind))],
        ranked: run.ranked.slice(0, 6),
        selected: run.selected,
        selectionRule: run.selection.rule,
        planTitle: run.plan.title,
        hypothesis: run.hypothesis.statement,
        mechanism: run.hypothesis.mechanism,
        objective,
        persistence: run.persistence,
        typescheck: run.inspection.performance.typecheck,
        notes: run.notes,
      },
      null,
      1,
    )}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.21] objective harness failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  process.exitCode = 1;
});
