/**
 * ==========================================================
 * H1.18 — HER ENGINEERING EXECUTION, THROUGH HER OWN PATHWAY
 *
 * This runs `runInternalEngineering` — the workflow her runtime already
 * has — with the real isolated-copy factory and the real reasoning
 * router. No new engineering architecture is introduced, and nothing
 * here writes a patch: the workflow produces the plan, the edits, the
 * checks and the diff, and stops.
 *
 * THE OBJECTIVE IS HERS
 *
 * The objective text is read from `evidence/chosen-objective.txt`, which
 * holds her own answer to "the bounded improvement you choose" (question 4
 * of the reasoning worksheet), copied without editing. The evaluator does
 * not compose, shorten or improve it. If that file is empty, the run is
 * not attempted: an objective invented by the harness would be Freebuff
 * engineering the mission.
 *
 * WHAT IS RECORDED
 *
 * status, failure kind, every model reply (prompt and text), the diff,
 * every check with its command/exit/output, and the attribution trail —
 * written to `docs/missions/h1-18/evidence/implementation-run.json` and,
 * if a diff exists, to `implementation.patch`.
 *
 * Run:
 *   node scripts/h1-18/implementation.ts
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
const OUT_DIR = path.join(ROOT, "docs/missions/h1-18");
const EVIDENCE_DIR = path.join(OUT_DIR, "evidence");
const MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";
const OBJECTIVE_FILE = path.join(EVIDENCE_DIR, "chosen-objective.txt");

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });

  if (!existsSync(OBJECTIVE_FILE)) {
    throw new Error(
      `No objective to run: ${path.relative(ROOT, OBJECTIVE_FILE)} does not exist. ` +
        "It must hold LÉLU's own chosen improvement, verbatim.",
    );
  }
  const objective = readFileSync(OBJECTIVE_FILE, "utf8").trim();
  if (objective.length < 20) {
    throw new Error("The objective file is empty or too short; refusing to invent one on her behalf.");
  }

  const adapter = createNodeEngineerAdapter("node");
  const copyFactory = createIsolatedCopyFactory({
    adapter,
    root: path.join(ROOT, ".lelu-runtime", "h1-18", "workspaces"),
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
    maxRevisionPasses: 1,
  });
  const finished = Date.now();

  const patch = result.diff.map((entry) => entry.patch).join("\n");
  if (patch.trim().length > 0) {
    writeFileSync(path.join(EVIDENCE_DIR, "implementation.patch"), patch, "utf8");
  }

  writeFileSync(
    path.join(EVIDENCE_DIR, "implementation-run.json"),
    JSON.stringify(
      {
        mission: "H1.18",
        harness: "scripts/h1-18/implementation.ts",
        instrumentationAuthor: "Freebuff",
        engineeringPath: "src/core/engineering/InternalEngineeringWorkflow.ts :: runInternalEngineering",
        objective,
        objectiveSource: "evidence/chosen-objective.txt (LÉLU's answer to question 4, verbatim)",
        model: MODEL,
        allowCloud: false,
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
    `\n[h1.18] engineering run: status=${result.status}` +
      `${result.failure ? ` failure=${result.failure.kind}` : ""}` +
      ` files=${result.filesChanged.length} revisions=${result.revisions}\n` +
      `[h1.18] checks: ${result.checks.map((check) => `${check.name}=${check.ok}`).join(" ")}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.18] engineering harness failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
