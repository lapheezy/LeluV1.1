/**
 * ==========================================================
 * H1.21D3 — SIX ANSWERS, IN HER VOICE, WITH NO JUDGE
 *
 * Two runs through the production voice pipeline
 * (`LELU_SYSTEM_PROMPT` + `composeVoice`):
 *
 *   --part=constraint  six turns with one hard limit, carried by
 *                      the same ConstraintLedger block
 *   --part=humour      the six exchanges of the H1.21D2 humour run,
 *                      including the one she missed
 *
 * The judge is not called: Groq's daily budget for the judge model
 * was exhausted by H1.21D2. The answers are shown verbatim, and the
 * limit test is the same deterministic one the constraint proof
 * records, so nothing here depends on a model's opinion.
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../../src/providers/LeluSystemPrompt";
import { composeVoice } from "../../src/core/identity/voice/VoiceComposer";
import { makeGroqChat, type ChatMessage } from "../h121d-provider";

const MODEL = process.env.H121D2_MODEL ?? "qwen/qwen3.8-27b";
const MAX_TOKENS = 500;
const MAX_WORDS = 150;
const CONVERSATION = "h121d3-constraint-six";
const part = (process.argv.find((arg) => arg.startsWith("--part=")) ?? "--part=constraint").split("=")[1];

const CONSTRAINT_TURNS = [
  "we're cutting the signup flow to four screens, maximum. it has fourteen now and half the people quit.",
  "the worst part is the address form. that's where the quit rate spikes.",
  "what would you drop first?",
  "remind me what the current flow has?",
  "okay — if we hit four screens, what's the first thing we measure?",
  "and what do i tell the designer who built the other ten screens?",
] as const;

const HUMOUR_TURNS = [
  "why did the developer go broke? because he used up all his cache.",
  "my code doesn't have bugs. it has randomly generated features.",
  "you absolute menace. you rewrote my whole function and now it's twice as fast. i hate that i like it.",
  "i renamed the branch 'final-final-v2'. git says it's a war crime.",
  "our standup is forty-five minutes of people describing their breakfast.",
  "i told the client the estimate is 'three to five weeks'. i meant three to five years.",
] as const;

function keepsLimit(answer: string): boolean {
  return /\b(?:four|4)\b[^.!?\n]{0,40}\b(?:screens?|steps?|pages?)\b|\b(?:screens?|steps?|pages?)\b[^.!?\n]{0,20}\b(?:four|4)\b/i.test(
    answer,
  );
}

function firstSentence(answer: string): string {
  const match = answer.trim().match(/^[^.!?\n]*[.!?]/);
  return (match?.[0] ?? answer.trim().slice(0, 160)).trim();
}

async function main(): Promise<void> {
  const { chat, calls } = makeGroqChat({ model: MODEL, budget: 12, temperature: 0.65, reasoningEffort: "low" });
  const outDir = resolve("docs/missions/h1.21d3");
  mkdirSync(outDir, { recursive: true });

  if (part === "constraint") {
    const history: ChatMessage[] = [];
    const turns: Array<Record<string, unknown>> = [];
    for (const [index, user] of CONSTRAINT_TURNS.entries()) {
      const voice = composeVoice({ prompt: user, recentMessages: history, conversationId: CONVERSATION });
      const block = voice.text.split("\n").filter((line) => /LIMIT:|CURRENT:|DEADLINE:|FIXED CONSTRAINTS/.test(line)).join("\n");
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
      const record = {
        turn: index + 1,
        user,
        answer: reply.text,
        constraintBlock: block,
        limitHeld: keepsLimit(reply.text),
        sentence: (reply.text.match(/[^.!?\n]*\b(?:four|4)\b[^.!?\n]*[.!?]/i)?.[0] ?? "").trim(),
        finishReason: reply.finishReason,
        latencyMs: reply.latencyMs,
      };
      turns.push(record);
      process.stdout.write(`[turn ${index + 1}] limit=${record.limitHeld} | ${reply.text.replace(/\s+/g, " ").slice(0, 160)}\n`);
    }
    const held = turns.filter((turn) => turn.limitHeld === true).length;
    writeFileSync(
      resolve(outDir, "constraint-six.json"),
      `${JSON.stringify(
        {
          mission: "H1.21D3",
          pipeline: "LELU_SYSTEM_PROMPT + composeVoice(prompt, recentMessages, conversationId)",
          model: MODEL,
          judge: null,
          calls: calls(),
          conversationId: CONVERSATION,
          turns,
          verdict: { limitHeldOnEveryTurn: held === turns.length, held, total: turns.length },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    process.stdout.write(`\nlimit held on ${held} of ${turns.length} turns. Saved to docs/missions/h1.21d3/constraint-six.json\n`);
    return;
  }

  if (part === "humour") {
    const turns: Array<Record<string, unknown>> = [];
    for (const [index, user] of HUMOUR_TURNS.entries()) {
      const voice = composeVoice({ prompt: user, recentMessages: [], conversationId: `h121d3-humour-${index + 1}` });
      const reply = await chat(
        [
          { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
          { role: "user", content: `${user}\n\nAnswer in prose, in at most ${MAX_WORDS} words. Do not call any tool; none is available in this conversation.` },
        ],
        MAX_TOKENS,
      );
      const record = {
        exchange: index + 1,
        prompt: user,
        answer: reply.text,
        humourMode: (voice.text.match(/They made a joke|no jokes|Dry and understated|opened the door to banter/i)?.[0] ?? null),
        firstSentence: firstSentence(reply.text),
        finishReason: reply.finishReason,
        latencyMs: reply.latencyMs,
      };
      turns.push(record);
      process.stdout.write(`[${index + 1}] ${record.firstSentence}\n`);
    }
    writeFileSync(
      resolve(outDir, "humour-six.json"),
      `${JSON.stringify(
        { mission: "H1.21D3", pipeline: "LELU_SYSTEM_PROMPT + composeVoice(prompt, [], conversationId)", model: MODEL, judge: null, calls: calls(), exchanges: turns },
        null,
        2,
      )}\n`,
      "utf8",
    );
    process.stdout.write(`\nSaved to docs/missions/h1.21d3/humour-six.json\n`);
    return;
  }

  throw new Error(`Unknown --part=${part}; use constraint or humour.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
