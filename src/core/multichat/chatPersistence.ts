/**
 * ==========================================================
 * LÉLU — CHAT WORKSPACE PERSISTENCE
 *
 * The conversation workspace is the state a person would notice losing
 * first, so it gets the strongest path the application has:
 *
 *   MultiChatStore → SnapshotStore → PersistenceStore (local provider)
 *                                └→ KvStore (localStorage/sessionStorage)
 *
 * WHY A PROVIDER AND NOT KvStore DIRECTLY
 *
 * Mission 44.6 recorded that the local provider and the application stores
 * both persisted, but through different doors: application domains called
 * KvStore directly, while `LocalPersistenceProvider` was a facade nobody
 * read or wrote through. "Provider-mediated" was therefore not true of any
 * domain. This module closes that for the workspace: the chat reads and
 * writes through the registered local provider, which delegates to the same
 * KvStore. One authority, one door, and the registry's health report now
 * describes storage the application actually uses.
 *
 * The provider is resolved ONCE and its identity is reported
 * (`storageIdentity`), so a runtime that fell back to calling KvStore
 * directly says so instead of implying mediation it did not have.
 *
 * COMPATIBILITY
 *
 * Existing builds wrote `lelu.multichat.workspace.v1` (KvStore, no envelope).
 * It is imported once when the snapshot store is empty, and the legacy key is
 * left in place as a rollback copy — read-only, never written again. The new
 * key is `lelu.persistence.multichat.workspace.v1` (the provider prefixes
 * `persistence.`, KvStore prefixes `lelu.`).
 * ==========================================================
 */

import KvStore from "../storage/KvStore";
import PersistenceRegistry, {
  isRawPersistenceStore,
  type PersistenceProvider,
} from "../persistence/PersistenceProvider";
import { installDefaultPersistenceProviders } from "../persistence/defaultProviders";
import { SnapshotStore, type RawKeyValueStore } from "../persistence/SnapshotStore";
import type { ChatConversation, ChatMessage } from "./MultiChatStore";

export interface PersistedChatWorkspace {
  conversations: ChatConversation[];
  activeId: string;
}

/**
 * One unflushed message. The journal exists because serializing the whole
 * workspace per message was measured at 327 ms on a 40,000-message history —
 * durability must not block the composer. A journal write is proportional to
 * the MESSAGE, not to the history.
 */
export interface ChatJournalEntry {
  conversationId: string;
  /** Carried so a crash before the conversation's first snapshot can rebuild it. */
  conversationTitle: string;
  message: ChatMessage;
  at: number;
}

export interface ChatJournal {
  entries: ChatJournalEntry[];
}

/** Provider key; the stored key becomes `lelu.persistence.multichat.journal.v1`. */
export const CHAT_JOURNAL_KEY = "multichat.journal.v1";
export const CHAT_JOURNAL_SCHEMA = "lelu.multichat.journal";
/** Beyond this, the journal forces a snapshot flush rather than growing. */
export const CHAT_JOURNAL_LIMIT = 200;

/** Chat workspace schema: v1 was the unwrapped shape, v2 is the envelope. */
export const CHAT_SCHEMA = "lelu.multichat.workspace";
export const CHAT_SCHEMA_VERSION = 2;
/**
 * The provider namespaces this itself (`persistence.`), and KvStore adds
 * `lelu.`, so the stored key is `lelu.persistence.multichat.workspace.v1`.
 * Keeping the provider key un-prefixed is what makes the provider path and the
 * direct-KvStore fallback land on the SAME storage key.
 */
export const CHAT_SNAPSHOT_KEY = "multichat.workspace.v1";
/** The fallback adapter's key. KvStore adds `lelu.`, giving the same final key. */
export const CHAT_DIRECT_KEY = "persistence.multichat.workspace.v1";
/** Where every build before H1.2 stored conversations. Read once, never written. */
export const CHAT_LEGACY_KEY = "multichat.workspace.v1";

export interface StorageIdentity {
  /** Registered provider id, or "kvstore-direct" when no provider was usable. */
  provider: string;
  /** True when exact stored text was available (checksums are meaningful). */
  raw: boolean;
}

let cachedStore: SnapshotStore<PersistedChatWorkspace> | null = null;
let cachedJournal: SnapshotStore<ChatJournal> | null = null;
let cachedIdentity: StorageIdentity | null = null;

function isWorkspaceShape(value: unknown): value is PersistedChatWorkspace {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return Array.isArray(candidate.conversations) && typeof candidate.activeId === "string";
}

