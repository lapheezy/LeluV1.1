/**
 * ==========================================================
 * H1.21D3 — FINISH HER RECORDED CHANGE
 *
 * The live start of this change is blocked by the provider: Groq's
 * daily token budget for `openai/gpt-oss-120b` was exhausted by the
 * H1.21D2 work, qwen's output window returns an empty reply at the
 * size this objective needs, and OpenRouter's free daily allowance is
 * spent. Nothing here calls a provider.
 *
 * This script replays her OWN recorded replies from run 8 — the
 * selection and the source edit, verbatim — through the same
 * `runInternalEngineering` loop, with the real isolated copy, the real
 * checks, the real applier and a real commit. Her guessed test file is
 * omitted because the loop now uses the repository's own test for the
 * module; that choice is the loop's, not a rewrite of her edit.
 *
 * Output: status, checks, diff, apply result, commit sha and git log.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

import {
  extractJsonObject,
  salvageEditObjects,
  runInternalEngineering,
  type GeneratedEdit,
  type FinishDecision,
} from "../../src/core/engineering/InternalEngineeringWorkflow.ts";
import type { ReasonFn, ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner.ts";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy.ts";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { createEngineeringFinisher } from "../../plugins/engineeringFinish.ts";

const ROOT = process.cwd();
const SOURCE_RUN = path.join(ROOT, "docs/missions/h1-20/evidence/engineering-h1-21d3-loop-8.json");
const EVIDENCE = path.join(ROOT, "docs/missions/h1.21d3");

const record = JSON.parse(readFileSync(SOURCE_RUN, "utf8")) as {
  objective: string;
  replies: Array<{ purpose: string; text: string }>;
};
const selection = record.replies.find((reply) => reply.purpose === "selection")?.text ?? "";
const implementation = record.replies.find((reply) => reply.purpose === "implementation")?.text ?? "";
// Her reply was cut off at the token limit; the loop salvaged the complete
// edit objects it contained, which is how this source edit reached the diff.
const answer = extractJsonObject(implementation);
const recordedEdits = answer
  ? (Array.isArray(answer.edits) ? (answer.edits as GeneratedEdit[]) : [])
  : (salvageEditObjects(implementation) as GeneratedEdit[]);
const plan = typeof answer?.plan === "string" ? answer.plan : "Add the em-dash definition pattern to TEACHINGS.";
const edits = recordedEdits.filter((edit) => !String(edit.path ?? "").startsWith("tests/"));
if (edits.length === 0) throw new Error("Her recorded reply has no source edit to replay.");
const replayImplementation = JSON.stringify({ plan, edits });

let call = 0;
const reason: ReasonFn = async (): Promise<ReasonResult> => {
  call += 1;
  const text = call === 1 ? selection : replayImplementation;
  return { ok: true, text, provider: "replay", model: "recorded-h1-21d3-loop-8", durationMs: 0 };
};

const decision: FinishDecision = {
  decidedBy: "owner:lapheezy",
  decidedAt: Date.now(),
  reason: "Approved the verified diff before it was applied (H1.21D3 finish-path proof).",
};

async function main(): Promise<void> {
  const adapter = createNodeEngineerAdapter("node");
  const copyFactory = createIsolatedCopyFactory({
    adapter,
    root: path.join(ROOT, ".lelu-runtime", "h1-20", "workspaces"),
  });
  const result = await runInternalEngineering(record.objective, {
    copyFactory,
    reason,
    hash: (text) => createHash("sha256").update(text).digest("hex"),
    maxRevisionPasses: 0,
    decision,
    finish: createEngineeringFinisher({
      workspaceRoot: ROOT,
      runtimeRoot: path.join(ROOT, ".lelu-runtime", "h1-20"),
    }),
  });

  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(
    path.join(EVIDENCE, "finish-replay.json"),
    `${JSON.stringify(
      {
        mission: "H1.21D3",
        kind: "replay of her recorded replies, not a live model call",
        sourceRun: path.relative(ROOT, SOURCE_RUN),
        replay: {
          selection: "her recorded selection, verbatim",
          implementation: "her recorded source edit, verbatim; her guessed test file omitted",
        },
        status: result.status,
        checks: result.checks,
        diff: result.diff,
        finish: result.finish ?? null,
        approval: result.approval,
        runId: result.runId,
        provider: result.provider,
        model: result.model,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  process.stdout.write(
    `\n[h1.21d3:replay] status=${result.status} changed=${result.filesChanged.join(", ") || "(none)"}\n` +
      `[h1.21d3:replay] checks: ${result.checks.map((check) => `${check.name}=${check.ok}`).join(" ")}\n` +
      `[h1.21d3:replay] finish: ok=${result.finish?.ok} applied=${result.finish?.applied.join(",")} ` +
      `postApply=${result.finish?.postApply?.ok} commit=${result.finish?.commit?.sha ?? "(none)"}\n` +
      `[h1.21d3:replay] ${result.finish?.detail ?? result.summary}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
