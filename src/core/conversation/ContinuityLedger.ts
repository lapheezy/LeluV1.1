/**
 * ==========================================================
 * LÉLU — CONTINUITY LEDGER (H1.21E, WP03/WP04/WP05)
 *
 * The work a conversation is still carrying: objectives, promises,
 * deferred questions and decisions — each with its own state.
 *
 * WHY IT EXISTS
 *
 * MultiChatStore keeps the transcript, and SurfaceContinuity keeps a
 * topic bookmark. Neither keeps an *obligation*. H1.21D's audit found
 * the consequence: three instructions were given, the third was lost
 * after the unrelated turn, and a promised callback was not kept after
 * a restart. A message log cannot answer "what did we still have to do?"
 * because the answer is not a message; it is state.
 *
 * WHAT IT DOES NOT DO
 *
 * It does not store the conversation and it does not decide what LÉLU
 * says. It reads the user's sentences for explicit commitments and
 * objectives, stores them through the existing persistence surface, and
 * returns a short briefing that MemoryBridge adds to the turn context.
 * The model still decides how to use it.
 *
 * GROUNDING RULE
 *
 * Every item is a quote-shaped record of something the user said, with
 * the conversation that said it. The restore prompt names only items in
 * this ledger. An empty ledger means no offer — never an invented "we
 * were working on something".
 * ==========================================================
 */

import MediatedStore from "../persistence/MediatedStore";

export interface ContinuityStore {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): boolean;
  remove(key: string): void;
}

export type LedgerKind = "objective" | "commitment" | "deferred-question" | "decision";
export type LedgerStatus = "open" | "done" | "dropped";

export interface LedgerItem {
  id: string;
  kind: LedgerKind;
  text: string;
  status: LedgerStatus;
  conversationId: string | null;
  createdAt: number;
  updatedAt: number;
  /** A promise whose point is to survive leaving the conversation. */
  deferred: boolean;
}

interface LedgerState {
  version: 1;
  items: LedgerItem[];
  /** The item being worked on, per conversation. */
  active: Record<string, string>;
  /** Restore prompts dismissed by the person. Never a deletion. */
  dismissed: Record<string, number>;
}

const KEY = "h1.21e.continuity.v1";
const MAX_ITEMS = 200;

/** A conversation shape this ledger needs; MultiChatStore's fits. */
export interface ConversationLike {
  id: string;
  title: string;
  messages: ReadonlyArray<{ role: string; text: string; timestamp: number }>;
  updatedAt: number;
  archived?: boolean;
}

export interface RestoreCandidate {
  conversationId: string;
  title: string;
  openItems: LedgerItem[];
  lastTouchedAt: number;
  /** Why this is offered, in words that cite the record. */
  reason: string;
  /** A grounded opening line. Never composed from anything but the items. */
  opening: string;
}

