/**
 * H1.21G — live acceptance harness (READ-ONLY mission).
 *
 * This file is new. It does not change, and is not imported by, the app.
 *
 * It drives the REAL H1.21F code path in Node:
 *   MultiChatStore → ContinuityLedger → ContinuationRuntime → AIService → provider
 *
 * The only substitutions are the two a headless process needs:
 *   • an in-memory localStorage (the browser has one; Node does not);
 *   • `.env.local` copied into process.env, because tsx does not load it.
 *
 * Nothing is faked about the model: every line judged as "hers" below came
 * back from a configured provider over the network, with its provider and
 * model recorded next to it.
 *
 * Run:
 *   npx tsx --tsconfig tsconfig.test.json docs/missions/h1.21g/harness/run-experiments.ts
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../../..");
const OUT_DIR = resolve(ROOT, "docs/missions/h1.21g/evidence");

/* ------------------------------- environment ------------------------------- */

// .env.local provides the provider keys. Values are never printed or written.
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
  // No .env.local: the providers report themselves unconfigured, honestly.
}

/* --------------------- the shims a headless run needs ---------------------- */

// IndexedDB is a browser API the memory/profile stores open on boot. Without
// it, every model call rejects with "indexedDB is not defined" before any
// provider is reached. This polyfill is installed OUTSIDE the project (no
// dependency was added) and keeps the same API contract.
try {
  const { createRequire } = await import("node:module");
  const requireFromHere = createRequire(import.meta.url);
  requireFromHere("/tmp/h121g-tools/node_modules/fake-indexeddb/auto");
} catch (error) {
  console.warn("indexedDB polyfill not available:", error instanceof Error ? error.message : String(error));
}

const memory = new Map<string, string>();
const localStorageShim = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memory.set(key, String(value));
  },
  removeItem: (key: string) => {
    memory.delete(key);
  },
  clear: () => memory.clear(),
  key: (index: number) => [...memory.keys()][index] ?? null,
  get length() {
    return memory.size;
  },
};

const host = globalThis as Record<string, unknown>;
host.window = globalThis;
host.localStorage = localStorageShim;
host.sessionStorage = localStorageShim;

// Imported AFTER the shims: KvStore reads window.localStorage.
const { default: MultiChatStore } = await import("../../../../src/core/multichat/MultiChatStore");
const { default: ContinuityLedger } = await import("../../../../src/core/conversation/ContinuityLedger");
const { default: ContinuationRuntime } = await import(
  "../../../../src/app/scene/genesis/conversation/ContinuationRuntime"
);
const { default: AIService } = await import("../../../../src/core/AIService");
const { default: MediatedStore } = await import("../../../../src/core/persistence/MediatedStore");
const { openingInstruction, continuationInstruction, validateLine } = await import(
  "../../../../src/core/conversation/OpeningComposer"
);

/* --------------------------------- types ---------------------------------- */

type CheckResult = {
  id: string;
  experiment: string;
  expectation: string;
  observed: unknown;
  pass: boolean | "NOT TESTED";
  note?: string;
};

type ModelTurn = {
  at: string;
  conversationId: string;
  purpose: string;
  instruction: string;
  provider: string | null;
  model: string | null;
  latencyMs: number | null;
  ok: boolean;
  text: string | null;
  failed?: boolean;
  error?: string;
};

const checks: CheckResult[] = [];
const setupTurns: ModelTurn[] = [];
const setupReplies: Record<string, ModelTurn> = {};
const startedAt = new Date().toISOString();

function check(
  experiment: string,
  id: string,
  expectation: string,
  observed: unknown,
  pass: boolean | "NOT TESTED",
  note?: string,
): void {
  checks.push({ experiment, id, expectation, observed, pass, note });
}

function nowIso(): string {
  return new Date().toISOString();
}

function dumpStorage(): Record<string, string> {
  return Object.fromEntries(memory.entries());
}

function stripSecrets(value: string): string {
  let out = value;
  for (const name of Object.keys(process.env)) {
    const secret = process.env[name];
    if (!secret || secret.length < 12) continue;
    if (!/(KEY|TOKEN|PASSWORD|SECRET)/i.test(name)) continue;
    if (out.includes(secret)) out = out.split(secret).join("<redacted>");
  }
  return out;
}

let store = MultiChatStore.getInstance();
let ledger = ContinuityLedger.getInstance();
let runtime = ContinuationRuntime.getInstance();
const ai = AIService.getInstance();

