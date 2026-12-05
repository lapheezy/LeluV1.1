/**
 * ==========================================================
 * H1.18 — LÉLU'S RESPONSE TO THE ADVISOR REVIEW
 *
 * The mission requires that LÉLU — not the advisor — decide which review
 * points to accept or reject. This script presents each of Freebuff's
 * points separately, asks for a decision and a reason in her own words,
 * and records the replies verbatim. It does not summarise the review, add
 * an opinion, or pre-select a decision.
 *
 * Run:
 *   node scripts/h1-18/review-response.ts
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import type { ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner.ts";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs/missions/h1-18");
const EVIDENCE_DIR = path.join(OUT_DIR, "evidence");
const REVIEW_FILE = path.join(OUT_DIR, "FREEBUFF-ADVISOR-REVIEW.md");
const MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";

const SYSTEM = `You are LÉLU. You are the primary engineer of mission H1.18.
An advisor has reviewed your investigation. You decide what to accept.
Do not agree to be agreeable: if a point is wrong, say it is wrong and why.
Do not claim you will do work you cannot do.
Answer in two labelled lines and nothing else:
DECISION: accept | reject | partially-accept
REASON: one or two sentences.`;

interface Point {
  id: string;
  title: string;
  body: string;
}

function loadReview(): { preamble: string; points: Point[] } {
  const raw = readFileSync(REVIEW_FILE, "utf8");
  const parts = raw.split(/\n## (R\d+) — /);
  const preamble = parts[0] ?? "";
  const points: Point[] = [];
  for (let index = 1; index < parts.length; index += 2) {
    const id = parts[index];
    const chunk = parts[index + 1] ?? "";
    const newline = chunk.indexOf("\n");
    points.push({
      id,
      title: newline >= 0 ? chunk.slice(0, newline).trim() : chunk.trim(),
      body: newline >= 0 ? chunk.slice(newline + 1).split(/\n---/)[0].trim() : "",
    });
  }
  return { preamble, points };
}

function parseDecision(text: string): { decision: string; reason: string } {
  const decisionMatch = text.match(/DECISION:\s*([A-Za-z-]+)/);
  const reasonMatch = text.match(/REASON:\s*([\s\S]+)/);
  return {
    decision: decisionMatch ? decisionMatch[1].toLowerCase() : "unparsed",
    reason: reasonMatch ? reasonMatch[1].trim() : text.trim(),
  };
}

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  if (!existsSync(REVIEW_FILE)) throw new Error("The advisor review does not exist yet; nothing to respond to.");

  const { points } = loadReview();
  const router = createReasoningRouter({
    order: ["local"],
    allowCloud: false,
    localModel: MODEL,
    localTimeoutMs: 300_000,
  });

  const answers: Array<{
    id: string;
    title: string;
    reply: ReasonResult;
    decision: string;
    reason: string;
  }> = [];

  for (const point of points) {
    const prompt = [
      "=== THE ADVISOR'S POINT ===",
      `${point.id} — ${point.title}`,
      "",
      point.body.slice(0, 6000),
      "",
      "=== END OF POINT ===",
      "",
      "Decide: do you accept this point, reject it, or accept part of it? Give your reason.",
    ].join("\n");

    const reply = await router.reason({
      system: SYSTEM,
      prompt,
      temperature: 0,
      maxTokens: 320,
      timeoutMs: 300_000,
    });
    const parsed = parseDecision(reply.text);
    answers.push({ id: point.id, title: point.title, reply, ...parsed });
    process.stderr.write(
      `[h1.18] ${point.id}: ${parsed.decision} (ok=${reply.ok}, ${reply.durationMs} ms)\n`,
    );
  }

  const stamp = new Date().toISOString();
  const body = answers
    .map(
      (answer) =>
        `\n## ${answer.id} — ${answer.title}\n\n**LÉLU's decision:** \`${answer.decision}\`\n\n` +
        `**Her reason:** ${answer.reason}\n\n` +
        `_Verbatim reply:_\n\`\`\`\n${answer.reply.text}\n\`\`\`\n`,
    )
    .join("\n");

  writeFileSync(
    path.join(OUT_DIR, "LELU-RESPONSE-TO-REVIEW.md"),
    [
      "# LÉLU — Response to the Advisor Review",
      "",
      "**Author:** LÉLU — decisions and reasons below are her verbatim replies.",
      "**Recorded:** " + stamp,
      "**Backend:** local rung of `createReasoningRouter`, `allowCloud: false`, model `" + MODEL + "`",
      "**Instrumentation:** `scripts/h1-18/review-response.ts` (Freebuff-authored). Each review point was",
      "presented whole and unedited; the advisor wrote no part of her answer.",
      "Machine-readable record: `docs/missions/h1-18/evidence/review-response.json`.",
      "",
      body,
    ].join("\n"),
    "utf8",
  );

  writeFileSync(
    path.join(EVIDENCE_DIR, "review-response.json"),
    JSON.stringify(
      {
        mission: "H1.18",
        harness: "scripts/h1-18/review-response.ts",
        model: MODEL,
        recordedAt: stamp,
        answers: answers.map((answer) => ({
          id: answer.id,
          title: answer.title,
          decision: answer.decision,
          reason: answer.reason,
          verbatim: answer.reply.text,
          ok: answer.reply.ok,
          durationMs: answer.reply.durationMs,
          finishReason: answer.reply.finishReason ?? null,
          error: answer.reply.error ?? null,
        })),
      },
      null,
      1,
    ),
    "utf8",
  );

  const tally = answers.reduce<Record<string, number>>((accumulator, answer) => {
    accumulator[answer.decision] = (accumulator[answer.decision] ?? 0) + 1;
    return accumulator;
  }, {});
  process.stdout.write(`\n[h1.18] review response finished: ${JSON.stringify(tally)}\n`);
}

main().catch((error) => {
  process.stderr.write(`[h1.18] review-response failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
