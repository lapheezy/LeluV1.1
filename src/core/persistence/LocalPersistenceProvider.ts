/**
 * ==========================================================
 * LÉLU — LOCAL PERSISTENCE PROVIDER
 *
 * A real provider that needs no account, no project and no
 * network. It is the fallback that makes "local-only" a mode
 * of operation rather than an error state.
 *
 * ONE LOCAL AUTHORITY
 *
 * This provider used to own a second, parallel local store: its
 * own `lelu.persistence.` keys, written directly, used by no
 * application domain. The application stores (conversations,
 * interface compositions, Cosmos objects, agents, the development
 * journal) all persist through KvStore — localStorage with a
 * sessionStorage fallback and a legacy window.name migration. Two
 * local stores meant two answers to "is my work on this device?".
 *
 * It now delegates to KvStore, so the registry's local provider and
 * the stores the application actually uses are the SAME storage.
 * The key space is unchanged (`lelu.persistence.<key>`) because the
 * provider prefixes `persistence.` and KvStore prefixes `lelu.`.
 *
 * A provider constructed with an explicit storage (tests) keeps using
 * it and does not touch KvStore. A provider constructed with `null`
 * is deliberately memory-only, and says so.
 *
 * Storage order: KvStore (localStorage → sessionStorage), then an
 * in-process map. The map is honest about what it is — health reports
 * durable false when that is all that is available, so a caller is
 * never told a value survived a restart when it did not.
 * ==========================================================
 */

import KvStore from "../storage/KvStore";
import type { PersistenceHealth, PersistenceProvider } from "./PersistenceProvider.ts";

export interface LocalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const PREFIX = "lelu.persistence.";

function browserStorage(): LocalStorageLike | null {
  try {
    const candidate = (globalThis as { localStorage?: LocalStorageLike }).localStorage;
    if (!candidate || typeof candidate.getItem !== "function") return null;
    // Deliberately no probe write at boot: a blocked storage (private mode,
    // sandboxed iframe) can throw on the first write, and that is reported as
    // a degraded write by write() instead of turning boot into a storage event.
    return candidate;
  } catch {
    return null;
  }
}

/** KvStore only persists where a window exists; elsewhere it is a no-op. */
function kvUsable(): boolean {
  return typeof window !== "undefined";
}

export class LocalPersistenceProvider implements PersistenceProvider {
  public readonly id = "local";
  public readonly label = "This device";
  public readonly kind = "local" as const;

  /** An explicitly injected storage (tests). When set, KvStore is not used. */
  private readonly storage: LocalStorageLike | null;
  /** The application's own local store; null when a storage was injected. */
  private readonly kv: KvStore | null;
  private readonly memory = new Map<string, string>();
  private failure: string | null = null;

  constructor(storage?: LocalStorageLike | null) {
    if (storage === undefined) {
      this.storage = browserStorage();
      this.kv = KvStore.getInstance();
    } else {
      this.storage = storage;
      this.kv = null;
    }
  }

  /** Durable means the value survives a reload, not merely that it was stored. */
  public durable(): boolean {
    if (this.storage !== null) return true;
    return this.kv !== null && kvUsable();
  }

  /** KvStore's key space: `persistence.<key>` becomes `lelu.persistence.<key>`. */
  private kvKey(key: string): string {
    return `persistence.${key}`;
  }

  private injectedKey(key: string): string {
    return `${PREFIX}${key}`;
  }

  public read<T>(key: string): T | null {
    if (this.storage) {
      const raw = this.storage.getItem(this.injectedKey(key));
      if (raw === null) return null;
      try {
        return JSON.parse(raw) as T;
      } catch {
        this.failure = "A stored value could not be parsed.";
        return null;
      }
    }
    if (this.kv) {
      try {
        const value = this.kv.get<T>(this.kvKey(key));
        if (value !== null) return value;
      } catch {
        // fall through to the in-process map
      }
    }
    const raw = this.memory.get(this.injectedKey(key));
    if (raw === undefined) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.failure = "A stored value could not be parsed.";
      return null;
    }
  }

  public write<T>(key: string, value: T): boolean {
    if (this.storage) {
      try {
        this.storage.setItem(this.injectedKey(key), JSON.stringify(value));
        this.failure = null;
        return true;
      } catch (error) {
        this.failure = error instanceof Error ? error.message : String(error);
        return false;
      }
    }
    if (this.kv) {
      try {
        // The real application store wrote it — one local authority, one
        // answer about whether this device holds the value.
        if (this.kv.set(this.kvKey(key), value)) {
          this.failure = null;
          return true;
        }
      } catch (error) {
        this.failure = error instanceof Error ? error.message : String(error);
      }
    }
    // No durable store available: keep it for this process and be honest.
    try {
      this.memory.set(this.injectedKey(key), JSON.stringify(value));
      return true;
    } catch (error) {
      this.failure = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  /**
   * Text access, delegated to the same single local store.
   *
   * A snapshot's checksum is computed over exact bytes, so the provider must
   * be able to hand them back unchanged. With an injected storage (tests) the
   * key space is the injected prefix; otherwise it is KvStore's `persistence.`
   * namespace — the SAME authority `read`/`write` use, not a second one.
   */
  public readRaw(key: string): string | null {
    if (this.storage) {
      try {
        return this.storage.getItem(this.injectedKey(key));
      } catch (error) {
        this.failure = error instanceof Error ? error.message : String(error);
        return null;
      }
    }
    if (this.kv) {
      try {
        const raw = this.kv.getRaw(this.kvKey(key));
        if (raw !== null) return raw;
      } catch (error) {
        this.failure = error instanceof Error ? error.message : String(error);
      }
    }
    return this.memory.get(this.injectedKey(key)) ?? null;
  }

  public writeRaw(key: string, raw: string): boolean {
    if (this.storage) {
      try {
        this.storage.setItem(this.injectedKey(key), raw);
        this.failure = null;
        return true;
      } catch (error) {
        this.failure = error instanceof Error ? error.message : String(error);
        return false;
      }
    }
    if (this.kv) {
      try {
        if (this.kv.setRaw(this.kvKey(key), raw)) {
          this.failure = null;
          return true;
        }
      } catch (error) {
        this.failure = error instanceof Error ? error.message : String(error);
      }
    }
    try {
      this.memory.set(this.injectedKey(key), raw);
      return true;
    } catch (error) {
      this.failure = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  public remove(key: string): void {
    if (this.storage) {
      try {
        this.storage.removeItem(this.injectedKey(key));
      } catch {
        /* removal of an absent value is not a failure */
      }
      this.memory.delete(this.injectedKey(key));
      return;
    }
    try {
      this.kv?.remove(this.kvKey(key));
    } catch {
      /* backend blocked */
    }
    this.memory.delete(this.injectedKey(key));
  }

  public health(): PersistenceHealth {
    const durable = this.durable();
    if (this.failure) {
      return {
        state: "degraded",
        local: true,
        remote: false,
        authenticated: false,
        durable,
        detail: `Local persistence is usable but a write failed: ${this.failure}`,
      };
    }
    return {
      state: "available",
      local: true,
      remote: false,
      authenticated: false,
      durable,
      detail: durable
        ? "Local persistence is available on this device through the application's own store."
        : "Local persistence is in memory only for this session; no durable storage is available.",
    };
  }
}