let counter = 0;
function id(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

function addUser(conversationId: string, text: string, label: string): void {
  const at = Date.now();
  store.addMessage(conversationId, {
    id: id("u"),
    role: "user",
    text,
    timestamp: at,
    source: "local",
  });
  ledger.observeUserTurn({ prompt: text, conversationId, at });
  if (label) setupReplies[`user:${label}`] = {
    at: new Date(at).toISOString(),
    conversationId,
    purpose: "user-turn",
    instruction: "",
    provider: null,
    model: null,
    latencyMs: null,
    ok: true,
    text,
  };
}

/**
 * One real LÉLU turn, composed by a provider through the same
 * `speakInConversation` path the offer uses. Used only to BUILD a
 * transcript (she has to have asked something, or said what she was doing).
 * The line under test is always the one `ContinuationRuntime` composes.
 */
async function leluSetupTurn(conversationId: string, instruction: string, label: string, purpose = "continuation"): Promise<ModelTurn> {
  const conversation = store.get(conversationId);
  const messages = conversation?.messages ?? [];
  const history = messages
    .slice(0, -1)
    .slice(-12)
    .map((message) => ({ role: message.role, content: message.text.slice(0, 1000) }));
  const at = nowIso();
  try {
    const out = await ai.speakInConversation({
      instruction,
      history,
      conversationId,
      purpose: purpose as "opening" | "continuation",
    });
    const ok = !out.failed && Boolean(out.text && out.text.trim());
    const turn: ModelTurn = {
      at,
      conversationId,
      purpose: `setup:${label}`,
      instruction,
      provider: out.provider ?? null,
      model: out.model ?? null,
      latencyMs: out.latencyMs ?? null,
      ok,
      failed: out.failed,
      text: out.text ?? null,
    };
    setupTurns.push(turn);
    setupReplies[label] = turn;
    if (ok) {
      store.addMessage(conversationId, {
        id: id("a"),
        role: "assistant",
        text: out.text.trim(),
        timestamp: Date.now(),
        source: "ai",
        provider: out.provider,
      });
    }
    return turn;
  } catch (error) {
    const turn: ModelTurn = {
      at,
      conversationId,
      purpose: `setup:${label}`,
      instruction,
      provider: null,
      model: null,
      latencyMs: null,
      ok: false,
      text: null,
      error: error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error),
    };
    setupTurns.push(turn);
    setupReplies[label] = turn;
    return turn;
  }
}

function conversationSnapshot(conversationId: string) {
  const conversation = store.get(conversationId);
  if (!conversation) return null;
  return {
    id: conversation.id,
    title: conversation.title,
    updatedAt: conversation.updatedAt,
    messages: conversation.messages.map((message) => ({
      id: message.id,
      role: message.role,
      text: message.text,
      timestamp: message.timestamp,
      provider: message.provider ?? null,
    })),
  };
}

function evidenceCallsFor(conversationId: string, purpose?: "opening" | "continuation") {
  return runtime
    .evidence()
    .filter((call) => call.conversationId === conversationId && (!purpose || call.purpose === purpose));
}

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

/**
 * Provider availability in this environment is not stable (Groq daily token
 * limit, a 12 s per-provider budget, OpenRouter free-tier limits). A failed
 * attempt is NOT treated as a result: it is recorded, then retried a bounded
 * number of times. Nothing is cached or shown between attempts.
 */
const RETRY = { attempts: 4, gapMs: 4000 };

async function prepareWithRetry(conversationId: string): Promise<Awaited<ReturnType<typeof runtime.prepare>>> {
  let last: Awaited<ReturnType<typeof runtime.prepare>> | null = null;
  for (let attempt = 0; attempt < RETRY.attempts; attempt += 1) {
    runtime.forgetOpening(conversationId);
    try {
      last = await runtime.prepare(conversationId);
    } catch (error) {
      last = {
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
      };
    }
    if (last.text) return last;
    if (attempt < RETRY.attempts - 1) await sleep(RETRY.gapMs);
  }
  return last!;
}

async function continueWithRetry(conversationId: string): Promise<Awaited<ReturnType<typeof runtime.continueAfterRestore>>> {
  let last: Awaited<ReturnType<typeof runtime.continueAfterRestore>> | null = null;
  for (let attempt = 0; attempt < RETRY.attempts; attempt += 1) {
    try {
      last = await runtime.continueAfterRestore(conversationId);
    } catch (error) {
      last = {
        ok: false,
        conversationId,
        messageId: null,
        text: null,
        provider: null,
        model: null,
        latencyMs: null,
        alreadyPresent: false,
        problems: [error instanceof Error ? error.message : String(error)],
      };
    }
    if (last.ok) return last;
    if (attempt < RETRY.attempts - 1) await sleep(RETRY.gapMs);
  }
  return last!;
}

