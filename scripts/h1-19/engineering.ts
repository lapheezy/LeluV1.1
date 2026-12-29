/**
 * ==========================================================
 * H1.19 — HER ENGINEERING EXECUTION, THROUGH HER OWN PATHWAY
 *
 * This is NOT a second engineering runtime. It calls
 * `runInternalEngineering` — the workflow already in
 * `src/core/engineering/` — with the production isolated-copy
 * factory, the production reasoning router and the production
 * Node engineer adapter. Nothing here writes a patch: the
 * workflow produces the plan, the edits, the checks and the diff
 * and stops, leaving the real tree untouched.
 *
 * WHAT CHANGED FROM H1.18
 *
 * H1.18 ran one revision pass and reported the typecheck failure.
 * H1.19 gives the workflow a correction pass (`--passes`) so Test E
 * can ask whether a failed implementation is corrected from the
 * actual compiler output, which is the capability the previous
 * mission found missing.
 *
 * THE OBJECTIVE IS READ, NOT INVENTED
 *
 * `--objective <file>` names a file holding the objective verbatim.
 * For Test D the objective is supplied by the acceptance test (the
 * mission says "provide an authorized, bounded code improvement").
 * A missing or trivial objective aborts the run rather than letting
 * this harness author one and attribute it to her.
 *
 *   node_modules/.bin/tsx scripts/h1-19/engineering.ts \
 *     --objective docs/missions/h1-19/evidence/engineering-objective.txt \
 *     --label test-d --passes 2
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runInternalEngineering } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";

const ROOT = process.cwd();
const MISSION_DIR = path.join(ROOT, "docs/missions/h1-19");
const EVIDENCE_DIR = path.join(MISSION_DIR, "evidence");
const MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  return process.argv[index + 1] ?? fallback;
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });

  const label = arg("label", "unnamed");
  const passes = Number(arg("passes", "1"));
  const objectiveFile = path.resolve(ROOT, arg("objective", path.join(EVIDENCE_DIR, "engineering-objective.txt")));

  if (!existsSync(objectiveFile)) {
    throw new Error(`No objective to run: ${path.relative(ROOT, objectiveFile)} does not exist.`);
  }
  const objective = readFileSync(objectiveFile, "utf8").trim();
  if (objective.length < 20) {
    throw new Error("The objective is empty or too short; refusing to invent one on her behalf.");
  }

  const adapter = createNodeEngineerAdapter("node");
  const copyFactory = createIsolatedCopyFactory({
    adapter,
    root: path.join(ROOT, ".lelu-runtime", "h1-19", "workspaces"),
  });
  const router = createReasoningRouter({
    order: ["local"],
    allowCloud: false,
    localModel: MODEL,
    localTimeoutMs: 300_000,
  });

  const started = Date.now();
  const result = await runInternalEngineering(objective, {
    copyFactory,
    reason: router.reason,
    hash: (text) => createHash("sha256").update(text).digest("hex"),
    maxRevisionPasses: Number.isFinite(passes) && passes > 0 ? passes : 1,
  });
  const finished = Date.now();

  const patch = result.diff.map((entry) => entry.patch).join("\n");
  if (patch.trim().length > 0) {
    writeFileSync(path.join(EVIDENCE_DIR, `engineering-${label}.patch`), patch, "utf8");
  }

  writeFileSync(
    path.join(EVIDENCE_DIR, `engineering-${label}.json`),
    JSON.stringify(
      {
        mission: "H1.19",
        label,
        harness: "scripts/h1-19/engineering.ts",
        instrumentationAuthor: "Freebuff",
        engineeringPath: "src/core/engineering/InternalEngineeringWorkflow.ts :: runInternalEngineering",
        objective,
        objectiveSource: path.relative(ROOT, objectiveFile),
        tightensExistingPathway: true,
        model: MODEL,
        allowCloud: false,
        revisionPassesRequested: passes,
        startedAt: new Date(started).toISOString(),
        finishedAt: new Date(finished).toISOString(),
        wallMs: finished - started,
        status: result.status,
        failure: result.failure ?? null,
        provider: result.provider ?? null,
        resolvedModel: result.model ?? null,
        issue: result.issue,
        plan: result.plan,
        summary: result.summary,
        filesInspected: result.filesInspected,
        filesChanged: result.filesChanged,
        checks: result.checks,
        revisions: result.revisions,
        diff: result.diff,
        attribution: result.attribution,
        approval: result.approval,
        appliedToRealProject: false,
        workspace: result.workspace,
        replies: result.replies ?? [],
        routerLedger: router.ledger(),
      },
      null,
      1,
    ),
    "utf8",
  );

  process.stdout.write(
    `\n[h1.19:${label}] status=${result.status}` +
      `${result.failure ? ` failure=${result.failure.kind}` : ""}` +
      ` files=${result.filesChanged.length} revisions=${result.revisions}\n` +
      `[h1.19:${label}] checks: ${result.checks.map((check) => `${check.name}=${check.ok}`).join(" ")}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.19] engineering harness failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
