/**
 * ==========================================================
 * LÉLU — LOCAL PERSISTENCE PROVIDER
 *
 * A real provider that needs no account, no project and no
 * network. It is the fallback that makes "local-only" a mode
 * of operation rather than an error state.
 *
 * Storage order: localStorage, then an in-process map. The
 * map is honest about what it is — health reports durable
 * false when that is all that is available, so a caller is
 * never told a value survived a restart when it did not.
 *
 * Keys are namespaced (`lelu.persistence.`) so this cannot
 * collide with the existing stores' own keys.
 * ==========================================================
 */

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

export class LocalPersistenceProvider implements PersistenceProvider {
  public readonly id = "local";
  public readonly label = "This device";
  public readonly kind = "local" as const;

  private readonly storage: LocalStorageLike | null;
  private readonly memory = new Map<string, string>();
  private failure: string | null = null;

  constructor(storage?: LocalStorageLike | null) {
    this.storage = storage === undefined ? browserStorage() : storage;
  }

  /** Durable means the value survives a reload, not merely that it was stored. */
  public durable(): boolean {
    return this.storage !== null;
  }

  private key(key: string): string {
    return `${PREFIX}${key}`;
  }

  public read<T>(key: string): T | null {
    const raw = this.storage ? this.storage.getItem(this.key(key)) : (this.memory.get(this.key(key)) ?? null);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      // A corrupt value must not throw out of a read; report absence.
      this.failure = "A stored value could not be parsed.";
      return null;
    }
  }

  public write<T>(key: string, value: T): boolean {
    const serialized = JSON.stringify(value);
    try {
      if (this.storage) {
        this.storage.setItem(this.key(key), serialized);
      } else {
        this.memory.set(this.key(key), serialized);
      }
      this.failure = null;
      return true;
    } catch (error) {
      this.failure = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  public remove(key: string): void {
    try {
      if (this.storage) {
        this.storage.removeItem(this.key(key));
      } else {
        this.memory.delete(this.key(key));
      }
    } catch {
      /* removal of an absent value is not a failure */
    }
  }

  public health(): PersistenceHealth {
    const durable = this.durable();
    if (this.failure) {
      return {
        state: "degraded",
        local: true,
        remote: false,
        authenticated: false,
        detail: `Local persistence is usable but a write failed: ${this.failure}`,
      };
    }
    return {
      state: "available",
      local: true,
      remote: false,
      authenticated: false,
      detail: durable
        ? "Local persistence is available on this device."
        : "Local persistence is in memory only for this session; no durable storage is available.",
    };
  }
}
