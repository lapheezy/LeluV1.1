/**
 * ==========================================================
 * LÉLU — PERSISTENCE PROVIDERS
 *
 * Persistence is infrastructure. It is not identity, and it
 * is not a precondition for LÉLU running.
 *
 * This contract is deliberately small: a provider says who it
 * is, what it can do, and how healthy it is. It does not own
 * authentication, it does not decide who the operator is, and
 * a cloud provider failing does not remove the local one.
 *
 * A provider's HEALTH is reported honestly:
 *   available     usable now
 *   degraded      usable locally, remote half failing or waiting
 *   unavailable   cannot be used at all
 *   unconfigured  nothing was configured for it (not an error)
 *
 * `remote: false` is the important field: it is what stops a
 * connected client from being reported as synchronized.
 * ==========================================================
 */

export type PersistenceKind = "local" | "cloud";

export type PersistenceHealthState = "available" | "degraded" | "unavailable" | "unconfigured";

export interface PersistenceHealth {
  state: PersistenceHealthState;
  /** Usable on this device, even with no network. */
  local: boolean;
  /** Actually writing beyond this device. */
  remote: boolean;
  /** Has a verified session for the remote half. */
  authenticated: boolean;
  /**
   * A value written now will still be there after this process ends.
   *
   * This is NOT the same question as `state`, and conflating the two is what
   * made H1.18 unsolvable from the outside: the browser local provider reported
   * `state: "available"`, `local: true` while its own detail said "in memory
   * only for this session", because with no window it has nowhere to write.
   * A caller that wants continuity asks THIS field.
   *
   * Required on purpose: a provider that will not answer the question is a
   * provider whose durability is unknown, and unknown must be visible rather
   * than default to true.
   */
  durable: boolean;
  detail: string;
}

export interface PersistenceProvider {
  readonly id: string;
  readonly label: string;
  readonly kind: PersistenceKind;
  /**
   * A runtime-installed local authority that must OUTRANK the browser default.
   *
   * The default local provider is the one that makes sense in a window
   * (`localStorage`). A process with no window — the runtime server — installs
   * its own durable local store, and registration alone is not enough: the
   * registry keeps insertion order, so the browser default would keep winning.
   * Exactly one provider may be preferred; `MediatedStore` resolves it first and
   * falls back to the normal order, so an absent or uninstalled runtime store
   * changes nothing.
   */
  readonly preferred?: boolean;
  health(): PersistenceHealth;
}

/**
 * The DATA half of persistence.
 *
 * `PersistenceProvider` above answers only "how healthy are you?". A
 * provider that can actually hold a value implements this too. The
 * contract is deliberately tiny — the key space is the caller's, and a
 * provider never interprets a value.
 *
 * The local provider implements it; a cloud provider can, but cloud
 * capability is NOT implied by being registered. Use
 * `isPersistenceStore` before treating a provider as storage.
 */
export interface PersistenceStore {
  read<T>(key: string): T | null;
  /** True only when the value was actually stored (durably or in memory). */
  write<T>(key: string, value: T): boolean;
  remove(key: string): void;
  /**
   * Text access, for stores that must preserve exact bytes (snapshots with
   * checksums). Optional: a provider can hold data without exposing text, and
   * `isRawPersistenceStore` is the only way a caller may assume otherwise.
   */
  readRaw?(key: string): string | null;
  writeRaw?(key: string, raw: string): boolean;
}

/** Narrow a health-reporting provider to one that can also hold data. */
export function isPersistenceStore(provider: PersistenceProvider): provider is PersistenceProvider & PersistenceStore {
  const candidate = provider as PersistenceProvider & Partial<PersistenceStore>;
  return typeof candidate.read === "function" && typeof candidate.write === "function" && typeof candidate.remove === "function";
}

/** Narrow further to a provider that preserves exact stored text. */
export function isRawPersistenceStore(
  provider: PersistenceProvider,
): provider is PersistenceProvider & PersistenceStore & Required<Pick<PersistenceStore, "readRaw" | "writeRaw">> {
  if (!isPersistenceStore(provider)) return false;
  return typeof provider.readRaw === "function" && typeof provider.writeRaw === "function";
}

export default class PersistenceRegistry {
  private static instance: PersistenceRegistry | null = null;

  private providers = new Map<string, PersistenceProvider>();

  private constructor() {}

  public static getInstance(): PersistenceRegistry {
    if (!PersistenceRegistry.instance) PersistenceRegistry.instance = new PersistenceRegistry();
    return PersistenceRegistry.instance;
  }

  /** Register (or replace) a provider by id. */
  public register(provider: PersistenceProvider): void {
    this.providers.set(provider.id, provider);
  }

  public unregister(id: string): void {
    this.providers.delete(id);
  }

  public get(id: string): PersistenceProvider | null {
    return this.providers.get(id) ?? null;
  }

  public all(): PersistenceProvider[] {
    return [...this.providers.values()];
  }

  public local(): PersistenceProvider[] {
    return this.all().filter((provider) => provider.kind === "local");
  }

  public cloud(): PersistenceProvider[] {
    return this.all().filter((provider) => provider.kind === "cloud");
  }

  /** The cloud provider status surfaces describe; the first registered. */
  public primaryCloud(): PersistenceProvider | null {
    return this.cloud()[0] ?? null;
  }

  /** Is any provider usable for durable local work? */
  public hasLocal(): boolean {
    return this.local().some((provider) => {
      try {
        return provider.health().local;
      } catch {
        return false;
      }
    });
  }

  /** Honest per-provider health. A throwing provider is reported as down. */
  public health(): Array<PersistenceHealth & { id: string; label: string; kind: PersistenceKind }> {
    return this.all().map((provider) => {
      try {
        return { id: provider.id, label: provider.label, kind: provider.kind, ...provider.health() };
      } catch (error) {
        return {
          id: provider.id,
          label: provider.label,
          kind: provider.kind,
          state: "unavailable" as const,
          local: false,
          remote: false,
          authenticated: false,
          durable: false,
          detail: `The ${provider.label} provider failed to report: ${
            error instanceof Error ? error.message : String(error)
          }`,
        };
      }
    });
  }

  /** Test seam: forget every provider. */
  public reset(): void {
    this.providers.clear();
  }
}
