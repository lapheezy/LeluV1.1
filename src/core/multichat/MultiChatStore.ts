/**
 * ==========================================================
 * LÉLU
 * MULTI-CHAT STORE — persistent conversation workspace
 *
 * The single source of truth for the Multi-Chat Workspace. Each
 * conversation is an isolated slice of the ONE LÉLU cognition:
 * its own id, title, message history, topic, local context,
 * timestamps, unread/processing state, and links to related
 * conversations / projects / tags.
 *
 * Persistence goes through the existing KvStore (localStorage +
 * fallbacks) — the same layer used by AgentStore, ProjectStore
 * and AvatarStore. It never duplicates the Brain's memory:
 * conversation *history* lives here; durable *knowledge* still
 * lives in the Brain, promoted through the existing memory path.
 * ==========================================================
 */

import { noteContinuityChange } from "../sync/ContinuitySignals";
import { DurableWriter, type DurabilityStatus, type WriteOutcome, type WriteReceipt } from "../persistence/DurableWriter";
import {
  chatJournalStore,
  chatStorageIdentity,
  chatWorkspaceSnapshotStore,
  CHAT_JOURNAL_LIMIT,
  readLegacyChatWorkspace,
  type ChatJournalEntry,
  type PersistedChatWorkspace,
  type StorageIdentity,
} from "./chatPersistence";
import { ConversationIndex } from "./ConversationIndex";
import { stripReplyMarkdown } from "../identity/voice/ReplyChecks";
import type { ChatActivity } from "./TurnActivity";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  source: "ai" | "local";
  provider?: string;
  confidence?: number;
  reasoning?: unknown;
  plan?: unknown;
  /** What LÉLU did for this reply (tools, pages, sources), from real events. */
  activity?: ChatActivity;
  /**
   * The conversation this message was first written in, when it was
   * carried into a merged chat. LÉLU and the transcript use it to keep
   * the merged sources apart.
   */
  origin?: { conversationId: string; title: string };
  /** Images the user attached to this message (data URLs). */
  attachments?: string[];
  /** 3D files the user attached, kept with the message so the thread can show them later. */
  models?: Array<{ name: string; format: "glb" | "gltf" | "stl" | "obj"; src: string; size: number }>;
}

export interface ChatConversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
  archived: boolean;
  linkedIds: string[];
  projectId: string | null;
  tags: string[];
  topic: string;
  unread: number;
  processing: boolean;
}

export type ConversationSearchScope =
  | "current"
  | "all"
  | "linked"
  | "project"
  | "archived";

export interface ConversationSearchHit {
  conversationId: string;
  title: string;
  messageId: string;
  text: string;
  timestamp: number;
  projectId: string | null;
}

type Listener = (conversations: ChatConversation[]) => void;

const MAX_MESSAGES = 600;
/**
 * How long a write may wait for the writes behind it.
 *
 * Long enough that a token stream (tens of deltas a second) collapses
 * into one write, short enough that an ordinary action is on disk before
 * anyone could act on having done it.
 */
const COALESCE_MS = 250;
/** Practically unlimited — archived conversations don't count against active slots. */
const MAX_ACTIVE = 200;
const DEFAULT_TITLE = "New chat";

const STOP_WORDS = new Set([
  "about", "after", "again", "also", "always", "been", "before", "being",
  "could", "does", "doing", "from", "have", "having", "into", "just",
  "know", "like", "make", "more", "much", "never", "please", "really",
  "should", "some", "that", "them", "then", "there", "these", "they",
  "this", "those", "want", "what", "when", "where", "which", "will",
  "with", "would", "your", "yours", "youre", "tell", "keep", "update",
]);

/** Shared tokenizer for conversation search + cross-chat relevance. */
export function tokenizeText(text: string): string[] {
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const raw of text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").split(/\s+/)) {
    const word = raw.replace(/^'+|'+$/g, "");
    if (word.length < 3 || STOP_WORDS.has(word)) {
      continue;
    }
    if (!seen.has(word)) {
      seen.add(word);
      tokens.push(word);
    }
  }
  return tokens;
}

/**
 * What a caller is told about one message write.
 *
 * A message is reported durable ONLY when the store confirmed the write. A
 * caller that shows "saved" on `durable: false` is showing something untrue,
 * which is exactly what this receipt exists to prevent.
 */
export interface MessageDurabilityReceipt {
  conversationId: string;
  messageId: string;
  durable: boolean;
  /** The id was already present; nothing was appended (idempotent retry). */
  duplicate: boolean;
  state: DurabilityStatus["state"];
  revision: number;
  pending: number;
  error: string | null;
}

/** Boot-time recovery, as observed rather than as hoped. */
export interface ChatRecoveryReport {
  /** Snapshot status the workspace was restored from. */
  status: string;
  /** Issues reported by the snapshot store (integrity, version, migration). */
  issues: string[];
  /** Conversations restored; 0 means the workspace really was empty. */
  conversations: number;
  messages: number;
  /** Records that failed shape validation and were quarantined, not dropped. */
  rejectedRecords: number;
  /** Queued turns whose process is gone: flagged as interrupted, not resumed. */
  interruptedTurns: number;
  /** Existing pre-H1.2 data was imported rather than ignored. */
  migratedFromLegacy: boolean;
  /** Messages recovered from the write-ahead journal after an interrupted commit. */
  replayedFromJournal: number;
  /** Where the workspace is stored and whether exact text was available. */
  storage: StorageIdentity;
}

