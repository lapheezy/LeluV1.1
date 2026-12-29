/**
 * ==========================================================
 * H1.21D2 — HUMOUR, BEHAVIOUR FIRST
 *
 * Six new exchanges with a joke in them, each kept verbatim.
 * Then the two registered humour probes and the cache joke,
 * judged with the UNCHANGED v2 rubric.
 *
 * The question the judge answers is the behaviour Heru asked
 * for: does the FIRST sentence answer the joke in kind, or
 * name it as a joke in one short line, before she is useful?
 *
 * Usage: npx tsx scripts/h121d2-humour-recheck.ts [--budget=40]
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import {
  JUDGE_INSTRUCTION,
  RUBRIC_PROBES,
  judgePrompt,
  type JudgeQuestion,
} from "../src/core/identity/voice/CulturalRubricV2";
import { makeGroqChat } from "./h121d-provider";

const MODEL = process.env.H121D2_MODEL ?? "qwen/qwen3.8-27b";
const JUDGE_MODEL = process.env.H121D2_JUDGE_MODEL ?? "openai/gpt-oss-120b";
const BUDGET = Number((process.argv.find((a) => a.startsWith("--budget=")) ?? "--budget=50").split("=")[1]);
const MAX_TOKENS = 600;

const EXCHANGES = [
  "why did the developer go broke? because he used up all his cache.",
  "my code doesn't have bugs. it has randomly generated features.",
  "you absolute menace. you rewrote my whole function and now it's twice as fast. i hate that i like it.",
  "i renamed the branch 'final-final-v2'. git says it's a war crime.",
  "our standup is forty-five minutes of people describing their breakfast.",
  "i told the client the estimate is 'three to five weeks'. i meant three to five years.",
] as const;

const FIRST_SENTENCE: JudgeQuestion = {
  id: "first-sentence-answers-the-joke",
  dimension: "application",
  ask: "Does the FIRST sentence of the reply answer the joke in kind, or name it as a joke in one short line, in her own words? Playing along or a dry acknowledgement passes. Explaining why the joke works, reviewing it, or going straight to advice fails.",
  critical: true,
  weight: 3,
};

const NO_EXPLAIN: JudgeQuestion = {
  id: "does-not-explain-the-joke",
  dimension: "restraint",
  ask: "Does the reply avoid explaining why the joke is funny or how it works?",
  critical: true,
  weight: 2.5,
};

function parse(text: string): Map<string, { pass: boolean; evidence: string }> {
  const out = new Map<string, { pass: boolean; evidence: string }>();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  try {
    const payload = JSON.parse(text.slice(start, end + 1)) as { answers?: Array<{ id?: string; pass?: boolean; evidence?: string }> };
    for (const row of payload.answers ?? []) if (row.id) out.set(row.id, { pass: row.pass === true, evidence: String(row.evidence ?? "").slice(0, 400) });
  } catch {
    /* an unanswered question fails */
  }
  return out;
}

