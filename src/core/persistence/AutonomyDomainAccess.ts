/**
 * ==========================================================
 * LÉLU — AUTONOMY DOMAIN ACCESS
 *
 * The eight inventoried persistence domains (H1.3) are
 * provider-mediated, but they are not SCOPED: `MediatedStore`
 * will read or write any key a caller names. That is fine for
 * application modules that own their keys, and wrong for an
 * autonomous runtime that decides which keys to touch.
 *
 * This module is the boundary the runtime goes through:
 *
 *   1. the grant must be live, and must cover BOTH the domain
 *      and the operation (authority.authorize re-checks the
 *      live configuration, not the grant alone);
 *   2. the key must belong to the domain. Ownership is by
 *      namespace, derived from the same inventory H1.3 uses,
 *      so a chat-history grant cannot rewrite the neural map
 *      or the agent state by naming its key;
 *   3. only then does the call reach `MediatedStore`, i.e. the
 *      same provider contract every domain already writes
 *      through. There is no second store.
 *
 * WHAT THIS DOES NOT DO
 * ---------------------
 * It adds no new storage, no cache and no serialization. It does
 * not widen any human gate: a runtime without a grant gets a
 * refusal, and nothing here can authorize a real-project write.
 * ==========================================================
 */

import MediatedStore from "./MediatedStore.ts";
import {
  persistenceDomains,
  type PersistenceDomainId,
} from "./domainInventory.ts";
import type InternalAutonomyAuthority from "../access/InternalAutonomyAuthority.ts";
import type {
  AutonomyAccessAudit,
  AutonomyOperation,
  InternalAutonomyGrant,
} from "../access/InternalAutonomyAuthority.ts";

/**
 * The key namespace each domain owns, taken from the keys its owners pass to
 * `MediatedStore` (the inventory's `storageKeys`, with any `lelu.` prefix
 * dropped). `tests/h1-4-internal-autonomy-access.test.ts` proves every
 * namespace below is named by that domain's inventory entry, so this cannot
 * drift away from the inventory unnoticed.
 */
export const DOMAIN_KEY_NAMESPACES: Readonly<Record<PersistenceDomainId, readonly string[]>> = Object.freeze({
  "chat-history": ["multichat"],
  "thread-identity": ["wp18", "thread", "spatial"],
  "workspace-layout": ["interfaces", "workspace"],
  "cosmos-spatial": ["cosmos"],
  "neural-map": ["cognition", "neural"],
  "user-preferences": ["experience", "performance", "character", "companion"],
  "agent-state": ["agents", "agent"],
  "development-records": ["selfdev", "missions", "improvements"],
});

/** The namespace of a domain key, ignoring the backend's `lelu.` prefix. */
export function keyNamespace(key: string): string | null {
  if (typeof key !== "string") return null;
  const stripped = key.startsWith("lelu.") ? key.slice("lelu.".length) : key;
  const [namespace] = stripped.split(".");
  return namespace ? namespace : null;
}

export function domainOwnsKey(domain: PersistenceDomainId, key: string): boolean {
  const namespace = keyNamespace(key);
  if (!namespace) return false;
  return (DOMAIN_KEY_NAMESPACES[domain] ?? []).includes(namespace);
}

/** Every namespace declared above, for the inventory cross-check. */
export function declaredNamespaces(): Array<{ domain: PersistenceDomainId; namespace: string }> {
  return persistenceDomains().flatMap((domain) =>
    (DOMAIN_KEY_NAMESPACES[domain.id] ?? []).map((namespace) => ({ domain: domain.id, namespace })),
  );
}

export type DomainResult<T> =
  | { ok: true; value: T; providerId: string }
  | { ok: false; reason: string };

export interface DomainAccessOptions {
  authority: InternalAutonomyAuthority;
  grant: InternalAutonomyGrant | null;
  store?: Pick<MediatedStore, "get" | "set" | "remove" | "providerId">;
}

/**
 * A scoped handle over the real mediated store. It is created with exactly one
 * grant and performs exactly that grant's work; it is not a global bypass and
 * it exposes no way to obtain a broader one.
 */
export default class AutonomyDomainAccess {
  private readonly authority: InternalAutonomyAuthority;
  private readonly grant: InternalAutonomyGrant | null;
  private readonly store: Pick<MediatedStore, "get" | "set" | "remove" | "providerId">;

  constructor(options: DomainAccessOptions) {
    this.authority = options.authority;
    this.grant = options.grant;
    this.store = options.store ?? MediatedStore.getInstance();
  }

  /** What this handle may touch, for status surfaces. Never a value. */
  public scope(): { subject: string | null; domains: PersistenceDomainId[]; operations: AutonomyOperation[] } {
    return {
      subject: this.grant?.subject ?? null,
      domains: [...(this.grant?.domains ?? [])],
      operations: [...(this.grant?.operations ?? [])],
    };
  }

  public providerId(): string {
    return this.store.providerId();
  }

  /** The provider's reported id and whether it says it is durable. */
  public audit(): readonly AutonomyAccessAudit[] {
    return this.authority.audit();
  }

  public read<T>(domain: PersistenceDomainId, key: string): DomainResult<T | null> {
    const gate = this.gate(domain, "read", key);
    if (!gate.ok) return gate;
    return { ok: true, value: this.store.get<T>(key), providerId: this.store.providerId() };
  }

  public write<T>(domain: PersistenceDomainId, key: string, value: T): DomainResult<true> {
    const gate = this.gate(domain, "write", key);
    if (!gate.ok) return gate;
    const stored = this.store.set(key, value);
    if (!stored) {
      return { ok: false, reason: `The persistence provider refused the write to "${key}".` };
    }
    return { ok: true, value: true, providerId: this.store.providerId() };
  }

  public remove(domain: PersistenceDomainId, key: string): DomainResult<true> {
    const gate = this.gate(domain, "remove", key);
    if (!gate.ok) return gate;
    this.store.remove(key);
    return { ok: true, value: true, providerId: this.store.providerId() };
  }

  /**
   * The one place access is decided: authority first (live config, expiry,
   * epoch, operation), then ownership (this domain may not write that key).
   */
  private gate(
    domain: PersistenceDomainId,
    operation: AutonomyOperation,
    key: string,
  ): { ok: true } | { ok: false; reason: string } {
    if (typeof key !== "string" || key.trim() === "") {
      return { ok: false, reason: "A persistence key must be a non-empty string." };
    }
    if (!persistenceDomains().some((entry) => entry.id === domain)) {
      return { ok: false, reason: `Unknown persistence domain "${String(domain)}".` };
    }
    const decision = this.authority.authorize(this.grant, domain, operation);
    if (!decision.allowed) return { ok: false, reason: decision.reason };
    if (!domainOwnsKey(domain, key)) {
      return {
        ok: false,
        reason:
          `Key "${key}" does not belong to the "${domain}" domain. ` +
          `Its namespaces are: ${(DOMAIN_KEY_NAMESPACES[domain] ?? []).join(", ")}.`,
      };
    }
    return { ok: true };
  }
}
