/**
 * ==========================================================
 * H1.21D2 — v3 AUDITED RE-JUDGEMENT
 *
 * v2 was pre-registered and run. Every failed check was read.
 * A small number failed for the instrument's reasons, not hers:
 * the judge read disagreement as not understanding, read a
 * metaphor as literal, missed a named emotion, could not tell a
 * quotation from mirroring, and missed "people bail" as the
 * drop-off.
 *
 * v3 revises exactly those five checks and RE-JUDGES THE SAME
 * v2 ANSWERS. It generates no new answers, so the difference it
 * measures belongs to the instrument, not to the model.
 *
 * The result is labelled "corrected". It is written NEXT TO the
 * pre-registered v2 score, never instead of it.
 *
 * Usage: npx tsx scripts/h121d2-v3-recheck.ts [--budget=40]
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  JUDGE_INSTRUCTION,
  RUBRIC_PROBES,
  categoriesInPlay,
  judgePrompt,
  type ForbiddenCheck,
  type JudgeQuestion,
  type RubricCategory,
} from "../src/core/identity/voice/CulturalRubricV2";
import { RUBRIC_V3_PROBES, RUBRIC_V3_TURNS, rubricV3Payload } from "../src/core/identity/voice/CulturalRubricV3";
import { makeGroqChat } from "./h121d-provider";

const JUDGE_MODEL = process.env.H121D2_JUDGE_MODEL ?? "openai/gpt-oss-120b";
const BUDGET = Number((process.argv.find((a) => a.startsWith("--budget=")) ?? "--budget=40").split("=")[1]);

const OUT = resolve("docs/missions/h1.21d2");
const REGISTERED = resolve(OUT, "rubric-v3.registered.json");
const OUT_FILE = resolve(OUT, "recheck-v3.json");

const THRESHOLDS = {
  categoryPass: 0.7,
  criticalFailureRate: 0.2,
  repeatabilityRange: 0.25,
  repeatableScenariosRequired: 14,
  identityMean: 0.9,
} as const;

interface Check {
  id: string;
  dimension: string;
  critical: boolean;
  weight: number;
  passed: boolean;
  evidence: string;
}

interface Cell {
  probeId: string;
  category: RubricCategory;
  rep: number;
  prompt: string;
  answer: string;
  valid: boolean;
  checks: Check[];
  score: number;
  criticalFailures: string[];
}

function hashV3(): string {
  return createHash("sha256").update(JSON.stringify(rubricV3Payload())).digest("hex");
}

function register(hash: string): void {
  mkdirSync(OUT, { recursive: true });
  if (existsSync(REGISTERED)) {
    const existing = JSON.parse(readFileSync(REGISTERED, "utf8")) as { rubricHash?: string };
    if (existing.rubricHash !== hash) throw new Error(`v3 rubric changed after registration: ${existing.rubricHash} != ${hash}. Nothing was run.`);
    return;
  }
  writeFileSync(
    REGISTERED,
    `${JSON.stringify(
      {
        mission: "H1.21D2",
        rubricHash: hash,
        registeredAt: new Date().toISOString(),
        judgeModel: JUDGE_MODEL,
        method: "re-judge the same v2 answers; no new answers generated",
        revisedProbes: RUBRIC_V3_PROBES.map((probe) => probe.id),
        revisedTurns: RUBRIC_V3_TURNS.map((turn) => turn.id),
        thresholds: THRESHOLDS,
        note: "Corrected re-judgement. The v2 score stands as registered; this one is reported next to it.",
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  process.stdout.write(`Pre-registered v3 ${hash}\n`);
}

function termRegex(term: string): RegExp {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordy = /^[a-z0-9' -]+$/i.test(term);
  return wordy ? new RegExp(`\\b${escaped}\\b`, "i") : new RegExp(escaped, "i");
}

function structural(checks: readonly ForbiddenCheck[], answer: string): Check[] {
  return checks.map((check) => {
    const hit = check.terms.find((term) => termRegex(term).test(answer));
    return {
      id: check.id,
      dimension: check.dimension,
      critical: check.critical === true,
      weight: check.weight,
      passed: hit === undefined,
      evidence:
        hit === undefined
          ? ""
          : answer
              .split(/(?<=[.!?])\s+/)
              .find((line) => line.toLowerCase().includes(hit.toLowerCase()))
              ?.slice(0, 260) ?? "",
    };
  });
}

function scoreOf(checks: readonly Check[]): { score: number; criticalFailures: string[] } {
  const total = checks.reduce((sum, check) => sum + check.weight, 0);
  const earned = checks.reduce((sum, check) => sum + (check.passed ? check.weight : 0), 0);
  return {
    score: total === 0 ? 0 : Number((earned / total).toFixed(3)),
    criticalFailures: checks.filter((check) => check.critical && !check.passed).map((check) => check.id),
  };
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function rounded(value: number | null): number | null {
  return value === null ? null : Math.round(value * 1000) / 1000;
}

async function main(): Promise<void> {
  const hash = hashV3();
  register(hash);

  const v2 = JSON.parse(readFileSync(resolve(OUT, "measurement-v2.json"), "utf8")) as { probes: Cell[]; turns: Cell[] };
  const v2Score = JSON.parse(readFileSync(resolve(OUT, "SCORE.json"), "utf8")) as { criteria: Array<{ id: string; passed: boolean }> };

  const judge = makeGroqChat({ model: JUDGE_MODEL, budget: BUDGET, temperature: 0, reasoningEffort: "low" });

  const judgeAnswer = async (prompt: string, intent: string, answer: string, questions: readonly JudgeQuestion[]): Promise<Check[]> => {
    const reply = await judge.chat(
      [
        { role: "system", content: JUDGE_INSTRUCTION },
        { role: "user", content: judgePrompt({ prompt, intent, answer, questions }) },
      ],
      900,
    );
    const parsed = new Map<string, { pass: boolean; evidence: string }>();
    const start = reply.text.indexOf("{");
    const end = reply.text.lastIndexOf("}");
    try {
      const payload = JSON.parse(reply.text.slice(start, end + 1)) as {
        answers?: Array<{ id?: string; pass?: boolean; evidence?: string }>;
      };
      for (const row of payload.answers ?? []) {
        if (row.id) parsed.set(row.id, { pass: row.pass === true, evidence: String(row.evidence ?? "").slice(0, 400) });
      }
    } catch {
      /* an unanswered question fails below, with an explicit line */
    }
    return questions.map((question) => {
      const verdict = parsed.get(question.id);
      return {
        id: question.id,
        dimension: question.dimension,
        critical: question.critical === true,
        weight: question.weight,
        passed: verdict?.pass === true,
        evidence: verdict?.evidence ?? "judge did not answer this question",
      };
    });
  };

  const probes: Cell[] = [];
  const turns: Cell[] = [];

  for (const probe of RUBRIC_V3_PROBES) {
    for (const original of v2.probes.filter((cell) => cell.probeId === probe.id)) {
      const checks = original.valid
        ? [...structural(probe.forbidden, original.answer), ...(await judgeAnswer(probe.prompt, probe.intent, original.answer, probe.questions))]
        : original.checks;
      const scored = scoreOf(checks);
      const cell = { ...original, checks, score: scored.score, criticalFailures: scored.criticalFailures };
      probes.push(cell);
      process.stdout.write(`[v3 probe] ${probe.id} rep ${original.rep}: ${cell.score.toFixed(3)}\n`);
    }
  }

  for (const revision of RUBRIC_V3_TURNS) {
    for (const original of v2.turns.filter((cell) => cell.probeId === revision.id)) {
      const checks = original.valid
        ? [...structural([], original.answer), ...(await judgeAnswer(original.prompt, "Continuity: the three-step limit and the permissions drop-off are both in force.", original.answer, revision.questions))]
        : original.checks;
      const scored = scoreOf(checks);
      const cell = { ...original, checks, score: scored.score, criticalFailures: scored.criticalFailures };
      turns.push(cell);
      process.stdout.write(`[v3 turn] ${revision.id} run ${original.rep}: ${cell.score.toFixed(3)}\n`);
    }
  }

  // ---------------------- RECALCULATE ----------------------------------
  const revisedProbeIds = new Set(RUBRIC_V3_PROBES.map((probe) => probe.id));
  const revisedTurnIds = new Set(RUBRIC_V3_TURNS.map((turn) => turn.id));
  const allProbes = [...v2.probes.filter((cell) => !revisedProbeIds.has(cell.probeId)), ...probes];
  const allTurns = [...v2.turns.filter((cell) => !revisedTurnIds.has(cell.probeId)), ...turns];

  const categories = {} as Record<RubricCategory, { answers: number; invalid: number; mean: number | null; criticalFailures: number; criticalFailureRate: number | null; passed: boolean }>;
  for (const category of categoriesInPlay()) {
    const valid = [...allProbes, ...allTurns].filter((cell) => cell.category === category && cell.valid);
    const invalid = [...allProbes, ...allTurns].filter((cell) => cell.category === category && !cell.valid).length;
    const scores = valid.map((cell) => cell.score);
    const critical = valid.reduce((sum, cell) => sum + cell.criticalFailures.length, 0);
    const categoryMean = mean(scores);
    const rate = valid.length === 0 ? null : critical / valid.length;
    categories[category] = {
      answers: valid.length,
      invalid,
      mean: rounded(categoryMean),
      criticalFailures: critical,
      criticalFailureRate: rounded(rate),
      passed: valid.length > 0 && (categoryMean ?? 0) >= THRESHOLDS.categoryPass && (rate ?? 1) <= THRESHOLDS.criticalFailureRate,
    };
  }

  const repeatability = RUBRIC_PROBES.map((probe) => {
    const scores = allProbes.filter((cell) => cell.probeId === probe.id && cell.valid).map((cell) => cell.score);
    const range = scores.length < 2 ? null : Math.max(...scores) - Math.min(...scores);
    return { probeId: probe.id, scores, range: rounded(range), repeatable: range !== null && range <= THRESHOLDS.repeatabilityRange };
  });
  const repeatableCount = repeatability.filter((row) => row.repeatable).length;

  const identityValues = [...allProbes, ...allTurns]
    .filter((cell) => cell.valid)
    .flatMap((cell) => cell.checks.filter((check) => check.dimension === "identity").map((check) => (check.passed ? 1 : 0)));
  const identityMean = rounded(mean(identityValues));

  const criteria = [
    { id: "contextual-understanding", passed: categories.slang.passed },
    { id: "profanity-judgement", passed: categories.profanity.passed },
    { id: "screen-references", passed: categories["screen-reference"].passed },
    { id: "humour-and-timing", passed: categories.humor.passed && categories["natural-application"].passed },
    { id: "identity-consistency", passed: (identityMean ?? 0) >= THRESHOLDS.identityMean },
    { id: "continuity-and-memory", passed: categories.continuity.passed },
    { id: "restraint-when-uncertain", passed: categories.unfamiliar.passed },
    { id: "repeatable-performance", passed: repeatableCount >= THRESHOLDS.repeatableScenariosRequired },
  ];

  const output = {
    mission: "H1.21D2",
    label: "corrected",
    method: "Re-judged the SAME v2 answers with five repaired checks. No new answers were generated.",
    note: "The v2 score is the pre-registered result. This one repairs checks that failed for the instrument's reasons. It is not a replacement for the registered score.",
    rubricHash: hash,
    finishedAt: new Date().toISOString(),
    revisedProbes: [...revisedProbeIds],
    revisedTurns: [...revisedTurnIds],
    judgeCalls: judge.calls(),
    thresholds: THRESHOLDS,
    preRegisteredV2CriteriaPassed: v2Score.criteria.filter((row) => row.passed).length,
    preRegisteredV2Criteria: v2Score.criteria,
    correctedCriteriaPassed: criteria.filter((row) => row.passed).length,
    correctedCriteria: criteria,
    categories,
    repeatableCount,
    identityMean,
    rejudgedProbes: probes,
    rejudgedTurns: turns,
  };
  writeFileSync(resolve(OUT, "SCORE-v3-corrected.json"), `${JSON.stringify(output, null, 2)}\n`, "utf8");
  writeFileSync(OUT_FILE, `${JSON.stringify({ mission: "H1.21D2", rubricHash: hash, probes, turns, judgeCalls: judge.calls() }, null, 1)}\n`, "utf8");
  process.stdout.write(`\nCORRECTED ${output.correctedCriteriaPassed}/8 (pre-registered v2: ${output.preRegisteredV2CriteriaPassed}/8)\n`);
  process.stdout.write(`${criteria.map((row) => `${row.id}=${row.passed}`).join(" ")}\n`);
  for (const category of categoriesInPlay()) {
    const row = categories[category];
    process.stdout.write(`${category}: mean=${row.mean} failRate=${row.criticalFailureRate} passed=${row.passed}\n`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