/**
 * v1 → v2.
 *
 * The shape did not change; what changed is that v2 carries schema, revision
 * and checksum. The migration is deliberately strict about the payload: a v1
 * value that is not a workspace is refused and preserved by the snapshot
 * store's quarantine rather than being interpreted as an empty workspace.
 */
function migrateChatWorkspace(
  payload: unknown,
  fromVersion: number,
): { value: PersistedChatWorkspace; issues: string[] } | null {
  if (fromVersion === 1 && isWorkspaceShape(payload)) {
    return {
      value: payload,
      issues: ["Migrated the chat workspace from schema v1 to v2."],
    };
  }
  return null;
}

/** The local provider that can hold exact text, if one is registered. */
function rawLocalProvider(): (PersistenceProvider & RawKeyValueStore) | null {
  installDefaultPersistenceProviders();
  const registry = PersistenceRegistry.getInstance();
  const provider = registry.local().find(isRawPersistenceStore);
  return provider ? (provider as PersistenceProvider & RawKeyValueStore) : null;
}

/**
 * The one chat snapshot store for this process.
 *
 * The fallback adapter (KvStore directly) is only used when no registered
 * local provider exposes text access. It writes to the SAME storage key, so
 * the data is identical; only the mediation is absent, and `raw`/`provider`
 * on `storageIdentity()` report that rather than hiding it.
 */
export function chatWorkspaceSnapshotStore(): SnapshotStore<PersistedChatWorkspace> {
  if (cachedStore) return cachedStore;

  const provider = rawLocalProvider();
  if (provider) {
    cachedIdentity = { provider: provider.id, raw: true };
    cachedStore = new SnapshotStore<PersistedChatWorkspace>(provider, CHAT_SNAPSHOT_KEY, {
      schema: CHAT_SCHEMA,
      version: CHAT_SCHEMA_VERSION,
      migrate: migrateChatWorkspace,
    });
    return cachedStore;
  }

  const kv = KvStore.getInstance();
  const adapter: RawKeyValueStore = {
    readRaw: (key) => kv.getRaw(key),
    writeRaw: (key, raw) => kv.setRaw(key, raw),
    remove: (key) => kv.remove(key),
  };
  cachedIdentity = { provider: "kvstore-direct", raw: true };
  cachedStore = new SnapshotStore<PersistedChatWorkspace>(adapter, CHAT_DIRECT_KEY, {
    schema: CHAT_SCHEMA,
    version: CHAT_SCHEMA_VERSION,
    migrate: migrateChatWorkspace,
  });
  return cachedStore;
}

/**
 * The write-ahead journal for messages not yet in a committed snapshot.
 *
 * It is a SnapshotStore too, so a torn journal write is detected by checksum
 * and recovered from its staging copy — the journal must not be the one place
 * where a partial write silently eats a message.
 */
export function chatJournalStore(): SnapshotStore<ChatJournal> {
  if (cachedJournal) return cachedJournal;

  const provider = rawLocalProvider();
  if (provider) {
    cachedJournal = new SnapshotStore<ChatJournal>(provider, CHAT_JOURNAL_KEY, {
      schema: CHAT_JOURNAL_SCHEMA,
      version: 1,
    });
    return cachedJournal;
  }

  const kv = KvStore.getInstance();
  const adapter: RawKeyValueStore = {
    readRaw: (key) => kv.getRaw(key),
    writeRaw: (key, raw) => kv.setRaw(key, raw),
    remove: (key) => kv.remove(key),
  };
  cachedJournal = new SnapshotStore<ChatJournal>(adapter, "persistence.multichat.journal.v1", {
    schema: CHAT_JOURNAL_SCHEMA,
    version: 1,
  });
  return cachedJournal;
}

export function chatStorageIdentity(): StorageIdentity {
  chatWorkspaceSnapshotStore();
  return cachedIdentity ?? { provider: "unresolved", raw: false };
}

/**
 * One-time import of the pre-H1.2 workspace.
 *
 * Returns the legacy value, or null when there is none / it is unreadable.
 * The legacy key is NOT removed: it is the rollback copy for this migration,
 * and deleting a person's conversations to tidy a key is not a trade this
 * code makes.
 */
export function readLegacyChatWorkspace(): PersistedChatWorkspace | null {
  try {
    const legacy = KvStore.getInstance().get<unknown>(CHAT_LEGACY_KEY);
    if (!isWorkspaceShape(legacy)) return null;
    return legacy;
  } catch {
    return null;
  }
}

/** Test seam: forget the resolved store (storage itself is untouched). */
export function resetChatPersistenceForTests(): void {
  cachedStore = null;
  cachedJournal = null;
  cachedIdentity = null;
}
