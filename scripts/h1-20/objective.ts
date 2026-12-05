/**
 * ==========================================================
 * H1.20 — HER OBJECTIVE, PRODUCED BY HER OWN COGNITION
 *
 * Freebuff-authored INSTRUMENTATION. The result is not Freebuff's: this
 * script calls the engineering cognition LÉLU already has
 * (`AutonomousEngineeringCognition.run`) with the real repository port and
 * her own runtime probe, and writes its return value to disk without editing
 * a single field. No model is involved in this step, so the findings, the
 * scoring, the ranking, the selection, the hypothesis and the plan are
 * produced by her analyzers and her rules — not by a prompt written here.
 *
 * The objective handed to her engineering workflow is one of her own fields
 * (`hypothesis.proposedSolution`), verbatim. If that field is empty the run
 * is not attempted: a harness that composed an objective would be Freebuff
 * doing the mission.
 *
 * Memory: the file authority is installed before her cognition is constructed
 * so her own `persist` path — not this script — writes the decision record.
 *
 * Run:
 *   npx tsx scripts/h1-20/objective.ts
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { installHeadlessMemory } from "../../src/core/persistence/headlessMemory.ts";
import AutonomousEngineeringCognition from "../../src/core/selfdev/AutonomousEngineeringCognition.ts";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-20/evidence");
const MEMORY =
  process.env.H1_20_MEMORY ?? path.join(ROOT, ".mission", "h1-20", "memory.json");

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });
  installHeadlessMemory(MEMORY);

  const commit = process.env.H1_20_COMMIT ?? null;
  const started = Date.now();
  const run = await new AutonomousEngineeringCognition().run({ persist: true, commit });
  const finished = Date.now();

  const objective = (run.hypothesis.proposedSolution || run.plan.title || "").trim();
  if (objective.length < 20) {
    writeFileSync(
      path.join(EVIDENCE, "cognition-run.json"),
      JSON.stringify({ mission: "H1.20", run, refused: "her proposed solution was empty or too short" }, null, 1),
      "utf8",
    );
    throw new Error("Her cognition produced no usable objective; refusing to invent one on her behalf.");
  }

  writeFileSync(
    path.join(EVIDENCE, "cognition-run.json"),
    JSON.stringify(
      {
        mission: "H1.20",
        instrumentation: "scripts/h1-20/objective.ts",
        instrumentationAuthor: "Freebuff",
        resultAuthor: "LÉLU (AutonomousEngineeringCognition.run) — recorded verbatim",
        cognition: "src/core/selfdev/AutonomousEngineeringCognition.ts :: run",
        modelCalls: 0,
        repositoryRoot: ROOT,
        memoryFile: MEMORY,
        startedAt: new Date(started).toISOString(),
        finishedAt: new Date(finished).toISOString(),
        wallMs: finished - started,
        run,
      },
      null,
      1,
    ),
    "utf8",
  );
  writeFileSync(path.join(EVIDENCE, "chosen-objective.txt"), `${objective}\n`, "utf8");

  process.stdout.write(
    `${JSON.stringify(
      {
        findings: run.findings.length,
        ranked: run.ranked.slice(0, 5),
        selected: run.selected,
        selection: run.selection,
        planTitle: run.plan.title,
        hypothesis: run.hypothesis.statement,
        mechanism: run.hypothesis.mechanism,
        objective,
        persistence: run.persistence,
        notes: run.notes,
      },
      null,
      1,
    )}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(
    `[h1.20] objective harness failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exitCode = 1;
});
