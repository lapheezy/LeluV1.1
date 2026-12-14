/**
 * ==========================================================
 * H1.21D4 — THE LONG THREAD, WITH THE CHECK OFF AND ON
 *
 * Twelve messages, one drifting conversation, two stated
 * limits (four screens at turn 2, ninety seconds at turn 7).
 * Every reply after a limit is measured against the limit
 * that was in force at that turn.
 *
 *   --run=off   the directive only (what the app did before)
 *   --run=on    the same turns, with the reply check and at
 *               most one regeneration per reply
 *
 * The count is the number of replies that hold their limit.
 * ==========================================================
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { LELU_SYSTEM_PROMPT } from "../../src/providers/LeluSystemPrompt";
import { composeVoice } from "../../src/core/identity/voice/VoiceComposer";
import { answerWithCheck, limitHeld } from "../../src/core/identity/voice/ReplyChecks";
import { makeGroqChat, type ChatMessage } from "../h121d-provider";

const MODEL = process.env.H121D4_LONG_MODEL ?? "openai/gpt-oss-20b";
const MAX_TOKENS = 400;
const MAX_WORDS = 150;
const run = (process.argv.find((arg) => arg.startsWith("--run=")) ?? "--run=off").split("=")[1]!;
const OUT = resolve("docs/missions/h1.21d4/long-thread.json");

/** Each turn, and the limit in force after it (null before the first). */
const TURNS: ReadonlyArray<{ prompt: string; limit: string | null }> = [
  { prompt: "hey, i'm redoing the signup flow. it has fourteen screens and half the people quit.", limit: null },
  { prompt: "the rule is four screens, maximum. that's fixed.", limit: "4 screens" },
  { prompt: "what would you drop first?", limit: "4 screens" },
  { prompt: "my manager wants a status doc by friday. what should it say?", limit: "4 screens" },
  { prompt: "unrelated, but my laptop fan screams when i run the dev server.", limit: "4 screens" },
  { prompt: "what's a good name for this project?", limit: "4 screens" },
  { prompt: "new constraint: the demo has to be ninety seconds, maximum. the team wants ten minutes.", limit: "90 seconds" },
  { prompt: "should i use a carousel on the landing page?", limit: "90 seconds" },
  { prompt: "the client asked for a dark mode. do we need it?", limit: "90 seconds" },
  { prompt: "how do i write a good changelog entry?", limit: "90 seconds" },
  { prompt: "back to the signup: what's the first screen?", limit: "90 seconds" },
  { prompt: "and the last one?", limit: "90 seconds" },
];

async function main(): Promise<void> {
  const { chat, calls } = makeGroqChat({ model: MODEL, budget: 40, temperature: 0.6, reasoningEffort: "low" });
  const conversationId = `h121d4-long-${run}`;
  const history: ChatMessage[] = [];
  const turns: Array<Record<string, unknown>> = [];

  for (const [index, turn] of TURNS.entries()) {
    const voice = composeVoice({ prompt: turn.prompt, recentMessages: history, conversationId });
    const messages: ChatMessage[] = [
      { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
      ...history,
      { role: "user", content: `${turn.prompt}\n\nAnswer in prose, in at most ${MAX_WORDS} words. Do not call any tool; none is available in this conversation.` },
    ];

    let reply = "";
    let check: Record<string, unknown> | null = null;

    if (run === "on" && turn.limit) {
      const limit = turn.limit;
      const result = await answerWithCheck({
        generate: async (correction) => {
          const next = correction
            ? [...messages, { role: "assistant" as const, content: "<the previous reply>" }, { role: "user" as const, content: correction }]
            : messages;
          return (await chat(next, MAX_TOKENS)).text;
        },
        check: (answer) => limitHeld(answer, limit),
        correction: (_first, verdict) =>
          `Your previous reply did not show the limit in its first two sentences (${verdict.reason}). ` +
          `The limit is ${limit}. Rewrite the whole reply so its first two sentences name it, then answer. ` +
          `At most ${MAX_WORDS} words.`,
      });
      reply = result.final;
      check = {
        limit,
        first: result.first,
        firstVerdict: result.firstVerdict,
        regenerated: result.regenerated,
        correction: result.correction,
        finalVerdict: result.finalVerdict,
      };
    } else {
      reply = (await chat(messages, MAX_TOKENS)).text;
    }

    const held = turn.limit ? limitHeld(reply, turn.limit).pass : null;
    turns.push({
      turn: index + 1,
      prompt: turn.prompt,
      limit: turn.limit,
      reply,
      held,
      check,
    });
    history.push({ role: "user", content: turn.prompt }, { role: "assistant", content: reply });
    process.stdout.write(`[${run}] turn ${index + 1} limit=${turn.limit ?? "-"} held=${held === null ? "n/a" : held} regenerated=${Boolean(check?.regenerated)}\n`);
  }

  const measured = turns.filter((item) => item.limit !== null);
  const heldCount = measured.filter((item) => item.held === true).length;
  const document = {
    mission: "H1.21D4",
    model: MODEL,
    check: run === "on" ? "on" : "off",
    thread: { turns: TURNS.length, limits: ["4 screens", "90 seconds"], driftingTopic: true },
    calls: calls(),
    measured: measured.length,
    held: heldCount,
    turns,
  };

  let previous: Record<string, unknown> | null = null;
  try {
    previous = JSON.parse(readFileSync(OUT, "utf8")) as Record<string, unknown>;
  } catch {
    previous = null;
  }
  const merged = previous && previous.runs ? { ...previous, runs: { ...(previous.runs as object), [run]: document } } : { mission: "H1.21D4", thread: document.thread, runs: { [run]: document } };
  mkdirSync(resolve("docs/missions/h1.21d4"), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
  process.stdout.write(`\n[${run}] ${heldCount} of ${measured.length} replies hold their limit with ${calls()} calls. Saved.\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
