/**
 * ==========================================================
 * LÉLU — CONVERSATION SEARCH INDEX
 *
 * WHAT WAS MEASURED
 *
 * `MultiChatStore.search()` tokenized EVERY message of EVERY conversation
 * on EVERY call. The Chat Universe asks it on each keystroke, so the cost
 * of a search grew with the size of the whole history, not with the size
 * of the answer. On the workspace this index was written for (see
 * scripts/measure-chat-search.ts) a single query re-tokenized every
 * character the person had ever written.
 *
 * The tokenizer is also not free: it lowercases, strips punctuation with a
 * regex, splits, filters stop words and de-duplicates. Doing that to the
 * same unchanged message thousands of times is pure waste, and it happens
 * on the main thread while someone is typing.
 *
 * WHAT THIS IS
 *
 * An inverted index maintained INCREMENTALLY: `sync(conversations)` is
 * called with the conversations a mutation actually changed (the store
 * already computed that set for continuity), and only the messages whose
 * text changed are re-tokenized. A query becomes: intersect the postings of
 * the query's tokens, filter to the conversations in scope, sort by time.
 *
 * It is not persisted and it is not a second source of truth: it holds a
 * derived copy of text that the store owns, and `build()`/`remove()` keep it
 * exactly in step with the store. If it is ever wrong it is wrong about a
 * stale entry, never about what is stored.
 *
 * EQUIVALENCE
 *
 * The semantics are the old ones, deliberately: a message matches when it
 * shares at least one non-stop-word token with the query; results are
 * newest-first. `tokenize` is injected rather than imported so there is one
 * tokenizer implementation (`tokenizeText`) and no circular import.
 * ==========================================================
 */

export interface IndexableMessage {
  id: string;
  text: string;
  timestamp: number;
}

export interface IndexedHit {
  conversationId: string;
  messageId: string;
  text: string;
  timestamp: number;
}

interface IndexedMessage extends IndexedHit {
  tokens: Set<string>;
  /** The exact text that was tokenized, so an unchanged message is not redone. */
  indexedText: string;
}

export interface SyncStats {
  added: number;
  updated: number;
  removed: number;
}

export type Tokenizer = (text: string) => string[];

export class ConversationIndex {
  private readonly tokenize: Tokenizer;
  /** messageId → entry. Insertion order is the order messages were indexed. */
  private readonly messages = new Map<string, IndexedMessage>();
  /** token → messageIds. */
  private readonly postings = new Map<string, Set<string>>();
  /** conversationId → messageIds, so a conversation can be dropped in O(its messages). */
  private readonly byConversation = new Map<string, Set<string>>();

  constructor(tokenize: Tokenizer) {
    this.tokenize = tokenize;
  }

  /** Replace the whole index. Used on boot, once. */
  public build(conversations: ReadonlyArray<{ id: string; messages: ReadonlyArray<IndexableMessage> }>): void {
    this.messages.clear();
    this.postings.clear();
    this.byConversation.clear();
    for (const conversation of conversations) {
      this.syncConversation(conversation.id, conversation.messages);
    }
  }

  /**
   * Update the index for the conversations a mutation changed.
   *
   * Only messages whose text differs are re-tokenized. A message that is new
   * is added; one that disappeared is removed from its postings.
   */
  public sync(
    conversations: ReadonlyArray<{ id: string; messages: ReadonlyArray<IndexableMessage> }>,
  ): SyncStats {
    const stats: SyncStats = { added: 0, updated: 0, removed: 0 };
    for (const conversation of conversations) {
      const result = this.syncConversation(conversation.id, conversation.messages);
      stats.added += result.added;
      stats.updated += result.updated;
      stats.removed += result.removed;
    }
    return stats;
  }

  public removeConversation(conversationId: string): number {
    const ids = this.byConversation.get(conversationId);
    if (!ids) return 0;
    let removed = 0;
    for (const messageId of [...ids]) {
      if (this.removeMessage(messageId)) removed += 1;
    }
    this.byConversation.delete(conversationId);
    return removed;
  }

  /**
   * Messages sharing at least one token with the query.
   *
   * `scope` restricts to the conversations the caller's scope selected, so
   * the index never decides visibility — it only answers what matches.
   */
  public query(queryTokens: ReadonlySet<string>, scope?: ReadonlySet<string>): IndexedHit[] {
    if (queryTokens.size === 0) return [];
    const matched = new Set<string>();
    for (const token of queryTokens) {
      const ids = this.postings.get(token);
      if (!ids) continue;
      for (const id of ids) matched.add(id);
    }
    const hits: IndexedHit[] = [];
    for (const id of matched) {
      const entry = this.messages.get(id);
      if (!entry) continue;
      if (scope && !scope.has(entry.conversationId)) continue;
      hits.push({
        conversationId: entry.conversationId,
        messageId: entry.messageId,
        text: entry.text,
        timestamp: entry.timestamp,
      });
    }
    return hits;
  }

  /** Size, for diagnostics and the measurement script. */
  public stats(): { messages: number; tokens: number; conversations: number } {
    return {
      messages: this.messages.size,
      tokens: this.postings.size,
      conversations: this.byConversation.size,
    };
  }

  private syncConversation(
    conversationId: string,
    messages: ReadonlyArray<IndexableMessage>,
  ): SyncStats {
    const stats: SyncStats = { added: 0, updated: 0, removed: 0 };
    const existing = this.byConversation.get(conversationId) ?? new Set<string>();
    const seen = new Set<string>();

    for (const message of messages) {
      if (!message || typeof message.id !== "string" || typeof message.text !== "string") continue;
      seen.add(message.id);
      const current = this.messages.get(message.id);
      if (!current) {
        this.addMessage(conversationId, message);
        stats.added += 1;
        continue;
      }
      // Same text: nothing to tokenize. This is the whole point — streaming
      // updates to ONE message must not re-tokenize the other 600.
      if (current.indexedText !== message.text) {
        this.removeMessage(message.id);
        this.addMessage(conversationId, message);
        stats.updated += 1;
        continue;
      }
      if (current.timestamp !== message.timestamp) {
        current.timestamp = message.timestamp;
      }
    }

    for (const id of existing) {
      if (!seen.has(id)) {
        if (this.removeMessage(id)) stats.removed += 1;
      }
    }
    if (seen.size === 0) {
      this.byConversation.delete(conversationId);
    }
    return stats;
  }

  private addMessage(conversationId: string, message: IndexableMessage): void {
    const tokens = new Set(this.tokenize(message.text));
    this.messages.set(message.id, {
      conversationId,
      messageId: message.id,
      text: message.text,
      timestamp: message.timestamp,
      tokens,
      indexedText: message.text,
    });
    for (const token of tokens) {
      let ids = this.postings.get(token);
      if (!ids) {
        ids = new Set<string>();
        this.postings.set(token, ids);
      }
      ids.add(message.id);
    }
    let owned = this.byConversation.get(conversationId);
    if (!owned) {
      owned = new Set<string>();
      this.byConversation.set(conversationId, owned);
    }
    owned.add(message.id);
  }

  private removeMessage(messageId: string): boolean {
    const entry = this.messages.get(messageId);
    if (!entry) return false;
    for (const token of entry.tokens) {
      const ids = this.postings.get(token);
      if (!ids) continue;
      ids.delete(messageId);
      // An empty posting is a token nobody uses; keeping it would grow the
      // index forever as text changes.
      if (ids.size === 0) this.postings.delete(token);
    }
    this.messages.delete(messageId);
    this.byConversation.get(entry.conversationId)?.delete(messageId);
    return true;
  }
}