export interface ChatDurabilityReport extends DurabilityStatus {
  storage: StorageIdentity;
  recovery: ChatRecoveryReport;
}

export default class MultiChatStore {
  private static instance: MultiChatStore | null = null;

  private readonly snapshot = chatWorkspaceSnapshotStore();
  /**
   * Derived search index, kept in step with the conversations the store owns.
   *
   * `search()` used to re-tokenize every message on every keystroke; the cost
   * of a lookup grew with the whole history. The index is updated only for the
   * conversations a mutation reports (`applied`), which the store already
   * computed for continuity.
   */
  private readonly index = new ConversationIndex(tokenizeText);
  /**
   * The index is built on the FIRST search, not on boot.
   *
   * Measured on a 40,000-message history: building it costs ~450ms and
   * ~100MB. Paying that at boot would slow down every start for a feature
   * most sessions never use. Paying it on the first keystroke is visible
   * once; every later query is 13–20x cheaper than the scan it replaced.
   */
  private indexReady = false;
  private readonly listeners = new Set<Listener>();
  private activeId: string;
  /** The one write policy: coalesced, confirmed, retried, honest. */
  private readonly writer: DurableWriter<PersistedChatWorkspace>;
  private recovery: ChatRecoveryReport = {
    status: "ok",
    issues: [],
    conversations: 0,
    messages: 0,
    rejectedRecords: 0,
    interruptedTurns: 0,
    migratedFromLegacy: false,
    replayedFromJournal: 0,
    storage: { provider: "unresolved", raw: false },
  };

  /**
   * Messages appended but not yet in a committed snapshot.
   *
   * This is the write-ahead journal, not a second store: every entry is also
   * in `cache`, and the snapshot is the authority once it commits. A journal
   * write is proportional to one message; a snapshot write is proportional to
   * the whole workspace (measured at 327 ms for 40,000 messages), which is why
   * the message path uses the journal and the workspace write stays coalesced.
   */
  private journalEntries: ChatJournalEntry[] = [];
  private readonly journal = chatJournalStore();

  /**
   * The conversations, in memory, as the single read path.
   *
   * Every read used to go to KvStore and JSON.parse the whole workspace,
   * and every write used to JSON.stringify it to two backends. Both
   * happened once per streamed token, because GenesisBridge upserts the
   * assistant message on every SSE delta. Measured on one short turn:
   * 384 Storage.setItem calls and 670KB written, with the main thread
   * blocked for 34.9 of the turn's 36.8 seconds.
   *
   * This store is the only writer, so a cache it maintains itself is
   * authoritative — not an optimisation that can disagree with the
   * truth.
   */
  private cache: ChatConversation[] | null = null;

  private constructor() {
    this.writer = new DurableWriter<PersistedChatWorkspace>({
      delayMs: COALESCE_MS,
      write: (payload) => this.writeWorkspace(payload),
    });

    const read = this.snapshot.read();
    let conversations = this.sanitize(read.data?.conversations ?? []);
    let activeId = read.data?.activeId ?? "";
    let migratedFromLegacy = false;
    let status = read.status;
    const issues = [...read.issues];

    // An empty snapshot is the one case where pre-H1.2 data may hold the only
    // copy of a person's conversations. Import it once, through the same
    // validated path, and leave the legacy key untouched as a rollback copy.
    if (conversations.length === 0) {
      const legacy = readLegacyChatWorkspace();
      if (legacy) {
        const imported = this.sanitize(legacy.conversations);
        if (imported.length > 0) {
          conversations = imported;
          activeId = legacy.activeId;
          migratedFromLegacy = true;
          status = "migrated";
          issues.push("Imported the pre-H1.2 workspace from lelu.multichat.workspace.v1.");
        }
      }
    }

    this.recovery = {
      status,
      issues,
      conversations: conversations.length,
      messages: conversations.reduce((total, conversation) => total + conversation.messages.length, 0),
      rejectedRecords: 0,
      interruptedTurns: 0,
      migratedFromLegacy,
      replayedFromJournal: 0,
      storage: chatStorageIdentity(),
    };

    this.cache = conversations.length > 0 ? conversations : null;
    // Replay BEFORE seeding: a journal entry may be the only record of a
    // conversation created moments before the crash, and seeding first would
    // commit an empty workspace and clear the journal that still holds it.
    const replayed = this.replayJournal();
    this.recovery.replayedFromJournal = replayed;

    // Old replies saved before Part 25 may carry literal markdown. Strip it
    // once here so they display as plain text and cannot carry it forward.
    let strippedOldMarkdown = false;
    for (const conversation of this.cache ?? []) {
      for (const message of conversation.messages) {
        if (message.role !== "assistant") continue;
        const clean = stripReplyMarkdown(message.text);
        if (clean !== message.text) {
          message.text = clean;
          strippedOldMarkdown = true;
        }
      }
    }

    const known = this.cache ?? [];
    this.activeId =
      activeId && known.some((conversation) => conversation.id === activeId)
        ? activeId
        : known[0]?.id ?? "";
    if (!this.activeId) {
      this.ensureSeeded();
    } else if (migratedFromLegacy || replayed > 0 || strippedOldMarkdown) {
      // The import/replay/cleanup is only complete once it is in the snapshot store.
      this.writer.mark(this.payload());
    }

    // A turn that was running when the process died must not come back as
    // "still running": no execution resumed, so the flag is a lie. It is
    // cleared and counted — recovery, not resurrection.
    this.recovery.interruptedTurns = this.reconcileInterruptedTurns();
    if (this.recovery.interruptedTurns > 0) {
      this.writer.mark(this.payload());
    }

    this.installLifecycleFlush();
  }

