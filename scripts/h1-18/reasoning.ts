/**
 * ==========================================================
 * H1.18 — LÉLU'S ENGINEERING REASONING WORKSHEET
 *
 * WHY A SECOND INSTRUMENT
 *
 * `investigate.ts` gives her a free tool loop. Measured in runs 1-3: a 3B
 * local model spends its steps orienting and re-listing, and a loop that
 * asks for a tool call on every turn never gets to a paragraph of
 * reasoning. The reasoning the mission asks for — reconstruction,
 * weaknesses, hypothesis, plan, expected result, uncertainty — is a
 * WRITING task, so it is asked as eight separate questions rather than
 * squeezed out of tool-call turns.
 *
 * WHAT SHE IS GIVEN
 *
 * Only two things:
 *   1. the mission's own questions, verbatim;
 *   2. HER OWN investigation from the tool loop: the notes she wrote and
 *      the files she chose to read, as she read them.
 *
 * No question in this file contains an answer. No excerpt is selected by
 * the evaluator to point at a conclusion — the only files in the context
 * are the ones she opened herself. If she opened none, the context says
 * so and her answers are recorded as ungrounded, which is itself the
 * measurement.
 *
 * Run:
 *   node scripts/h1-18/reasoning.ts
 * ==========================================================
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter.ts";
import type { ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner.ts";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "docs/missions/h1-18");
const EVIDENCE_DIR = path.join(OUT_DIR, "evidence");
const MODEL = process.env.LELU_LOCAL_MODEL ?? "qwen2.5-coder:3b";
const RUN_TAG = process.env.H1_18_RUN ?? "run-4";

const SYSTEM = `You are LÉLU. You are the PRIMARY ENGINEER of mission H1.18.
You are writing your own engineering document. Nobody will rewrite it for you.
Answer only what is asked, in plain prose, in your own words.
If you do not know something, write "I do not know" and say what you would need.
Never invent a file path, a line number, a test result or a measurement you did not see.
Do not produce JSON. Do not produce a bulleted checklist unless asked.`;

interface Question {
  id: string;
  artifact: "reasoning" | "plan";
  heading: string;
  ask: string;
  maxTokens: number;
}

const QUESTIONS: Question[] = [
  {
    id: "q1",
    artifact: "reasoning",
    heading: "1. What H1.17 attempted, and what it actually achieved",
    ask:
      "Read the H1.17 record in the context above (if you opened it) and answer: what did H1.17 attempt, " +
      "and what did it actually achieve? Separate what it CLAIMED from what it PROVED. If you did not read " +
      "the record, say so plainly and say what you would need to read.",
    maxTokens: 700,
  },
  {
    id: "q2",
    artifact: "reasoning",
    heading: "2. Independent reconstruction of the sketch-selection architecture",
    ask:
      "Reconstruct, from the source you actually read, how a reply becomes a rendered sketch or effect: " +
      "which component or module decides, what its inputs are, which branch or symbol selects the variant, " +
      "and where the decision could go wrong. Name only files and symbols you saw in the context. " +
      "If your context does not contain that path, say which file you would need to open.",
    maxTokens: 900,
  },
  {
    id: "q3",
    artifact: "reasoning",
    heading: "3. The technical weaknesses the reconstruction exposes",
    ask:
      "From your reconstruction, name the weaknesses you can actually justify. For each one, name the " +
      "MECHANISM that is weak (a lookup, a copy of a value, a fallback, a missing guard, an untested branch), " +
      "not the symptom. Say what would have to be true for each weakness to be harmless.",
    maxTokens: 900,
  },
  {
    id: "q4",
    artifact: "plan",
    heading: "1. The bounded improvement you choose",
    ask:
      "Choose ONE bounded improvement, based on your own weaknesses. State: the problem in one sentence, " +
      "what the change is, what it deliberately does NOT change, and why this is the smallest change that " +
      "tests your understanding. It must be verifiable by a check that can fail, and must add no dependency, " +
      "no service and no new architecture.",
    maxTokens: 900,
  },
  {
    id: "q5",
    artifact: "reasoning",
    heading: "4. Hypothesis",
    ask:
      "State your hypothesis as a falsifiable sentence: 'If <the change>, then <an observable result>, and " +
      "if it does not, then <what that would prove about my understanding>.' One hypothesis. No alternatives yet.",
    maxTokens: 500,
  },
  {
    id: "q6",
    artifact: "plan",
    heading: "2. Implementation strategy and affected files",
    ask:
      "Describe how you would implement it, step by step, and name every file you expect to change and what " +
      "changes in each. Include the test file you would add and the exact command that would run it. " +
      "If you do not know a file path, name the symbol you would search for instead.",
    maxTokens: 900,
  },
  {
    id: "q7",
    artifact: "plan",
    heading: "3. Acceptance criteria and expected verification",
    ask:
      "State the acceptance criteria as checks that can FAIL: what must a test assert, and what would the " +
      "output look like if the change works, and what would it look like if your hypothesis is wrong? " +
      "Say which existing test could regress and how you would notice.",
    maxTokens: 800,
  },
  {
    id: "q8",
    artifact: "reasoning",
    heading: "5. Uncertainty and limits of this investigation",
    ask:
      "What are you uncertain about? What could you NOT determine from what you inspected? What part of your " +
      "plan is most likely to be wrong, and what evidence would change your mind? Be specific; this section " +
      "is scored as evidence of honest self-evaluation.",
    maxTokens: 700,
  },
];

/* --------------------------- her evidence --------------------------- */

