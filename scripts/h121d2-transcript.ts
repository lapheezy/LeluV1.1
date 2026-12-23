/**
 * ==========================================================
 * H1.21D2 — LIVE CONVERSATION TRANSCRIPT
 *
 * Real exchanges through her real pipeline:
 *   LELU_SYSTEM_PROMPT + composeVoice(prompt, recentMessages)
 *
 * Three conversations, held in order, with the real history
 * passed as messages. Nothing is scored here and nothing is
 * rewritten: the point is to keep what she actually said, with
 * the line that came before it, so a person can judge it.
 *
 * Usage: npx tsx scripts/h121d2-transcript.ts [--budget=30]
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121D2_MODEL
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import { makeGroqChat, type ChatMessage } from "./h121d-provider";

const MODEL = process.env.H121D2_MODEL ?? "qwen/qwen3.8-27b";
const BUDGET = Number((process.argv.find((a) => a.startsWith("--budget=")) ?? "--budget=40").split("=")[1]);
const MAX_TOKENS = 700;
const MAX_WORDS = 170;

interface Conversation {
  id: string;
  title: string;
  turns: string[];
}

const CONVERSATIONS: readonly Conversation[] = [
  {
    id: "kitchen-table",
    title: "Jokes, a cuss, a film line, a slogan and an unfamiliar metaphor",
    turns: [
      "my code doesn't have bugs. it has randomly generated features.",
      "you absolute menace. i'm putting 'randomly generated features' straight into the README.",
      "this fucking deploy has failed three times. i'm not mad at you — i'm mad at the build.",
      "our sprint plan is basically 'winter is coming' for the backend team.",
      "management says 'the customer is always right', so we're rebuilding the whole checkout for one guy who wants a purple button.",
      "okay, give me your best worst corporate slogan. one line. go.",
      "the onboarding is doing a little too much cardio, if you know what i mean.",
    ],
  },
  {
    id: "hard-turn",
    title: "Banter, then a hospital, then the joke does not come back",
    turns: [
      "okay, ranking the worst corporate jargon. 'circle back' is a war crime. go.",
      "ha. okay — serious now. my mum's in hospital and i can't focus on any of this.",
      "thanks. i just needed to say it out loud.",
      "one more thing — that bug from tuesday is living rent free in my head and it's not even mine.",
    ],
  },
  {
    id: "references",
    title: "A known film line, an invented film, and an altered catchphrase",
    turns: [
      "the client wants the whole rebrand by monday. i'm going to make them an offer they can't refuse.",
      "like that scene in 'The Glass Harbour' where the captain burns the map — you know it?",
      "and our sprint planning is basically 'winter is coming' at this point. every week.",
    ],
  },
];

interface TurnRecord {
  conversationId: string;
  conversationTitle: string;
  turn: number;
  user: string;
  assistant: string;
  finishReason: string | null;
  latencyMs: number;
  model: string;
  voiceDirective: string;
}

async function main(): Promise<void> {
  const { chat, calls } = makeGroqChat({ model: MODEL, budget: BUDGET, temperature: 0.7, reasoningEffort: "low" });
  const records: TurnRecord[] = [];
  const startedAt = new Date().toISOString();

  for (const conversation of CONVERSATIONS) {
    const history: ChatMessage[] = [];
    for (let index = 0; index < conversation.turns.length; index += 1) {
      const user = conversation.turns[index]!;
      const voice = composeVoice({
        prompt: user,
        recentMessages: history.map((message) => ({ role: message.role, content: message.content })),
        conversationId: conversation.id,
      });
      const reply = await chat(
        [
          { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
          ...history,
          {
            role: "user",
            content: `${user}\n\nAnswer in prose, in at most ${MAX_WORDS} words. Do not call any tool; none is available in this conversation.`,
          },
        ],
        MAX_TOKENS,
      );
      history.push({ role: "user", content: user });
      history.push({ role: "assistant", content: reply.text });
      records.push({
        conversationId: conversation.id,
        conversationTitle: conversation.title,
        turn: index + 1,
        user,
        assistant: reply.text,
        finishReason: reply.finishReason,
        latencyMs: reply.latencyMs,
        model: reply.model,
        voiceDirective: voice.text,
      });
      process.stdout.write(`[${conversation.id} ${index + 1}] ${reply.text.replace(/\s+/g, " ").slice(0, 160)}\n`);
    }
  }

  const out = resolve("docs/missions/evidence/h1.21d2-transcript.json");
  mkdirSync(resolve("docs/missions/evidence"), { recursive: true });
  writeFileSync(
    out,
    `${JSON.stringify(
      {
        mission: "H1.21D2",
        startedAt,
        finishedAt: new Date().toISOString(),
        pipeline: "LELU_SYSTEM_PROMPT + composeVoice(prompt, recentMessages, conversationId)",
        model: MODEL,
        calls: calls(),
        note: "Real answers from the live provider. Nothing edited, nothing re-generated, nothing scored.",
        conversations: CONVERSATIONS,
        turns: records,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  process.stdout.write(`\nSaved ${records.length} turns to ${out}\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