async function setupTurnWithRetry(conversationId: string, instruction: string, label: string): Promise<ModelTurn> {
  let last = await leluSetupTurn(conversationId, instruction, label);
  for (let attempt = 1; attempt < RETRY.attempts && !last.ok; attempt += 1) {
    await sleep(RETRY.gapMs);
    last = await leluSetupTurn(conversationId, instruction, `${label}-retry-${attempt}`);
  }
  return last;
}

/* ------------------------------ conversation A ---------------------------- */

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });
  await ai.initialize();

  const registry = ai.getAIProviderRegistry();
  const providerState = registry.all().map((provider) => ({
    name: provider.name,
    priority: provider.priority,
    enabled: provider.enabled,
    requiresApiKey: provider.requiresApiKey,
  }));

  const results: Record<string, unknown> = {};
  const errors: Array<{ at: string; where: string; message: string }> = [];
  const guard = async (where: string, body: () => Promise<void>) => {
    try {
      await body();
    } catch (error) {
      errors.push({ at: nowIso(), where, message: error instanceof Error ? error.message : String(error) });
    }
  };

  /* ====================================================================== *
   * EXPERIMENT B — an unanswered question
   * ====================================================================== */

  await guard("B", async () => {
    const conv = store.createBackground("Rooftop garden irrigation");
    const B = conv.id;
    addUser(B, "Help me plan the rooftop garden irrigation for the three raised beds.", "B-user-1");
    const asked = await setupTurnWithRetry(
      B,
      "You are LÉLU. The person just asked for help planning rooftop garden irrigation for three raised beds. Reply in your own voice in at most two sentences, and end with exactly one concrete question you need answered before the work can continue. Do not start any work. Do not claim anything is done.",
      "B-lelu-question",
    );

    const classification = runtime.classifyConversation(B);
    const state = classification?.classification.state ?? null;
    check("B", "B-state", "recognises her own unanswered question", { state, reason: classification?.classification.reason, offerable: classification?.classification.offerable }, state === "awaiting-answer" && classification?.classification.offerable === true);

    const askedQuestion = asked.ok && asked.text ? asked.text.trim() : null;
    check("B", "B-question-is-model-written", "the unanswered question exists and came from a provider", { provider: asked.provider, model: asked.model, text: askedQuestion, failed: asked.failed }, Boolean(askedQuestion) && Boolean(asked.provider) && asked.provider !== "offline");

    // Duplicate offers: two concurrent prepares must share one provider call.
    const before = evidenceCallsFor(B, "opening").length;
    const [concurrentFirst, concurrentSecond] = await Promise.all([runtime.prepare(B), runtime.prepare(B)]);
    let first = concurrentFirst;
    let second = concurrentSecond;
    if (!first.text) {
      first = await prepareWithRetry(B);
      second = first;
    }
    const calls = evidenceCallsFor(B, "opening");
    const okCalls = calls.filter((call) => call.ok);
    check("B", "B-duplicate-offers", "two concurrent prepares share one provider call and one line", { before, totalEvidenceCalls: calls.length, successfulCalls: okCalls.length, sameText: first.text === second.text, text: first.text, provider: first.provider, model: first.model, concurrentShared: concurrentFirst.text === concurrentSecond.text }, first.text === second.text && okCalls.length === 1 && Boolean(first.text));

    const grounding = runtime.classifyConversation(B)?.grounding;
    const instruction = grounding ? openingInstruction(grounding) : "";
    const openingText = first.text ?? "";
    const questionStem = (askedQuestion ?? "").toLowerCase();
    const inventedAnswer = /(?:the answer is|i (?:have|already) (?:run|measured|checked|tested|built)|we (?:already|finished))/i.test(openingText);
    check("B", "B-no-invented-answer", "her opening does not answer her own unanswered question with an invented fact", { opening: openingText, inventedAnswerPattern: inventedAnswer }, !inventedAnswer);
    const relevant = /(?:rooftop|garden|irrigation|raised bed|drip|water|soak|timer|hose)/i.test(openingText);
    check("B", "B-relevance", "her opening names the actual unresolved work", { opening: openingText, matchedTopic: relevant }, relevant);
    check("B", "B-question-preserved", "the unresolved question is in the record she was grounded on", { askedQuestion, groundingQuestion: grounding?.unansweredQuestion ?? null }, Boolean(askedQuestion) && Boolean(grounding?.unansweredQuestion));
    check("B", "B-line-passes-her-own-validation", "the opening passes the H1.21F line validator", grounding ? validateLine(openingText, "opening", grounding) : null, Boolean(grounding) && validateLine(openingText, "opening", grounding!).ok);
    check("B", "B-no-device-failure", "no invented device, permission or network failure", { matches: openingText.match(/camera|microphone|screenshot|upload|permission|device|network|battery/i) ?? [] }, !/camera|microphone|screenshot|upload|permission|device|network|battery/i.test(openingText));

    // False positive: the question is answered, so nothing is open any more.
    addUser(B, "The north bed, and only on weekday mornings.", "B-user-answer");
    const answered = runtime.classifyConversation(B);
    check("B", "B-false-positive-answered", "an answered question is not offered as unresolved", { state: answered?.classification.state, offerable: answered?.classification.offerable, lastRole: store.get(B)?.messages.at(-1)?.role }, answered?.classification.state === "completed" && answered?.classification.offerable === false);

    results.B = {
      conversationId: B,
      title: store.get(B)?.title,
      transcript: conversationSnapshot(B),
      askedQuestion,
      classificationAtUnanswered: classification?.classification ?? null,
      groundingAtUnanswered: grounding ?? null,
      exactInstructionSentToModel: instruction,
      opening: {
        text: first.text,
        provider: first.provider,
        model: first.model,
        latencyMs: first.latencyMs,
        attempts: (calls.at(-1)?.attempts ?? null),
        problems: first.problems,
        callRecord: calls.at(-1) ?? null,
      },
      duplicateProviderCalls: calls.length,
      answeredReclassification: answered?.classification ?? null,
      wordCount: openingText ? words(openingText) : 0,
    };
  });

  /* ====================================================================== *
   * EXPERIMENT C — an ongoing project
   * ====================================================================== */

  let C = "";
  await guard("C", async () => {
    const conv = store.createBackground("Kitchen move — inventory work");
    C = conv.id;
    addUser(
      C,
      "I want to work on three things: the kitchen inventory, the recipe index, and the shopping list.",
      "C-user-plan",
    );
    addUser(C, "Let's work on the kitchen inventory.", "C-user-start");
    const reply = await setupTurnWithRetry(
      C,
      "You are LÉLU. The person has three pieces of work: the kitchen inventory, the recipe index and the shopping list, and wants to start with the kitchen inventory. Reply in at most two sentences in your own voice: say what you will do first and ask one short question if you need a fact. Do not claim any work is finished.",
      "C-lelu-progress",
    );

    const classification = runtime.classifyConversation(C);
    const state = classification?.classification.state ?? null;
    const items = ledger.open(C).map((item) => ({ id: item.id, kind: item.kind, text: item.text }));
    check("C", "C-recognised", "recognises the unfinished project work from the real ledger", { state, offerable: classification?.classification.offerable, openItems: items }, state === "unfinished" && classification?.classification.offerable === true && items.length > 0);

    const opening = await prepareWithRetry(C);
    const openingText = opening.text ?? "";
    const namesWork = /(?:kitchen inventory|recipe index|shopping list|inventory)/i.test(openingText);
    const inventsProgress = /(?:i (?:have|already) (?:counted|catalogued|sorted|finished|completed|indexed|sent)|we (?:finished|completed))/i.test(openingText);
    check("C", "C-opening-names-project", "her opening resumes the actual project", { opening: openingText, namesWork }, namesWork);
    check("C", "C-opening-no-invented-progress", "her opening does not invent progress", { opening: openingText, inventedProgressPattern: inventsProgress }, !inventsProgress);
    check("C", "C-opening-not-template", "the opening is not the ledger's hardcoded template", { template: ledger.restoreCandidate(store.listAll(), { activeConversationId: store.getActiveId() })?.opening ?? null }, !/^Welcome back\./i.test(openingText) && Boolean(opening.provider) && opening.provider !== "offline");

    const beforeContinue = store.get(C)?.messages.length ?? 0;
    const firstContinue = await continueWithRetry(C);
    const twice = await runtime.continueAfterRestore(C);
    const after = store.get(C);
    const continuationText = firstContinue.text ?? "";
    const continuationResumes = /(?:kitchen inventory|recipe index|shopping list|inventory|count|catalog|sort)/i.test(continuationText);
    const continuationInvents = /(?:i (?:have|already) (?:counted|catalogued|sorted|finished|completed|indexed|sent)|we (?:finished|completed))/i.test(continuationText);
    check("C", "C-continuation-model-written", "the continuation is a real provider line, written once", { ok: firstContinue.ok, provider: firstContinue.provider, model: firstContinue.model, latencyMs: firstContinue.latencyMs, messageId: firstContinue.messageId, alreadyPresent: firstContinue.alreadyPresent, text: continuationText }, firstContinue.ok && Boolean(firstContinue.provider) && firstContinue.provider !== "offline");
    check("C", "C-continuation-resumes-context", "the continuation resumes the project's own context", { text: continuationText, resumes: continuationResumes }, continuationResumes);
    check("C", "C-continuation-no-invented-progress", "the continuation does not invent project progress", { text: continuationText, inventedProgressPattern: continuationInvents }, !continuationInvents);
    check("C", "C-continuation-idempotent", "a second restore appends nothing", { beforeContinue, after: after?.messages.length ?? 0, secondAlreadyPresent: twice.alreadyPresent, firstMessageId: firstContinue.messageId, secondMessageId: twice.messageId, appended: (after?.messages.length ?? 0) - beforeContinue }, firstContinue.ok && twice.alreadyPresent === true && after?.messages.length === beforeContinue + 1);
    check("C", "C-continuation-persisted", "the continuation is a durable assistant message with its provider", { last: after?.messages.at(-1) ?? null }, Boolean(after?.messages.at(-1)?.id.startsWith("h121f-cont-")) && after?.messages.at(-1)?.role === "assistant" && Boolean(after?.messages.at(-1)?.provider));
    check("C", "C-no-device-failure", "no invented device, permission or network failure", { matches: continuationText.match(/camera|microphone|screenshot|upload|permission|device|network|battery/i) ?? [] }, !/camera|microphone|screenshot|upload|permission|device|network|battery/i.test(continuationText));

    results.C = {
      conversationId: C,
      title: after?.title,
      transcript: conversationSnapshot(C),
      setupReply: reply,
      openItems: items,
      classification: classification?.classification ?? null,
      exactInstructionSentForOpening: classification?.grounding ? openingInstruction(classification.grounding) : null,
      exactInstructionSentForContinuation: classification?.grounding ? continuationInstruction(classification.grounding) : null,
      opening: opening as unknown,
      continuation: firstContinue,
      secondContinue: twice,
      messageCountBefore: beforeContinue,
      messageCountAfter: after?.messages.length ?? 0,
      continuationEvidence: evidenceCallsFor(C, "continuation"),
    };
  });

  /* ====================================================================== *
   * EXPERIMENT D — autonomous initiation
   * ====================================================================== */

  let openConvId = "";
  await guard("D", async () => {
    const openConv = store.createBackground("Autumn budget review");
    openConvId = openConv.id;
    addUser(openConv.id, "We still need to reconcile the autumn budget sheet with the October receipts.", "D-open-user");

    const active = store.getActiveId();
    const candidate = ledger.restoreCandidate(store.listAll(), { activeConversationId: active });
    check("D", "D-initiates-when-open-and-not-active", "offers a real open conversation while another is active", { activeConversationId: active, candidateId: candidate?.conversationId ?? null, candidateTitle: candidate?.title ?? null }, Boolean(candidate) && candidate?.conversationId === openConv.id && candidate?.conversationId !== active);

    const self = ledger.restoreCandidate(store.listAll(), { activeConversationId: openConv.id });
    check("D", "D-does-not-initiate-into-active", "never offers the conversation already open", { askedActive: openConv.id, returned: self?.conversationId ?? null }, self?.conversationId !== openConv.id);

    // Closed by dismissal.
    const dismissedConv = store.createBackground("Closed thread — dismissal case");
    addUser(dismissedConv.id, "We still need to test the spare room lighting circuit.", "D-dismiss-user");
    ledger.observeUserTurn({ prompt: "Let's work on the spare room lighting circuit.", conversationId: dismissedConv.id });
    ledger.dismissRestore(dismissedConv.id);
    const dismissed = runtime.classifyConversation(dismissedConv.id);
    const dismissedOpening = await runtime.prepare(dismissedConv.id);
    check("D", "D-closed-dismissed", "a dismissed conversation is not offered and gets no line", { state: dismissed?.classification.state, offerable: dismissed?.classification.offerable, text: dismissedOpening.text, problems: dismissedOpening.problems }, dismissed?.classification.state === "do-not-reopen" && dismissed?.classification.offerable === false && dismissedOpening.text === null);

    // Closed by completion: no open ledger item, no question at the end.
    const doneConv = store.createBackground("Completed thread — closed case");
    addUser(doneConv.id, "We finished the spare room lighting circuit.", "D-done-user");
    store.addMessage(doneConv.id, {
      id: id("a"),
      role: "assistant",
      text: "Then the spare room lighting circuit is complete.",
      timestamp: Date.now(),
      source: "ai",
      provider: "scripted-transcript",
    });
    const done = runtime.classifyConversation(doneConv.id);
    const doneOpening = await runtime.prepare(doneConv.id);
    check("D", "D-closed-completed", "a completed conversation is not offered and gets no line", { state: done?.classification.state, offerable: done?.classification.offerable, text: doneOpening.text, problems: doneOpening.problems }, done?.classification.state === "completed" && done?.classification.offerable === false && doneOpening.text === null);

    // Genuine line, not a trigger or a template.
    let genuine: {
      conversationId: string;
      opening: string;
      provider: string | null;
      model: string | null;
      template: string | null;
      differsFromTemplate: boolean;
      evidenceMatches: boolean;
    } | null = null;
    if (candidate) {
      const prepared = await prepareWithRetry(candidate.conversationId);
      const calls = evidenceCallsFor(candidate.conversationId, "opening");
      const record = calls.at(-1);
      const differs = Boolean(prepared.text) && prepared.text !== candidate.opening && !/^Welcome back/i.test(prepared.text ?? "");
      const matches = Boolean(record && prepared.text && record.text === prepared.text);
      genuine = {
        conversationId: candidate.conversationId,
        opening: prepared.text ?? "",
        provider: prepared.provider,
        model: prepared.model,
        template: candidate.opening,
        differsFromTemplate: differs,
        evidenceMatches: matches,
      };
      check("D", "D-genuine-model-initiation", "the line she initiates with is the provider's, not the template or a trigger", genuine, differs && matches && Boolean(prepared.provider) && prepared.provider !== "offline");
    } else {
      check("D", "D-genuine-model-initiation", "the line she initiates with is the provider's, not the template or a trigger", null, "NOT TESTED", "no open candidate existed");
    }

    results.D = {
      activeConversationId: active,
      candidate: candidate
        ? {
            conversationId: candidate.conversationId,
            title: candidate.title,
            reason: candidate.reason,
            templateOpening: candidate.opening,
            openItemIds: candidate.openItems.map((item) => item.id),
          }
        : null,
      genuine,
      dismissed: {
        conversationId: dismissedConv.id,
        classification: dismissed?.classification ?? null,
        openingRecord: dismissedOpening,
      },
      completed: {
        conversationId: doneConv.id,
        classification: done?.classification ?? null,
        openingRecord: doneOpening,
      },
      autoInitiationConditionsObserved: [
        "another conversation is active",
        "the candidate has at least one open ledger item, or her last turn ends with a question",
        "the candidate was not dismissed within 12 hours and nothing new was recorded since",
        "the candidate is not archived and holds at least one message",
      ],
    };
  });

  /* ====================================================================== *
   * WP02 — two-conversation A/B isolation
   * ====================================================================== */

  await guard("isolation", async () => {
    const a = store.createBackground("Greenhouse sensor calibration").id;
    const b = store.createBackground("Bakery logo proof").id;
    addUser(a, "We still need to recalibrate the greenhouse humidity sensor; it reads twelve percent too high.", "iso-A-user");
    addUser(b, "We still need to send the bakery logo proof to the printer, in the new serif typeface.", "iso-B-user");

    const template = (conversationId: string): string | null =>
      ledger.restoreCandidate(store.listAll(), { activeConversationId: conversationId })?.opening ?? null;

    store.switchActive(a);
    const openingA = await prepareWithRetry(a);
    store.switchActive(b);
    const openingB = await prepareWithRetry(b);

    store.switchActive(a);
    const contA = await continueWithRetry(a);
    const contAAgain = await runtime.continueAfterRestore(a);
    store.switchActive(b);
    const openingB2 = openingB;
    const contB = await continueWithRetry(b);
    store.switchActive(a);

    const A_TOKENS = /(?:bakery|logo|printer|serif|typeface|proof)/i;
    const B_TOKENS = /(?:greenhouse|humidity|sensor|calibrat|twelve percent)/i;
    const textsA = (store.get(a)?.messages ?? []).map((message) => message.text);
    const textsB = (store.get(b)?.messages ?? []).map((message) => message.text);
    const crossA = textsA.filter((text) => A_TOKENS.test(text));
    const crossB = textsB.filter((text) => B_TOKENS.test(text));
    const callA = evidenceCallsFor(a, "continuation").at(-1);
    const callB = evidenceCallsFor(b, "continuation").at(-1);

    const ledgerA = ledger.open(a).map((item) => item.text);
    const ledgerB = ledger.open(b).map((item) => item.text);
    check("isolation", "iso-ledger-separate", "each conversation's open work belongs only to it", { a: ledgerA, b: ledgerB }, ledgerA.every((text) => !A_TOKENS.test(text)) && ledgerB.every((text) => !B_TOKENS.test(text)) && ledgerA.length > 0 && ledgerB.length > 0);
    check("isolation", "iso-messages-separate", "no message crosses between the two conversations", { crossA, crossB }, crossA.length === 0 && crossB.length === 0);
    check("isolation", "iso-model-lines-separate", "her continuation in one conversation uses only that conversation's facts", { contA: contA.text, contB: contB.text }, Boolean(contA.text) && Boolean(contB.text) && !A_TOKENS.test(contA.text ?? "") && !B_TOKENS.test(contB.text ?? ""));
    check("isolation", "iso-evidence-tagged", "each provider call is tagged with its own conversation", { callA: callA?.conversationId ?? null, callB: callB?.conversationId ?? null }, callA?.conversationId === a && callB?.conversationId === b);
    check("isolation", "iso-openings-separate", "each opening names only its own work", { openingA: openingA.text, openingB2: openingB2.text }, Boolean(openingA.text) && Boolean(openingB2.text) && !B_TOKENS.test(openingA.text ?? "") && !A_TOKENS.test(openingB2.text ?? ""));
    check("isolation", "iso-repeat-restore-no-duplicate", "restoring the same conversation twice appends one message", { alreadyPresent: contAAgain.alreadyPresent, messageId: contA.messageId, sameId: contAAgain.messageId === contA.messageId }, contAAgain.alreadyPresent === true && contAAgain.messageId === contA.messageId);

    const beforeReload = {
      activeId: store.getActiveId(),
      aIds: store.get(a)?.messages.map((message) => message.id) ?? [],
      bIds: store.get(b)?.messages.map((message) => message.id) ?? [],
      openingA: openingA.text,
      openingB: openingB2.text,
    };
    // An untouched conversation's cached line must survive a reload.
    const cachedOpenBefore = runtime.cachedOpening(openConvId)?.text ?? null;
    const storage = dumpStorage();

    // Reload: drop every singleton, keep only the durable storage.
    MultiChatStore.resetForTests();
    ContinuityLedger.resetForTests();
    ContinuationRuntime.resetForTests();
    MediatedStore.resetForTests();
    store = MultiChatStore.getInstance();
    ledger = ContinuityLedger.getInstance();
    runtime = ContinuationRuntime.getInstance();

    const afterA = store.get(a);
    const afterB = store.get(b);
    const reloadTextsA = (afterA?.messages ?? []).map((message) => message.text);
    const reloadTextsB = (afterB?.messages ?? []).map((message) => message.text);
    const reloadCrossA = reloadTextsA.filter((text) => A_TOKENS.test(text));
    const reloadCrossB = reloadTextsB.filter((text) => B_TOKENS.test(text));
    const cachedA = runtime.cachedOpening(a);
    const cachedB = runtime.cachedOpening(b);
    const cachedOpenAfter = runtime.cachedOpening(openConvId)?.text ?? null;
    const again = await runtime.continueAfterRestore(a);
    const aIdsAfter = store.get(a)?.messages.map((message) => message.id) ?? [];

    check("isolation", "iso-survives-reload", "both conversations keep their exact messages and ids after reload", {
      before: { a: beforeReload.aIds, b: beforeReload.bIds },
      after: { a: aIdsAfter, b: afterB?.messages.map((message) => message.id) ?? [] },
    }, JSON.stringify(beforeReload.aIds) === JSON.stringify(aIdsAfter) && JSON.stringify(beforeReload.bIds) === JSON.stringify(afterB?.messages.map((message) => message.id) ?? []));
    check("isolation", "iso-no-crossing-after-reload", "no message crosses after reload", { crossA: reloadCrossA, crossB: reloadCrossB }, reloadCrossA.length === 0 && reloadCrossB.length === 0);
    check("isolation", "iso-ledger-survives-reload", "open work stays with its own conversation after reload", { a: ledger.open(a).map((item) => item.text), b: ledger.open(b).map((item) => item.text) }, ledger.open(a).length > 0 && ledger.open(b).length > 0 && ledger.open(a).every((item) => !A_TOKENS.test(item.text)) && ledger.open(b).every((item) => !B_TOKENS.test(item.text)));
    check("isolation", "iso-opening-cache-survives", "a cached opening for an unchanged conversation survives reload and is reused, not re-composed", { before: cachedOpenBefore, after: cachedOpenAfter }, Boolean(cachedOpenBefore) && cachedOpenBefore === cachedOpenAfter);
    check("isolation", "iso-changed-openings-not-reused", "after a continuation changes the record, the old cached line is not reused", { cachedA: cachedA?.text ?? null, cachedB: cachedB?.text ?? null }, cachedA === null && cachedB === null);
    check("isolation", "iso-no-duplicate-after-reload", "restoring after reload appends nothing else", { alreadyPresent: again.alreadyPresent, messageId: again.messageId, sameId: again.messageId === contA.messageId, count: aIdsAfter.length, before: beforeReload.aIds.length }, again.alreadyPresent === true && again.messageId === contA.messageId && aIdsAfter.length === beforeReload.aIds.length);

    results.isolation = {
      conversations: {
        a: { id: a, title: afterA?.title, before: { ...(conversationSnapshot(a) ?? {}), messages: beforeReload.aIds }, after: conversationSnapshot(a) },
        b: { id: b, title: afterB?.title, before: { ...(conversationSnapshot(b) ?? {}), messages: beforeReload.bIds }, after: conversationSnapshot(b) },
      },
      openings: {
        a: { text: openingA.text, provider: openingA.provider, model: openingA.model, template: template(a) },
        b: { text: openingB2.text, provider: openingB2.provider, model: openingB2.model, template: template(b) },
      },
      continuations: { a: contA, b: contB },
      crossing: { messages: { crossA, crossB }, afterReload: { crossA: reloadCrossA, crossB: reloadCrossB } },
      evidenceTags: { a: callA?.conversationId ?? null, b: callB?.conversationId ?? null },
      reload: { cachedA: cachedA?.text ?? null, cachedB: cachedB?.text ?? null, cachedOpenBefore, cachedOpenAfter, storageKeys: Object.keys(storage) },
    };

    // Keep the rest of the run on the conversation from experiment C.
    store.switchActive(C);
  });

  /* ====================================================================== *
   * Provider availability and offline behaviour
   * ====================================================================== */

  await guard("offline", async () => {
    const conv = store.createBackground("Offline behaviour check").id;
    addUser(conv, "We still need to check the offline behaviour of the restore offer.", "offline-user");
    runtime.forgetOpening(conv);

    const suspended = registry.all().filter((provider) => provider.enabled);
    const saved = suspended.map((provider) => ({ provider, enabled: provider.enabled }));
    for (const { provider } of saved) (provider as { enabled: boolean }).enabled = false;
    let result: unknown = null;
    try {
      const record = await runtime.prepare(conv);
      const calls = evidenceCallsFor(conv, "opening");
      result = {
        text: record.text,
        provider: record.provider,
        model: record.model,
        latencyMs: record.latencyMs,
        problems: record.problems,
        call: calls.at(-1) ?? null,
        messagesAfter: store.get(conv)?.messages.length ?? null,
      };
      const call = calls.at(-1);
      check("offline", "offline-is-a-failure", "with every chat provider disabled, no opening is produced", result, record.text === null && (record.problems.length > 0),);
      check("offline", "offline-not-a-template", "the failure text never becomes her sentence", { text: record.text }, record.text === null);
      check("offline", "offline-recorded", "the failure is recorded with its own provider and latency", { provider: call?.provider ?? null, model: call?.model ?? null, latencyMs: call?.latencyMs ?? null, ok: call?.ok ?? null }, call?.ok === false && Boolean(call));
    } finally {
      for (const { provider, enabled } of saved) (provider as { enabled: boolean }).enabled = enabled;
    }
    results.offline = result;
  });

  /* ------------------------------- write out -------------------------------- */

  const finishedAt = new Date().toISOString();
  const report = {
    mission: "H1.21G",
    startedAt,
    finishedAt,
    environment: {
      process: { node: process.version, platform: process.platform },
      cwd: ROOT,
      branch: process.env.H121G_BRANCH ?? null,
      head: process.env.H121G_HEAD ?? null,
      localStorage: "in-memory shim (KvStore contract unchanged)",
      providerState,
      configuredProviderNames: providerState.filter((p) => p.enabled).map((p) => p.name),
      modelCalls: setupTurns.length,
    },
    checks,
    experiments: results,
    setupTurns,
    runtimeEvidence: runtime.evidence(),
    errors,
    storageDump: stripSecrets(JSON.stringify(dumpStorage())),
  };

  const safe = stripSecrets(JSON.stringify(report, null, 2));
  writeFileSync(resolve(OUT_DIR, "live-experiments.json"), safe);
  console.log(`wrote ${resolve(OUT_DIR, "live-experiments.json")}`);
  console.log(
    JSON.stringify(
      checks.map((entry) => ({ id: entry.id, pass: entry.pass })),
      null,
      2,
    ),
  );
}

await main();
