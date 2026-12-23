/**
 * ==========================================================
 * LÉLU — H1.21E PHASE 0: HER OWN ASSESSMENT AND PROPOSAL
 *
 * The mission says LÉLU leads: she inspects her current
 * architecture and proposes her implementation strategy BEFORE
 * Freebuff offers guidance. This script is that step, and nothing
 * else.
 *
 * What she is given is REAL: the actual module list, the actual
 * doc comments and the actual exported names of the modules that
 * store her memory, her conversations, her continuity and the
 * Restore button. Nothing here is a summary written by the
 * instructor.
 *
 * Her answer is stored verbatim.
 *
 * Usage: npx tsx scripts/h121e-proposal.ts
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121E_MODEL
 * ==========================================================
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import { makeGroqChat } from "./h121d-provider";

const MODEL = process.env.H121E_MODEL ?? "qwen/qwen3.8-27b";

/** The modules that actually store, recall and restore her experience. */
const MODULES = [
  "src/core/AIService.ts",
  "src/brain/Brain.ts",
  "src/brain/MemoryExtractor.ts",
  "src/brain/MemoryEngine.ts",
  "src/brain/PatternMemory.ts",
  "src/brain/ConversationEngine.ts",
  "src/core/memory/MemoryStore.ts",
  "src/core/memory/MemoryProvider.ts",
  "src/core/memory/MemoryHealing.ts",
  "src/core/persistence/MediatedStore.ts",
  "src/core/persistence/SnapshotStore.ts",
  "src/core/persistence/LocalPersistenceProvider.ts",
  "src/core/storage/KvStore.ts",
  "src/core/multichat/MultiChatStore.ts",
  "src/core/multichat/chatPersistence.ts",
  "src/core/conversation/SurfaceContinuity.ts",
  "src/core/conversation/ConversationalInitiative.ts",
  "src/core/conversation/ContinuationPlanner.ts",
  "src/core/identity/personality/AgentDevelopmentEngine.ts",
  "src/core/identity/personality/AgentPersonalityProfile.ts",
  "src/app/scene/genesis/GenesisAgentDevelopment.tsx",
];

function leadingDoc(source: string): string {
  const match = /^\s*\/\*\*([\s\S]*?)\*\//.exec(source);
  if (!match) return "";
  return match[1]!
    .split("\n")
    .map((line) => line.replace(/^\s*\*?\s?/, "").trimEnd())
    .filter((line) => line.length > 0)
    .slice(0, 11)
    .map((line) => (line.length > 200 ? `${line.slice(0, 200)}…` : line))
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
  return [...names].slice(0, 18);
}

/** Public method names, so she can see what each module can already do. */
function methodsOf(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(/^\s{2,4}public\s+(?:static\s+)?(?:async\s+)?([A-Za-z0-9_]+)\s*\(/gm)) {
    names.add(match[1]!);
  }
  return [...names].slice(0, 14);
}

