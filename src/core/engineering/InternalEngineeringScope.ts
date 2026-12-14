/**
 * ==========================================================
 * LÉLU — INTERNAL ENGINEERING SCOPE (H1.21H)
 *
 * ONE RULE, TWO RUNTIMES.
 *
 * The principal's record and its path rule used to live only in
 * `InternalEngineeringPrincipal.ts`, which imports the browser stores.
 * The runtime that applies a change runs under Node with no DOM, so it
 * could not import that module, and the apply path drifted onto a scope
 * of its own. A second scope is a second answer to "what may she write".
 *
 * This module has NO imports. The principal imports it and keeps its
 * public behaviour; the server's apply path imports it too and reads the
 * same record from the runtime's durable store. There is one prefix rule
 * (`principalCoversPath`) and one validator, so the two sides cannot
 * disagree.
 * ==========================================================
 */

/** Where the durable record lives, in the runtime's mediated key space. */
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

/** The paths a principal gets when nobody narrows them. */
export const INTERNAL_ENGINEERING_DEFAULT_PATHS = Object.freeze([
  "src/",
  "tests/",
  "plugins/",
  "scripts/",
  "docs/",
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

export interface InternalEngineeringRecordOptions {
  issuedBy?: string;
  paths?: string[];
  now?: number;
}

/** A stored value counts only if it is a record this principal could have issued. */
export function isInternalEngineeringPrincipalRecord(
  value: unknown,
): value is InternalEngineeringPrincipalRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<InternalEngineeringPrincipalRecord>;
  return (
    record.principalId === INTERNAL_ENGINEERING_PRINCIPAL_ID &&
    record.kind === "internal-engineering" &&
    Array.isArray(record.capabilities) &&
    record.capabilities.includes("engineering.apply") &&
    Array.isArray(record.scope?.paths ?? null) &&
    (record.scope?.paths ?? []).every((prefix) => typeof prefix === "string" && prefix.length > 0)
  );
}

/**
 * Does the recorded scope permit writing this project-relative path?
 *
 * A path is covered by a prefix when it equals the prefix (without the
 * trailing slash) or starts with the prefix followed by `/`. `..` is never
 * covered, whatever the prefixes say.
 */
export function principalCoversPath(record: InternalEngineeringPrincipalRecord, path: string): boolean {
  const clean = path.replace(/^\.?\//, "");
  if (clean.includes("..")) return false;
  return record.scope.paths.some(
    (prefix) => clean === prefix || clean.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`),
  );
}

/** Build the record the principal installs. The scope defaults are here, once. */
export function createInternalEngineeringPrincipalRecord(
  options: InternalEngineeringRecordOptions = {},
): InternalEngineeringPrincipalRecord {
  return Object.freeze({
    principalId: INTERNAL_ENGINEERING_PRINCIPAL_ID,
    kind: "internal-engineering" as const,
    capabilities: INTERNAL_ENGINEERING_CAPABILITIES,
    exclusions: INTERNAL_ENGINEERING_EXCLUSIONS,
    issuedAt: options.now ?? Date.now(),
    issuedBy: options.issuedBy ?? "owner:capability-test-phase",
    scope: Object.freeze({
      project: "own-repository" as const,
      paths: Object.freeze([...(options.paths ?? INTERNAL_ENGINEERING_DEFAULT_PATHS)]),
    }),
  });
}
