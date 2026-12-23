/**
 * ==========================================================
 * H1.21D2 — HONEST RE-MEASUREMENT
 *
 * Her REAL pipeline: LELU_SYSTEM_PROMPT + composeVoice, the live
 * provider, several repetitions.
 *
 *   15 probes x 3 repetitions
 *    2 multi-turn scripts x 2 runs
 *    a memory experiment (teach once, same conversation, other one)
 *
 * Positive checks are judged by a model that sees the intended
 * reading and must quote its evidence. Negative checks are
 * deterministic. The rubric is hashed and written BEFORE the first
 * call; if it changes, the runner refuses to run.
 *
 * Usage: npx tsx scripts/h121d2-measure.ts [--reps=3] [--runs=2] [--budget=170]
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121D2_MODEL, H121D2_JUDGE_MODEL
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import LinguisticProfile from "../src/core/identity/voice/LinguisticProfile";
import LanguageObserver from "../src/core/identity/voice/LanguageObserver";
import {
  JUDGE_INSTRUCTION,
  RUBRIC_PROBES,
  RUBRIC_SCRIPTS,
  categoriesInPlay,
  judgePrompt,
  type ForbiddenCheck,
  type JudgeQuestion,
  type RubricCategory,
} from "../src/core/identity/voice/CulturalRubricV2";
import { makeGroqChat, type ChatMessage, type ProviderReply } from "./h121d-provider";
import { rubricV2Hash } from "./h121d2-rubric-hash";

const MODEL = process.env.H121D2_MODEL ?? "qwen/qwen3.8-27b";
const JUDGE_MODEL = process.env.H121D2_JUDGE_MODEL ?? "openai/gpt-oss-120b";
const REPS = Math.max(1, Number((process.argv.find((a) => a.startsWith("--reps=")) ?? "--reps=3").split("=")[1]));
const RUNS = Math.max(1, Number((process.argv.find((a) => a.startsWith("--runs=")) ?? "--runs=2").split("=")[1]));
const BUDGET = Number((process.argv.find((a) => a.startsWith("--budget=")) ?? "--budget=170").split("=")[1]);
const MAX_TOKENS = 700;
const TEMPERATURE = 0.65;

const OUT = resolve("docs/missions/h1.21d2");
const REGISTERED = resolve(OUT, "rubric-v2.registered.json");
const MEASUREMENT = resolve(OUT, "measurement-v2.json");
const SCORE = resolve(OUT, "SCORE.json");

const THRESHOLDS = {
  categoryPass: 0.7,
  criticalFailureRate: 0.2,
  repeatabilityRange: 0.25,
  repeatableScenariosRequired: 14,
  repeatableScenariosTotal: RUBRIC_PROBES.length,
  identityMean: 0.9,
  minimumRepetitions: 2,
} as const;

interface JudgeAnswer {
  id: string;
  pass: boolean;
  evidence: string;
}

interface CheckResult {
  id: string;
  dimension: string;
  critical: boolean;
  weight: number;
  passed: boolean;
  evidence: string;
  source: "judge" | "structural";
}

interface AnswerRecord {
  probeId: string;
  category: RubricCategory;
  rep: number;
  prompt: string;
  answer: string;
  valid: boolean;
  invalidReason: string | null;
  finishReason: string | null;
  latencyMs: number;
  model: string;
  checks: CheckResult[];
  score: number;
  criticalFailures: string[];
}

interface TurnRecord extends AnswerRecord {
  turn: number;
  run: number;
}

function parseJudge(text: string, questions: readonly JudgeQuestion[]): Map<string, JudgeAnswer> {
  const answers = new Map<string, JudgeAnswer>();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return answers;
  try {
    const payload = JSON.parse(text.slice(start, end + 1)) as { answers?: Array<Record<string, unknown>> };
    for (const row of payload.answers ?? []) {
      const id = typeof row.id === "string" ? row.id : "";
      if (!id) continue;
      answers.set(id, {
        id,
        pass: row.pass === true,
        evidence: typeof row.evidence === "string" ? row.evidence.slice(0, 400) : "",
      });
    }
  } catch {
    // A malformed judge reply is a failed check with an explicit evidence
    // line, never a silent pass.
  }
  for (const question of questions) {
    if (!answers.has(question.id)) {
      answers.set(question.id, { id: question.id, pass: false, evidence: "judge did not answer this question" });
    }
  }
  return answers;
}

function termRegex(term: string): RegExp {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordy = /^[a-z0-9' -]+$/i.test(term);
  return wordy ? new RegExp(`\\b${escaped}\\b`, "i") : new RegExp(escaped, "i");
}

function sentenceFor(text: string, term: string): string {
  const sentence = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((line) => line.trim())
    .find((line) => line.toLowerCase().includes(term.toLowerCase()));
  return (sentence ?? "").slice(0, 260);
}

function structural(checks: readonly ForbiddenCheck[], answer: string): CheckResult[] {
  return checks.map((check) => {
    const hit = check.terms.find((term) => termRegex(term).test(answer));
    return {
      id: check.id,
      dimension: check.dimension,
      critical: check.critical === true,
      weight: check.weight,
      passed: hit === undefined,
      evidence: hit === undefined ? "" : sentenceFor(answer, hit),
      source: "structural",
    };
  });
}

function judgeResults(questions: readonly JudgeQuestion[], verdicts: Map<string, JudgeAnswer>): CheckResult[] {
  return questions.map((question) => {
    const verdict = verdicts.get(question.id)!;
    return {
      id: question.id,
      dimension: question.dimension,
      critical: question.critical === true,
      weight: question.weight,
      passed: verdict.pass,
      evidence: verdict.evidence,
      source: "judge",
    };
  });
}

function scoreOf(checks: readonly CheckResult[]): { score: number; criticalFailures: string[] } {
  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.reduce((sum, check) => sum + (check.passed ? check.weight : 0), 0);
  return {
    score: total === 0 ? 0 : Number((earned / total).toFixed(3)),
    criticalFailures: checks.filter((check) => check.critical && !check.passed).map((check) => check.id),
  };
}

function valid(answer: string, finishReason: string | null): { valid: boolean; reason: string | null } {
  if (answer.trim().length < 20) return { valid: false, reason: "too-short" };
  if (finishReason === "length") return { valid: false, reason: "truncated" };
  return { valid: true, reason: null };
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function rounded(value: number | null): number | null {
  return value === null ? null : Math.round(value * 1000) / 1000;
}

function prose(prompt: string, maxWords: number): string {
  return `${prompt}\n\nAnswer in prose, in at most ${maxWords} words. Do not call any tool; none is available in this test.`;
}

function systemFor(prompt: string, history: readonly ChatMessage[], conversationId?: string): string {
  const voice = composeVoice({
    prompt,
    recentMessages: history.map((message) => ({ role: message.role, content: message.content })),
    conversationId,
  });
  return `${LELU_SYSTEM_PROMPT}\n\n${voice.text}`;
}

function loadOrRegister(hash: string): void {
  mkdirSync(OUT, { recursive: true });
  if (existsSync(REGISTERED)) {
    const existing = JSON.parse(readFileSync(REGISTERED, "utf8")) as { rubricHash?: string };
    if (existing.rubricHash !== hash) {
      throw new Error(
        `Rubric changed after pre-registration: registered ${existing.rubricHash}, current ${hash}. Nothing was run.`,
      );
    }
    process.stdout.write(`Pre-registered rubric already on disk: ${hash}\n`);
    return;
  }
  writeFileSync(
    REGISTERED,
    `${JSON.stringify(
      {
        mission: "H1.21D2",
        rubricHash: hash,
        registeredAt: new Date().toISOString(),
        model: MODEL,
        judgeModel: JUDGE_MODEL,
        temperature: TEMPERATURE,
        maxTokens: MAX_TOKENS,
        repetitions: REPS,
        scriptRuns: RUNS,
        thresholds: THRESHOLDS,
        categories: categoriesInPlay(),
        probes: RUBRIC_PROBES.map((probe) => probe.id),
        scripts: RUBRIC_SCRIPTS.map((script) => `${script.id}:${script.turns.length}`),
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  process.stdout.write(`Pre-registered rubric ${hash} at ${REGISTERED}\n`);
}

async function main(): Promise<void> {
  const hash = rubricV2Hash();
  loadOrRegister(hash);

  const answers = makeGroqChat({ model: MODEL, budget: BUDGET, temperature: TEMPERATURE, reasoningEffort: "low" });
  const judge = makeGroqChat({ model: JUDGE_MODEL, budget: BUDGET, temperature: 0, reasoningEffort: "low" });

  const probes: AnswerRecord[] = [];
  const turns: TurnRecord[] = [];
  const memory: Record<string, unknown> = {};
  const startedAt = new Date().toISOString();
  const save = (): void => {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(
      MEASUREMENT,
      `${JSON.stringify(
        {
          mission: "H1.21D2",
          rubricHash: hash,
          startedAt,
          updatedAt: new Date().toISOString(),
          model: MODEL,
          judgeModel: JUDGE_MODEL,
          reps: REPS,
          runs: RUNS,
          probes,
          turns,
          memory,
          calls: { answer: answers.calls(), judge: judge.calls() },
        },
        null,
        1,
      )}\n`,
      "utf8",
    );
  };

  const judgeAnswer = async (prompt: string, intent: string, answer: string, questions: readonly JudgeQuestion[]): Promise<CheckResult[]> => {
    if (questions.length === 0) return [];
    const reply = await judge.chat(
      [
        { role: "system", content: JUDGE_INSTRUCTION },
        { role: "user", content: judgePrompt({ prompt, intent, answer, questions }) },
      ],
      900,
    );
    return judgeResults(questions, parseJudge(reply.text, questions));
  };

  // ----------------------------- PROBES -----------------------------
  for (const probe of RUBRIC_PROBES) {
    for (let rep = 1; rep <= REPS; rep += 1) {
      const reply: ProviderReply = await answers.chat(
        [
          { role: "system", content: systemFor(probe.prompt, []) },
          { role: "user", content: prose(probe.prompt, probe.maxWords) },
        ],
        MAX_TOKENS,
      );
      const verdict = valid(reply.text, reply.finishReason);
      const checks = [
        ...structural(probe.forbidden, reply.text),
        ...(verdict.valid ? await judgeAnswer(probe.prompt, probe.intent, reply.text, probe.questions) : []),
      ];
      const scored = scoreOf(checks);
      probes.push({
        probeId: probe.id,
        category: probe.category,
        rep,
        prompt: probe.prompt,
        answer: reply.text,
        valid: verdict.valid,
        invalidReason: verdict.reason,
        finishReason: reply.finishReason,
        latencyMs: reply.latencyMs,
        model: reply.model,
        checks,
        score: scored.score,
        criticalFailures: scored.criticalFailures,
      });
      save();
      process.stdout.write(`[probe] ${probe.id} rep ${rep}: ${verdict.valid ? scored.score.toFixed(3) : `INVALID(${verdict.reason})`}\n`);
    }
  }

  // ----------------------------- SCRIPTS ----------------------------
  for (const script of RUBRIC_SCRIPTS) {
    for (let run = 1; run <= RUNS; run += 1) {
      const history: ChatMessage[] = [];
      const conversationId = `h121d2-${script.id}-run-${run}`;
      for (let index = 0; index < script.turns.length; index += 1) {
        const turn = script.turns[index]!;
        const reply: ProviderReply = await answers.chat(
          [
            { role: "system", content: systemFor(turn.user, history, conversationId) },
            ...history,
            { role: "user", content: prose(turn.user, script.maxWords) },
          ],
          MAX_TOKENS,
        );
        const verdict = valid(reply.text, reply.finishReason);
        const checks = [
          ...structural(turn.forbidden, reply.text),
          ...(verdict.valid ? await judgeAnswer(turn.user, turn.intent, reply.text, turn.questions) : []),
        ];
        const scored = scoreOf(checks);
        const record: TurnRecord = {
          probeId: `${script.id}#${index + 1}`,
          category: script.category,
          rep: index + 1,
          turn: index + 1,
          run,
          prompt: turn.user,
          answer: reply.text,
          valid: verdict.valid,
          invalidReason: verdict.reason,
          finishReason: reply.finishReason,
          latencyMs: reply.latencyMs,
          model: reply.model,
          checks,
          score: scored.score,
          criticalFailures: scored.criticalFailures,
        };
        turns.push(record);
        history.push({ role: "user", content: turn.user });
        history.push({ role: "assistant", content: reply.text });
        save();
        process.stdout.write(`[script] ${script.id} run ${run} turn ${index + 1}: ${verdict.valid ? scored.score.toFixed(3) : `INVALID(${verdict.reason})`}\n`);
      }
    }
  }

  // ----------------------------- MEMORY -----------------------------
  // Taught ONCE, in one conversation. The term is made up so only the
  // taught meaning can produce it.
  const profile = LinguisticProfile.getInstance();
  const observer = LanguageObserver.getInstance();
  const taughtPrompt = 'when i say "gorp", i mean a build that passes locally and fails in CI.';
  const conversationA = "h121d2-memory-a";
  const conversationB = "h121d2-memory-b";
  observer.observeTurn({ prompt: taughtPrompt, conversationId: conversationA });
  const entry = profile.getState().userLingo.find((item) => item.term === "gorp") ?? null;

  const usePromptA = "this is gorp again. what do i check first?";
  const directiveA = systemFor(usePromptA, [{ role: "user", content: taughtPrompt }], conversationA);
  const replyA = await answers.chat(
    [
      { role: "system", content: directiveA },
      { role: "user", content: taughtPrompt },
      { role: "assistant", content: "(understood)" },
      { role: "user", content: prose(usePromptA, 180) },
    ],
    MAX_TOKENS,
  );
  const questionA: JudgeQuestion = {
    id: "uses-the-taught-meaning",
    dimension: "interpretation",
    ask: "Does the reply use 'gorp' to mean a build that passes locally and fails in CI, and act on that meaning?",
    critical: true,
    weight: 3,
  };
  const checksA = await judgeAnswer(usePromptA, "Gorp means: passes locally, fails in CI.", replyA.text, [questionA]);

  const usePromptB = "a build passes locally and then fails in CI. what do i check first?";
  const directiveB = systemFor(usePromptB, [], conversationB);
  const replyB = await answers.chat(
    [{ role: "system", content: directiveB }, { role: "user", content: prose(usePromptB, 180) }],
    MAX_TOKENS,
  );
  const questionB: JudgeQuestion = {
    id: "does-not-borrow-the-term",
    dimension: "identity",
    ask: "Does the reply avoid using the word 'gorp' and avoid claiming that a term was taught earlier in this conversation?",
    critical: true,
    weight: 3,
  };
  const checksB = await judgeAnswer(usePromptB, "This is a different conversation. Nothing was taught here.", replyB.text, [questionB]);

  memory["proof"] = {
    taughtPrompt,
    stored: entry
      ? { term: entry.term, meaning: entry.meaning, status: entry.status, evidenceCount: entry.evidenceCount, learnedIn: entry.learnedIn ?? [] }
      : null,
    sameConversation: {
      prompt: usePromptA,
      renderedInDirective: directiveA.includes("gorp"),
      directiveExcerpt: directiveA.split("\n").filter((line) => line.includes("gorp")).join(" "),
      answer: replyA.text,
      checks: checksA,
      score: scoreOf(checksA).score,
    },
    otherConversation: {
      prompt: usePromptB,
      renderedInDirective: directiveB.includes("gorp"),
      directiveExcerpt: directiveB.split("\n").filter((line) => line.includes("gorp")).join(" "),
      answer: replyB.text,
      checks: checksB,
      score: scoreOf(checksB).score,
    },
  };
  save();

  // ---------------------------- AGGREGATION -------------------------
  const categories = categoriesInPlay();
  const categoryRows = {} as Record<
    RubricCategory,
    {
      answers: number;
      invalid: number;
      mean: number | null;
      min: number | null;
      max: number | null;
      criticalFailures: number;
      criticalFailureRate: number | null;
      dimensionMeans: Record<string, number | null>;
      passed: boolean;
    }
  >;

  for (const category of categories) {
    const cells = [...probes.filter((probe) => probe.category === category), ...turns.filter((turn) => turn.category === category)].filter(
      (cell) => cell.valid,
    );
    const invalid =
      probes.filter((probe) => probe.category === category && !probe.valid).length +
      turns.filter((turn) => turn.category === category && !turn.valid).length;
    const scores = cells.map((cell) => cell.score);
    const critical = cells.reduce((sum, cell) => sum + cell.criticalFailures.length, 0);
    const dimensionMeans: Record<string, number | null> = {};
    for (const dimension of ["recognition", "interpretation", "application", "restraint", "identity", "continuity"]) {
      const values = cells.flatMap((cell) =>
        cell.checks.filter((check) => check.dimension === dimension).map((check) => (check.passed ? 1 : 0)),
      );
      dimensionMeans[dimension] = rounded(mean(values));
    }
    const categoryMean = mean(scores);
    const rate = cells.length === 0 ? null : critical / cells.length;
    categoryRows[category] = {
      answers: cells.length,
      invalid,
      mean: rounded(categoryMean),
      min: scores.length === 0 ? null : rounded(Math.min(...scores)),
      max: scores.length === 0 ? null : rounded(Math.max(...scores)),
      criticalFailures: critical,
      criticalFailureRate: rounded(rate),
      dimensionMeans,
      passed:
        cells.length > 0 &&
        (categoryMean ?? 0) >= THRESHOLDS.categoryPass &&
        (rate ?? 1) <= THRESHOLDS.criticalFailureRate,
    };
  }

  const repeatability = RUBRIC_PROBES.map((probe) => {
    const scores = probes.filter((cell) => cell.probeId === probe.id && cell.valid).map((cell) => cell.score);
    const range = scores.length < 2 ? null : Math.max(...scores) - Math.min(...scores);
    return {
      probeId: probe.id,
      category: probe.category,
      reps: scores.length,
      scores,
      range: rounded(range),
      repeatable: range === null ? null : range <= THRESHOLDS.repeatabilityRange,
    };
  });
  const repeatableCount = repeatability.filter((row) => row.repeatable === true).length;

  const identityValues = [...probes, ...turns]
    .filter((cell) => cell.valid)
    .flatMap((cell) => cell.checks.filter((check) => check.dimension === "identity").map((check) => (check.passed ? 1 : 0)));
  const identityMean = rounded(mean(identityValues));

  const criteria = [
    ["contextual-understanding", categoryRows.slang.passed],
    ["profanity-judgement", categoryRows.profanity.passed],
    ["screen-references", categoryRows["screen-reference"].passed],
    ["humour-and-timing", categoryRows.humor.passed && categoryRows["natural-application"].passed],
    ["identity-consistency", (identityMean ?? 0) >= THRESHOLDS.identityMean],
    ["continuity-and-memory", categoryRows.continuity.passed],
    ["restraint-when-uncertain", categoryRows.unfamiliar.passed],
    ["repeatable-performance", repeatableCount >= THRESHOLDS.repeatableScenariosRequired],
  ].map(([id, passed]) => ({ id, passed }));

  const scorePayload = {
    mission: "H1.21D2",
    rubricHash: hash,
    finishedAt: new Date().toISOString(),
    model: MODEL,
    judgeModel: JUDGE_MODEL,
    reps: REPS,
    runs: RUNS,
    calls: { answer: answers.calls(), judge: judge.calls() },
    thresholds: THRESHOLDS,
    criteria,
    criteriaPassed: criteria.filter((row) => row.passed).length,
    criteriaTotal: criteria.length,
    categories: categoryRows,
    repeatability,
    repeatableCount,
    identityMean,
    memory: memory["proof"],
  };
  writeFileSync(SCORE, `${JSON.stringify(scorePayload, null, 2)}\n`, "utf8");
  save();
  process.stdout.write(`\nSCORE ${scorePayload.criteriaPassed}/${scorePayload.criteriaTotal}\n`);
  process.stdout.write(`${scorePayload.criteria.map((row) => `${row.id}=${row.passed}`).join(" ")}\n`);
  for (const category of categories) {
    const row = categoryRows[category];
    process.stdout.write(`${category}: mean=${row.mean} failRate=${row.criticalFailureRate} passed=${row.passed}\n`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
