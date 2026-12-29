/**
 * H1.21G — WP02 focused re-test (READ-ONLY mission, new file).
 *
 * The first harness (run-experiments.ts) proved the experiments but had two
 * faults of its OWN, not the app's:
 *   • it named the isolation token sets backwards, so a clean result read as
 *     a failure;
 *   • it captured the post-reload message ids AFTER an extra restore call,
 *     so the reload comparison included that call's write.
 *
 * This file re-runs WP02 with the tokens named for what they are, and it
 * deliberately isolates the one behaviour that DID fail: a second restore.
 * It also retries experiment C's opening, which provider exhaustion left
 * empty in the first run.
 *
 * Run:
 *   npx tsx --tsconfig tsconfig.test.json docs/missions/h1.21g/harness/run-isolation.ts
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
const OUT_DIR = resolve(ROOT, "docs/missions/h1.21g/evidence");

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
  /* providers report themselves unconfigured, honestly */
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

// Carry the first run's durable state across, so experiment C can be retried
// on the exact conversation it used.
const previous = JSON.parse(
  readFileSync(resolve(OUT_DIR, "live-experiments.json"), "utf8"),
) as { storageDump?: string; experiments?: { C?: { conversationId?: string } } };
if (previous.storageDump) {
  const stored = JSON.parse(previous.storageDump) as Record<string, string>;
  for (const [key, value] of Object.entries(stored)) memory.set(key, value);
}

const { default: MultiChatStore } = await import("../../../../src/core/multichat/MultiChatStore");
const { default: ContinuityLedger } = await import("../../../../src/core/conversation/ContinuityLedger");
const { default: ContinuationRuntime } = await import("../../../../src/app/scene/genesis/conversation/ContinuationRuntime");
const { default: AIService } = await import("../../../../src/core/AIService");
const { default: MediatedStore } = await import("../../../../src/core/persistence/MediatedStore");

let store = MultiChatStore.getInstance();
let ledger = ContinuityLedger.getInstance();
let runtime = ContinuationRuntime.getInstance();
const ai = AIService.getInstance();

