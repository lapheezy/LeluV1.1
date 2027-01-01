/**
 * ==========================================================
 * LÉLU — CONTINUATION RUNTIME (H1.21F, WP01/WP02/WP04)
 *
 * The bridge between the restore offer and her real model.
 *
 * WHAT IT DOES
 *
 *   prepare(conversationId)        classify the thread, quote the record,
 *                                  ask her model for an opening line.
 *   continueAfterRestore(id)       after "Yes, Restore": rebuild the thread,
 *                                  ask her model to continue it, and append
 *                                  her reply as a real assistant message.
 *
 * WHY A SEPARATE MODULE
 *
 * The offer is a React component and the model is not: a component that
 * called a provider on every render would call it every 500 ms. Everything
 * asynchronous, cached and idempotent lives here, so the component only
 * reads a result. It is also the module the experiment script can call in a
 * browser and in a process, which is how the same code path is verified.
 *
 * HONESTY RULES (hers, from the H1.21F proposal)
 *
 *   • no template line: if the model fails, there is no opening;
 *   • no fake transcript: the continuation is a message her model wrote,
 *     appended once, with the provider and model recorded;
 *   • no silent write: `No, Not now` never reaches this module's write path.
 * ==========================================================
 */

import MultiChatStore, { type ChatConversation } from "../../../../core/multichat/MultiChatStore";
import ContinuityLedger from "../../../../core/conversation/ContinuityLedger";
import ConceptMemory from "../../../../core/learning/ConceptMemory";
import MediatedStore from "../../../../core/persistence/MediatedStore";
import ProjectStore from "../../../../core/projects/ProjectStore";
import {
  classify,
  composeLine,
  groundingFor,
  type Classification,
  type ComposeResult,
  type Grounding,
} from "../../../../core/conversation/OpeningComposer";

const OPENING_KEY = "h1.21f.openings.v1";
const EVIDENCE_KEY = "h1.21f.evidence.v1";
const MAX_EVIDENCE = 60;

export interface ProviderCallRecord {
  at: number;
  purpose: "opening" | "continuation";
  conversationId: string;
  state: string;
  provider: string | null;
  model: string | null;
  latencyMs: number | null;
  usage: unknown;
  attempts: number;
  ok: boolean;
  problems: string[];
  text: string | null;
  /** The exact facts the model was allowed to use. */
  facts: string[];
  historyChars: number;
}

export interface OpeningRecord {
  conversationId: string;
  /** Changes when the record changes, so a stale line is never shown. */
  fingerprint: string;
  text: string | null;
  provider: string | null;
  model: string | null;
  latencyMs: number | null;
  state: string;
  reason: string;
  at: number;
  problems: string[];
}

export interface ContinuationResult {
  ok: boolean;
  conversationId: string;
  messageId: string | null;
  text: string | null;
  provider: string | null;
  model: string | null;
  latencyMs: number | null;
  /** True when the same continuation was already in the conversation. */
  alreadyPresent: boolean;
  problems: string[];
}

interface OpeningCache {
  version: 1;
  records: Record<string, OpeningRecord>;
}

interface EvidenceCache {
  version: 1;
  calls: ProviderCallRecord[];
}

/** The ledger item state that makes a cached line stale. */
function fingerprintOf(conversation: ChatConversation, openItems: ReadonlyArray<{ id: string; updatedAt: number }>, dismissedAt: number | null): string {
  const last = conversation.messages[conversation.messages.length - 1];
  return [
    conversation.id,
    conversation.updatedAt,
    conversation.messages.length,
    last?.id ?? "none",
    openItems.map((item) => `${item.id}:${item.updatedAt}`).sort().join(","),
    dismissedAt ?? "none",
  ].join("|");
}