  public static getInstance(): MultiChatStore {
    if (!MultiChatStore.instance) {
      MultiChatStore.instance = new MultiChatStore();
    }
    return MultiChatStore.instance;
  }

  /**
   * Test seam: drop the in-process instance so a "reload" re-reads storage.
   * Pending writes are flushed first; storage itself is never touched.
   */
  public static resetForTests(): void {
    if (MultiChatStore.instance) {
      MultiChatStore.instance.flush();
      MultiChatStore.instance.writer.dispose();
    }
    MultiChatStore.instance = null;
  }

  /* ------------------------------ persistence ------------------------------ */

  private readAll(): ChatConversation[] {
    if (this.cache !== null) return this.cache;
    return [];
  }

  /** The snapshot a write commits: the whole workspace, never a delta. */
  private payload(): PersistedChatWorkspace {
    return { conversations: this.cache ?? this.readAll(), activeId: this.activeId };
  }

  private writeWorkspace(payload: PersistedChatWorkspace): WriteOutcome {
    const result = this.snapshot.write(payload);
    if (result.status === "committed") {
      // The snapshot now contains every journaled message, so the journal can
      // be emptied. It is cleared only AFTER the commit: clearing first would
      // lose the messages if the commit failed.
      this.clearJournal();
      return { ok: true, revision: result.revision };
    }
    // `pending-recovery` is NOT success: the staged bytes are recoverable, but
    // this write was not committed, and no caller may be told otherwise.
    return {
      ok: false,
      revision: result.revision,
      error: result.error ?? `The snapshot store answered "${result.status}".`,
    };
  }

  /**
   * Validate restored conversations before they become live state.
   *
   * A record with no id or no message list cannot be rendered and cannot be
   * trusted; it is quarantined with a reason instead of being skipped in
   * silence. Message ids are de-duplicated here too: a crash during a write
   * replay must not produce two of the same bubble.
   */
  private sanitize(raw: ChatConversation[]): ChatConversation[] {
    const out: ChatConversation[] = [];
    const rejected: string[] = [];
    for (const conversation of raw) {
      if (
        !conversation ||
        typeof conversation.id !== "string" ||
        conversation.id.length === 0 ||
        !Array.isArray(conversation.messages)
      ) {
        rejected.push("a conversation without an id or message list");
        continue;
      }
      const seen = new Set<string>();
      const messages: ChatMessage[] = [];
      for (const message of conversation.messages) {
        if (!message || typeof message.id !== "string" || typeof message.text !== "string") {
          rejected.push(`a message in conversation ${conversation.id}`);
          continue;
        }
        if (seen.has(message.id)) {
          rejected.push(`a duplicate message id ${message.id}`);
          continue;
        }
        seen.add(message.id);
        messages.push(message);
      }
      out.push({
        ...conversation,
        messages,
        linkedIds: Array.isArray(conversation.linkedIds) ? conversation.linkedIds.filter((id) => typeof id === "string") : [],
        tags: Array.isArray(conversation.tags) ? conversation.tags.filter((tag) => typeof tag === "string") : [],
        unread: Number.isFinite(conversation.unread) ? conversation.unread : 0,
      });
    }
    this.recovery.rejectedRecords = rejected.length;
    if (rejected.length > 0) {
      this.snapshot.quarantineRecord(
        `Rejected ${rejected.length} unreadable chat record(s): ${rejected.slice(0, 5).join("; ")}`,
        JSON.stringify(raw),
      );
    }
    return out;
  }

  /** Clear queued flags left by a dead process. Returns how many. */
  private reconcileInterruptedTurns(): number {
    let count = 0;
    for (const conversation of this.cache ?? []) {
      if (conversation.processing) {
        conversation.processing = false;
        count += 1;
      }
    }
    return count;
  }

  /* ------------------------------ write journal ----------------------------- */

  /**
   * Durably record one message without serializing the whole workspace.
   *
   * Returns `ok: false` when the journal write was refused, so the caller can
   * say the message is not yet safe instead of claiming it is.
   */
  private appendJournal(conversation: ChatConversation, message: ChatMessage): { ok: boolean; error: string | null } {
    if (this.journalEntries.length >= CHAT_JOURNAL_LIMIT) {
      // Growing without bound would make the journal as expensive as the
      // snapshot. Commit the workspace instead (which empties the journal).
      this.writer.flush();
      if (this.journalEntries.length >= CHAT_JOURNAL_LIMIT) {
        // The flush could not commit (storage refused); keep journaling rather
        // than dropping the message. The next successful flush empties it.
        this.journalEntries = this.journalEntries.slice(-CHAT_JOURNAL_LIMIT * 2);
      }
    }
    this.journalEntries.push({
      conversationId: conversation.id,
      conversationTitle: conversation.title,
      message,
      at: Date.now(),
    });
    const result = this.journal.write({ entries: this.journalEntries });
    if (result.status === "committed") return { ok: true, error: null };
    return { ok: false, error: result.error ?? `The journal answered "${result.status}".` };
  }