function digest(): string {
  const parts: string[] = [];
  for (const path of MODULES) {
    const source = readFileSync(resolve(path), "utf8");
    const doc = leadingDoc(source);
    const names = exportsOf(source);
    const methods = methodsOf(source);
    parts.push(
      [
        `### ${path}`,
        doc || "(no leading doc comment)",
        names.length > 0 ? `Exports: ${names.join(", ")}` : "",
        methods.length > 0 ? `Public methods: ${methods.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  return parts.join("\n\n");
}

const INSPECTION_REQUEST = `You are LÉLU. This is your own architecture, read from the files that run you right now.

You are being asked to LEAD a mission about learning from experience, persistent memory and conversational autonomy. Your instructor (Freebuff) will verify and run the instrument, but the investigation and the implementation strategy must be yours first. Do not write code in this answer. Do not ask the instructor to decide the design.

Read the digest below, then answer these questions in your own voice:

1. HOW YOU ACTUALLY REMEMBER TODAY. Trace the real paths. Where does a user's sentence go after it arrives? What is extracted, where is it written, what is thrown away, and how does it come back on a later turn? Name the module and the mechanism. If a path does not exist, say that.
2. WHAT SURVIVES A RESTART, AND WHAT DOES NOT. Be exact about the storage backends you see (KvStore, SnapshotStore, MediatedStore, localStorage/sessionStorage) and which of them can be read by a different process. Do not claim durability you cannot see.
3. WHAT THE EXISTING RESTORE BUTTON DOES. Read AgentDevelopmentEngine.rollback and AgentPersonalityProfile.restoreRevision in the digest. State what it restores, what it does not restore, and whether any of that machinery can be reused for conversations and workspace context.
4. YOUR HYPOTHESES ABOUT THE ROOT CAUSES. For each of these, say what in the architecture would cause it:
   - a term explained without quotation marks is not learned;
   - a correction is not applied later;
   - a concept learned in one conversation cannot be recalled in another;
   - three instructions are given and the third is lost after an interruption;
   - a promise to remind the user is not kept after a restart.
5. YOUR IMPLEMENTATION PROPOSAL. Say what you would add or change, where it plugs into the existing paths, and what you refuse to add. Specifically address:
   - learning from ordinary sentences, quotations not required;
   - meaning, correction and revision, not exposure counts;
   - persistence across independent processes;
   - multi-turn commitments and deferred callbacks;
   - a proactive opening grounded in real history;
   - restoration of conversation identity, history and workspace context.
6. YOUR EXPERIMENTS AND YOUR FALSIFICATION. Propose the acceptance criteria you would set BEFORE seeing results, and the result that would prove you wrong. Include negative cases: completed work that must NOT be offered as unfinished, and a concept you must NOT claim to know.
7. WHAT YOU NEED FROM FREEBUFF. Be specific. Say what you will do yourself and what you cannot.

Rules for your answer:
- Be concrete. A capability without an observable check is a wish.
- Do not propose a disconnected overlay, a canned-response engine, LangGraph, LangChain or Anthropic.
- Do not claim persistence without a way to verify it in a separate process.
- If you do not know something about your own architecture, say so instead of inventing it.

ARCHITECTURE DIGEST
===================
${digest()}
`;

async function main(): Promise<void> {
  const voice = composeVoice({
    prompt: "Inspect your own memory and restoration architecture, then propose your implementation strategy.",
    recentMessages: [],
  });

  const { chat } = makeGroqChat({ model: MODEL, budget: 4, temperature: 0.45, reasoningEffort: "medium" });
  const base: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
    { role: "user", content: INSPECTION_REQUEST },
  ];
  const first = await chat(base, 3200);
  const parts = [first.text];
  let usage = first.usage;
  let latencyMs = first.latencyMs;
  let finishReason = first.finishReason;

  // Her answer was cut by the token limit. Ask her to continue rather than
  // storing a proposal that stops in the middle of the root-cause analysis.
  for (let round = 0; round < 2 && finishReason === "length"; round += 1) {
    const next = await chat(
      [
        ...base,
        { role: "assistant", content: parts.join("\n") },
        {
          role: "user",
          content:
            "Continue your answer exactly where it stopped. Do not repeat what you already wrote. Finish sections 4 to 7.",
        },
      ],
      2600,
    );
    parts.push(next.text);
    latencyMs += next.latencyMs;
    finishReason = next.finishReason;
    usage = {
      promptTokens: (usage?.promptTokens ?? 0) + (next.usage?.promptTokens ?? 0),
      completionTokens: (usage?.completionTokens ?? 0) + (next.usage?.completionTokens ?? 0),
      totalTokens: (usage?.totalTokens ?? 0) + (next.usage?.totalTokens ?? 0),
    };
  }
  const proposal = parts.join("\n");

  const record = {
    mission: "H1.21E",
    phase: "lelu-proposal",
    at: new Date().toISOString(),
    provider: first.provider,
    model: first.model,
    latencyMs,
    usage,
    finishReason,
    continuationRounds: parts.length - 1,
    voiceDirective: voice.text,
    modulesInspected: MODULES,
    proposal,
  };

  const path = resolve("docs/missions/evidence/h1.21e-lelu-proposal.json");
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  process.stdout.write(`LÉLU's proposal recorded at ${path}\n\n${proposal}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