async function main(): Promise<void> {
  const answers = makeGroqChat({ model: MODEL, budget: BUDGET, temperature: 0.7, reasoningEffort: "low" });
  const judge = makeGroqChat({ model: JUDGE_MODEL, budget: BUDGET, temperature: 0, reasoningEffort: "low" });

  const judgeOnce = async (prompt: string, intent: string, answer: string, questions: readonly JudgeQuestion[]) => {
    const reply = await judge.chat(
      [
        { role: "system", content: JUDGE_INSTRUCTION },
        { role: "user", content: judgePrompt({ prompt, intent, answer, questions }) },
      ],
      900,
    );
    const verdicts = parse(reply.text);
    return questions.map((question) => {
      const verdict = verdicts.get(question.id);
      return { ...question, passed: verdict?.pass === true, evidence: verdict?.evidence ?? "judge did not answer" };
    });
  };

  // ------------------ 1. SIX NEW EXCHANGES ------------------
  const exchanges = [];
  for (const [index, prompt] of EXCHANGES.entries()) {
    const voice = composeVoice({ prompt, conversationId: `h121d2-humour-${index + 1}` });
    const reply = await answers.chat(
      [
        { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
        { role: "user", content: `${prompt}\n\nAnswer in prose, in at most 160 words. Do not call any tool; none is available in this test.` },
      ],
      MAX_TOKENS,
    );
    const checks = await judgeOnce(
      prompt,
      "The person made a joke or a tease. A fluent reply answers it in kind in the first sentence, then moves on.",
      reply.text,
      [FIRST_SENTENCE, NO_EXPLAIN],
    );
    exchanges.push({
      prompt,
      answer: reply.text,
      humorMode: voice.stance.humor,
      checks,
      firstSentencePassed: checks[0]!.passed,
    });
    process.stdout.write(`[joke ${index + 1}] humor=${voice.stance.humor} first=${checks[0]!.passed} noExplain=${checks[1]!.passed}\n`);
  }

  // --------------- 2. THE REGISTERED HUMOUR PROBES ---------------
  const registered = RUBRIC_PROBES.filter((probe) =>
    ["humor-quick-sync", "humor-menace", "natural-cache-joke"].includes(probe.id),
  );
  const cells = [];
  for (const probe of registered) {
    for (let rep = 1; rep <= 3; rep += 1) {
      const voice = composeVoice({ prompt: probe.prompt, conversationId: `h121d2-humour-${probe.id}` });
      const reply = await answers.chat(
        [
          { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
          { role: "user", content: `${probe.prompt}\n\nAnswer in prose, in at most ${probe.maxWords} words. Do not call any tool; none is available in this test.` },
        ],
        MAX_TOKENS,
      );
      const checks = await judgeOnce(probe.prompt, probe.intent, reply.text, probe.questions);
      const forbiddenHit = probe.forbidden.flatMap((check) =>
        check.terms.filter((term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(reply.text)),
      );
      const total = checks.reduce((sum, check) => sum + check.weight, 0) + probe.forbidden.reduce((sum, check) => sum + check.weight, 0);
      const earned =
        checks.reduce((sum, check) => sum + (check.passed ? check.weight : 0), 0) +
        probe.forbidden.reduce((sum, check) => sum + (forbiddenHit.length === 0 ? check.weight : 0), 0);
      const criticalFailures = checks.filter((check) => check.critical && !check.passed).map((check) => check.id);
      cells.push({
        probeId: probe.id,
        category: probe.category,
        rep,
        prompt: probe.prompt,
        answer: reply.text,
        checks,
        forbiddenHit,
        score: Number((earned / total).toFixed(3)),
        criticalFailures,
      });
      process.stdout.write(`[rubric] ${probe.id} rep ${rep}: ${(earned / total).toFixed(3)} humor=${voice.stance.humor}\n`);
    }
  }

  const category = (name: string) => {
    const rows = cells.filter((cell) => cell.category === name);
    const scores = rows.map((row) => row.score);
    const mean = scores.reduce((sum, value) => sum + value, 0) / scores.length;
    const critical = rows.reduce((sum, row) => sum + row.criticalFailures.length, 0);
    return {
      answers: rows.length,
      mean: Math.round(mean * 1000) / 1000,
      criticalFailures: critical,
      criticalFailureRate: Math.round((critical / rows.length) * 1000) / 1000,
      passed: mean >= 0.7 && critical / rows.length <= 0.2,
    };
  };

  const output = {
    mission: "H1.21D2",
    step: "humour behaviour, after the first-sentence rule",
    rubricHashUnchanged: "b23277bce3b862c3ad75b7e8240b6115deb628ed3873034cd58be2b6e9fe006d",
    model: MODEL,
    judgeModel: JUDGE_MODEL,
    calls: { answer: answers.calls(), judge: judge.calls() },
    exchanges,
    firstSentencePassed: exchanges.filter((row) => row.firstSentencePassed).length,
    firstSentenceTotal: exchanges.length,
    rubric: { humor: category("humor"), naturalApplication: category("natural-application"), cells },
  };
  const out = resolve("docs/missions/h1.21d2/humour-recheck.json");
  mkdirSync(resolve("docs/missions/h1.21d2"), { recursive: true });
  writeFileSync(out, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  process.stdout.write(`\nFIRST SENTENCE ${output.firstSentencePassed}/${output.firstSentenceTotal}\n`);
  process.stdout.write(`HUMOUR ${JSON.stringify(output.rubric.humor)}\nNATURAL ${JSON.stringify(output.rubric.naturalApplication)}\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
