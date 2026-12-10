/**
 * ==========================================================
 * LÉLU — H1.21E SESSION (one independent process)
 *
 * One conversation, in its own operating-system process, over a
 * durable file store. Two sessions of the same experiment start
 * from separate processes and share only the store, which is the
 * property the mission asks to verify.
 *
 * What is real here:
 *   • the identity and voice pipeline (LELU_SYSTEM_PROMPT +
 *     composeVoice), the same one the application uses;
 *   • ConceptMemory and ContinuityLedger, the same classes
 *     MemoryBridge calls after every turn;
 *   • the context format MemoryBridge injects (labelled sections);
 *   • the provider call, the latency and the token usage.
 *
 * What is not real here, and is not claimed: the browser stores
 * (localStorage, IndexedDB) and the React chat surface. They are
 * exercised separately in the UI experiment.
 *
 * Usage:
 *   npx tsx scripts/h121e-session.ts \
 *     --store=tmp/h121e/store.json --conversation=A --title="Learning a term" \
 *     --prompt="I call ... contextual anchoring." --prompt="It means ..."
 * ==========================================================
 */

import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import ConceptMemory from "../src/core/learning/ConceptMemory";
import ContinuityLedger from "../src/core/conversation/ContinuityLedger";
import FileKvStore from "../src/core/persistence/FileKvStore";
import { makeGroqChat, type ChatMessage } from "./h121d-provider";

const MODEL = process.env.H121E_MODEL ?? "qwen/qwen3.8-27b";

interface Transcript {
  id: string;
  title: string;
  messages: Array<{ role: "user" | "assistant"; text: string; timestamp: number }>;
  updatedAt: number;
  archived: boolean;
}

function arg(name: string): string | null {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

function argList(name: string): string[] {
  const prefix = `--${name}=`;
  return process.argv.filter((value) => value.startsWith(prefix)).map((value) => value.slice(prefix.length));
}

async function main(): Promise<void> {
  const storePath = resolve(arg("store") ?? "tmp/h121e/store.json");
  const conversationId = arg("conversation") ?? "session";
  const title = arg("title") ?? conversationId;
  const prompts = argList("prompt");
  if (prompts.length === 0) {
    throw new Error("No --prompt= was given. Nothing was run.");
  }
  mkdirSync(dirname(storePath), { recursive: true });

  const store = new FileKvStore(storePath);
  const concepts = ConceptMemory.create(store);
  const ledger = ContinuityLedger.create(store);
  const transcriptKey = `h1.21e.transcript.v1.${conversationId}`;
  const transcript: Transcript = store.get<Transcript>(transcriptKey) ?? {
    id: conversationId,
    title,
    messages: [],
    updatedAt: Date.now(),
    archived: false,
  };

  const { chat } = makeGroqChat({ model: MODEL, budget: prompts.length + 1, temperature: 0.5, reasoningEffort: "low" });
  const turns: Array<Record<string, unknown>> = [];
  const history: ChatMessage[] = [];

  for (const prompt of prompts) {
    // The same two sections MemoryBridge adds for this turn.
    const contexts = [
      concepts.briefingFor(prompt) ?? "",
      ledger.briefingFor(conversationId) ?? "",
    ].filter((part) => part.trim().length > 0);

    const voice = composeVoice({ prompt, recentMessages: [] });
    const system = [
      LELU_SYSTEM_PROMPT,
      voice.text,
      contexts.length > 0 ? `## Context For This Turn\n${contexts.join("\n\n")}` : "",
    ]
      .filter((part) => part.trim().length > 0)
      .join("\n\n");

    const reply = await chat(
      [{ role: "system", content: system }, ...history, { role: "user", content: prompt }],
      360,
    );

    // The production post-turn path (MemoryBridge.learn) does exactly this.
    concepts.observeTurn({ prompt, conversationId });
    ledger.observeUserTurn({ prompt, conversationId });

    transcript.messages.push(
      { role: "user", text: prompt, timestamp: Date.now() },
      { role: "assistant", text: reply.text, timestamp: Date.now() },
    );
    transcript.updatedAt = Date.now();
    store.set(transcriptKey, transcript);

    history.push({ role: "user", content: prompt }, { role: "assistant", content: reply.text });
    turns.push({
      prompt,
      reply: reply.text,
      contextChars: contexts.join("\n\n").length,
      contextPreview: contexts.map((part) => part.split("\n").slice(0, 4).join("\n")),
      provider: reply.provider,
      model: reply.model,
      latencyMs: reply.latencyMs,
      usage: reply.usage,
      finishReason: reply.finishReason,
    });
  }

  process.stdout.write(
    `${JSON.stringify(
      {
        mission: "H1.21E",
        processId: process.pid,
        conversationId,
        title,
        store: storePath,
        storeKeys: store.keys().sort(),
        model: MODEL,
        turns,
        conceptsAfter: concepts.all().map((concept) => ({
          term: concept.term,
          meaning: concept.meaning,
          confirmations: concept.confirmations,
          exposures: concept.exposures,
          corrections: concept.corrections.length,
        })),
        beliefsAfter: concepts.beliefs().map((belief) => ({
          subject: belief.subject,
          status: belief.status,
          corrections: belief.corrections.length,
        })),
        ledgerAfter: ledger.all(conversationId).map((item) => ({
          id: item.id,
          kind: item.kind,
          text: item.text,
          status: item.status,
          deferred: item.deferred,
        })),
      },
      null,
      2,
    )}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