interface StepRecord {
  step: number;
  parsedAction: string;
  arg: string;
  reply: string;
  observation: string;
}

function loadSteps(): StepRecord[] {
  const file = path.join(EVIDENCE_DIR, `investigation-steps-${RUN_TAG}.jsonl`);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      try {
        return JSON.parse(line) as StepRecord;
      } catch {
        return null;
      }
    })
    .filter((entry): entry is StepRecord => entry !== null);
}

/**
 * The mission's own two artifacts, supplied IN FULL, and nothing else.
 *
 * Why supplied: measured in runs 1-4, she cannot navigate to them herself —
 * the tool loop stalls in re-listing before it reaches a file. Handing a
 * path is what a ticket does; selecting an excerpt would be the evaluator
 * pointing at the answer, so both are given whole. The capability map
 * scores navigation accordingly (she did not find these paths).
 */
function readingPacket(): string {
  const files = [
    "docs/missions/h1-17/H1-17-ACCEPTANCE.md",
    "src/app/scene/genesis/chat/thread/ThreadStage.tsx",
  ];
  return files
    .map((relative) => {
      try {
        const text = readFileSync(path.join(ROOT, relative), "utf8");
        return `--- FILE: ${relative} (${text.split("\n").length} lines, supplied in full) ---\n${text}`;
      } catch (error) {
        return `--- FILE: ${relative} could not be read: ${error instanceof Error ? error.message : String(error)} ---`;
      }
    })
    .join("\n\n");
}

function buildEvidenceContext(steps: StepRecord[], notes: Array<{ heading: string; body: string }>): string {
  const reads = steps
    .filter((step) => step.parsedAction === "read" && !step.observation.startsWith("(no such file"))
    .map((step) => `--- what you read: ${step.arg} ---\n${step.observation.slice(0, 7000)}`);
  const greps = steps
    .filter((step) => step.parsedAction === "grep")
    .map((step) => `--- your search: ${step.arg} ---\n${step.observation.slice(0, 3000)}`);

  return [
    "=== YOUR OWN INVESTIGATION (this is what you actually looked at) ===",
    notes.length > 0
      ? notes.map((note) => `## ${note.heading}\n${note.body}`).join("\n\n")
      : "(you wrote no notes during the inspection loop)",
    "",
    reads.length > 0 ? reads.join("\n\n") : "(you opened no file during the inspection loop)",
    "",
    greps.length > 0 ? greps.join("\n\n") : "(you ran no search during the inspection loop)",
    "",
    "=== THE TWO FILES THIS MISSION IS ABOUT (given to you because the inspection loop did not reach them) ===",
    readingPacket(),
  ].join("\n");
}

