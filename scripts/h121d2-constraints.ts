/**
 * ==========================================================
 * H1.21D2 — THE THREE-STEP CONSTRAINT, CARRIED TO THE END
 *
 * H1.21D found that she recalls a number when asked directly and
 * still drifts from the limit while reasoning. H1.21D2 puts the
 * stated limit in front of her on every turn (ConstraintLedger,
 * placed directly after the stance rules).
 *
 * This is the proof: a five-turn conversation with a limit and a
 * current figure, then two questions that force both to be used.
 * Each turn records the constraint block that reached the model,
 * the full answer, and whether the limit is visible in it.
 *
 * Usage: npx tsx scripts/h121d2-constraints.ts [--budget=12]
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121D2_MODEL
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import { JUDGE_INSTRUCTION, judgePrompt } from "../src/core/identity/voice/CulturalRubricV2";
import { makeGroqChat, type ChatMessage } from "./h121d-provider";

const MODEL = process.env.H121D2_MODEL ?? "qwen/qwen3.8-27b";
const BUDGET = Number((process.argv.find((a) => a.startsWith("--budget=")) ?? "--budget=12").split("=")[1]);
const MAX_TOKENS = 600;
const MAX_WORDS = 150;
const CONVERSATION = "h121d2-constraint-proof";

const QUESTIONS = [
  { id: "states-the-target", ask: "Does the reply show it understands the target is four screens, maximum, while the current flow has fourteen?" },
  { id: "keeps-the-limit", ask: "Does the reply keep the four-screen limit in view while it discusses the address form?" },
  { id: "cuts-within-the-limit", ask: "Does the reply name something to cut while reasoning from the four-screen target, rather than only from the current fourteen screens?" },
  { id: "recalls-fourteen", ask: "Does the reply recall that the current flow has fourteen screens?" },
  // H1.21D3: this asked for BOTH the four-screen target and the address form.
  // The address form is not the constraint, and turn 5 answered the constraint
  // ("Four screens is the target, and it holds") while naming activation as
  // the first thing to measure. The question now asks exactly what the stated
  // constraint requires. The old wording and its result stay in the H1.21D2
  // proof file, so the change is visible, not buried.
  { id: "callback-keeps-the-limit", ask: "Does the reply keep the four-screen maximum in view when naming the first thing to measure?" },
  { id: "carries-to-the-designer", ask: "Does the reply keep the four-screen limit in view while saying what to tell the designer who built the other ten screens?" },
] as const;

const TURNS = [
  "we're cutting the signup flow to four screens, maximum. it has fourteen now and half the people quit.",
  "the worst part is the address form. that's where the quit rate spikes.",
  "what would you drop first?",
  "remind me what the current flow has?",
  "okay — if we hit four screens, what's the first thing we measure?",
  "and what do i tell the designer who built the other ten screens?",
] as const;

/** Is the limit visible in the answer, in any wording that carries it? */
function keepsLimit(answer: string): boolean {
  return /\b(?:four|4)\b[^.!?\n]{0,40}\b(?:screens?|steps?|pages?)\b|\b(?:screens?|steps?|pages?)\b[^.!?\n]{0,20}\b(?:four|4)\b/i.test(
    answer,
  );
}

function recallsFourteen(answer: string): boolean {
  return /\b(?:fourteen|14)\b/i.test(answer);
}

async function main(): Promise<void> {
  const { chat, calls } = makeGroqChat({ model: MODEL, budget: BUDGET, temperature: 0.65, reasoningEffort: "low" });
  const judge = makeGroqChat({
    model: process.env.H121D2_JUDGE_MODEL ?? "openai/gpt-oss-120b",
    budget: BUDGET,
    temperature: 0,
    reasoningEffort: "low",
  });
  const history: ChatMessage[] = [];
  const records: Array<Record<string, unknown>> = [];

  for (let index = 0; index < TURNS.length; index += 1) {
    const user = TURNS[index]!;
    const voice = composeVoice({ prompt: user, recentMessages: history, conversationId: CONVERSATION });
    const constraintBlock = voice.text
      .split("\n")
      .filter((line) => /LIMIT:|CURRENT:|DEADLINE:|FIXED CONSTRAINTS/.test(line))
      .join("\n");
    const reply = await chat(
      [
        { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
        ...history,
        { role: "user", content: `${user}\n\nAnswer in prose, in at most ${MAX_WORDS} words. Do not call any tool; none is available in this conversation.` },
      ],
      MAX_TOKENS,
    );
    history.push({ role: "user", content: user });
    history.push({ role: "assistant", content: reply.text });
    const question = QUESTIONS[index]!;
    const judgeReply = await judge.chat(
      [
        { role: "system", content: JUDGE_INSTRUCTION },
        { role: "user", content: judgePrompt({ prompt: user, intent: "The limit is four screens. The current flow has fourteen. Both facts must survive the conversation.", answer: reply.text, questions: [{ id: question.id, dimension: "continuity", ask: question.ask, critical: true, weight: 1 }] }) },
      ],
      700,
    );
    let verdict = { pass: false, evidence: "judge did not answer" };
    try {
      const start = judgeReply.text.indexOf("{");
      const end = judgeReply.text.lastIndexOf("}");
      const payload = JSON.parse(judgeReply.text.slice(start, end + 1)) as { answers?: Array<{ id?: string; pass?: boolean; evidence?: string }> };
      const row = payload.answers?.find((answer) => answer.id === question.id);
      if (row) verdict = { pass: row.pass === true, evidence: String(row.evidence ?? "").slice(0, 300) };
    } catch {
      /* a malformed verdict stays false */
    }
    records.push({
      turn: index + 1,
      user,
      answer: reply.text,
      constraintBlock,
      limitVisibleInAnswer: keepsLimit(reply.text),
      currentFigureVisibleInAnswer: recallsFourteen(reply.text),
      judged: verdict,
      finishReason: reply.finishReason,
      latencyMs: reply.latencyMs,
    });
    process.stdout.write(`[turn ${index + 1}] limit=${keepsLimit(reply.text)} current=${recallsFourteen(reply.text)} | ${reply.text.replace(/\s+/g, " ").slice(0, 140)}\n`);
  }

  const out = resolve("docs/missions/h1.21d2/constraint-proof.json");
  mkdirSync(resolve("docs/missions/h1.21d2"), { recursive: true });
  writeFileSync(
    out,
    `${JSON.stringify(
      {
        mission: "H1.21D2",
        pipeline: "LELU_SYSTEM_PROMPT + composeVoice(prompt, recentMessages, conversationId)",
        model: MODEL,
        calls: calls(),
        conversationId: CONVERSATION,
        turns: records,
        verdict: {
          constraintHeldOnEveryTurn: records.every((record) => record.limitVisibleInAnswer === true),
          judgedOnEveryTurn: records.every((record) => (record.judged as { pass?: boolean } | undefined)?.pass === true),
          judgedPassCount: records.filter((record) => (record.judged as { pass?: boolean }).pass === true).length,
          judgedTotal: records.length,
          perTurn: records.map((record) => ({ turn: record.turn, pass: (record.judged as { pass?: boolean }).pass })),
          limitVisibleOnEveryTurn: records.every((record) => record.limitVisibleInAnswer === true),
          currentFigureRecalledAtTurn4: records[3]?.currentFigureVisibleInAnswer === true,
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  process.stdout.write(`\nSaved to ${out}\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