function projectFor(conversation: ChatConversation | undefined): { name: string; items: Array<{ kind: string }> } | null {
  if (!conversation?.projectId) return null;
  try {
    const project = ProjectStore.getInstance().get(conversation.projectId);
    if (!project) return null;
    return { name: project.name, items: project.items.map((item) => ({ kind: item.kind })) };
  } catch {
    return null;
  }
}

export default class ContinuationRuntime {
  private static instance: ContinuationRuntime | null = null;

  private readonly store = MediatedStore.getInstance();
  private readonly pending = new Map<string, Promise<OpeningRecord>>();
  /** One continuation per conversation at a time; a second caller awaits it. */
  private readonly continuing = new Map<string, Promise<ContinuationResult>>();

  public static getInstance(): ContinuationRuntime {
    if (!ContinuationRuntime.instance) ContinuationRuntime.instance = new ContinuationRuntime();
    return ContinuationRuntime.instance;
  }

  public static resetForTests(): void {
    ContinuationRuntime.instance = null;
  }

  /* ----------------------------- classification ----------------------------- */

  public classifyConversation(conversationId: string): { classification: Classification; grounding: Grounding; fingerprint: string } | null {
    const conversation = MultiChatStore.getInstance().get(conversationId);
    if (!conversation) return null;
    const ledger = ContinuityLedger.getInstance();
    const openItems = ledger.open(conversationId);
    const dismissedAt = ledger.dismissedAt(conversationId);
    const project = projectFor(conversation);
    const classification = classify({
      conversation: conversation as unknown as Parameters<typeof classify>[0]["conversation"],
      openItems,
      dismissedAt,
      project,
    });
    let learned: Array<{ term: string; meaning: string }> = [];
    try {
      learned = ConceptMemory.getInstance()
        .taughtByUser()
        .filter((concept) => Boolean(concept.meaning))
        .map((concept) => ({ term: concept.display || concept.term, meaning: concept.meaning }));
    } catch {
      learned = [];
    }
    const grounding = groundingFor(
      {
        conversation: conversation as unknown as Parameters<typeof classify>[0]["conversation"],
        openItems,
        dismissedAt,
        project,
      },
      classification,
      learned,
      { projectName: project?.name ?? null },
    );
    return { classification, grounding, fingerprint: fingerprintOf(conversation, openItems, dismissedAt) };
  }

  /* -------------------------------- opening -------------------------------- */

  private readOpenings(): OpeningCache {
    const stored = this.store.get<OpeningCache>(OPENING_KEY);
    if (stored?.version === 1 && stored.records && typeof stored.records === "object") return stored;
    return { version: 1, records: {} };
  }

  private writeOpenings(cache: OpeningCache): void {
    try {
      this.store.set(OPENING_KEY, cache);
    } catch {
      // A cache miss costs one model call; it must never cost the interface.
    }
  }

  /** The cached opening for this exact record state, if one exists. */
  public cachedOpening(conversationId: string): OpeningRecord | null {
    const record = this.readOpenings().records[conversationId];
    if (!record) return null;
    const current = this.classifyConversation(conversationId);
    if (!current || current.fingerprint !== record.fingerprint) return null;
    return record;
  }

  /**
   * Ask her model for an opening line, once per conversation state.
   * Concurrent callers share one call.
   */
  public async prepare(conversationId: string): Promise<OpeningRecord> {
    const cached = this.cachedOpening(conversationId);
    if (cached) return cached;
    const running = this.pending.get(conversationId);
    if (running) return running;
    const work = this.composeOpening(conversationId).finally(() => this.pending.delete(conversationId));
    this.pending.set(conversationId, work);
    return work;
  }

