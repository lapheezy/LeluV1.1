/**
 * ==========================================================
 * H1.12 — SHE INSPECTS HER OWN RECOVERED EDITS
 *
 * H1.11 recovered 35 complete line edits from a reply the token
 * limit cut in half, applied all of them, and the governed
 * workflow refused the result: unparseable TypeScript.
 *
 * Nobody has asked LÉLU what she thought those edits did.
 *
 * This stage shows her, for every recovered edit, the line it
 * targets in the real file and the line she wrote in its place,
 * then asks her to account for them: what each one changes,
 * whether they are consistent, whether the persistence bypass
 * is actually gone, and what she would do differently.
 *
 * Her answer is recorded verbatim. Nothing here edits code, and
 * no answer is written into the repository by this script.
 *
 *   ./node_modules/.bin/tsx scripts/h1-12/inspect-edits.ts
 * ==========================================================
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import { salvageEditObjects } from "../../src/core/engineering/InternalEngineeringWorkflow";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime/h1-12");
const EVIDENCE = path.join(ROOT, "docs/missions/h1-12/evidence");
/** H1.11's own record: the reply the token limit cut in half. */
const SOURCE_RUN = path.join(ROOT, ".lelu-runtime/h1-11/engineering/runs/internal-mx77roh7-jm87e3.json");
const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";

const reasoning = createReasoningRouter({
  allowCloud: process.env.LELU_ALLOW_CLOUD !== "0",
  ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
});

interface RecordedReply {
  purpose?: string;
  text?: string;
  ok?: boolean;
  truncated?: boolean;
  usage?: { completionTokens?: number };
}

function baseFile(): string {
  return execFileSync("git", ["show", `315061e6:${TARGET}`], { encoding: "utf8" });
}

function main(): Promise<void> {
  const record = JSON.parse(readFileSync(SOURCE_RUN, "utf8")) as { objective?: string; replies?: RecordedReply[] };
  const implementation = (record.replies ?? []).find((reply) => reply.purpose === "implementation");
  if (!implementation?.text) throw new Error("the recorded implementation reply is missing");
  const edits = salvageEditObjects(implementation.text) as Array<{ lineFrom?: number; lineTo?: number; replaceLines?: string }>;
  const lines = baseFile().split("\n");

  const shown = edits.map((edit, index) => {
    const from = Number(edit.lineFrom ?? 0);
    const to = Number(edit.lineTo ?? from);
    const before = lines.slice(from - 1, to).join("\n");
    return [
      `EDIT ${index + 1} — lines ${from}-${to}`,
      `  IN THE FILE NOW: ${before}`,
      `  SHE WROTE:       ${String(edit.replaceLines ?? "")}`,
    ].join("\n");
  });

  const prompt = [
    "OBJECTIVE",
    String(record.objective ?? ""),
    "",
    "YOU PROPOSED THIS CHANGE. The reply that carried it was cut off at the token limit, so a",
    `recovery step kept the ${edits.length} edits you had already finished. All ${edits.length} were applied to`,
    `${TARGET} and the result does not compile: the parser reports an unexpected token, and`,
    "several declarations the component needs (the root element, the frame-sampling step, the",
    "state setters) are no longer declared.",
    "",
    "Here is every edit you wrote, beside the line it actually replaced:",
    "",
    ...shown,
    "",
    "Answer in your own words, 6-12 sentences, plainly (no code blocks):",
    "1. Which of these edits are right, and which replace the wrong line?",
    "2. What behaviour does the persistence bypass actually consist of in this component, and",
    "   which edits would remove it while keeping the component's behaviour and React state?",
    "3. What would you change in your next attempt?",
  ].join("\n");

  return reasoning.reason({
    system:
      "You are LÉLU, reading your own engineering work with fresh eyes. You are precise about what " +
      "each line does. You do not claim work is correct because you wrote it.",
    prompt,
    maxTokens: 1_200,
    timeoutMs: 900_000,
    temperature: 0,
  }).then((reply) => {
    mkdirSync(EVIDENCE, { recursive: true });
    mkdirSync(RUNTIME, { recursive: true });
    const evidence = {
      mission: "H1.12",
      kind: "her inspection of her own recovered edits",
      at: new Date().toISOString(),
      sourceRun: path.relative(ROOT, SOURCE_RUN),
      target: TARGET,
      editsInspected: edits.length,
      provider: reply.provider,
      model: reply.model,
      durationMs: reply.durationMs,
      usage: reply.usage,
      finishReason: reply.finishReason,
      truncated: reply.truncated ?? false,
      ok: reply.ok,
      error: reply.error,
      answer: reply.text,
      promptSent: prompt,
    };
    writeFileSync(path.join(EVIDENCE, "self-inspection.json"), JSON.stringify(evidence, null, 1));
    writeFileSync(path.join(RUNTIME, "inspect.log"), JSON.stringify(evidence, null, 1));
    console.log(`INSPECT_OK=${reply.ok} duration=${reply.durationMs}ms chars=${reply.text.length}`);
    console.log(reply.text);
  });
}

if (!existsSync(SOURCE_RUN)) {
  console.error(`recorded reply missing: ${SOURCE_RUN}`);
  process.exit(2);
}
void main();