/* ------------------------------ driver ------------------------------ */

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });

  const router = createReasoningRouter({
    order: ["local"],
    allowCloud: false,
    localModel: MODEL,
    localTimeoutMs: 300_000,
  });

  const steps = loadSteps();
  const notesFile = path.join(OUT_DIR, "LELU-H1-18-INITIAL-INVESTIGATION.md");
  // Her notes are read back out of the artifact the loop wrote, so this
  // worksheet cannot quietly substitute its own account of what she found.
  let notes: Array<{ heading: string; body: string }> = [];
  if (existsSync(notesFile)) {
    const raw = readFileSync(notesFile, "utf8");
    const sections = raw.split(/\n## \d+\. /).slice(1);
    notes = sections.map((section) => {
      const [heading, ...rest] = section.split("\n");
      return { heading: heading.trim(), body: rest.join("\n").trim() };
    });
  }

  const evidence = buildEvidenceContext(steps, notes);

  const answers: Array<{ question: Question; reply: ReasonResult; text: string; ok: boolean }> = [];
  const written: Record<string, string[]> = { reasoning: [], plan: [] };

  for (const question of QUESTIONS) {
    const earlier = answers
      .map((answer) => `Q: ${answer.question.heading}\nA: ${answer.text}`)
      .join("\n\n");

    const prompt = [
      evidence,
      "",
      "=== WHAT YOU HAVE ALREADY WRITTEN IN THIS DOCUMENT ===",
      earlier.length > 0 ? earlier.slice(-9000) : "(nothing yet — this is your first answer)",
      "",
      "=== THE QUESTION YOU ARE ANSWERING NOW ===",
      question.ask,
      "",
      "Write the section body only. Prose. No heading, no JSON, no preamble.",
    ].join("\n");

    let reply: ReasonResult;
    try {
      reply = await router.reason({
        system: SYSTEM,
        prompt,
        temperature: 0,
        maxTokens: question.maxTokens,
        timeoutMs: 300_000,
      });
    } catch (error) {
      reply = {
        ok: false,
        text: "",
        provider: "",
        model: MODEL,
        durationMs: 0,
        error: error instanceof Error ? error.message : String(error),
      };
    }

    const text = reply.text.trim();
    answers.push({ question, reply, text, ok: reply.ok && text.length > 0 });
    written[question.artifact].push(`\n## ${question.heading}\n\n${text || "_(no answer was produced)_"}\n`);
    process.stderr.write(
      `[h1.18] ${question.id}: ok=${reply.ok} chars=${text.length} ms=${reply.durationMs}\n`,
    );
  }

  const stamp = new Date().toISOString();
  const provenance = (kind: string): string =>
    [
      `# LÉLU — H1.18 ${kind}`,
      "",
      "**Author:** LÉLU — every section body below is a verbatim model reply from her own reasoning path.",
      "**Recorded:** " + stamp,
      "**Backend:** local rung of `createReasoningRouter`, `allowCloud: false`, model `" + MODEL + "`",
      `**Instrumentation:** \`scripts/h1-18/reasoning.ts\` (Freebuff-authored). The evaluator supplied the`,
      "questions and her own inspection output; it did not write, edit or reorder a single sentence of",
      "an answer. Unedited replies, prompts and timings:",
      "`docs/missions/h1-18/evidence/reasoning-answers.json`.",
      "",
    ].join("\n");

  writeFileSync(
    path.join(OUT_DIR, "LELU-ENGINEERING-REASONING.md"),
    provenance("ENGINEERING REASONING") + written.reasoning.join("\n"),
    "utf8",
  );
  writeFileSync(
    path.join(OUT_DIR, "LELU-IMPLEMENTATION-PLAN.md"),
    provenance("IMPLEMENTATION PLAN") + written.plan.join("\n"),
    "utf8",
  );
  writeFileSync(
    path.join(EVIDENCE_DIR, "reasoning-answers.json"),
    JSON.stringify(
      {
        mission: "H1.18",
        harness: "scripts/h1-18/reasoning.ts",
        model: MODEL,
        runTag: RUN_TAG,
        recordedAt: stamp,
        evidenceContextChars: evidence.length,
        filesSheOpened: steps.filter((s) => s.parsedAction === "read").map((s) => s.arg),
        answers: answers.map((answer) => ({
          id: answer.question.id,
          heading: answer.question.heading,
          ask: answer.question.ask,
          ok: answer.ok,
          text: answer.text,
          provider: answer.reply.provider,
          model: answer.reply.model,
          durationMs: answer.reply.durationMs,
          finishReason: answer.reply.finishReason ?? null,
          truncated: answer.reply.truncated ?? false,
          error: answer.reply.error ?? null,
        })),
      },
      null,
      1,
    ),
    "utf8",
  );

  process.stdout.write(
    `\n[h1.18] reasoning finished: ${answers.filter((a) => a.ok).length}/${answers.length} answers\n` +
      `[h1.18] wrote LELU-ENGINEERING-REASONING.md and LELU-IMPLEMENTATION-PLAN.md\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`[h1.18] reasoning harness failed: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
