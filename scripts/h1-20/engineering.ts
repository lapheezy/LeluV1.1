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
 * Nothing here writes to the real tree: the workflow produces the plan,
 * the edits, the checks and the diff and stops. The apply step is a
 * separate, explicit call (plugins/engineeringApply.ts).
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { runInternalEngineering } from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import { createReasoningRouter, type ReasoningLane } from "../../src/core/engineering/ReasoningRouter.ts";
import type { ReasonFn, ReasonRequest, ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner.ts";
import { PART35_LANES } from "../h1-33/lanes.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-20/evidence");
const LOCAL_MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";

/**
 * PART 35 — THE LANE ORDER.
 *
 * The free strong models first, the local model last as fallback. The model
 * ids are the router's own spelling: `resolveModel("groq")` and
 * `resolveModel("openrouter")` for the two configured defaults, and the exact
 * OpenRouter catalog id `google/gemma-4-31b-it:free` for the gemma lane.
 * Nothing is turned off: every call starts at the first lane, and a lane that
 * refuses for quota, credit or rate limit is skipped for that call only.
 */
const LANES: ReasoningLane[] = PART35_LANES;

/** One lane attempt of one model call, as recorded for the proof. */
interface LaneCall {
  at: string;
  lane: string;
  backend: string;
  label: string;
  model: string;
  purpose: string;
  outcome: "answered" | "refused" | "skipped";
  durationMs: number;
  chars: number;
  error?: string;
  failureKind?: string;
}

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

  if (!existsSync(objectiveFile)) throw new Error(`No objective: ${path.relative(ROOT, objectiveFile)} does not exist.`);
  const objective = readFileSync(objectiveFile, "utf8").trim();
  if (objective.length < 20) throw new Error("The objective is empty or too short to act on.");

  const adapter = createNodeEngineerAdapter("node");
  const copyFactory = createIsolatedCopyFactory({
    adapter,
    root: path.join(ROOT, ".lelu-runtime", "h1-20", "workspaces"),
  });

  // `--lanes` runs the fixed lane order (Groq gpt-oss-120b, OpenRouter
  // nemotron-3-ultra:free, OpenRouter gemma-4-31b:free, local last). Without
  // it, `order: [provider]` and `allowCloud` decide which rung may answer.
  const useLanes = process.argv.includes("--lanes");
  const router = useLanes
    ? createReasoningRouter({
        lanes: LANES,
        allowCloud: true,
        localModel: LOCAL_MODEL,
        localTimeoutMs: 300_000,
        cloudTimeoutMs: 120_000,
      })
    : createReasoningRouter({
        order: [provider as "local" | "groq" | "openrouter"],
        allowCloud: provider !== "local",
        localModel: LOCAL_MODEL,
        localTimeoutMs: 300_000,
        cloudTimeoutMs: 120_000,
      });

  /*
   * A LIVE TAP, so a run can be watched while it runs.
   *
   * The record is written at the end. With LELU_ENGINEERING_PROGRESS set to a
   * path, every recorded entry is appended there as one JSON line, and a page
   * that tails the file shows the run as it happens.
   */
  const progressPath = process.env.LELU_ENGINEERING_PROGRESS ?? "";
  const onAttribution = progressPath
    ? (entry: { at: number; actor: string; action: string; detail: string }) => {
        try {
          appendFileSync(progressPath, `${JSON.stringify({ label, ...entry })}\n`, "utf8");
        } catch {
          /* the run does not depend on a viewer */
        }
      }
    : undefined;

  /*
   * PART 35 — EVERY MODEL CALL IS RECORDED WITH ITS LANE, MODEL, QUESTION AND
   * OUTCOME. The rows go to the live progress file as they happen and to the
   * evidence record at the end; a refusal is kept word for word.
   */
  const laneCalls: LaneCall[] = [];
  const emitProgress = (row: { actor: string; action: string; detail: string }): void => {
    if (!progressPath) return;
    try {
      appendFileSync(progressPath, `${JSON.stringify({ label, at: Date.now(), ...row })}\n`, "utf8");
    } catch {
      /* the run does not depend on a viewer */
    }
  };
  const recordReason: ReasonFn = async (request: ReasonRequest): Promise<ReasonResult> => {
    const before = router.ledger().length;
    const reply = await router.reason(request);
    const fresh = router.ledger().slice(before);
    const purpose = request.purpose ?? "call";
    for (const attempt of fresh) {
      const lane = attempt.lane ?? attempt.backend;
      const outcome: LaneCall["outcome"] = attempt.skipped ? "skipped" : attempt.ok ? "answered" : "refused";
      const detail =
        outcome === "answered"
          ? `lane ${lane} (${attempt.label}, model ${attempt.model}) ANSWERED "${purpose}" in ${attempt.durationMs} ms, ${attempt.chars} chars.`
          : outcome === "skipped"
            ? `lane ${lane} (${attempt.label}, model ${attempt.model || "(none)"}) SKIPPED "${purpose}": ${attempt.skipped ?? ""}`
            : `lane ${lane} (${attempt.label}, model ${attempt.model || "(none)"}) REFUSED "${purpose}"${attempt.failureKind ? ` [${attempt.failureKind}]` : ""}: ${attempt.error ?? "no detail"}`;
      laneCalls.push({
        at: attempt.at,
        lane,
        backend: attempt.backend,
        label: attempt.label,
        model: attempt.model,
        purpose,
        outcome,
        durationMs: attempt.durationMs,
        chars: attempt.chars,
        ...(attempt.error ? { error: attempt.error } : {}),
        ...(attempt.failureKind ? { failureKind: attempt.failureKind } : {}),
      });
      emitProgress({ actor: "model-router", action: outcome === "answered" ? "lane.answered" : outcome === "skipped" ? "lane.skipped" : "lane.refused", detail });
      process.stdout.write(`[h1.20:${label}] ${detail}\n`);
    }
    return reply;
  };

  const started = Date.now();
  const result = await runInternalEngineering(objective, {
    copyFactory,
    reason: recordReason,
    hash: (text) => createHash("sha256").update(text).digest("hex"),
    maxRevisionPasses: Number.isFinite(passes) && passes >= 0 ? passes : 2,
    ...(onAttribution ? { onAttribution } : {}),
  });
  const finished = Date.now();

  /*
   * THE PAGE MUST END WHEN THE RUN ENDS.
   *
   * Measured 2026-12-14 (`h1-33-loop-k7`): the last progress entry was a passing
   * `check.typecheck` after a failing `check.test`, so the page still said LIVE on
   * a run that had already failed. The run writes its own last entry.
   */
  if (progressPath) {
    try {
      appendFileSync(
        progressPath,
        `${JSON.stringify({
          label,
          at: finished,
          actor: "lelu-tool-execution",
          action: result.status === "awaiting-approval" ? "run.complete" : "run.failed",
          detail: `${result.status}${result.failure ? ` / ${result.failure.kind}` : ""} after ${((finished - started) / 1000).toFixed(1)} s, ${result.revisions} revision(s), ${result.filesChanged.length} file(s) changed.`,
        })}\n`,
        "utf8",
      );
    } catch {
      /* the run does not depend on a viewer */
    }
  }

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
        allowCloud: useLanes ? true : provider !== "local",
        lanes: useLanes ? LANES : [],
        laneCalls,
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
        appliedToRealProject: false,
        workspace: result.workspace,
        replies: result.replies ?? [],
        routerLedger: router.ledger(),
        routerDescribe: await router.describe(),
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
      `[h1.20:${label}] files: ${result.filesChanged.join(", ") || "(none)"}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.20] engineering harness failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
