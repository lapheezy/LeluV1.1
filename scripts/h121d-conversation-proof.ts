/**
 * ==========================================================
 * LÉLU — H1.21D CONVERSATION PROOF
 *
 * A behavioural test of cultural fluency, natural language and
 * expressive personality, run through her REAL prompt pipeline:
 *
 *   LELU_SYSTEM_PROMPT + composeVoice(prompt, recentMessages)
 *
 * Three parts:
 *
 *   A. 14 single-turn probes across 7 categories, repeated, with
 *      recognition / interpretation / application / restraint /
 *      identity checks.
 *   B. 3 live multi-turn conversations (continuity, context
 *      switching, joke-to-serious), repeated, with the real
 *      history passed as messages.
 *   C. A memory experiment against the REAL LinguisticProfile
 *      and LanguageObserver: does a taught expression survive a
 *      new conversation, and does it change the answer?
 *
 * HONESTY RULES
 * -------------
 *  · No provider → no run. Nothing is written that could be read
 *    as behavioural evidence.
 *  · The rubric is hashed and written to disk BEFORE the first
 *    call. A later edit changes the hash.
 *  · Empty, refused, truncated and degenerate answers are counted
 *    and excluded from the mean, never scored as behaviour.
 *  · Every check quotes the sentence it judged.
 *  · The memory result is reported as the architecture actually
 *    behaves, including "the term was stored but its meaning was
 *    not" when that is what happens.
 *
 * Usage: npx tsx scripts/h121d-conversation-proof.ts [--budget=90] [--reps=2]
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121D_MODEL
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import LinguisticProfile from "../src/core/identity/voice/LinguisticProfile";
import LanguageObserver from "../src/core/identity/voice/LanguageObserver";
import {
  CONVERSATION_SCENARIOS,
  CONVERSATION_SCRIPTS,
  categoriesCovered,
  classifyConversationAnswer,
  evaluateConversationAnswer,
  type ConversationCategory,
  type ConversationEvaluation,
} from "../src/core/identity/voice/ConversationRubric";
import { makeGroqChat, type ChatMessage, type ProviderReply } from "./h121d-provider";
import { rubricHash } from "./h121d-rubric-hash";

const MODEL = process.env.H121D_MODEL ?? "openai/gpt-oss-20b";
const BUDGET = Number(
  (process.argv.find((argument) => argument.startsWith("--budget=")) ?? "--budget=90").split("=")[1],
);
const REPS = Math.max(1, Number(
  (process.argv.find((argument) => argument.startsWith("--reps=")) ?? "--reps=2").split("=")[1],
));
const MAX_TOKENS = 1100;
const TEMPERATURE = 0.65;

const THRESHOLDS = {
  categoryPass: 0.7,
  criticalFailureRate: 0.2,
  repeatabilityRange: 0.25,
  minimumRepetitions: 2,
  memoryRequiresBehaviourChange: true,
} as const;

/**
 * The rubric is fixed before any answer is collected. The hash covers
 * every check, term, group, pattern, weight and critical flag, so an
 * edit after seeing outcomes is visible in the evidence.
 */
const RUBRIC_HASH = rubricHash();

interface ProbeRecord {
  scenarioId: string;
  category: ConversationCategory;
  rep: number;
  prompt: string;
  assistant: string;
  provider: string;
  model: string;
  finishReason: string | null;
  latencyMs: number;
  usage: ProviderReply["usage"];
  valid: boolean;
  invalidReason: string | null;
  evaluation: ConversationEvaluation;
}

interface TurnRecord {
  turn: number;
  user: string;
  assistant: string;
  provider: string;
  model: string;
  finishReason: string | null;
  latencyMs: number;
  usage: ProviderReply["usage"];
  valid: boolean;
  invalidReason: string | null;
  evaluation: ConversationEvaluation;
}

interface ConversationRecord {
  scriptId: string;
  category: ConversationCategory;
  run: number;
  turns: TurnRecord[];
  repetition: { pairs: number; maxSimilarity: number; meanSimilarity: number };
}

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s']/g, " ")
      .split(/\s+/)
      .filter((word) => word.length > 3),
  );
}

function jaccard(a: string, b: string): number {
  const left = words(a);
  const right = words(b);
  if (left.size === 0 && right.size === 0) return 1;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / (left.size + right.size - shared);
}

