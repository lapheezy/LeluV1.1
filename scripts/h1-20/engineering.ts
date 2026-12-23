/**
 * ==========================================================
 * H1.20 — HER ENGINEERING PATHWAY, WITH A PROVIDER THAT CAN WRITE
 *
 * Same call as H1.18/H1.19: `runInternalEngineering`, the production
 * isolated copy, the production reasoning router. The difference is
 * that the provider is selectable, because H1.19 measured that the
 * only local model emits no edits at all and this repository already
 * has a configured Groq key. Using an existing configured provider is
 * not a new dependency.
 *
 *   tsx scripts/h1-20/engineering.ts --provider groq --label h1-20-live
 *   tsx scripts/h1-20/engineering.ts --provider local --label control
 *
 * Without `--decision-by`, nothing here writes to the real tree: the
 * workflow produces the plan, the edits, the checks and the diff and
 * stops at the one owner decision.
 *
 * With `--decision-by <name> --decision-reason <why>`, the SAME loop
 * finishes the change: the verified diff is applied, the same test is
 * re-run in the real tree, and the change is committed as LÉLU
 * Engineering. The decision is the only thing this harness adds; it
 * never writes a file herself.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runInternalEngineering, type FinishDecision } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import { createEngineeringFinisher } from "../../plugins/engineeringFinish.ts";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-20/evidence");
const LOCAL_MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });

  const label = arg("label", `run-${Date.now()}`);
  const provider = arg("provider", "groq");
  const passes = Number(arg("passes", "2"));
  const objectiveFile = path.resolve(ROOT, arg("objective", path.join(EVIDENCE, "objective.txt")));
  const decisionBy = arg("decision-by", "");
  const decision: FinishDecision | undefined = decisionBy
    ? {
        decidedBy: decisionBy,
        decidedAt: Date.now(),
        reason: arg("decision-reason", "Approved the verified diff before it was applied."),
      }
    : undefined;

  if (!existsSync(objectiveFile)) throw new Error(`No objective: ${path.relative(ROOT, objectiveFile)} does not exist.`);
  const objective = readFileSync(objectiveFile, "utf8").trim();
  if (objective.length < 20) throw new Error("The objective is empty or too short to act on.");

  const adapter = createNodeEngineerAdapter("node");
  const copyFactory = createIsolatedCopyFactory({
    adapter,
    root: path.join(ROOT, ".lelu-runtime", "h1-20", "workspaces"),
  });

  // `order: [provider]` and `allowCloud` decide which rung may answer. The
  // router records which one actually did, so the evidence names it.
  const router = createReasoningRouter({
    order: [provider as "local" | "groq" | "openrouter"],
    allowCloud: provider !== "local",
    localModel: LOCAL_MODEL,
    localTimeoutMs: 300_000,
    cloudTimeoutMs: 120_000,
  });

  const started = Date.now();
  const result = await runInternalEngineering(objective, {
    copyFactory,
    reason: router.reason,
    hash: (text) => createHash("sha256").update(text).digest("hex"),
    maxRevisionPasses: Number.isFinite(passes) && passes >= 0 ? passes : 2,
    ...(decision
      ? {
          decision,
          finish: createEngineeringFinisher({
            workspaceRoot: ROOT,
            runtimeRoot: path.join(ROOT, ".lelu-runtime", "h1-20"),
          }),
        }
      : {}),
  });
  const finished = Date.now();

  const patch = result.diff.map((entry) => entry.patch).join("\n");
  if (patch.trim().length > 0) writeFileSync(path.join(EVIDENCE, `engineering-${label}.patch`), patch, "utf8");

  // Attribution is counted, not summarised: which actor produced how many
  // recorded steps is the difference between her work and mine.
  const byActor: Record<string, number> = {};
  for (const entry of result.attribution) byActor[entry.actor] = (byActor[entry.actor] ?? 0) + 1;

  writeFileSync(
    path.join(EVIDENCE, `engineering-${label}.json`),
    JSON.stringify(
      {
        mission: "H1.20",
        label,
        harness: "scripts/h1-20/engineering.ts",
        instrumentationAuthor: "Freebuff",
        engineeringPath: "src/core/engineering/InternalEngineeringWorkflow.ts :: runInternalEngineering",
        objective,
        objectiveSource: path.relative(ROOT, objectiveFile),
        provider,
        allowCloud: provider !== "local",
        passes,
        startedAt: new Date(started).toISOString(),
        finishedAt: new Date(finished).toISOString(),
        wallMs: finished - started,
        runId: result.runId,
        status: result.status,
        failure: result.failure ?? null,
        providerUsed: result.provider ?? null,
        modelUsed: result.model ?? null,
        issue: result.issue,
        plan: result.plan,
        filesInspected: result.filesInspected,
        filesChanged: result.filesChanged,
        checks: result.checks,
        revisions: result.revisions,
        diff: result.diff,
        // The applier refuses without these: it compares each target's original
        // hash before writing, so a change made against a file that has since
        // moved is not applied blind. Dropping them here made a verified run
        // unapplicable, which the applier reported instead of writing anyway.
        baseHashes: result.baseHashes,
        attribution: result.attribution,
        attributionByActor: byActor,
        approval: result.approval,
        decision: decision ?? null,
        finish: result.finish ?? null,
        appliedToRealProject: result.finish?.ok === true,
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
    `\n[h1.20:${label}] provider=${provider} used=${result.provider ?? "?"}/${result.model ?? "?"} ` +
      `status=${result.status}${result.failure ? ` failure=${result.failure.kind}` : ""} ` +
      `inspected=${result.filesInspected.length} changed=${result.filesChanged.length} revisions=${result.revisions}\n` +
      `[h1.20:${label}] checks: ${result.checks.map((check) => `${check.name}=${check.ok}`).join(" ")}\n` +
      `[h1.20:${label}] attribution: ${JSON.stringify(byActor)}\n` +
      `[h1.20:${label}] files: ${result.filesChanged.join(", ") || "(none)"}\n` +
      (result.finish
        ? `[h1.20:${label}] finish: ok=${result.finish.ok} commit=${result.finish.commit?.sha ?? "(none)"} ` +
          `author=${result.finish.commit?.author ?? "(none)"} postApply=${result.finish.postApply?.ok ?? "n/a"}\n`
        : `[h1.20:${label}] finish: (no decision given; nothing applied)\n`),
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.20] engineering harness failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