function ids(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanList(raw: string): string[] {
  return raw
    .replace(/\s+and\s+/gi, ", ")
    .split(/[,;]/)
    .map((part) => part.trim().replace(/^(?:and|also)\s+/i, "").replace(/[.!?]+$/, ""))
    .filter((part) => part.length >= 3)
    .slice(0, 6);
}

export default class ContinuityLedger {
  private static instance: ContinuityLedger | null = null;

  private readonly store: ContinuityStore;
  private state: LedgerState;

  private constructor(store: ContinuityStore = MediatedStore.getInstance()) {
    this.store = store;
    const stored = store.get<Partial<LedgerState>>(KEY);
    this.state = {
      version: 1,
      items:
        stored?.version === 1 && Array.isArray(stored.items)
          ? stored.items.filter(
              (item): item is LedgerItem =>
                Boolean(item) && typeof item.text === "string" && typeof item.createdAt === "number",
            )
          : [],
      active:
        stored?.version === 1 && stored.active && typeof stored.active === "object"
          ? (stored.active as Record<string, string>)
          : {},
      dismissed:
        stored?.version === 1 && stored.dismissed && typeof stored.dismissed === "object"
          ? (stored.dismissed as Record<string, number>)
          : {},
    };
  }

  public static getInstance(): ContinuityLedger {
    if (!ContinuityLedger.instance) ContinuityLedger.instance = new ContinuityLedger();
    return ContinuityLedger.instance;
  }

  /** A separate runtime (another process) over its own durable store. */
  public static create(store: ContinuityStore): ContinuityLedger {
    return new ContinuityLedger(store);
  }

  public static resetForTests(): void {
    ContinuityLedger.instance = null;
  }

  private persist(): void {
    if (this.state.items.length > MAX_ITEMS) {
      const closed = this.state.items
        .filter((item) => item.status !== "open")
        .sort((a, b) => a.updatedAt - b.updatedAt);
      const remove = new Set(closed.slice(0, Math.max(0, this.state.items.length - MAX_ITEMS)).map((item) => item.id));
      this.state.items = this.state.items.filter((item) => !remove.has(item.id));
    }
    try {
      this.store.set(KEY, this.state);
    } catch {
      // Continuity must never be the reason a turn fails.
    }
  }

  private add(
    kind: LedgerKind,
    text: string,
    conversationId: string | null,
    at: number,
    deferred = false,
  ): LedgerItem | null {
    const clean = text.trim().replace(/^that\s+/i, "").replace(/[.!?]+$/, "").trim();
    if (clean.length < 3) return null;
    // One sentence can match two forms ("…remind me that we still need to X"
    // matches both the promise rule and the "still need to" rule). The same
    // work must not appear twice in the offer, so an open item that contains
    // or is contained by this text, in the same conversation, is the same item.
    const lower = clean.toLowerCase();
    const duplicate = this.state.items.find((item) => {
      if (item.conversationId !== conversationId || item.status !== "open") return false;
      const existing = item.text.toLowerCase();
      const sameText =
        existing === lower ||
        (existing.length >= 12 && lower.includes(existing)) ||
        (lower.length >= 12 && existing.includes(lower));
      if (!sameText) return false;
      // Different kinds are only merged when one text contains the other;
      // two genuinely different objectives that share a phrase are kept.
      return item.kind === kind || (existing.length >= 12 && lower.includes(existing)) || (lower.length >= 12 && existing.includes(lower));
    });
    if (duplicate) {
      duplicate.updatedAt = at;
      return duplicate;
    }
    const item: LedgerItem = {
      id: ids(),
      kind,
      text: clean,
      status: "open",
      conversationId,
      createdAt: at,
      updatedAt: at,
      deferred,
    };
    this.state.items.push(item);
    return item;
  }

  public all(conversationId?: string | null): LedgerItem[] {
    return this.state.items
      .filter((item) => (conversationId ? item.conversationId === conversationId : true))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public open(conversationId?: string | null): LedgerItem[] {
    return this.all(conversationId).filter((item) => item.status === "open");
  }

  public markDone(itemId: string, at = Date.now()): boolean {
    const item = this.state.items.find((entry) => entry.id === itemId);
    if (!item) return false;
    item.status = "done";
    item.updatedAt = at;
    this.persist();
    return true;
  }

  public markDropped(itemId: string, at = Date.now()): boolean {
    const item = this.state.items.find((entry) => entry.id === itemId);
    if (!item) return false;
    item.status = "dropped";
    item.updatedAt = at;
    this.persist();
    return true;
  }

  /** "No, not now": remember the refusal; nothing is deleted or changed. */
  public dismissRestore(conversationId: string, at = Date.now()): void {
    this.state.dismissed[conversationId] = at;
    this.persist();
  }

  /** They want it offered again. */
  public undoDismiss(conversationId: string): void {
    if (this.state.dismissed[conversationId] === undefined) return;
    delete this.state.dismissed[conversationId];
    this.persist();
  }

  public dismissedAt(conversationId: string): number | null {
    return this.state.dismissed[conversationId] ?? null;
  }

  /**
   * Read one user turn. Only explicit forms are recorded; a sentence that
   * merely mentions work is not turned into an obligation.
   */
  public observeUserTurn(input: {
    prompt: string;
    conversationId?: string | null;
    at?: number;
  }): LedgerItem[] {
    const prompt = (input.prompt ?? "").trim();
    if (!prompt) return [];
    const at = input.at ?? Date.now();
    const conversationId = input.conversationId ?? null;
    const convKey = conversationId ?? "unscoped";
    const created: LedgerItem[] = [];
    let changed = false;

    // 1. A numbered plan: "I want to work on three things: A, B, and C."
    const plan = /(?:want|need|plan)\s+to\s+(?:work on|do|handle|improve)\s+(?:\w+\s+)?things\s*:\s*(.+)/i.exec(prompt);
    if (plan) {
      for (const text of cleanList(plan[1] ?? "")) {
        const item = this.add("objective", text, conversationId, at);
        if (item) created.push(item);
      }
      if (created.length > 0) changed = true;
    }

    // 2. An explicit promise or deferred call to action.
    const promise =
      /when\s+we\s+(?:return|come back|next (?:talk|meet|time))[^,.]*,\s*remind\s+me\s+(?:that|to)\s+(.+)/i.exec(prompt) ??
      /remind\s+me\s+(?:that|to)\s+(.+)/i.exec(prompt) ??
      /(?:don'?t|do not)\s+(?:forget|let me forget)\s+(?:that|to)?\s*(.+)/i.exec(prompt);
    if (promise) {
      const item = this.add("commitment", promise[1] ?? "", conversationId, at, true);
      if (item) {
        created.push(item);
        changed = true;
      }
    }

    // 3. A still-open obligation stated in the present tense.
    const stillNeed = /(?:we|i)\s+still\s+need\s+to\s+(.+)/i.exec(prompt);
    if (stillNeed) {
      const item = this.add("objective", stillNeed[1] ?? "", conversationId, at, true);
      if (item) {
        created.push(item);
        changed = true;
      }
    }

    // 4. A decision the user makes about the work.
    const decision = /^(?:let'?s|we will|we'?ll|i'?ll|we should)\s+(?:use|go with|switch to|keep|do)\s+(.+)/i.exec(prompt);
    if (decision) {
      const item = this.add("decision", decision[1] ?? "", conversationId, at);
      if (item) {
        created.push(item);
        changed = true;
      }
    }

    // 5. Which open item is being worked on now.
    //
    // "Let's discuss X" only SELECTS existing work: discussing something
    // unrelated must not create an objective. "Let's work on X" may start a
    // new one, because naming a task to do is a commitment to do it.
    const discuss = /(?:let'?s|we should|i want to)\s+(?:discuss|talk about|start with|begin with)\s+(.+?)(?:\s+first)?[.!?]/i.exec(prompt);
    const startWork = /(?:let'?s|we should|i want to)\s+(?:work on|start|begin)\s+(.+?)[.!?]/i.exec(prompt);
    const chosen = discuss?.[1] ? cleanList(discuss[1])[0] : startWork?.[1] ? cleanList(startWork[1])[0] : "";
    if (chosen && chosen.length >= 3 && !plan) {
      const subject = chosen.toLowerCase().replace(/^the\s+/, "");
      const placeholder = /^(?:something|anything|this|that|it|other things|unrelated)\b/.test(subject);
      const match = placeholder
        ? undefined
        : this.state.items.find(
            (item) =>
              item.conversationId === conversationId &&
              item.status === "open" &&
              item.text.toLowerCase().includes(subject),
          );
      if (match) {
        this.state.active[convKey] = match.id;
        match.updatedAt = at;
        changed = true;
      } else if (startWork && !placeholder) {
        // A task named without being planned is still work being started.
        const item = this.add("objective", chosen, conversationId, at);
        if (item) {
          this.state.active[convKey] = item.id;
          created.push(item);
          changed = true;
        }
      }
    }

    // 6. Completion closes work. "Done" closes only what is active here, so
    // an unrelated conversation's objectives are untouched.
    if (/(?:^|[.!?]\s*)(?:that'?s|it'?s|we'?re)\s+(?:done|finished|complete|completed)\b/i.test(prompt)) {
      const activeId = this.state.active[convKey];
      const targets = activeId
        ? this.state.items.filter((item) => item.id === activeId && item.status === "open")
        : this.open(conversationId);
      for (const item of targets) {
        item.status = "done";
        item.updatedAt = at;
        changed = true;
      }
      if (targets.length > 0) delete this.state.active[convKey];
    }
    const finished = /we\s+(?:finished|completed|are done with)\s+(?:the\s+)?(.+)/i.exec(prompt);
    if (finished) {
      const subject = cleanList(finished[1] ?? "")[0]?.toLowerCase() ?? "";
      for (const item of this.open(conversationId)) {
        if (subject.length >= 3 && item.text.toLowerCase().includes(subject)) {
          item.status = "done";
          item.updatedAt = at;
          changed = true;
        }
      }
    }

    if (changed) this.persist();
    return created;
  }

  /** The short, per-turn briefing. Open obligations only. */
  public briefingFor(conversationId: string | null | undefined, limit = 5): string | null {
    const open = this.open(conversationId ?? undefined).filter((item) => item.status === "open");
    // A promise made in an earlier conversation is explicitly meant to survive
    // leaving it. A conversation's objectives are NOT carried this way, so a
    // new conversation does not inherit another conversation's work.
    const carried = this.carriedAcross(conversationId).filter((item) => item.deferred);
    if (open.length === 0 && carried.length === 0) return null;
    const activeId = conversationId ? this.state.active[conversationId] : undefined;
    const lines = open.slice(0, limit).map((item) => {
      const active = item.id === activeId ? " (being worked on now)" : "";
      const deferred = item.deferred ? " (promised for later)" : "";
      return `- ${item.kind}: ${item.text}${active}${deferred}`;
    });
    const carriedLines = carried
      .slice(0, 3)
      .map((item) => `- promise from an earlier conversation: ${item.text}`);
    return [
      "## Open Work",
      "Carry these forward. Do not ask the user to restate them.",
      ...lines,
      ...carriedLines,
    ].join("\n");
  }

  /** Objectives and promises from earlier conversations that are still open. */
  public carriedAcross(conversationId: string | null | undefined, limit = 4): LedgerItem[] {
    return this.state.items
      .filter((item) => item.status === "open" && item.conversationId !== conversationId)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit);
  }

  /** Open items from earlier conversations, for the start-of-session check. */
  public openElsewhere(conversationId: string | null | undefined): LedgerItem[] {
    return this.carriedAcross(conversationId, 20).filter((item) => item.deferred);
  }

  /**
   * The unfinished conversation to offer, or null.
   *
   * A conversation is unfinished only when it has an OPEN ledger item. A
   * finished one is never offered, and neither is one the person dismissed.
   */
  public restoreCandidate(
    conversations: ReadonlyArray<ConversationLike>,
    options: { activeConversationId?: string | null; now?: number } = {},
  ): RestoreCandidate | null {
    let best: RestoreCandidate | null = null;
    for (const conversation of conversations) {
      if (conversation.archived) continue;
      if (conversation.id === options.activeConversationId) continue;
      if (conversation.messages.length === 0) continue;
      const openItems = this.open(conversation.id);
      if (openItems.length === 0) continue;
      const lastTouchedAt = Math.max(
        conversation.updatedAt,
        ...openItems.map((item) => item.updatedAt),
      );
      if (!best || lastTouchedAt > best.lastTouchedAt) {
        const titles = openItems.slice(0, 3).map((item) => item.text);
        best = {
          conversationId: conversation.id,
          title: conversation.title,
          openItems,
          lastTouchedAt,
          reason:
            openItems.length === 1
              ? `One item is still open: ${titles[0]}.`
              : `${openItems.length} items are still open: ${titles.join("; ")}.`,
          opening: this.openingFor(conversation.title, openItems),
        };
      }
    }
    return best;
  }

  private openingFor(title: string, openItems: LedgerItem[]): string {
    const named = openItems.slice(0, 3).map((item) => item.text);
    const promise = openItems.find((item) => item.deferred);
    const parts = [`Welcome back. We were working on “${title}”.`];
    if (promise) {
      parts.push(`I still owe you this: ${promise.text}.`);
    }
    const rest = named.filter((text) => text !== promise?.text);
    if (rest.length === 1) parts.push(`One thing is still open: ${rest[0]}.`);
    if (rest.length > 1) parts.push(`Still open: ${rest.join("; ")}.`);
    return parts.join(" ");
  }

  public activeItem(conversationId: string): LedgerItem | null {
    const id = this.state.active[conversationId];
    return id ? this.state.items.find((item) => item.id === id) ?? null : null;
  }

  public reset(): void {
    this.state = { version: 1, items: [], active: {}, dismissed: {} };
    this.persist();
  }
}

export { ContinuityLedger };