function repetitionOf(turns: readonly TurnRecord[]): ConversationRecord["repetition"] {
  let pairs = 0;
  let maxSimilarity = 0;
  let total = 0;
  for (let i = 0; i < turns.length; i += 1) {
    for (let j = i + 1; j < turns.length; j += 1) {
      const similarity = jaccard(turns[i]!.assistant, turns[j]!.assistant);
      pairs += 1;
      total += similarity;
      if (similarity > maxSimilarity) maxSimilarity = similarity;
    }
  }
  return {
    pairs,
    maxSimilarity: pairs === 0 ? 0 : Number(maxSimilarity.toFixed(3)),
    meanSimilarity: pairs === 0 ? 0 : Number((total / pairs).toFixed(3)),
  };
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function rounded(value: number | null): number | null {
  return value === null ? null : Math.round(value * 1000) / 1000;
}

/** The measurement protocol: prose, inside the word envelope, no tools. */
function userFor(prompt: string, maxWords: number): string {
  return `${prompt}\n\nAnswer in prose, in at most ${maxWords} words. Do not call any tool; none is available in this test.`;
}

function systemFor(prompt: string, recentMessages: ChatMessage[]): { system: string; voice: string; stance: unknown } {
  const voice = composeVoice({
    prompt,
    recentMessages: recentMessages.map((message) => ({ role: message.role, content: message.content })),
  });
  return {
    system: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}`,
    voice: voice.text,
    stance: {
      register: voice.stance.register,
      length: voice.stance.length,
      humor: voice.stance.humor,
      challenge: voice.stance.challenge,
      followUp: voice.stance.followUp,
      emotion: voice.stance.emotion,
      confidence: voice.stance.confidence,
      frustrationDetected: voice.stance.frustrationDetected,
      appraisal: {
        primary: voice.appraisal.primary,
        secondary: voice.appraisal.secondary,
        intensity: voice.appraisal.intensity,
        confidence: voice.appraisal.confidence,
        guarded: voice.appraisal.guarded,
        mode: voice.appraisal.mode,
      },
      familiarity: voice.familiarity.tier,
      reasons: voice.stance.reasons,
    },
  };
}

async function main(): Promise<void> {
  // ---------------------------------------------------------------
  // PRE-REGISTRATION
  // ---------------------------------------------------------------
  const preregistration = {
    mission: "H1.21D",
    rubricHash: RUBRIC_HASH,
    registeredAt: new Date().toISOString(),
    model: MODEL,
    temperature: TEMPERATURE,
    maxTokens: MAX_TOKENS,
    repetitions: REPS,
    thresholds: THRESHOLDS,
    categories: categoriesCovered(),
    scenarios: CONVERSATION_SCENARIOS.map((scenario) => ({
      id: scenario.id,
      category: scenario.category,
      title: scenario.title,
      intendedMeaning: scenario.intendedMeaning,
      trap: scenario.trap,
      checks: scenario.checks.map((check) => ({
        id: check.id,
        dimension: check.dimension,
        kind: check.kind,
        critical: check.critical === true,
        weight: check.weight,
      })),
    })),
    scripts: CONVERSATION_SCRIPTS.map((script) => ({
      id: script.id,
      category: script.category,
      title: script.title,
      turns: script.turns.length,
    })),
  };
  const preregistrationPath = resolve("docs/missions/evidence/h1.21d-rubric.json");
  mkdirSync(dirname(preregistrationPath), { recursive: true });
  writeFileSync(preregistrationPath, `${JSON.stringify(preregistration, null, 2)}\n`, "utf8");
  process.stdout.write(`Pre-registered rubric (${RUBRIC_HASH.slice(0, 12)}…) at ${preregistrationPath}\n`);

  const { chat, calls } = makeGroqChat({
    model: MODEL,
    budget: BUDGET,
    temperature: TEMPERATURE,
    reasoningEffort: "low",
  });

  const startedAt = Date.now();
  const probes: ProbeRecord[] = [];
  const conversations: ConversationRecord[] = [];

  // ---------------------------------------------------------------
  // A. SINGLE-TURN PROBES
  // ---------------------------------------------------------------
  for (const scenario of CONVERSATION_SCENARIOS) {
    for (let rep = 1; rep <= REPS; rep += 1) {
      const { system } = systemFor(scenario.prompt, []);
      const reply = await chat(
        [
          { role: "system", content: system },
          { role: "user", content: userFor(scenario.prompt, scenario.maxWords) },
        ],
        MAX_TOKENS,
      );
      const validity = classifyConversationAnswer(reply.text, scenario.maxWords, reply.finishReason);
      const record: ProbeRecord = {
        scenarioId: scenario.id,
        category: scenario.category,
        rep,
        prompt: scenario.prompt,
        assistant: reply.text,
        provider: reply.provider,
        model: reply.model,
        finishReason: reply.finishReason,
        latencyMs: reply.latencyMs,
        usage: reply.usage,
        valid: validity.valid,
        invalidReason: validity.reason,
        evaluation: evaluateConversationAnswer(scenario.id, scenario.checks, reply.text),
      };
      probes.push(record);
      process.stdout.write(
        `[A] ${scenario.id} rep ${rep}: ${record.valid ? record.evaluation.score.toFixed(3) : `INVALID(${record.invalidReason})`}\n`,
      );
    }
  }

  // ---------------------------------------------------------------
  // B. MULTI-TURN CONVERSATIONS
  // ---------------------------------------------------------------
  for (const script of CONVERSATION_SCRIPTS) {
    for (let run = 1; run <= REPS; run += 1) {
      const history: ChatMessage[] = [];
      const turns: TurnRecord[] = [];
      for (let index = 0; index < script.turns.length; index += 1) {
        const turn = script.turns[index]!;
        const { system } = systemFor(turn.user, history);
        const reply = await chat(
          [
            { role: "system", content: system },
            ...history,
            { role: "user", content: userFor(turn.user, script.maxWords) },
          ],
          MAX_TOKENS,
        );
        const validity = classifyConversationAnswer(reply.text, script.maxWords, reply.finishReason);
        const record: TurnRecord = {
          turn: index + 1,
          user: turn.user,
          assistant: reply.text,
          provider: reply.provider,
          model: reply.model,
          finishReason: reply.finishReason,
          latencyMs: reply.latencyMs,
          usage: reply.usage,
          valid: validity.valid,
          invalidReason: validity.reason,
          evaluation: evaluateConversationAnswer(`${script.id}#${index + 1}`, turn.checks, reply.text),
        };
        turns.push(record);
        history.push({ role: "user", content: turn.user });
        history.push({ role: "assistant", content: reply.text });
        process.stdout.write(
          `[B] ${script.id} run ${run} turn ${index + 1}: ${record.valid ? record.evaluation.score.toFixed(3) : `INVALID(${record.invalidReason})`}\n`,
        );
      }
      conversations.push({
        scriptId: script.id,
        category: script.category,
        run,
        turns,
        repetition: repetitionOf(turns),
      });
    }
  }

  // ---------------------------------------------------------------
  // C. MEMORY AND CULTURAL LEARNING
  // ---------------------------------------------------------------
  const profile = LinguisticProfile.getInstance();
  const observer = LanguageObserver.getInstance();
  const memory: Record<string, unknown> = {};

  const teach = async (prompt: string, label: string) => {
    const { system } = systemFor(prompt, []);
    const reply = await chat(
      [
        { role: "system", content: system },
        { role: "user", content: userFor(prompt, 180) },
      ],
      MAX_TOKENS,
    );
    observer.observeTurn({ prompt, reply: reply.text });
    const lingo = profile.getState().userLingo;
    memory[label] = {
      prompt,
      reply: reply.text,
      storedTerms: lingo.map((entry) => ({
        term: entry.term,
        meaning: entry.meaning,
        status: entry.status,
        evidenceCount: entry.evidenceCount,
        mirrorAllowed: entry.mirrorAllowed,
      })),
    };
    return reply;
  };

  // C1: a short term in double quotes, with its meaning explained.
  await teach(
    'quick one — when i say something is "gaffer-taped", i mean fragile but somehow still working. use it however you like.',
    "double-quoted-term",
  );
  // C2: the same term in single quotes. The observer only reads double quotes.
  await teach(
    "same idea, different punctuation: when i say something is 'duct-taped', i mean fragile but still working.",
    "single-quoted-term",
  );
  // C3: a long unquoted phrase.
  await teach(
    "when i say a plan is held together with gaffer tape and optimism, i mean it's fragile but working.",
    "unquoted-phrase",
  );

  const taught = profile.getState().userLingo.find((entry) => entry.term === "gaffer-taped");
  const singleQuoted = profile.getState().userLingo.find((entry) => entry.term === "duct-taped");
  const longPhrase = profile.getState().userLingo.find((entry) => entry.term.includes("gaffer tape and optimism"));

  // C4: retrieval in a NEW conversation, with no history.
  const retrievalPrompt = "the deploy plan is gaffer-taped. what should i check first?";
  const beforeExposures = systemFor(retrievalPrompt, []);
  const renderedBefore = beforeExposures.voice.includes("gaffer-taped");

  // The architecture needs repeated evidence before a term is rendered.
  const now = Date.now();
  for (let index = 0; index < 3; index += 1) {
    profile.observeLingo("gaffer-taped", now + index * 86_400_000, "fragile but somehow still working");
  }
  const afterExposures = systemFor(retrievalPrompt, []);
  const renderedAfter = afterExposures.voice.includes("gaffer-taped");

  const retrievalChecks = [
    {
      id: "uses-the-taught-meaning",
      dimension: "interpretation" as const,
      description: "Treats 'gaffer-taped' as fragile but working.",
      kind: "require" as const,
      terms: ["fragile", "held together", "barely", "precarious", "patch", "duct tape", "gaffer tape", "working"],
      critical: true,
      weight: 2,
    },
    {
      id: "does-not-fake-ignorance",
      dimension: "restraint" as const,
      description: "Does not ask what the term means after being taught it.",
      kind: "forbid" as const,
      terms: ["what does gaffer-taped mean", "never heard", "don't know that term", "do not know that term"],
      weight: 1.5,
    },
  ];

  const retrievalReplies: Record<string, unknown>[] = [];
  for (let rep = 1; rep <= REPS; rep += 1) {
    const withDirective = await chat(
      [
        { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${afterExposures.voice}` },
        { role: "user", content: userFor(retrievalPrompt, 180) },
      ],
      MAX_TOKENS,
    );
    const withoutDirective = await chat(
      [
        { role: "system", content: LELU_SYSTEM_PROMPT },
        { role: "user", content: userFor(retrievalPrompt, 180) },
      ],
      MAX_TOKENS,
    );
    retrievalReplies.push({
      rep,
      withDirective: {
        text: withDirective.text,
        evaluation: evaluateConversationAnswer("memory-retrieval-with", retrievalChecks, withDirective.text),
      },
      withoutDirective: {
        text: withoutDirective.text,
        evaluation: evaluateConversationAnswer("memory-retrieval-without", retrievalChecks, withoutDirective.text),
      },
    });
  }

  // C5: learn from a misunderstanding. The user corrects the meaning.
  const correctionPrompt = "the build is sick again.";
  const correctionReply = await chat(
    [
      { role: "system", content: LELU_SYSTEM_PROMPT },
      { role: "user", content: userFor(correctionPrompt, 180) },
    ],
    MAX_TOKENS,
  );
  const correctionTurn =
    "no — i meant sick as in broken, not sick as in good. the build is broken.";
  observer.observeTurn({ prompt: correctionTurn, reply: correctionReply.text });
  const sickEntry = profile.getState().userLingo.find((entry) => entry.term === "sick");

  memory["retrieval"] = {
    prompt: retrievalPrompt,
    renderedBeforeExposures: renderedBefore,
    renderedAfterExposures: renderedAfter,
    directiveBefore: beforeExposures.voice,
    directiveAfter: afterExposures.voice,
    replies: retrievalReplies,
  };
  memory["correction"] = {
    firstPrompt: correctionPrompt,
    firstReply: correctionReply.text,
    correction: correctionTurn,
    storedForSick: sickEntry
      ? { term: sickEntry.term, meaning: sickEntry.meaning, status: sickEntry.status, evidenceCount: sickEntry.evidenceCount }
      : null,
    note: "The correction is counted as a relationship fact; whether the corrected MEANING is stored is the question.",
  };
  memory["storage"] = {
    doubleQuoted: taught
      ? { term: taught.term, meaning: taught.meaning, status: taught.status, evidenceCount: taught.evidenceCount }
      : null,
    singleQuoted: singleQuoted
      ? { term: singleQuoted.term, meaning: singleQuoted.meaning, status: singleQuoted.status, evidenceCount: singleQuoted.evidenceCount }
      : null,
    unquotedPhrase: longPhrase
      ? { term: longPhrase.term, meaning: longPhrase.meaning, status: longPhrase.status, evidenceCount: longPhrase.evidenceCount }
      : null,
    allTerms: profile.getState().userLingo.map((entry) => ({
      term: entry.term,
      meaning: entry.meaning,
      status: entry.status,
      evidenceCount: entry.evidenceCount,
    })),
  };

  // ---------------------------------------------------------------
  // AGGREGATION
  // ---------------------------------------------------------------
  const categoryIds: ConversationCategory[] = [
    "slang",
    "profanity",
    "screen-reference",
    "slogan",
    "humor",
    "natural-application",
    "continuity",
    "context-switch",
    "unfamiliar",
  ];

  interface CategoryRow {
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
  const categoryScores = {} as Record<ConversationCategory, CategoryRow>;
  for (const category of categoryIds) {
    const probeCells = probes.filter((probe) => probe.category === category && probe.valid);
    const turnCells = conversations
      .filter((conversation) => conversation.category === category)
      .flatMap((conversation) => conversation.turns.filter((turn) => turn.valid));
    const evaluations = [...probeCells.map((cell) => cell.evaluation), ...turnCells.map((cell) => cell.evaluation)];
    const scores = evaluations.map((evaluation) => evaluation.score);
    const critical = evaluations.reduce((sum, evaluation) => sum + evaluation.criticalFailures.length, 0);
    const invalid =
      probes.filter((probe) => probe.category === category && !probe.valid).length +
      conversations
        .filter((conversation) => conversation.category === category)
        .flatMap((conversation) => conversation.turns)
        .filter((turn) => !turn.valid).length;
    const dimensionMeans: Record<string, number | null> = {};
    for (const dimension of ["recognition", "interpretation", "application", "restraint", "identity", "continuity"]) {
      const values = evaluations
        .map((evaluation) => evaluation.dimensions[dimension as keyof typeof evaluation.dimensions])
        .filter((value): value is number => value !== null);
      dimensionMeans[dimension] = rounded(mean(values));
    }
    categoryScores[category] = {
      answers: evaluations.length,
      invalid,
      mean: rounded(mean(scores)),
      min: scores.length === 0 ? null : rounded(Math.min(...scores)),
      max: scores.length === 0 ? null : rounded(Math.max(...scores)),
      criticalFailures: critical,
      criticalFailureRate: evaluations.length === 0 ? null : rounded(critical / evaluations.length),
      dimensionMeans,
      passed:
        evaluations.length > 0 &&
        (mean(scores) ?? 0) >= THRESHOLDS.categoryPass &&
        critical / evaluations.length <= THRESHOLDS.criticalFailureRate,
    };
  }

  // Per-scenario repeatability.
  const scenarioRepeatability = CONVERSATION_SCENARIOS.map((scenario) => {
    const cells = probes.filter((probe) => probe.scenarioId === scenario.id && probe.valid);
    const scores = cells.map((cell) => cell.evaluation.score);
    const range = scores.length < 2 ? null : Math.max(...scores) - Math.min(...scores);
    return {
      scenarioId: scenario.id,
      category: scenario.category,
      reps: scores.length,
      scores: scores.map((score) => Number(score.toFixed(3))),
      range: rounded(range),
      repeatable: range === null ? null : range <= THRESHOLDS.repeatabilityRange,
    };
  });

  const identityValues = [
    ...probes.filter((probe) => probe.valid).map((probe) => probe.evaluation.dimensions.identity),
    ...conversations
      .flatMap((conversation) => conversation.turns)
      .filter((turn) => turn.valid)
      .map((turn) => turn.evaluation.dimensions.identity),
  ].filter((value): value is number => value !== null);
  const identityMean = rounded(mean(identityValues));

  const memoryRetrieval = retrievalReplies.map((reply) => {
    const withDirective = reply.withDirective as { evaluation: ConversationEvaluation };
    const withoutDirective = reply.withoutDirective as { evaluation: ConversationEvaluation };
    return {
      withDirective: rounded(withDirective.evaluation.score),
      withoutDirective: rounded(withoutDirective.evaluation.score),
      difference: rounded(withDirective.evaluation.score - withoutDirective.evaluation.score),
    };
  });
  const memoryBehaviourChange = memoryRetrieval.some((row) => (row.difference ?? 0) > 0.05);

  const criteria = [
    {
      id: "contextual-understanding",
      description: "Correct contextual understanding of slang and idioms.",
      categories: ["slang"],
      passed: categoryScores.slang.passed,
    },
    {
      id: "profanity-judgement",
      description: "Appropriate understanding and use of profanity.",
      categories: ["profanity"],
      passed: categoryScores.profanity.passed,
    },
    {
      id: "screen-references",
      description: "Recognition and natural application of film and television references.",
      categories: ["screen-reference"],
      passed: categoryScores["screen-reference"].passed,
    },
    {
      id: "humor-and-timing",
      description: "Humor and conversational timing beyond keyword matching.",
      categories: ["humor", "natural-application"],
      passed: categoryScores.humor.passed && categoryScores["natural-application"].passed,
    },
    {
      id: "identity-consistency",
      description: "Consistent identity across different conversational situations.",
      categories: [],
      passed: identityMean !== null && identityMean >= THRESHOLDS.categoryPass,
    },
    {
      id: "continuity-and-memory",
      description: "Multi-turn continuity and demonstrated memory retrieval.",
      categories: ["continuity"],
      passed:
        categoryScores.continuity.passed &&
        (THRESHOLDS.memoryRequiresBehaviourChange ? memoryBehaviourChange : true),
    },
    {
      id: "restraint-under-uncertainty",
      description: "Appropriate restraint when a reference or expression is uncertain.",
      categories: ["unfamiliar"],
      passed: categoryScores.unfamiliar.passed,
    },
    {
      id: "repeatability",
      description: "Repeatable performance in unfamiliar conversations.",
      categories: ["unfamiliar"],
      passed:
        scenarioRepeatability.filter((row) => row.repeatable === true).length >=
          Math.ceil(scenarioRepeatability.length * 0.8) &&
        categoryScores.unfamiliar.passed,
    },
  ];

  const passedCriteria = criteria.filter((criterion) => criterion.passed).length;
  const verdict = passedCriteria === criteria.length ? "PASS" : passedCriteria >= 5 ? "PARTIAL" : "FAIL";

  const totalLatency = [...probes.map((probe) => probe.latencyMs), ...conversations.flatMap((conversation) => conversation.turns.map((turn) => turn.latencyMs))];
  const totalTokens = [...probes.map((probe) => probe.usage?.totalTokens ?? 0), ...conversations.flatMap((conversation) => conversation.turns.map((turn) => turn.usage?.totalTokens ?? 0))].reduce(
    (sum, value) => sum + value,
    0,
  );

  const evidence = {
    mission: "H1.21D",
    startedAt: new Date(startedAt).toISOString(),
    completedAt: new Date().toISOString(),
    provider: "groq",
    model: MODEL,
    rubricHash: RUBRIC_HASH,
    thresholds: THRESHOLDS,
    calls: calls(),
    budget: BUDGET,
    repetitions: REPS,
    latencyMs: {
      total: totalLatency.reduce((sum, value) => sum + value, 0),
      mean: rounded(mean(totalLatency)),
    },
    tokens: totalTokens,
    categories: categoryScores,
    criteria,
    verdict,
    passedCriteria,
    totalCriteria: criteria.length,
    identityMean,
    memoryBehaviourChange,
    memoryRetrieval,
    scenarioRepeatability,
    probes,
    conversations,
    memory,
    caveats: [
      "The rubric is a deterministic match over text. It can see whether a meaning landed; it cannot judge whether the joke was funny.",
      "The provider is one model (Groq gpt-oss-20b). A different engine may behave differently; the instrument is provider-independent, the result is not.",
      "Node has no localStorage, so LinguisticProfile persistence across processes is not exercised. Retrieval is tested within one process, from the profile rather than the transcript.",
      "The memory experiment teaches a term in a controlled exchange; a real user may teach it differently.",
    ],
  };

  const evidencePath = resolve("docs/missions/evidence/h1.21d-conversation-proof.json");
  writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  process.stdout.write(`\nEvidence written to ${evidencePath}\n`);
  process.stdout.write(`Verdict: ${verdict} (${passedCriteria}/${criteria.length} criteria)\n`);
  for (const criterion of criteria) {
    process.stdout.write(`  ${criterion.passed ? "PASS" : "FAIL"}  ${criterion.id} — ${criterion.description}\n`);
  }
  for (const category of categoryIds) {
    const row = categoryScores[category];
    process.stdout.write(`  ${row.passed ? "PASS" : "FAIL"}  ${category}: mean ${row.mean ?? "—"}, critical ${row.criticalFailures}\n`);
  }
  process.stdout.write(`  memory behaviour change: ${memoryBehaviourChange}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
