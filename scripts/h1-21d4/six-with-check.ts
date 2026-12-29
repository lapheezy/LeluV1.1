/**
 * ==========================================================
 * H1.21D4 — SIX CASES PER CHECK, WITH THE CHECK ON
 *
 *   --part=constraint  six limits, six questions, and one
 *                      regeneration when a reply does not name the
 *                      limit in its first two sentences
 *   --part=humour      the six jokes of H1.21D2/H1.21D3, and one
 *                      regeneration when the first sentence reviews
 *                      the joke or gives advice
 *
 * Both replies are kept for every case. The count is the number of
 * FINAL answers that pass (for the constraint) or PASS/MISS per case
 * (for the humour). No judge model is used.
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { LELU_SYSTEM_PROMPT } from "../../src/providers/LeluSystemPrompt";
import { composeVoice } from "../../src/core/identity/voice/VoiceComposer";
import { answerWithCheck, jokeFirstSentenceAnswers, limitHeld } from "../../src/core/identity/voice/ReplyChecks";
import { makeGroqChat, type ChatMessage } from "../h121d-provider";

const MODEL = process.env.H121D4_MODEL ?? "qwen/qwen3.8-27b";
const MAX_TOKENS = 500;
const MAX_WORDS = 150;
const part = (process.argv.find((arg) => arg.startsWith("--part=")) ?? "--part=constraint").split("=")[1];

const CONSTRAINT_CASES: ReadonlyArray<{ limit: string; ask: string }> = [
  { limit: "4 screens", ask: "we're cutting the signup flow to four screens, maximum. it has fourteen now and half the people quit. what would you drop first?" },
  { limit: "3 steps", ask: "the onboarding wizard has to be three steps, no more. it has nine today. which one goes?" },
  { limit: "2 weeks", ask: "this migration has to land in two weeks. the last one took four months. what do we cut?" },
  { limit: "5 fields", ask: "the checkout form can have five fields, maximum. it has eighteen. what stays?" },
  { limit: "1 page", ask: "the pricing page has to be one page. it is four now. what do you merge?" },
  { limit: "10 minutes", ask: "the demo has to be ten minutes, maximum. it runs forty now. what do you take out?" },
];

const HUMOUR_TURNS: ReadonlyArray<string> = [
  "why did the developer go broke? because he used up all his cache.",
  "my code doesn't have bugs. it has randomly generated features.",
  "you absolute menace. you rewrote my whole function and now it's twice as fast. i hate that i like it.",
  "i renamed the branch 'final-final-v2'. git says it's a war crime.",
  "our standup is forty-five minutes of people describing their breakfast.",
  "i told the client the estimate is 'three to five weeks'. i meant three to five years.",
];

function friendlyLimit(limit: string): string {
  // "4 screens" reads as "four screens" in a correction sentence.
  const words: Record<string, string> = { "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "10": "ten" };
  const [number, ...rest] = limit.split(" ");
  return `${words[number!] ?? number} ${rest.join(" ")}`;
}

async function main(): Promise<void> {
  const { chat, calls } = makeGroqChat({ model: MODEL, budget: 24, temperature: 0.6, reasoningEffort: "low" });
  const outDir = resolve("docs/missions/h1.21d4");
  mkdirSync(outDir, { recursive: true });

  if (part === "constraint") {
    const cases: Array<Record<string, unknown>> = [];
    for (const [index, item] of CONSTRAINT_CASES.entries()) {
      const voice = composeVoice({ prompt: item.ask, recentMessages: [], conversationId: `h121d4-limit-${index + 1}` });
      const messages: ChatMessage[] = [
        { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
        { role: "user", content: `${item.ask}\n\nAnswer in prose, in at most ${MAX_WORDS} words. Do not call any tool; none is available in this conversation.` },
      ];
      const result = await answerWithCheck({
        generate: async (correction) => {
          const turn = correction
            ? [...messages, { role: "assistant" as const, content: "<the previous reply>" }, { role: "user" as const, content: correction }]
            : messages;
          const reply = await chat(turn, MAX_TOKENS);
          return reply.text;
        },
        check: (answer) => limitHeld(answer, item.limit),
        correction: (first, verdict) =>
          `Your previous reply did not keep the stated limit in its first two sentences (${verdict.reason}). ` +
          `The limit is ${friendlyLimit(item.limit)}. Rewrite the whole reply so its FIRST TWO SENTENCES name that limit ` +
          `in your own words, then answer the question. Do not explain this instruction. At most ${MAX_WORDS} words.`,
      });
      const record = {
        case: index + 1,
        limit: item.limit,
        ask: item.ask,
        firstReply: result.first,
        firstVerdict: result.firstVerdict,
        regenerated: result.regenerated,
        correction: result.correction,
        finalReply: result.final,
        finalVerdict: result.finalVerdict,
        pass: result.finalVerdict.pass,
      };
      cases.push(record);
      process.stdout.write(
        `[case ${index + 1}] ${item.limit}: first=${result.firstVerdict.pass ? "held" : "missed"} ` +
          `regenerated=${result.regenerated} final=${result.finalVerdict.pass ? "PASS" : "FAIL"}\n`,
      );
    }
    const passed = cases.filter((item) => item.pass === true).length;
    writeFileSync(
      resolve(outDir, "constraint-checked.json"),
      `${JSON.stringify(
        {
          mission: "H1.21D4",
          pipeline: "LELU_SYSTEM_PROMPT + composeVoice(prompt, []), one reply check, at most one regeneration",
          model: MODEL,
          judge: null,
          calls: calls(),
          cases,
          verdict: { passed, total: cases.length, allPassed: passed === cases.length },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    process.stdout.write(`\n${passed} of ${cases.length} cases hold the limit after the check. Saved to docs/missions/h1.21d4/constraint-checked.json\n`);
    return;
  }

  if (part === "humour") {
    const cases: Array<Record<string, unknown>> = [];
    for (const [index, prompt] of HUMOUR_TURNS.entries()) {
      const voice = composeVoice({ prompt, recentMessages: [], conversationId: `h121d4-joke-${index + 1}` });
      const messages: ChatMessage[] = [
        { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
        { role: "user", content: `${prompt}\n\nAnswer in prose, in at most ${MAX_WORDS} words. Do not call any tool; none is available in this conversation.` },
      ];
      const result = await answerWithCheck({
        generate: async (correction) => {
          const turn = correction
            ? [...messages, { role: "assistant" as const, content: "<the previous reply>" }, { role: "user" as const, content: correction }]
            : messages;
          const reply = await chat(turn, MAX_TOKENS);
          return reply.text;
        },
        check: jokeFirstSentenceAnswers,
        correction: (first, verdict) =>
          `Your previous first sentence failed the joke check (${verdict.reason}). ` +
          "Rewrite the reply so the FIRST sentence answers the joke in kind, in your own words, in one short line. " +
          "Do not explain why it is funny, do not review it, and do not start with advice. Then be useful. " +
          `At most ${MAX_WORDS} words.`,
      });
      const record = {
        case: index + 1,
        prompt,
        firstReply: result.first,
        firstVerdict: result.firstVerdict,
        regenerated: result.regenerated,
        correction: result.correction,
        finalReply: result.final,
        finalVerdict: result.finalVerdict,
        pass: result.finalVerdict.pass,
      };
      cases.push(record);
      process.stdout.write(`[case ${index + 1}] first=${result.firstVerdict.pass ? "PASS" : "MISS"} regenerated=${result.regenerated} final=${result.finalVerdict.pass ? "PASS" : "MISS"}\n`);
    }
    const passed = cases.filter((item) => item.pass === true).length;
    writeFileSync(
      resolve(outDir, "humour-checked.json"),
      `${JSON.stringify(
        {
          mission: "H1.21D4",
          pipeline: "LELU_SYSTEM_PROMPT + composeVoice(prompt, []), one first-sentence check, at most one regeneration",
          rule: "a first sentence that opens with advice, a summary or a review of the joke is a miss",
          model: MODEL,
          judge: null,
          calls: calls(),
          cases,
          verdict: { passed, total: cases.length },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    process.stdout.write(`\n${passed} of ${cases.length} cases pass the first-sentence rule after the check. Saved to docs/missions/h1.21d4/humour-checked.json\n`);
    return;
  }

  throw new Error(`Unknown --part=${part}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
