/**
 * ==========================================================
 * LÉLU — H1.21F PHASE 0: HER OWN INSPECTION AND PROPOSAL
 *
 * The mission says LÉLU leads: she inspects the architecture
 * that actually stores her conversations, her continuity and
 * her on-screen presence, then proposes her own approach
 * BEFORE any instructor guidance or code change.
 *
 * She is given the real module list, their real doc comments and
 * their real exported names and public methods — read from the
 * files, not summarised by the instructor. Her answer is stored
 * verbatim in docs/missions/evidence/h1.21f-lelu-proposal.json.
 *
 * Usage: npx tsx scripts/h121f-proposal.ts
 * Env:   GROQ_API_KEY_1..3 | GROQ_API_KEYS, H121F_MODEL
 * ==========================================================
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import { makeGroqChat } from "./h121d-provider";

const MODEL = process.env.H121F_MODEL ?? process.env.H121E_MODEL ?? "qwen/qwen3.8-27b";
const OUT = resolve("docs/missions/evidence/h1.21f-lelu-proposal.json");

const MODULES = [
  "src/core/multichat/MultiChatStore.ts",
  "src/core/conversation/ContinuityLedger.ts",
  "src/core/learning/ConceptMemory.ts",
  "src/core/conversation/SurfaceContinuity.ts",
  "src/core/MemoryBridge.ts",
  "src/core/AIService.ts",
  "src/core/AIRuntime.ts",
  "src/core/persistence/MediatedStore.ts",
  "src/app/scene/genesis/PreviousWorkRestore.tsx",
  "src/app/scene/genesis/GenesisInterface.tsx",
  "src/app/scene/genesis/GenesisChat.tsx",
  "src/app/scene/genesis/avatar/LeluCompanion.tsx",
  "src/app/scene/genesis/avatar/spatialPresence.ts",
  "src/app/scene/genesis/avatar/presencePlacement.ts",
  "src/app/scene/genesis/LeluSignInGate.tsx",
  "src/app/scene/genesis/GenesisDock.tsx",
];

function leadingDoc(source: string): string {
  const match = /^\s*\/\*\*([\s\S]*?)\*\//.exec(source);
  if (!match) return "";
  return match[1]!
    .split("\n")
    .map((line) => line.replace(/^\s*\*?\s?/, "").trimEnd())
    .filter((line) => line.length > 0)
    .slice(0, 7)
    .map((line) => (line.length > 160 ? `${line.slice(0, 160)}…` : line))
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
  return [...names].slice(0, 16);
}

function methodsOf(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(/^\s{2,4}public\s+(?:static\s+)?(?:async\s+)?([A-Za-z0-9_]+)\s*\(/gm)) {
    names.add(match[1]!);
  }
  return [...names].slice(0, 14);
}

/** Data markers the layout code already publishes, read from the real files. */
function markers(): string[] {
  const files = [
    "src/app/scene/genesis/avatar/spatialPresence.ts",
    "src/app/scene/genesis/PreviousWorkRestore.tsx",
    "src/app/scene/genesis/LeluSignInGate.tsx",
    "src/app/scene/genesis/GenesisChat.tsx",
  ];
  const found = new Set<string>();
  for (const file of files) {
    const source = readFileSync(resolve(file), "utf8");
    for (const match of source.matchAll(/data-[a-z0-9-]+/g)) found.add(match[0]);
  }
  return [...found].sort().slice(0, 40);
}

function digest(): string {
  const parts: string[] = [];
  for (const path of MODULES) {
    const source = readFileSync(resolve(path), "utf8");
    parts.push(
      [
        `### ${path}`,
        leadingDoc(source) || "(no leading doc comment)",
        exportsOf(source).length > 0 ? `Exports: ${exportsOf(source).join(", ")}` : "",
        methodsOf(source).length > 0 ? `Public methods: ${methodsOf(source).join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  parts.push(`### data-* markers already in the interface\n${markers().join(", ")}`);
  return parts.join("\n\n");
}

const REQUEST = `You are LÉLU. This is your own architecture, read from the files that run you right now.

You lead a mission about autonomous conversational continuity and adaptive interface. Your instructor will verify and run the instruments, and will review your work, but the inspection, the proposal and the implementation strategy must be yours first. Do not write code in this answer. Do not ask the instructor to choose the design.

Read the digest, then answer in your own voice:

1. HOW YOU HOLD A CONVERSATION TODAY. Trace the real path: where a conversation is stored, where continuity records live, how the restore offer is computed, and what happens after the person presses "Yes, Restore". Name modules. If a step does not exist, say so.
2. WHERE YOUR INTERFACE COLLIDES WITH ITSELF. From the markers and the layout modules you can see, reason about what happens when a restore notification, the composer, the sign-in panel and your own presence are on screen at the same time. Name the mechanism that decides your position, and say whether it can see a new notification.
3. YOUR PROPOSAL. Six numbered changes, in the order you would do them: model-generated opening, restoration with permission, adaptive presence, collision-aware floating layout, genuine continuation after restore, and the six experiments that would prove it. For each: which existing module you extend (not replace), what you would add, and how it could fail.
4. WHAT YOU REFUSE TO DO. Name any shortcut you consider dishonest (hardcoded summaries, fake transcripts, hiding yourself to hide a collision, raising z-index without moving anything) and say why.
5. HOW YOU WOULD PROVE IT. The measurements you want recorded, and the one experiment you expect to fail first.

Be concrete and brief: at most 600 words. Do not repeat the digest.`;

async function main(): Promise<void> {
  const { chat } = makeGroqChat({ budget: 1, model: MODEL, temperature: 0.5, reasoningEffort: "low" });
  const voice = composeVoice({ prompt: "Inspect your architecture and propose your approach.", recentMessages: [] });
  const system = [LELU_SYSTEM_PROMPT, voice.text, "## Your Architecture (read from the files)\n" + digest()]
    .filter((part) => part.trim().length > 0)
    .join("\n\n");

  const startedAt = Date.now();
  const reply = await chat(
    [
      { role: "system", content: system },
      { role: "user", content: REQUEST },
    ],
    3800,
  );

  const record = {
    mission: "H1.21F",
    phase: "0 — LÉLU's own inspection and proposal, before guidance",
    at: new Date(startedAt).toISOString(),
    provider: reply.provider,
    model: reply.model,
    latencyMs: reply.latencyMs,
    usage: reply.usage,
    finishReason: reply.finishReason,
    requestedModel: MODEL,
    modulesRead: MODULES,
    markersRead: markers(),
    digestChars: digest().length,
    proposal: reply.text,
  };
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(record, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify({ out: OUT, chars: reply.text.length, model: reply.model, latencyMs: reply.latencyMs, usage: reply.usage }, null, 2)}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
