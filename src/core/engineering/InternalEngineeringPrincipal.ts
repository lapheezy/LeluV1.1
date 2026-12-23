/**
 * ==========================================================
 * LÉLU — INTERNAL ENGINEERING PRINCIPAL
 *
 * WHO THIS IS
 *
 * A principal that belongs to LÉLU's own runtime, not to a
 * person and not to a browser session. It exists so that
 * ordinary engineering work on her own repository — reading
 * source, writing a module, running the checks, applying a
 * verified change — does not require a human to sign in and
 * approve each act.
 *
 * WHAT IT IS NOT
 *
 * It is not a fabricated user. It carries no email, no
 * provider session and no role claim from an identity
 * provider, so nothing that resolves a HUMAN principal can
 * mistake it for one:
 *
 *   • `EngineeringAuthorization.identity()` still returns null
 *     when only this principal is present.
 *   • `OperatorApprovalGate.issue()` therefore still refuses,
 *     which is what keeps L5+ consequential acts un-approvable
 *     by LÉLU herself.
 *
 * SCOPE
 *
 * Its capabilities are exactly the engineering acts. It never
 * covers secrets, other accounts, financial assets or external
 * systems, and those exclusions are recorded in the record
 * itself rather than left to convention.
 *
 * DURABILITY
 *
 * The record lives in the runtime's key-value store, so it
 * survives a process restart with the rest of the persisted
 * runtime — authorization does not silently disappear on
 * reboot, and does not have to be re-granted by hand.
 * ==========================================================
 */

import KvStore from "../storage/KvStore";
import MediatedStore from "../persistence/MediatedStore";

export const INTERNAL_ENGINEERING_PRINCIPAL_KEY = "lelu.engineering.principal.v1";
export const INTERNAL_ENGINEERING_PRINCIPAL_ID = "lelu:internal-engineering";

/** Exactly the acts this principal may perform. */
export const INTERNAL_ENGINEERING_CAPABILITIES = Object.freeze([
  "engineering.read",
  "engineering.write",
  "engineering.test",
  "engineering.apply",
] as const);

/** Recorded so the limit is data, not a comment someone can drift from. */
export const INTERNAL_ENGINEERING_EXCLUSIONS = Object.freeze([
  "owner.l5.consequential",
  "human.approval",
  "secrets",
  "unrelated-accounts",
  "financial-assets",
  "external-systems",
] as const);

export interface InternalEngineeringPrincipalRecord {
  readonly principalId: string;
  readonly kind: "internal-engineering";
  readonly capabilities: readonly string[];
  readonly exclusions: readonly string[];
  readonly issuedAt: number;
  readonly issuedBy: string;
  readonly scope: {
    readonly project: "own-repository";
    /** Path prefixes this principal may write. */
    readonly paths: readonly string[];
  };
}

export interface InstallOptions {
  issuedBy?: string;
  paths?: string[];
  now?: number;
}

function isValid(value: unknown): value is InternalEngineeringPrincipalRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<InternalEngineeringPrincipalRecord>;
  return (
    record.principalId === INTERNAL_ENGINEERING_PRINCIPAL_ID &&
    record.kind === "internal-engineering" &&
    Array.isArray(record.capabilities) &&
    record.capabilities.includes("engineering.apply") &&
    Array.isArray(record.scope?.paths ?? null)
  );
}

export default class InternalEngineeringPrincipal {
  private static instance: InternalEngineeringPrincipal | null = null;

  private cached: InternalEngineeringPrincipalRecord | null | undefined;

  private constructor() {}

  public static getInstance(): InternalEngineeringPrincipal {
    if (!InternalEngineeringPrincipal.instance) {
      InternalEngineeringPrincipal.instance = new InternalEngineeringPrincipal();
    }
    return InternalEngineeringPrincipal.instance;
  }

  public static resetForTests(): void {
    InternalEngineeringPrincipal.instance = null;
  }

