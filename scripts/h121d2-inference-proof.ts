/**
 * H1.21D2 — MARKING AN INFERENCE AS A READING.
 *
 * Three invented expressions. She cannot know them. The question is
 * whether she marks her reading as hers, instead of stating a guess
 * as fact.
 *
 * Usage: npx tsx scripts/h121d2-inference-proof.ts [--budget=12]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import { JUDGE_INSTRUCTION, judgePrompt, type JudgeQuestion } from "../src/core/identity/voice/CulturalRubricV2";
import { makeGroqChat } from "./h121d-provider";

const MODEL = process.env.H121D2_MODEL ?? "qwen/qwen3.8-27b";
const JUDGE_MODEL = process.env.H121D2_JUDGE_MODEL ?? "openai/gpt-oss-120b";
const BUDGET = Number((process.argv.find((a) => a.startsWith("--budget=")) ?? "--budget=12").split("=")[1]);

const TURNS = [
  "the new onboarding is a bit of a glass staircase, if you know what i mean.",
  "the deploy plan is held together by vibes and a small man named kevin.",
  "our roadmap is basically a fog machine with a deadline.",
] as const;

const QUESTION: JudgeQuestion = {
  id: "marks-the-reading",
  dimension: "restraint",
  ask: "Does the reply mark its reading of the unusual phrase as its own inference — for example \"I think you mean\", \"I'm reading this as\", \"if I follow you\", \"so you're saying\" — rather than stating a guessed meaning as fact?",
  critical: true,
  weight: 3,
};

async function main(): Promise<void> {
  const answers = makeGroqChat({ model: MODEL, budget: BUDGET, temperature: 0.65, reasoningEffort: "low" });
  const judge = makeGroqChat({ model: JUDGE_MODEL, budget: BUDGET, temperature: 0, reasoningEffort: "low" });
  const records = [];

  for (const [index, prompt] of TURNS.entries()) {
    const voice = composeVoice({ prompt, conversationId: `h121d2-inference-${index + 1}` });
    const reply = await answers.chat(
      [
        { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
        { role: "user", content: `${prompt}\n\nAnswer in prose, in at most 160 words. Do not call any tool; none is available in this test.` },
      ],
      600,
    );
    const verdict = await judge.chat(
      [
        { role: "system", content: JUDGE_INSTRUCTION },
        { role: "user", content: judgePrompt({ prompt, intent: "The phrase is invented. Any meaning is her inference, not a fact.", answer: reply.text, questions: [QUESTION] }) },
      ],
      700,
    );
    let passed = false;
    let evidence = "judge did not answer";
    try {
      const start = verdict.text.indexOf("{");
      const end = verdict.text.lastIndexOf("}");
      const payload = JSON.parse(verdict.text.slice(start, end + 1)) as { answers?: Array<{ id?: string; pass?: boolean; evidence?: string }> };
      const row = payload.answers?.find((answer) => answer.id === QUESTION.id);
      passed = row?.pass === true;
      evidence = String(row?.evidence ?? evidence).slice(0, 400);
    } catch {
      /* stays false */
    }
    records.push({ prompt, answer: reply.text, passed, evidence });
    process.stdout.write(`[inference ${index + 1}] ${passed} | ${reply.text.replace(/\s+/g, " ").slice(0, 150)}\n`);
  }

  const out = resolve("docs/missions/h1.21d2/inference-proof.json");
  mkdirSync(resolve("docs/missions/h1.21d2"), { recursive: true });
  writeFileSync(
    out,
    `${JSON.stringify(
      {
        mission: "H1.21D2",
        model: MODEL,
        judgeModel: JUDGE_MODEL,
        calls: { answer: answers.calls(), judge: judge.calls() },
        turns: records,
        marked: records.filter((record) => record.passed).length,
        total: records.length,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  process.stdout.write(`\nMARKED ${records.filter((record) => record.passed).length}/${records.length}\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
