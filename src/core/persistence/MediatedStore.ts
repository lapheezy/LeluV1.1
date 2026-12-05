/**
 * ==========================================================
 * LÉLU — MEDIATED STORE
 *
 * The single replacement for `KvStore.getInstance()` in the
 * application domains that used to call the storage backend
 * directly.
 *
 * WHY THIS EXISTS
 * ---------------
 * H1.2 made chat history genuinely provider-mediated and left
 * seven other domains reading and writing `KvStore` directly.
 * A provider contract that only one domain uses is a contract,
 * not an architecture. This module is how the rest of the
 * application moves onto the same contract without changing
 * what it stores or where the authority lives.
 *
 * WHAT IT IS NOT
 * --------------
 * It is not a second store. It owns no map, no cache and no
 * serialisation of its own: every read and write goes to the
 * registered local provider, which already delegates to
 * KvStore. `providerId()` says which path actually served the
 * call, so a fallback is visible rather than disguised.
 *
 * MIGRATION, NOT A SECOND TRUTH
 * -----------------------------
 * The provider's key space is `persistence.<key>` inside
 * KvStore's `lelu.` namespace, so a domain key written
 * directly by an earlier build (`lelu.cosmos.objects.v1`)
 * lives at a different address than the mediated one
 * (`lelu.persistence.cosmos.objects.v1`).
 *
 * The first read of a key therefore imports the legacy value
 * into the provider and returns it. The legacy copy is NEVER
 * removed: it is the rollback copy, and keeping it is what
 * makes this migration reversible. After the import the
 * provider copy is authoritative, and every write goes there.
 *
 * `remove()` deletes both copies. That is deliberate: a delete
 * that only cleared the mediated address would let the legacy
 * copy resurrect the value on the next read.
 * ==========================================================
 */

import KvStore from "../storage/KvStore";
import PersistenceRegistry, {
  isPersistenceStore,
  type PersistenceProvider,
  type PersistenceStore,
} from "./PersistenceProvider";
import { installDefaultPersistenceProviders } from "./defaultProviders";

/** What a domain is allowed to do with this store. */
export interface MediatedStoreSurface {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): boolean;
  getRaw(key: string): string | null;
  setRaw(key: string, raw: string): boolean;
  remove(key: string): void;
}

export default class MediatedStore implements MediatedStoreSurface {
  private static instance: MediatedStore | null = null;

  /** Legacy reads that already found nothing, so a hot path is not re-probed. */
  private readonly legacyMisses = new Set<string>();
  /** Keys this instance has imported or written through the provider. */
  private readonly mediatedKeys = new Set<string>();

  private constructor() {
    // Registering is not a dependency: with no provider registered at all the
    // store reports `kvstore-direct` and still works.
    installDefaultPersistenceProviders();
  }

  public static getInstance(): MediatedStore {
    if (!MediatedStore.instance) MediatedStore.instance = new MediatedStore();
    return MediatedStore.instance;
  }

  /** Test seam: drop the singleton so a new provider set is observed. */
  public static resetForTests(): void {
    MediatedStore.instance = null;
  }

  /** The provider that served the last call, for diagnostics and tests. */
  public providerId(): string {
    // The provider that actually served the call, not whichever local provider
    // happens to be registered first: a runtime-installed store is preferred,
    // and reporting the browser default for its writes would hide that.
    return this.provider()?.id ?? "kvstore-direct";
  }

  /** True when reads and writes go through the PersistenceStore contract. */
  public mediated(): boolean {
    return this.provider() !== null;
  }

  /**
   * Whether the provider that would serve a write can hold it across a
   * restart. A provider that does not report durability is not claimed as
   * durable: "no answer" is not "yes".
   */
  public providerDurable(): boolean {
    const provider = this.provider() as
      | (PersistenceProvider & PersistenceStore & { durable?: () => boolean })
      | null;
    if (!provider || typeof provider.durable !== "function") return false;
    try {
      return provider.durable();
    } catch {
      return false;
    }
  }

  private provider(): (PersistenceProvider & PersistenceStore) | null {
    const registry = PersistenceRegistry.getInstance();
    const candidates = registry.local();
    // A preferred provider is a runtime-installed local authority (see
    // PersistenceProvider.preferred). Only one is honoured; the rest keep the
    // registration order that made the browser provider the default.
    for (const candidate of candidates) {
      if (candidate.preferred === true && isPersistenceStore(candidate)) return candidate;
    }
    for (const candidate of candidates) {
      if (isPersistenceStore(candidate)) return candidate;
    }
    return null;
  }

  /**
   * Import a legacy value into the provider the first time a key is read.
   *
   * Only the first mediated read of a key that the provider does not have
   * consults the legacy address. The legacy bytes are copied, never moved.
   */
  private importLegacy<T>(key: string, provider: PersistenceStore): T | null {
    if (this.legacyMisses.has(key)) return null;
    const legacy = KvStore.getInstance().get<T>(key);
    if (legacy === null) {
      this.legacyMisses.add(key);
      return null;
    }
    provider.write(key, legacy);
    this.mediatedKeys.add(key);
    return legacy;
  }

  private importLegacyRaw(key: string, provider: PersistenceStore): string | null {
    if (this.legacyMisses.has(key)) return null;
    const legacy = KvStore.getInstance().getRaw(key);
    if (legacy === null) {
      this.legacyMisses.add(key);
      return null;
    }
    provider.writeRaw?.(key, legacy);
    this.mediatedKeys.add(key);
    return legacy;
  }

  public get<T>(key: string): T | null {
    const provider = this.provider();
    if (!provider) return KvStore.getInstance().get<T>(key);
    const value = provider.read<T>(key);
    if (value !== null) {
      this.mediatedKeys.add(key);
      return value;
    }
    return this.importLegacy<T>(key, provider);
  }

  public set<T>(key: string, value: T): boolean {
    const provider = this.provider();
    if (!provider) return KvStore.getInstance().set(key, value);
    const stored = provider.write(key, value);
    if (stored) {
      this.mediatedKeys.add(key);
      // A successful mediated write supersedes the legacy copy; it is left in
      // place as the rollback copy and is never read again for this key.
      this.legacyMisses.add(key);
    }
    return stored;
  }

  public getRaw(key: string): string | null {
    const provider = this.provider();
    if (!provider) return KvStore.getInstance().getRaw(key);
    const raw = provider.readRaw?.(key) ?? null;
    if (raw !== null) {
      this.mediatedKeys.add(key);
      return raw;
    }
    return this.importLegacyRaw(key, provider);
  }

  public setRaw(key: string, raw: string): boolean {
    const provider = this.provider();
    if (!provider) return KvStore.getInstance().setRaw(key, raw);
    if (!provider.writeRaw) {
      // A provider that can hold data but not exact text cannot back this
      // call. Say so rather than pretending the bytes were preserved.
      return false;
    }
    const stored = provider.writeRaw(key, raw);
    if (stored) {
      this.mediatedKeys.add(key);
      this.legacyMisses.add(key);
    }
    return stored;
  }

  public remove(key: string): void {
    const provider = this.provider();
    if (!provider) {
      KvStore.getInstance().remove(key);
      return;
    }
    provider.remove(key);
    // The legacy copy must go too, or the next read imports it back.
    KvStore.getInstance().remove(key);
    this.legacyMisses.add(key);
    this.mediatedKeys.delete(key);
  }

  /** Which keys this instance read or wrote through the provider. */
  public touchedKeys(): string[] {
    return [...this.mediatedKeys];
  }
}