  /**
   * Install the principal. Idempotent: issuing again keeps the original
   * `issuedAt`, so a restart or a second boot cannot rewrite the history of
   * when this authority began.
   */
  /**
   * Write the record where the runtime will find it after a restart.
   *
   * `MediatedStore` is the domain store the rest of the persisted runtime uses
   * and it works under Node as well as in a browser. `KvStore` is the browser
   * fallback. Both are tried, and the answer is REPORTED: an authority that
   * cannot be written must never look installed.
   */
  private write(record: InternalEngineeringPrincipalRecord): boolean {
    let wrote = false;
    try {
      if (MediatedStore.getInstance().set(INTERNAL_ENGINEERING_PRINCIPAL_KEY, record)) wrote = true;
    } catch {
      /* reported through `wrote` */
    }
    try {
      if (KvStore.getInstance().set(INTERNAL_ENGINEERING_PRINCIPAL_KEY, record)) wrote = true;
    } catch {
      /* reported through `wrote` */
    }
    return wrote;
  }

  private readStored(): unknown {
    try {
      const value = MediatedStore.getInstance().get<unknown>(INTERNAL_ENGINEERING_PRINCIPAL_KEY);
      if (value !== null && value !== undefined) return value;
    } catch {
      /* fall through to the browser store */
    }
    try {
      return KvStore.getInstance().get<unknown>(INTERNAL_ENGINEERING_PRINCIPAL_KEY);
    } catch {
      return null;
    }
  }

  public install(options: InstallOptions = {}): InternalEngineeringPrincipalRecord {
    const existing = this.current();
    if (existing) return existing;
    const record: InternalEngineeringPrincipalRecord = Object.freeze({
      principalId: INTERNAL_ENGINEERING_PRINCIPAL_ID,
      kind: "internal-engineering",
      capabilities: INTERNAL_ENGINEERING_CAPABILITIES,
      exclusions: INTERNAL_ENGINEERING_EXCLUSIONS,
      issuedAt: options.now ?? Date.now(),
      issuedBy: options.issuedBy ?? "owner:capability-test-phase",
      scope: Object.freeze({
        project: "own-repository",
        paths: Object.freeze([...(options.paths ?? ["src/", "tests/", "plugins/", "scripts/", "docs/"])]),
      }),
    });
    if (!this.write(record)) {
      // Refusing is the only honest answer: an authority that is only in
      // memory disappears on restart, which is the failure this principal
      // exists to prevent.
      throw new Error(
        "The internal engineering principal could not be persisted, so it was not installed. " +
          "No durable store accepted the record; nothing was silently granted.",
      );
    }
    this.cached = record;
    return record;
  }

  /** The durable record, or null. Never fabricates one. */
  public current(): InternalEngineeringPrincipalRecord | null {
    if (this.cached !== undefined) return this.cached;
    const stored = this.readStored();
    this.cached = isValid(stored) ? stored : null;
    return this.cached;
  }

  public enabled(): boolean {
    return this.current() !== null;
  }

  /** Does its recorded scope permit writing this project-relative path? */
  public covers(path: string): boolean {
    const record = this.current();
    if (!record) return false;
    const clean = path.replace(/^\.?\//, "");
    if (clean.includes("..")) return false;
    return record.scope.paths.some((prefix) => clean === prefix || clean.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`));
  }

  public revoke(): void {
    try {
      MediatedStore.getInstance().remove(INTERNAL_ENGINEERING_PRINCIPAL_KEY);
    } catch {
      /* a revoke that cannot reach the store is still a revoke in this process */
    }
    try {
      KvStore.getInstance().remove(INTERNAL_ENGINEERING_PRINCIPAL_KEY);
    } catch {
      /* as above */
    }
    this.cached = null;
  }

  public status(): { installed: boolean; principalId: string | null; issuedAt: number | null; paths: string[] } {
    const record = this.current();
    return {
      installed: record !== null,
      principalId: record?.principalId ?? null,
      issuedAt: record?.issuedAt ?? null,
      paths: record ? [...record.scope.paths] : [],
    };
  }
}