  /**
   * Record a change that is safe to persist at the next flush, not on a timer.
   *
   * Used for streamed text growth. The message already exists (its stub was
   * journaled); losing the last few hundred milliseconds of a streamed reply
   * to a crash is a display-freshness bound, and the turn's flush is what makes
   * the final text durable.
   */
  private persistDeferred(conversations: ChatConversation[], applied: ChatConversation[]): void {
    this.cache = conversations;
    if (this.indexReady) this.index.sync(applied);
    this.writer.touch(this.payload());
    this.notify();
    noteContinuityChange(
      "conversations",
      "local",
      applied.map((conversation) => ({
        id: conversation.id,
        updatedAt: conversation.updatedAt,
        data: conversation,
      })),
    );
  }

  private clearJournal(): void {
    this.journalEntries = [];
    try {
      this.journal.write({ entries: [] });
    } catch {
      // A journal that cannot be emptied will be replayed and de-duplicated
      // by message id — annoying, never duplicating.
    }
  }

  /**
   * Apply journaled messages over the restored snapshot. Idempotent.
   *
   * A conversation that never reached a snapshot is recreated from the entry, so
   * "create a chat, send a message, lose power" does not lose the chat.
   */
  private replayJournal(): number {
    let entries: ChatJournalEntry[] = [];
    try {
      entries = this.journal.read().data?.entries ?? [];
    } catch {
      entries = [];
    }
    if (entries.length === 0) return 0;
    this.journalEntries = [...entries];
    const list = [...(this.cache ?? [])];
    let replayed = 0;
    for (const entry of entries) {
      if (!entry?.message || typeof entry.message.id !== "string") continue;
      let conversation = list.find((item) => item.id === entry.conversationId);
      if (!conversation) {
        conversation = {
          ...this.makeConversation(entry.conversationTitle || "Recovered chat"),
          id: entry.conversationId,
        };
        list.push(conversation);
      }
      if (!conversation.messages.some((item) => item.id === entry.message.id)) {
        conversation.messages = [...conversation.messages, entry.message].slice(-MAX_MESSAGES);
        conversation.updatedAt = Math.max(conversation.updatedAt, entry.message.timestamp || Date.now());
        replayed += 1;
      }
    }
    this.cache = list;
    return replayed;
  }

  /** Boot recovery, exactly as observed. */
  public recoveryReport(): ChatRecoveryReport {
    return { ...this.recovery, issues: [...this.recovery.issues] };
  }

  /** Durability as it is right now, including unconfirmed writes. */
  public durability(): ChatDurabilityReport {
    return { ...this.writer.status(), storage: chatStorageIdentity(), recovery: this.recoveryReport() };
  }

  /** Resolve when the pending workspace write is confirmed (bounded). */
  public whenDurable(timeoutMs = 2_000): Promise<boolean> {
    return this.writer.whenDurable(timeoutMs);
  }

  /** Guarantee at least one conversation exists (LÉLU never boots empty). */
  private ensureSeeded(): ChatConversation[] {
    const existing = this.readAll();
    if (existing.length > 0) {
      return existing;
    }
    const conversation = this.makeConversation(DEFAULT_TITLE);
    this.activeId = conversation.id;
    this.cache = [conversation];
    if (this.indexReady) this.index.sync([conversation]);
    // The first conversation of a session is durable immediately: there
    // is nothing to coalesce with, and losing it would mean booting
    // empty. Note that this is a COMMIT: flush() on a clean writer writes
    // nothing and would have reported success for an empty store.
    this.writer.commit(this.payload());
    return this.cache;
  }

  /**
   * Record a change: in memory and on screen immediately, on disk soon.
   *
   * The cache and the subscribers are updated synchronously, so nothing
   * about the UI or about what any reader sees becomes eventual. Only
   * the serialisation is deferred, and only by COALESCE_MS, so a burst
   * of streamed deltas costs one write instead of one per token.
   */
  private persist(
    conversations: ChatConversation[],
    activeId?: string,
    origin: "local" | "remote" = "local",
    applied: ChatConversation[] = conversations,
  ): void {
    this.cache = conversations;
    if (activeId !== undefined) this.activeId = activeId;
    // Only the conversations this mutation touched are re-tokenized, and only
    // once the index exists. Before that, the next search builds from current
    // state anyway.
    if (this.indexReady) this.index.sync(applied);
    this.writer.mark(this.payload());
    this.notify();
    noteContinuityChange(
      "conversations",
      origin,
      applied.map((conversation) => ({
        id: conversation.id,
        updatedAt: conversation.updatedAt,
        data: conversation,
      })),
    );
  }

  /**
   * Write now.
   *
   * Called where the deferral would be a risk rather than a saving: when
   * a turn finishes, and when the page is going away. Also safe to call
   * at any time — it is a no-op when nothing is dirty.
   */
  /**
   * Write now and report whether it is durable.
   *
   * The old version cleared `dirty` before writing and ignored the store's
   * result, so a failed write was never retried and looked saved. Now the
   * value stays pending until a write is confirmed, and the receipt says so.
   */
  public flush(): WriteReceipt {
    return this.writer.flush();
  }