type Check = { id: string; expectation: string; observed: unknown; pass: boolean | "NOT TESTED" };
const checks: Check[] = [];
const check = (id: string, expectation: string, observed: unknown, pass: boolean | "NOT TESTED") =>
  checks.push({ id, expectation, observed, pass });

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
let counter = 0;
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter += 1)}`;

function addUser(conversationId: string, text: string): string {
  const at = Date.now();
  const id = nextId("u");
  store.addMessage(conversationId, { id, role: "user", text, timestamp: at, source: "local" });
  ledger.observeUserTurn({ prompt: text, conversationId, at });
  return id;
}

async function prepare(conversationId: string, attempts = 3) {
  let last: Awaited<ReturnType<typeof runtime.prepare>> | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    runtime.forgetOpening(conversationId);
    try {
      last = await runtime.prepare(conversationId);
    } catch (error) {
      return {
        conversationId,
        fingerprint: "",
        text: null,
        provider: null,
        model: null,
        latencyMs: null,
        state: "error",
        reason: "",
        at: Date.now(),
        problems: [error instanceof Error ? error.message : String(error)],
      } as Awaited<ReturnType<typeof runtime.prepare>>;
    }
    if (last.text) return last;
    if (attempt < attempts - 1) await sleep(5000);
  }
  return last!;
}

async function continueOnce(conversationId: string, attempts = 5) {
  let last: Awaited<ReturnType<typeof runtime.continueAfterRestore>> | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    last = await runtime.continueAfterRestore(conversationId);
    if (last.ok) return last;
    if (attempt < attempts - 1) await sleep(6000);
  }
  return last!;
}

const snapshot = (conversationId: string) => {
  const conversation = store.get(conversationId);
  return conversation
    ? {
        id: conversation.id,
        title: conversation.title,
        messages: conversation.messages.map((message) => ({
          id: message.id,
          role: message.role,
          text: message.text,
          provider: message.provider ?? null,
        })),
      }
    : null;
};

await ai.initialize();
const out: Record<string, unknown> = {};

/* ——————————————————— C: retry the opening that provider exhaustion left empty ——————————————————— */

const cId = previous.experiments?.C?.conversationId ?? null;
if (cId && store.get(cId) && !process.env.H121G_SKIP_C) {
  const classification = runtime.classifyConversation(cId);
  const opening = await prepare(cId, 4);
  out.C = {
    conversationId: cId,
    classification: classification?.classification ?? null,
    opening,
    transcript: snapshot(cId),
  };
  check(
    "C-opening-retry",
    "with the same record, her model composes an opening for the kitchen project",
    { text: opening.text, provider: opening.provider, model: opening.model, problems: opening.problems },
    Boolean(opening.text) && Boolean(opening.provider) && opening.provider !== "offline",
  );
}

/* —————————————————————— WP02: two independent conversations, alternated —————————————————————— */

// Words that belong ONLY to the bakery conversation.
const BAKERY = /(?:bakery|logo|printer|serif|typeface|proof)/i;
// Words that belong ONLY to the greenhouse conversation.
const GREENHOUSE = /(?:greenhouse|humidity|sensor|calibrat|twelve percent|hygrometer)/i;

const greenhouse = store.createBackground("Greenhouse sensor calibration").id;
const bakery = store.createBackground("Bakery logo proof").id;
addUser(greenhouse, "We still need to recalibrate the greenhouse humidity sensor; it reads twelve percent too high.");
addUser(bakery, "We still need to send the bakery logo proof to the printer, in the new serif typeface.");

store.switchActive(greenhouse);
const openingGreen = await prepare(greenhouse);
store.switchActive(bakery);
const openingBakery = await prepare(bakery);

store.switchActive(greenhouse);
const continueGreen = await continueOnce(greenhouse);
store.switchActive(bakery);
const continueBakery = await continueOnce(bakery);
store.switchActive(greenhouse);

const textsGreen = (store.get(greenhouse)?.messages ?? []).map((message) => message.text);
const textsBakery = (store.get(bakery)?.messages ?? []).map((message) => message.text);
const bakeryWordsInGreen = textsGreen.filter((text) => BAKERY.test(text));
const greenWordsInBakery = textsBakery.filter((text) => GREENHOUSE.test(text));

check(
  "iso2-ledger",
  "open work stays with the conversation that recorded it",
  {
    greenhouse: ledger.open(greenhouse).map((item) => item.text),
    bakery: ledger.open(bakery).map((item) => item.text),
  },
  ledger.open(greenhouse).length === 1 &&
    ledger.open(bakery).length === 1 &&
    !ledger.open(greenhouse).some((item) => BAKERY.test(item.text)) &&
    !ledger.open(bakery).some((item) => GREENHOUSE.test(item.text)),
);
check("iso2-messages", "no message, question or project detail crosses conversations", { bakeryWordsInGreen, greenWordsInBakery }, bakeryWordsInGreen.length === 0 && greenWordsInBakery.length === 0);
check(
  "iso2-openings",
  "each opening names only its own work",
  { greenhouse: openingGreen.text, bakery: openingBakery.text },
  Boolean(openingGreen.text) && Boolean(openingBakery.text) && !BAKERY.test(openingGreen.text ?? "") && !GREENHOUSE.test(openingBakery.text ?? ""),
);
check(
  "iso2-continuations",
  "each continuation uses only its own conversation's facts",
  { greenhouse: continueGreen.text, bakery: continueBakery.text },
  !continueGreen.text || !continueBakery.text
    ? "NOT TESTED"
    : !BAKERY.test(continueGreen.text) && !GREENHOUSE.test(continueBakery.text),
);
const greenCalls = runtime.evidence().filter((call) => call.conversationId === greenhouse);
const bakeryCalls = runtime.evidence().filter((call) => call.conversationId === bakery);
check(
  "iso2-evidence-tags",
  "every provider call carries the conversation it was made for",
  {
    greenhousePurposes: greenCalls.map((call) => `${call.purpose}:${call.conversationId}`),
    bakeryPurposes: bakeryCalls.map((call) => `${call.purpose}:${call.conversationId}`),
  },
  greenCalls.length > 0 && bakeryCalls.length > 0 && greenCalls.every((call) => call.conversationId === greenhouse) && bakeryCalls.every((call) => call.conversationId === bakery),
);
check(
  "iso2-message-ids",
  "both conversations have their own message ids and their own provider replies",
  {
    greenhouse: snapshot(greenhouse)?.messages.map((message) => message.id),
    bakery: snapshot(bakery)?.messages.map((message) => message.id),
  },
  !continueGreen.messageId || !continueBakery.messageId
    ? "NOT TESTED"
    : (snapshot(greenhouse)?.messages.length ?? 0) === 2 &&
        (snapshot(bakery)?.messages.length ?? 0) === 2 &&
        continueGreen.messageId.startsWith("h121f-cont-") &&
        continueBakery.messageId.startsWith("h121f-cont-") &&
        continueGreen.messageId !== continueBakery.messageId,
);

// Reload: the same durable storage, new module singletons.
const beforeReload = {
  greenhouseIds: store.get(greenhouse)?.messages.map((message) => message.id) ?? [],
  bakeryIds: store.get(bakery)?.messages.map((message) => message.id) ?? [],
  greenText: store.get(greenhouse)?.messages.map((message) => message.text) ?? [],
  bakeryText: store.get(bakery)?.messages.map((message) => message.text) ?? [],
  activeId: store.getActiveId(),
  storage: Object.fromEntries(memory.entries()),
};

MultiChatStore.resetForTests();
ContinuityLedger.resetForTests();
ContinuationRuntime.resetForTests();
MediatedStore.resetForTests();
store = MultiChatStore.getInstance();
ledger = ContinuityLedger.getInstance();
runtime = ContinuationRuntime.getInstance();

const afterGreenIds = store.get(greenhouse)?.messages.map((message) => message.id) ?? [];
const afterBakeryIds = store.get(bakery)?.messages.map((message) => message.id) ?? [];
const afterGreenText = store.get(greenhouse)?.messages.map((message) => message.text) ?? [];
const afterBakeryText = store.get(bakery)?.messages.map((message) => message.text) ?? [];

check(
  "iso2-reload-ids",
  "after reload both conversations keep exactly the same messages, in order",
  {
    before: { greenhouse: beforeReload.greenhouseIds, bakery: beforeReload.bakeryIds },
    after: { greenhouse: afterGreenIds, bakery: afterBakeryIds },
  },
  JSON.stringify(beforeReload.greenhouseIds) === JSON.stringify(afterGreenIds) &&
    JSON.stringify(beforeReload.bakeryIds) === JSON.stringify(afterBakeryIds),
);
check(
  "iso2-reload-content",
  "after reload the text is identical and still separate",
  {
    greenhouseSame: JSON.stringify(beforeReload.greenText) === JSON.stringify(afterGreenText),
    bakerySame: JSON.stringify(beforeReload.bakeryText) === JSON.stringify(afterBakeryText),
    bakeryWordsInGreen: afterGreenText.filter((text) => BAKERY.test(text)),
    greenWordsInBakery: afterBakeryText.filter((text) => GREENHOUSE.test(text)),
  },
  JSON.stringify(beforeReload.greenText) === JSON.stringify(afterGreenText) &&
    JSON.stringify(beforeReload.bakeryText) === JSON.stringify(afterBakeryText) &&
    afterGreenText.every((text) => !BAKERY.test(text)) &&
    afterBakeryText.every((text) => !GREENHOUSE.test(text)),
);
check(
  "iso2-reload-ledger",
  "after reload each conversation still owns only its own open work",
  {
    greenhouse: ledger.open(greenhouse).map((item) => item.text),
    bakery: ledger.open(bakery).map((item) => item.text),
  },
  ledger.open(greenhouse).length === 1 &&
    ledger.open(bakery).length === 1 &&
    !ledger.open(greenhouse).some((item) => BAKERY.test(item.text)) &&
    !ledger.open(bakery).some((item) => GREENHOUSE.test(item.text)),
);
check(
  "iso2-reload-active",
  "the active conversation is the same one after reload",
  { before: beforeReload.activeId, after: store.getActiveId() },
  beforeReload.activeId === store.getActiveId(),
);

/* ————————— REPRODUCTION: what a second restore does, on purpose ————————— */

const countBefore = store.get(greenhouse)?.messages.length ?? 0;
const repeat = continueGreen.ok
  ? await runtime.continueAfterRestore(greenhouse)
  : { ok: false, conversationId: greenhouse, messageId: null, text: null, provider: null, model: null, latencyMs: null, alreadyPresent: false, problems: ["no first continuation to repeat"] };
const countAfter = store.get(greenhouse)?.messages.length ?? 0;
const duplicateMessage = store.get(greenhouse)?.messages.at(-1) ?? null;

check(
  "repeat-restore-duplicates",
  "a second restore of the same conversation must not append a second reply",
  {
    firstMessageId: continueGreen.messageId,
    secondMessageId: repeat.messageId,
    alreadyPresent: repeat.alreadyPresent,
    countBefore,
    countAfter,
    appended: countAfter - countBefore,
    lastMessage: duplicateMessage ? { id: duplicateMessage.id, role: duplicateMessage.role, text: duplicateMessage.text } : null,
  },
  !continueGreen.ok ? "NOT TESTED" : repeat.alreadyPresent === true && countAfter === countBefore,
);

/* ——————————————————————————————————— write ——————————————————————————————————— */

out.isolation = {
  conversations: {
    greenhouse: { id: greenhouse, opening: openingGreen, continuation: continueGreen, before: snapshot(greenhouse) },
    bakery: { id: bakery, opening: openingBakery, continuation: continueBakery, before: snapshot(bakery) },
  },
  checks,
  repeatedRestore: {
    first: continueGreen,
    second: repeat,
    countBefore,
    countAfter,
    lastMessage: duplicateMessage,
    conversationAfter: snapshot(greenhouse),
  },
  storageKeys: Object.keys(beforeReload.storage),
  storageDump: JSON.stringify(beforeReload.storage),
};

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(resolve(OUT_DIR, process.env.H121G_OUT ?? "isolation-ab.json"), JSON.stringify(out, null, 2));
console.log(JSON.stringify(checks.map((entry) => ({ id: entry.id, pass: entry.pass })), null, 2));
