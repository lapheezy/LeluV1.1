/**
 * H1.21G — reproduction of the remaining gap, for the handoff.
 *
 * Two simultaneous restores of the same conversation both pass the
 * "already present" check before either appends, so both ask the model.
 * The store keeps one message (the id is stable), but the provider is
 * called twice and the second reply is discarded. This script measures it.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../../../..");
try {
  for (const raw of readFileSync(resolve(ROOT, ".env.local"), "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const at = line.indexOf("=");
    if (at <= 0) continue;
    const name = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim().replace(/^["']|["']$/g, "");
    if (name && value && !process.env[name]) process.env[name] = value;
  }
} catch {
  /* no keys: the stub below does not need them */
}

const memory = new Map<string, string>();
const shim = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => { memory.set(key, String(value)); },
  removeItem: (key: string) => { memory.delete(key); },
  clear: () => memory.clear(),
  key: (index: number) => [...memory.keys()][index] ?? null,
  get length() { return memory.size; },
};
const host = globalThis as Record<string, unknown>;
host.window = globalThis;
host.localStorage = shim;
host.sessionStorage = shim;

const { default: MultiChatStore } = await import("../../../../src/core/multichat/MultiChatStore");
const { default: ContinuityLedger } = await import("../../../../src/core/conversation/ContinuityLedger");
const { default: ContinuationRuntime } = await import("../../../../src/app/scene/genesis/conversation/ContinuationRuntime");
const { default: AIService } = await import("../../../../src/core/AIService");

const store = MultiChatStore.getInstance();
const ledger = ContinuityLedger.getInstance();
const runtime = ContinuationRuntime.getInstance();
const conversation = store.create("Concurrent restore");
const text = "We still need to reconcile the autumn budget sheet with the October receipts.";
store.addMessage(conversation.id, { id: "u-concurrent-1", role: "user", text, timestamp: Date.now(), source: "local" });
ledger.observeUserTurn({ prompt: text, conversationId: conversation.id });

const ai = AIService.getInstance();
let calls = 0;
ai.speakInConversation = async () => {
  calls += 1;
  await new Promise((done) => setTimeout(done, 400));
  return {
    text: "Shall we start by comparing the October totals with the budget sheet?",
    provider: "stub",
    model: "stub",
    latencyMs: 400,
    usage: null,
    failed: false,
  };
};

const [a, b] = await Promise.all([runtime.continueAfterRestore(conversation.id), runtime.continueAfterRestore(conversation.id)]);
const messages = store.get(conversation.id)?.messages ?? [];
console.log(
  JSON.stringify(
    {
      providerCalls: calls,
      messages: messages.length,
      continuations: messages.filter((message) => message.id.startsWith("h121f-cont-")).length,
      first: { ok: a.ok, alreadyPresent: a.alreadyPresent, messageId: a.messageId },
      second: { ok: b.ok, alreadyPresent: b.alreadyPresent, messageId: b.messageId },
      defect: calls > 1,
    },
    null,
    2,
  ),
);