  /**
   * Commit one message: journal it durably, then let the workspace snapshot
   * follow on the coalescing window.
   *
   * This is the durability point. The journal write is proportional to the
   * message, so a send stays responsive no matter how large the history is;
   * the snapshot write is proportional to the workspace, so it is NOT put on
   * the message path (measured at 327 ms for 40,000 messages).
   */
  private commitMessage(conversation: ChatConversation, message: ChatMessage): MessageDurabilityReceipt {
    const journaled = this.appendJournal(conversation, message);
    if (this.indexReady) this.index.sync([conversation]);
    // Not on a timer: the message is already journaled, and the workspace
    // snapshot follows at the turn's flush or when the journal fills.
    this.writer.touch(this.payload());
    this.notify();
    noteContinuityChange("conversations", "local", [
      { id: conversation.id, updatedAt: conversation.updatedAt, data: conversation },
    ]);
    const status = this.writer.status();
    return {
      conversationId: conversation.id,
      messageId: message.id,
      durable: journaled.ok,
      duplicate: false,
      // "durable" means recoverable after a crash, which the journal satisfies.
      // `pending` separately reports that the workspace snapshot has not caught
      // up yet; the two facts are not the same and both are worth knowing.
      state: journaled.ok ? "durable" : "degraded",
      revision: status.revision,
      pending: status.pendingWrites,
      error: journaled.error,
    };
  }