  private async composeOpening(conversationId: string): Promise<OpeningRecord> {
    const current = this.classifyConversation(conversationId);
    if (!current) throw new Error(`No conversation ${conversationId} to open.`);
    const { classification, grounding, fingerprint } = current;
    if (!classification.offerable) {
      const record: OpeningRecord = {
        conversationId,
        fingerprint,
        text: null,
        provider: null,
        model: null,
        latencyMs: null,
        state: classification.state,
        reason: classification.reason,
        at: Date.now(),
        problems: ["not offerable"],
      };
      return record;
    }

    let result: ComposeResult;
    try {
      result = await composeLine(grounding, async ({ instruction }) => {
        const { default: AIService } = await import("../../../../core/AIService");
        return AIService.getInstance().speakInConversation({
          instruction,
          conversationId,
          purpose: "opening",
        });
      }, "opening");
    } catch (error) {
      result = {
        ok: false,
        text: null,
        provider: null,
        model: null,
        latencyMs: null,
        usage: null,
        problems: [error instanceof Error ? error.message : String(error)],
        attempts: 1,
      };
    }

    const record: OpeningRecord = {
      conversationId,
      fingerprint,
      text: result.text,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      state: classification.state,
      reason: classification.reason,
      at: Date.now(),
      problems: result.problems,
    };
    this.recordCall({
      at: record.at,
      purpose: "opening",
      conversationId,
      state: classification.state,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      usage: result.usage,
      attempts: result.attempts,
      ok: result.ok,
      problems: result.problems,
      text: result.text,
      facts: grounding.facts,
      historyChars: grounding.historyChars,
    });
    if (result.ok) {
      const cache = this.readOpenings();
      cache.records[conversationId] = record;
      this.writeOpenings(cache);
    }
    return record;
  }

  /** Forget a cached line, so the next prepare() really asks the model. */
  public forgetOpening(conversationId: string): void {
    const cache = this.readOpenings();
    delete cache.records[conversationId];
    this.writeOpenings(cache);
  }

  /* ------------------------------ continuation ----------------------------- */

  /**
   * After "Yes, Restore". The conversation is already active. Her model reads
   * the real thread and writes the next thing she says; it is appended ONCE,
   * with a stable id, so a re-render or a second press cannot duplicate it.
   */
  public async continueAfterRestore(conversationId: string): Promise<ContinuationResult> {
    const running = this.continuing.get(conversationId);
    if (running) {
      const result = await running;
      return { ...result, alreadyPresent: true };
    }
    const work = this.continueAfterRestoreOnce(conversationId).finally(() => this.continuing.delete(conversationId));
    this.continuing.set(conversationId, work);
    return work;
  }

