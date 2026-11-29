/**
 * ==========================================================
 * LÉLU — ADMISSION POLICY
 *
 * Who is allowed in, and as what. This is LÉLU's own policy:
 * it reads configuration, not an infrastructure provider, and
 * the same rules apply whether the credential was verified by
 * LÉLU's signed session or by Supabase.
 *
 * Modes:
 *   passphrase — one owner passphrase (LÉLU_ACCESS_PASSWORD). The
 *                holder IS the owner; there is nobody else to name.
 *   email      — a named, owner-controlled allowlist
 *                (LELU_ACCESS_EMAILS). LELU_OWNER_EMAIL names the owner
 *                and is admitted implicitly, so an owner can never lock
 *                themselves out of their own allowlist.
 *   closed     — nothing configured; the access gate stays open and says
 *                so loudly (existing behaviour, unchanged here).
 *
 * Registration is owner-controlled by construction: there is no
 * endpoint that adds an address. Changing who may enter means
 * changing the allowlist on the deployment.
 *
 * Revocation is checked when a session is VERIFIED, not only when it is
 * issued: removing an address (or changing which address is the owner)
 * takes effect on the next request, for sessions already in the wild.
 * ==========================================================
 */

import { normalizeLeluRole, type LeluRole } from "../identity/LeluRoles.ts";

export type AdmissionMode = "closed" | "passphrase" | "email";

export type EnvReader = (name: string) => string | undefined;

export interface AdmissionConfig {
  mode: AdmissionMode;
  /** Is admission configured at all? False leaves the gate open. */
  enabled: boolean;
  ownerEmail: string | null;
  /** Every admitted address, lower-case, owner included. */
  allowedEmails: string[];
  /** The passphrase half is configured. */
  hasPassphrase: boolean;
}

export function normalizeEmail(raw: string | undefined | null): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
  return value;
}

/** Split an allowlist on commas or whitespace, dropping anything invalid. */
export function parseEmailList(raw: string | undefined): string[] {
  if (typeof raw !== "string") return [];
  const seen = new Set<string>();
  for (const part of raw.split(/[,\s]+/)) {
    const email = normalizeEmail(part);
    if (email) seen.add(email);
  }
  return [...seen];
}

export function readAdmissionConfig(readEnv: EnvReader): AdmissionConfig {
  const hasPassphrase = Boolean((readEnv("LELU_ACCESS_PASSWORD") ?? "").trim());
  const ownerEmail = normalizeEmail(readEnv("LELU_OWNER_EMAIL"));
  const allowedEmails = parseEmailList(readEnv("LELU_ACCESS_EMAILS"));
  // The owner is admitted by definition. This is additive and cannot be
  // used to admit anybody else.
  if (ownerEmail && !allowedEmails.includes(ownerEmail)) allowedEmails.unshift(ownerEmail);

  const mode: AdmissionMode = allowedEmails.length > 0
    ? "email"
    : hasPassphrase
      ? "passphrase"
      : "closed";

  return {
    mode,
    enabled: mode !== "closed",
    ownerEmail,
    allowedEmails,
    hasPassphrase,
  };
}

/**
 * The role an admitted address holds, or null when it is not admitted.
 *
 * Exactly one owner: LELU_OWNER_EMAIL. Everyone else on the allowlist is a
 * member. A deployment that names no owner has no address-based owner at
 * all — the passphrase holder is the owner in that mode.
 */
export function roleForAdmittedEmail(
  email: string | null,
  config: AdmissionConfig,
): LeluRole | null {
  const address = normalizeEmail(email);
  if (!address || !config.allowedEmails.includes(address)) return null;
  if (config.ownerEmail && address === config.ownerEmail) return "owner";
  return "member";
}

/** May this address enter at all? */
export function isAdmittedEmail(email: string | null, config: AdmissionConfig): boolean {
  return roleForAdmittedEmail(email, config) !== null;
}

/**
 * The owner's role in passphrase mode. There is no address to compare, so
 * the principal is the operator: `owner:passphrase`.
 */
export const PASSPHRASE_OWNER_SUBJECT = "owner:passphrase";

/** A reason naming names only — never a value, never a credential. */
export function describeAdmission(config: AdmissionConfig): string {
  if (config.mode === "closed") {
    return "No admission is configured (LELU_ACCESS_PASSWORD / LELU_ACCESS_EMAILS); the access gate is open.";
  }
  if (config.mode === "passphrase") {
    return "Owner passphrase admission; the holder is the owner.";
  }
  const owner = config.ownerEmail ? ` Owner: ${config.ownerEmail}.` : " No LELU_OWNER_EMAIL is set, so no address holds owner authority.";
  return `Email allowlist admission for ${config.allowedEmails.length} address(es).${owner}`;
}

/** Normalize a role string for callers that have one already. */
export function admitRole(raw: unknown): LeluRole | null {
  return normalizeLeluRole(raw);
}