  /**
   * Nothing in flight may be lost to a closing tab.
   *
   * pagehide and visibilitychange are the two that actually fire on
   * mobile Safari, where beforeunload does not; all three are cheap and
   * flush() is a no-op when there is nothing to write.
   */
  private installLifecycleFlush(): void {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    const flush = () => this.flush();
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") this.flush();
      });
    }
  }

  /* --------------------------------- events -------------------------------- */

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const list = this.list();
    for (const listener of this.listeners) {
      try {
        listener(list);
      } catch (error) {
        console.error("[Lélu MultiChatStore] listener threw (contained)", error);
      }
    }
  }

  private makeConversation(title: string): ChatConversation {
    return {
      id: crypto.randomUUID(),
      title,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      pinned: false,
      archived: false,
      linkedIds: [],
      projectId: null,
      tags: [],
      topic: "",
      unread: 0,
      processing: false,
    };
  }

  /* --------------------------------- read ---------------------------------- */

  /** Active conversations only — archived ones are excluded. */
  public list(): ChatConversation[] {
    return this.ensureSeeded().filter((conv) => !conv.archived);
  }

  /** All conversations including archived. */
  public listAll(): ChatConversation[] {
    return this.ensureSeeded();
  }

  /** Archived conversations for restoration. */
  public listArchived(): ChatConversation[] {
    return this.ensureSeeded().filter((conv) => conv.archived);
  }


  /** Merge remote conversations and retain the local active chat. */
  public mergeRemote(conversations: ChatConversation[]): void {
    const local = this.listAll();
    const byId = new Map(local.map((conversation) => [conversation.id, conversation]));
    const applied: ChatConversation[] = [];
    for (const remote of conversations) {
      const current = byId.get(remote.id);
      if (!current || remote.updatedAt > current.updatedAt) {
        byId.set(remote.id, remote);
        applied.push(remote);
      }
    }
    this.persist([...byId.values()], undefined, "remote", applied);
  }

  /** Apply one reconciled conversation, including an explicitly forced choice. */
  public applyRemote(conversation: ChatConversation, options: { force?: boolean } = {}): void {
    const local = this.listAll();
    const current = local.find((item) => item.id === conversation.id);
    if (!current || options.force || conversation.updatedAt > current.updatedAt) {
      const next = current
        ? local.map((item) => item.id === conversation.id ? conversation : item)
        : [conversation, ...local];
      this.persist(next, undefined, "remote", [conversation]);
    }
  }

  public get(id: string): ChatConversation | undefined {
    return this.ensureSeeded().find((conversation) => conversation.id === id);
  }

  public getActiveId(): string {
    return this.activeId;
  }

  public getActive(): ChatConversation | undefined {
    return this.get(this.activeId);
  }

  /** Restore the full workspace snapshot used to seed React state on boot. */
  public restoreWorkspace(): { conversations: ChatConversation[]; activeId: string; messages: ChatMessage[] } {
    const conversations = this.ensureSeeded();
    const active = conversations.find((conversation) => conversation.id === this.activeId) ?? conversations[0];
    this.activeId = active.id;
    return {
      conversations,
      activeId: active.id,
      messages: active.messages,
    };
  }

  /* -------------------------------- mutation -------------------------------- */

  public create(title = DEFAULT_TITLE): ChatConversation {
    const conversations = this.ensureSeeded();
    const conversation = this.makeConversation(title);
    const next = [conversation, ...conversations].slice(0, MAX_ACTIVE);
    this.activeId = conversation.id;
    this.persist(next, conversation.id);
    return conversation;
  }

  /**
   * Create a conversation WITHOUT selecting it.
   *
   * `create()` makes the new conversation active, which is right when a
   * person asked for a new chat and wrong for every other caller. The
   * difference was measured, not theorised: cognition's 10-second tick
   * reaches SelfDevelopmentEngine.announce(), which calls
   * EngineeringChat.getOrCreateThread(), which called create() — so the
   * first self-development observation of the session silently moved the
   * user into the engineering thread. A person who had just asked a
   * question watched an unrelated observation appear in its place while
   * their own answer landed, correctly, in a conversation they were no
   * longer looking at.
   *
   * Tags are applied here rather than through addTag() afterwards so the
   * conversation is persisted once, complete, instead of twice.
   */
  public createBackground(title = DEFAULT_TITLE, tags: string[] = []): ChatConversation {
    const conversations = this.ensureSeeded();
    const conversation = this.makeConversation(title);
    if (tags.length > 0) {
      conversation.tags = [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
    }
    // Appended, not prepended: create() puts a user's new chat at the top
    // of their list, and a conversation nobody asked for has not earned
    // that place.
    //
    // At capacity, the oldest conversation is dropped rather than the new
    // one — a plain slice() would silently discard the conversation this
    // call just returned — and never the one the user is looking at.
    let next = [...conversations, conversation];
    while (next.length > MAX_ACTIVE) {
      const victim = next.findIndex(
        (item) => item.id !== this.activeId && item.id !== conversation.id,
      );
      if (victim < 0) break;
      next = [...next.slice(0, victim), ...next.slice(victim + 1)];
    }
    // activeId is deliberately untouched.
    this.persist(next);
    return conversation;
  }

  /** Archive a conversation — hides from active list, preserves state. */
  public archive(id: string): string {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((conv) => conv.id === id);
    if (!conversation || conversations.length <= 1) {
      return this.activeId;
    }
    conversation.archived = true;
    conversation.updatedAt = Date.now();
    if (this.activeId === id) {
      const active = conversations.find((conv) => !conv.archived) ?? conversations[0];
      active.unread = 0;
      this.activeId = active.id;
      this.persist(conversations, active.id);
      return active.id;
    }
    this.persist(conversations);
    return this.activeId;
  }

  /** Restore an archived conversation. */
  public unarchive(id: string): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((conv) => conv.id === id);
    if (!conversation) return;
    conversation.archived = false;
    conversation.updatedAt = Date.now();
    this.persist(conversations);
  }

  public switchActive(id: string): ChatConversation | undefined {
    const conversations = this.ensureSeeded();
    const target = conversations.find((conversation) => conversation.id === id);
    if (!target) {
      return undefined;
    }
    target.unread = 0;
    this.activeId = id;
    this.persist(conversations, id);
    return target;
  }

  /**
   * Append a message and commit it durably.
   *
   * A message is the unit a person would be upset to lose, so it is written
   * synchronously and its receipt is returned: `durable: false` means the
   * store did not confirm it and the write is still pending/retrying.
   *
   * Idempotent: an id already in the conversation is never appended twice.
   * A retry after a failed send (or after a crash that replayed the request)
   * therefore cannot double-post, and the returned receipt says `duplicate`.
   */
  public addMessage(id: string, message: ChatMessage): MessageDurabilityReceipt | null {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return null;
    }
    if (conversation.messages.some((item) => item.id === message.id)) {
      return this.messageReceipt(conversation.id, message.id, true, this.statusReceipt());
    }
    const saved = message.role === "assistant" ? { ...message, text: stripReplyMarkdown(message.text) } : message;
    conversation.messages = [...conversation.messages, saved].slice(-MAX_MESSAGES);
    conversation.updatedAt = saved.timestamp || Date.now();
    if (saved.role === "user" && saved.text.trim()) {
      conversation.topic = this.detectTopic(saved.text);
      conversation.title = this.deriveTitle(conversation, saved.text);
    }
    if (id !== this.activeId) {
      conversation.unread += 1;
    }
    return this.commitMessage(conversation, saved);
  }

  private messageReceipt(
    conversationId: string,
    messageId: string,
    duplicate: boolean,
    write: Pick<WriteReceipt, "durable" | "state" | "revision" | "pending" | "error">,
  ): MessageDurabilityReceipt {
    return {
      conversationId,
      messageId,
      durable: write.durable,
      duplicate,
      state: write.state,
      revision: write.revision,
      pending: write.pending,
      error: write.error,
    };
  }

  /**
   * Replace an existing message by id, or append when new. Streaming
   * updates and final completions share one id, so progressive text
   * renders in place instead of duplicating bubbles.
   */
  public upsertMessage(id: string, message: ChatMessage): MessageDurabilityReceipt | null {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return null;
    }
    const saved = message.role === "assistant" ? { ...message, text: stripReplyMarkdown(message.text) } : message;
    const index = conversation.messages.findIndex((m) => m.id === saved.id);
    const isNew = index < 0;
    if (!isNew) {
      const next = [...conversation.messages];
      next[index] = { ...next[index], ...saved };
      conversation.messages = next;
    } else {
      conversation.messages = [...conversation.messages, saved].slice(-MAX_MESSAGES);
      if (id !== this.activeId) {
        conversation.unread += 1;
      }
    }
    conversation.updatedAt = saved.timestamp || Date.now();
    if (saved.role === "user" && saved.text.trim()) {
      conversation.topic = this.detectTopic(saved.text);
      conversation.title = this.deriveTitle(conversation, saved.text);
    }
    // A NEW message is a durability point: journal it now. Growth of a message
    // that already exists is streamed text: it stays in memory and is written
    // on the turn's flush. Scheduling a whole-workspace commit per delta was
    // measured at 327 ms on a large history — the exact main-thread stall the
    // coalescing window existed to prevent.
    if (isNew) {
      return this.commitMessage(conversation, saved);
    }
    this.persistDeferred(conversations, [conversation]);
    return this.messageReceipt(conversation.id, message.id, false, this.statusReceipt());
  }

  /** The writer's state, shaped like a receipt for a write already observed. */
  private statusReceipt(): WriteReceipt {
    const status = this.writer.status();
    return {
      durable: status.state === "durable" && status.pendingWrites === 0,
      state: status.state,
      revision: status.revision,
      pending: status.pendingWrites,
      error: status.lastError,
    };
  }

  public clear(id: string): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return;
    }
    conversation.messages = [];
    conversation.topic = "";
    conversation.updatedAt = Date.now();
    this.persist(conversations, undefined, "local", [conversation]);
  }

  public rename(id: string, title: string): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return;
    }
    conversation.title = title.trim() || DEFAULT_TITLE;
    conversation.updatedAt = Date.now();
    this.persist(conversations, undefined, "local", [conversation]);
  }

  public remove(id: string): string {
    const conversations = this.ensureSeeded();
    if (conversations.length <= 1) {
      return this.activeId;
    }
    const next = conversations.filter((conversation) => conversation.id !== id);
    // A deleted conversation's messages must leave the index too; the write
    // that follows only reports the conversations that still exist.
    if (this.indexReady) this.index.removeConversation(id);
    // And it must leave the journal, or a crash before the next snapshot would
    // resurrect the conversation the person just deleted.
    const remaining = this.journalEntries.filter((entry) => entry.conversationId !== id);
    if (remaining.length !== this.journalEntries.length) {
      this.journalEntries = remaining;
      try {
        this.journal.write({ entries: remaining });
      } catch {
        /* the snapshot write below is what must succeed */
      }
    }
    if (this.activeId === id) {
      const active = next[0];
      active.unread = 0;
      this.activeId = active.id;
      this.persist(next, active.id);
      return active.id;
    }
    this.persist(next);
    return this.activeId;
  }

  public duplicate(id: string): ChatConversation | undefined {
    const source = this.get(id);
    if (!source) {
      return undefined;
    }
    const now = Date.now();
    const copy: ChatConversation = {
      ...structuredClone(source),
      id: crypto.randomUUID(),
      title: `${source.title} (copy)`,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      unread: 0,
      processing: false,
    };
    const conversations = this.ensureSeeded();
    this.activeId = copy.id;
    this.persist([copy, ...conversations].slice(0, MAX_ACTIVE), copy.id);
    return copy;
  }

  /**
   * A NEW conversation holding the histories of two or more chats, in
   * time order, with every message labelled by the chat it came from.
   * The originals are left exactly as they were (only linked to the
   * merge), so nothing any of them said is lost or rewritten. The merge
   * becomes active. Undefined when fewer than two distinct chats exist.
   */
  public merge(ids: string[], title?: string, options: { activate?: boolean } = {}): ChatConversation | undefined {
    const sources = [...new Set(ids)]
      .map((id) => this.get(id))
      .filter((conversation): conversation is ChatConversation => Boolean(conversation));
    if (sources.length < 2) return undefined;
    const carry = (source: ChatConversation): ChatMessage[] =>
      source.messages.map((message) => ({
        ...structuredClone(message),
        id: crypto.randomUUID(),
        // A message already carried from elsewhere keeps its first source.
        origin: message.origin ?? { conversationId: source.id, title: source.title },
      }));
    const names = sources.map((source) => source.title);
    const fallbackTitle =
      names.length <= 3 ? `Merged: ${names.join(" + ")}` : `Merged: ${names.slice(0, 2).join(" + ")} + ${names.length - 2} more`;
    const now = Date.now();
    const merged: ChatConversation = {
      ...this.makeConversation(title?.trim() || fallbackTitle),
      messages: sources
        .flatMap(carry)
        .sort((x, y) => x.timestamp - y.timestamp)
        .slice(-MAX_MESSAGES),
      linkedIds: sources.map((source) => source.id),
      projectId: sources.find((source) => source.projectId)?.projectId ?? null,
      tags: [...new Set(sources.flatMap((source) => source.tags))],
      createdAt: now,
      updatedAt: now,
    };
    const sourceIds = new Set(merged.linkedIds);
    const conversations = this.ensureSeeded();
    for (const conversation of conversations) {
      if (sourceIds.has(conversation.id) && !conversation.linkedIds.includes(merged.id)) {
        conversation.linkedIds = [...conversation.linkedIds, merged.id];
      }
    }
    // LÉLU merging from inside a reply does not pull the user away from
    // the conversation they are reading; a merge they start does.
    const activate = options.activate ?? true;
    if (activate) this.activeId = merged.id;
    this.persist([merged, ...conversations].slice(0, MAX_ACTIVE), activate ? merged.id : undefined);
    return merged;
  }

  public pin(id: string): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return;
    }
    conversation.pinned = !conversation.pinned;
    this.persist(conversations);
  }

  public reorder(ids: string[]): void {
    const conversations = this.ensureSeeded();
    const byId = new Map(conversations.map((conversation) => [conversation.id, conversation]));
    const ordered = ids
      .map((id) => byId.get(id))
      .filter((conversation): conversation is ChatConversation => Boolean(conversation));
    // Preserve any conversations not present in the requested order.
    for (const conversation of conversations) {
      if (!ordered.some((item) => item.id === conversation.id)) {
        ordered.push(conversation);
      }
    }
    this.persist(ordered);
  }

  public link(a: string, b: string): void {
    if (a === b) {
      return;
    }
    const conversations = this.ensureSeeded();
    for (const conversation of conversations) {
      if (conversation.id === a && !conversation.linkedIds.includes(b)) {
        conversation.linkedIds.push(b);
      }
      if (conversation.id === b && !conversation.linkedIds.includes(a)) {
        conversation.linkedIds.push(a);
      }
    }
    this.persist(conversations);
  }

  public unlink(a: string, b: string): void {
    const conversations = this.ensureSeeded();
    for (const conversation of conversations) {
      if (conversation.id === a) {
        conversation.linkedIds = conversation.linkedIds.filter((id) => id !== b);
      }
      if (conversation.id === b) {
        conversation.linkedIds = conversation.linkedIds.filter((id) => id !== a);
      }
    }
    this.persist(conversations);
  }

  public setProject(id: string, projectId: string | null): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return;
    }
    conversation.projectId = projectId;
    conversation.updatedAt = Date.now();
    this.persist(conversations);
  }

  public addTag(id: string, tag: string): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation || !tag.trim()) {
      return;
    }
    const clean = tag.trim().toLowerCase();
    if (!conversation.tags.includes(clean)) {
      conversation.tags = [...conversation.tags, clean];
      this.persist(conversations);
    }
  }

  public setProcessing(id: string, processing: boolean): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return;
    }
    conversation.processing = processing;
    this.persist(conversations);
  }

  public markRead(id: string): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) {
      return;
    }
    conversation.unread = 0;
    this.persist(conversations);
  }

  /** A reply landed where nobody could see it (its window was put away): say so until it is looked at. */
  public markUnread(id: string): void {
    const conversations = this.ensureSeeded();
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation || conversation.unread > 0) return;
    conversation.unread = 1;
    this.persist(conversations);
  }

  /* -------------------------------- search --------------------------------- */

  public search(query: string, scope: ConversationSearchScope = "all"): ConversationSearchHit[] {
    const conversations = this.ensureSeeded();
    this.ensureIndex();
    const current = this.get(this.activeId);
    const qTokens = new Set(tokenizeText(query));
    if (qTokens.size === 0) {
      return [];
    }

    // Tokenization happens on the QUERY, not on the corpus: the corpus was
    // tokenized incrementally when it changed.

    const scoped = conversations.filter((conversation) => {
      switch (scope) {
        case "current":
          return conversation.id === this.activeId;
        case "linked":
          return (
            conversation.id === this.activeId ||
            current?.linkedIds.includes(conversation.id) ||
            conversation.linkedIds.includes(this.activeId)
          );
        case "project":
          return current?.projectId != null && conversation.projectId === current.projectId;
        default:
          return true;
      }
    });

    const byId = new Map(scoped.map((conversation) => [conversation.id, conversation]));
    const hits: ConversationSearchHit[] = [];
    for (const hit of this.index.query(qTokens, new Set(byId.keys()))) {
      const conversation = byId.get(hit.conversationId);
      if (!conversation) continue; // scope changed between index and read
      hits.push({
        conversationId: hit.conversationId,
        title: conversation.title,
        messageId: hit.messageId,
        text: hit.text.slice(0, 240),
        timestamp: hit.timestamp,
        projectId: conversation.projectId,
      });
    }
    return hits.sort((a, b) => b.timestamp - a.timestamp);
  }

  /** Index size, for diagnostics and measurement. Never builds it. */
  public searchIndexStats(): { messages: number; tokens: number; conversations: number; built: boolean } {
    return { ...(this.indexReady ? this.index.stats() : { messages: 0, tokens: 0, conversations: 0 }), built: this.indexReady };
  }

  private ensureIndex(): void {
    if (this.indexReady) return;
    this.index.build(this.cache ?? this.readAll());
    this.indexReady = true;
  }

  /* ------------------------------- utilities ------------------------------- */

  private detectTopic(text: string): string {
    const words = text
      .replace(/[^a-zA-Z0-9\s]/g, "")
      .split(/\s+/)
      .filter((word) => word.length > 4);
    return words.slice(0, 3).join(" ") || "general";
  }

  private deriveTitle(conversation: ChatConversation, text: string): string {
    const userCount = conversation.messages.filter((message) => message.role === "user").length;
    if (conversation.title === DEFAULT_TITLE && userCount <= 1) {
      const trimmed = text.trim();
      return trimmed.slice(0, 36) || DEFAULT_TITLE;
    }
    return conversation.title;
  }
}
