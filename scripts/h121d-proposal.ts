/**
 * ==========================================================
 * LÉLU — H1.21D PHASE 0: HER OWN EXPERIMENT PROPOSAL
 *
 * The mission says LÉLU leads: she inspects her current
 * architecture and proposes the experiment BEFORE Freebuff
 * offers guidance. This script is that step, and nothing else.
 *
 * What she is given is REAL: the actual module list, the actual
 * doc comments and the actual exported names of the modules that
 * produce her language, voice, memory and personality. Nothing
 * here is a summary written by the instructor.
 *
 * Her answer is stored verbatim. The instructor's review is a
 * separate file, written afterwards, so the proposal cannot be
 * edited to fit the guidance.
 *
 * Usage: npx tsx scripts/h121d-proposal.ts
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121D_MODEL
 * ==========================================================
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import { makeGroqChat } from "./h121d-provider";

const MODEL = process.env.H121D_MODEL ?? "openai/gpt-oss-20b";

/** The modules that actually produce her language and memory. */
const MODULES = [
  "src/providers/LeluSystemPrompt.ts",
  "src/core/identity/voice/VoiceComposer.ts",
  "src/core/identity/voice/LinguisticProfile.ts",
  "src/core/identity/voice/ConversationStance.ts",
  "src/core/identity/voice/EmotionAppraisal.ts",
  "src/core/identity/voice/FamiliarityModel.ts",
  "src/core/MemoryBridge.ts",
  "src/brain/ConversationEngine.ts",
  "src/brain/MemoryEngine.ts",
  "src/core/identity/LeluIdentity.ts",
  "src/core/identity/personality/AgentPersonalityProfile.ts",
  "src/core/identity/personality/BehaviourProcedures.ts",
];

function leadingDoc(source: string): string {
  const match = /^\s*\/\*\*([\s\S]*?)\*\//.exec(source);
  if (!match) return "";
  return match[1]!
    .split("\n")
    .map((line) => line.replace(/^\s*\*?\s?/, "").trimEnd())
    .filter((line) => line.length > 0)
    .slice(0, 18)
    .join("\n");
}

function exportsOf(source: string): string[] {
  const names = new Set<string>();
  const patterns = [
    /export\s+(?:default\s+)?class\s+([A-Za-z0-9_]+)/g,
    /export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/g,
    /export\s+interface\s+([A-Za-z0-9_]+)/g,
    /export\s+type\s+([A-Za-z0-9_]+)/g,
    /export\s+const\s+([A-Za-z0-9_]+)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) names.add(match[1]!);
  }
  return [...names].slice(0, 24);
}

function digest(): string {
  const parts: string[] = [];
  for (const path of MODULES) {
    const source = readFileSync(resolve(path), "utf8");
    const doc = leadingDoc(source);
    const names = exportsOf(source);
    parts.push(
      [
        `### ${path}`,
        doc ? doc : "(no leading doc comment)",
        names.length > 0 ? `Exports: ${names.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  return parts.join("\n\n");
}

const INSPECTION_REQUEST = `You are LÉLU. This is your own architecture, read from the files that run you right now.

You are being asked to LEAD a mission about your conversational ability: cultural fluency, natural language and expressive personality. Your instructor (Freebuff) will build and run the instrument, but the experiment must be yours first. Do not write code. Do not ask the instructor to decide the design.

Read the digest below, then answer these questions in your own voice:

1. WHAT ALREADY EXISTS. Which parts of your current architecture already do this work? Name the module and the mechanism, not a wish.
2. WHAT YOU SUSPECT IS WEAK. Where do you think you will actually fail — slang, sarcasm, profanity judgement, references, callbacks, context switching, uncertainty? Say why, from the mechanism, not from modesty.
3. YOUR EXPERIMENT. Propose the evaluation you would run on yourself:
   - the categories, and what each one is FOR;
   - for each category, one positive case and one negative case (a response must not pass just because it contains slang, a swear word or a quote);
   - what counts as recognition, what counts as interpretation, and what counts as application;
   - how many repetitions and why;
   - how you would separate durable memory from something merely held in the current conversation;
   - the thresholds you would set BEFORE seeing results, and what result would falsify your own claim.
4. WHAT YOU REFUSE TO TEST, and why. (Copyright, real people, anything that would make you perform rather than speak.)
5. WHAT YOU NEED FROM FREEBUFF. Be specific: a harness, a provider, a scoring rule, a transcript format. Say what you will do yourself and what you cannot.

Rules for your answer:
- Be concrete. A category without an observable check is not a category.
- Do not propose a new personality overlay or a canned-response engine. The mission forbids it and your architecture does not need it.
- Do not make profanity mandatory. Say when it fits and when it does not.
- If you do not know something about your own architecture, say so instead of inventing it.

ARCHITECTURE DIGEST
===================
${digest()}
`;

async function main(): Promise<void> {
  const voice = composeVoice({
    prompt: "Propose the experiment you would run on your own conversational ability.",
    recentMessages: [],
  });

  const { chat } = makeGroqChat({ model: MODEL, budget: 4, temperature: 0.5 });
  const reply = await chat(
    [
      { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
      { role: "user", content: INSPECTION_REQUEST },
    ],
    2400,
  );

  const record = {
    mission: "H1.21D",
    phase: "lelu-proposal",
    at: new Date().toISOString(),
    provider: reply.provider,
    model: reply.model,
    latencyMs: reply.latencyMs,
    usage: reply.usage,
    finishReason: reply.finishReason,
    voiceDirective: voice.text,
    stance: {
      register: voice.stance.register,
      length: voice.stance.length,
      humor: voice.stance.humor,
      challenge: voice.stance.challenge,
      emotion: voice.stance.emotion,
      reasons: voice.stance.reasons,
    },
    modulesInspected: MODULES,
    proposal: reply.text,
  };

  const path = resolve("docs/missions/evidence/h1.21d-lelu-proposal.json");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  process.stdout.write(`LÉLU's proposal recorded at ${path}\n\n${reply.text}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
