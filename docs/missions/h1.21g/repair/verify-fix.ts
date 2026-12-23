/**
 * H1.21G repair — live repeat-restore verification.
 *
 * Drives the real path: MultiChatStore -> ContinuityLedger ->
 * ContinuationRuntime -> AIService.speakInConversation -> provider.
 * It restores the same conversation twice and records both calls.
 *
 * Run:
 *   npx tsx --tsconfig tsconfig.test.json docs/missions/h1.21g/repair/verify-fix.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
const OUT = resolve(HERE, "live-repeat-restore.json");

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
  /* providers report themselves unconfigured */
}

try {
  const { createRequire } = await import("node:module");
  createRequire(import.meta.url)("/tmp/h121g-tools/node_modules/fake-indexeddb/auto");
} catch (error) {
  console.warn("indexedDB polyfill not available:", error instanceof Error ? error.message : String(error));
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

const store = MultiChatStore.getInstance();
const ledger = ContinuityLedger.getInstance();
const runtime = ContinuationRuntime.getInstance();

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const conversation = store.create("Receipts reconciliation");
const userText =
  "We still need to reconcile the autumn budget sheet with the October receipts; the totals disagree by four hundred pounds.";
store.addMessage(conversation.id, { id: "u-live-1", role: "user", text: userText, timestamp: Date.now(), source: "local" });
ledger.observeUserTurn({ prompt: userText, conversationId: conversation.id });

async function continueWithRetry(attempts = 4) {
  let last: Awaited<ReturnType<typeof runtime.continueAfterRestore>> | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    last = await runtime.continueAfterRestore(conversation.id);
    if (last.ok && last.messageId) return { result: last, attempts: attempt + 1 };
    console.warn(`continuation attempt ${attempt + 1} refused:`, last.problems.join("; "));
    await sleep(5_000);
  }
  return { result: last, attempts };
}

const before = store.get(conversation.id)?.messages.length ?? 0;
const first = await continueWithRetry();
const afterFirst = store.get(conversation.id)?.messages.length ?? 0;
const second = await runtime.continueAfterRestore(conversation.id);
const afterSecond = store.get(conversation.id)?.messages.length ?? 0;

const messages = store.get(conversation.id)?.messages ?? [];
const continuations = messages.filter((message) => message.id.startsWith("h121f-cont-"));
const report = {
  conversationId: conversation.id,
  verdict:
    first.result?.ok && second.alreadyPresent && afterSecond === afterFirst && continuations.length === 1
      ? "PASS"
      : first.result?.ok
        ? "FAIL"
        : "NOT TESTED (provider)",
  providerAttempts: first.attempts,
  first: first.result,
  second,
  counts: { before, afterFirst, afterSecond },
  continuationIds: continuations.map((message) => message.id),
  messages: messages.map((message) => ({ id: message.id, role: message.role, provider: message.provider ?? null, text: message.text })),
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ verdict: report.verdict, counts: report.counts, first: { ok: first.result?.ok, id: first.result?.messageId }, second: { alreadyPresent: second.alreadyPresent, id: second.messageId }, continuationIds: report.continuationIds }, null, 2));
