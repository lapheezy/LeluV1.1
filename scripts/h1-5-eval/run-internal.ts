/**
 * EVALUATOR HARNESS — runs LÉLU's real internal engineering workflow.
 *
 * No stub: the adapter is the node-server adapter, the copy is the real
 * isolated git-tracked copy, and the reasoner is her own Groq path.
 * Prints the run's own result; writes the full record as evidence.
 *
 *   ./node_modules/.bin/tsx scripts/h1-5-eval/run-internal.ts "<objective>"
 */

import { mkdirSync, writeFileSync } from "node:fs";

import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { runInternalEngineering } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import { groqReasoner } from "../../src/core/engineering/InternalEngineeringReasoner.ts";

const objective = process.argv[2] ?? "";
const adapter = createNodeEngineerAdapter("h1-5-eval");
const copyFactory = createIsolatedCopyFactory({ adapter });

const run = await runInternalEngineering(objective, { copyFactory, reason: groqReasoner });

mkdirSync("docs/missions/h1-5/evidence", { recursive: true });
writeFileSync(
  `docs/missions/h1-5/evidence/eval-${run.runId}.json`,
  JSON.stringify(run, null, 2),
);

console.log(
  JSON.stringify(
    {
      runId: run.runId,
      status: run.status,
      summary: run.summary,
      error: run.error ?? null,
      provider: run.provider ?? null,
      model: run.model ?? null,
      revisions: run.revisions,
      filesInspected: run.filesInspected,
      filesChanged: run.filesChanged,
      checks: run.checks.map((check) => ({ name: check.name, ok: check.ok, exitCode: check.exitCode ?? null, detail: check.detail })),
      diffLines: run.diff.map((entry) => `${entry.status} ${entry.path} +${entry.addedLines}/-${entry.removedLines}`),
      attribution: run.attribution.map((entry) => `${entry.actor}: ${entry.action}`),
      approval: run.approval,
    },
    null,
    2,
  ),
);