  private async continueAfterRestoreOnce(conversationId: string): Promise<ContinuationResult> {
    const store = MultiChatStore.getInstance();
    const conversation = store.get(conversationId);
    if (!conversation) {
      return {
        ok: false,
        conversationId,
        messageId: null,
        text: null,
        provider: null,
        model: null,
        latencyMs: null,
        alreadyPresent: false,
        problems: ["conversation not found"],
      };
    }
    // The id must be stable for the turn being continued, not for the whole
    // conversation. H1.21G measured the old form (`...-<last message id>`):
    // after a successful continuation the last message WAS the continuation,
    // so a second restore computed a different id and appended again
    // (3 messages became 5). Anchoring to the last real turn keeps the id
    // the same on every retry, so the duplicate check below wins.
    const lastRealTurn = [...conversation.messages]
      .reverse()
      .find((message) => !message.id.startsWith("h121f-cont-"));
    const messageId = `h121f-cont-${conversationId}-${lastRealTurn?.id ?? "empty"}`;
    const existing = conversation.messages.find((message) => message.id === messageId);
    if (existing) {
      return {
        ok: true,
        conversationId,
        messageId,
        text: existing.text,
        provider: existing.provider ?? null,
        model: null,
        latencyMs: null,
        alreadyPresent: true,
        problems: [],
      };
    }

    // A continuation already written after this turn is the same turn: one
    // reply per real turn. This also covers a stored id from before the
    // anchor fix, so an upgraded conversation cannot gain one more reply.
    const anchorIndex = lastRealTurn ? conversation.messages.indexOf(lastRealTurn) : -1;
    const legacy = conversation.messages
      .slice(anchorIndex + 1)
      .find((message) => message.role === "assistant" && message.id.startsWith(`h121f-cont-${conversationId}-`));
    if (legacy) {
      return {
        ok: true,
        conversationId,
        messageId: legacy.id,
        text: legacy.text,
        provider: legacy.provider ?? null,
        model: null,
        latencyMs: null,
        alreadyPresent: true,
        problems: [],
      };
    }

    const current = this.classifyConversation(conversationId);
    if (!current) {
      return {
        ok: false,
        conversationId,
        messageId: null,
        text: null,
        provider: null,
        model: null,
        latencyMs: null,
        alreadyPresent: false,
        problems: ["conversation could not be classified"],
      };
    }

    // The real thread, newest last, bounded so the instruction keeps room.
    const history = conversation.messages
      .filter((message) => message.text.trim().length > 0 && !message.id.startsWith("h121f-cont-"))
      .slice(-16)
      .map((message) => ({ role: message.role, content: message.text.slice(0, 1200) }));

    let result: ComposeResult;
    try {
      result = await composeLine(current.grounding, async ({ instruction }) => {
        const { default: AIService } = await import("../../../../core/AIService");
        return AIService.getInstance().speakInConversation({
          instruction,
          history,
          conversationId,
          purpose: "continuation",
        });
      }, "continuation");
    } catch (error) {
      result = {
        ok: false,
        text: null,
        provider: null,
        model: null,
        latencyMs: null,
        usage: null,
        problems: [error instanceof Error ? error.message : String(error)],
        attempts: 1,
      };
    }

    this.recordCall({
      at: Date.now(),
      purpose: "continuation",
      conversationId,
      state: current.classification.state,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      usage: result.usage,
      attempts: result.attempts,
      ok: result.ok,
      problems: result.problems,
      text: result.text,
      facts: current.grounding.facts,
      historyChars: current.grounding.historyChars,
    });

    if (!result.ok || !result.text) {
      return {
        ok: false,
        conversationId,
        messageId: null,
        text: null,
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
        alreadyPresent: false,
        problems: result.problems,
      };
    }

    const receipt = store.addMessage(conversationId, {
      id: messageId,
      role: "assistant",
      text: result.text,
      timestamp: Date.now(),
      source: "ai",
      provider: result.provider ?? undefined,
    });
    if (!receipt) {
      return {
        ok: false,
        conversationId,
        messageId: null,
        text: result.text,
        provider: result.provider,
        model: result.model,
        latencyMs: result.latencyMs,
        alreadyPresent: false,
        problems: ["the message store refused the write"],
      };
    }

    return {
      ok: true,
      conversationId,
      messageId,
      text: result.text,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      alreadyPresent: false,
      problems: [],
    };
  }

  /* -------------------------------- evidence ------------------------------- */

  private readEvidence(): EvidenceCache {
    const stored = this.store.get<EvidenceCache>(EVIDENCE_KEY);
    if (stored?.version === 1 && Array.isArray(stored.calls)) return stored;
    return { version: 1, calls: [] };
  }

  private recordCall(call: ProviderCallRecord): void {
    try {
      const cache = this.readEvidence();
      cache.calls = [...cache.calls, call].slice(-MAX_EVIDENCE);
      this.store.set(EVIDENCE_KEY, cache);
      if (typeof window !== "undefined") {
        (window as unknown as { __H121F_EVIDENCE__?: ProviderCallRecord[] }).__H121F_EVIDENCE__ = cache.calls;
      }
    } catch {
      // Evidence must never be the reason an opening fails.
    }
  }

  public evidence(): ProviderCallRecord[] {
    return this.readEvidence().calls;
  }

  public clearEvidence(): void {
    this.store.set(EVIDENCE_KEY, { version: 1, calls: [] } satisfies EvidenceCache);
    this.writeOpenings({ version: 1, records: {} });
  }
}
