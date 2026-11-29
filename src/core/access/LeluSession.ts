/**
 * ==========================================================
 * LÉLU — OWN SESSION (server side)
 *
 * LÉLU's session is signed by LÉLU, not by an infrastructure
 * provider. It carries the principal, the role and an epoch,
 * so the server can answer "who is this and may they still
 * enter?" with no network call and no vendor.
 *
 * This is the piece that used to be missing. Admission ran
 * through Supabase, and EngineeringAuthorization read the
 * Supabase client, so a Supabase outage removed the operator's
 * identity along with their data. Now the operator's identity
 * survives an outage: it is an HMAC over a payload this
 * process already holds.
 *
 * TWO TOKEN SHAPES, ON PURPOSE
 *
 *   v1.<expiry>.<payload>.<mac>   the current form. Contains the
 *                                 principal, role and epoch, so it can be
 *                                 revoked (allowlist removal, owner change,
 *                                 epoch bump) before it expires.
 *   <expiry>.<mac>                the legacy passphrase form. Still
 *                                 verified in passphrase-only deployments so
 *                                 existing owner cookies keep working. It is
 *                                 NOT accepted once named users are required,
 *                                 because it cannot say WHICH user it is —
 *                                 accepting it there would let any
 *                                 passphrase-era cookie bypass the allowlist.
 *
 * SECRETS: the session secret is read from LELU_SESSION_SECRET. When it is
 * unset a random per-process secret is generated (existing behaviour), which
 * means sessions do not survive a restart — the gate already warns about it.
 * No function here returns the secret, a token, or any part of either.
 * ==========================================================
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { LeluIdentityRecord } from "../identity/IdentityContext.ts";
import type { LeluRole } from "../identity/LeluRoles.ts";
import {
  PASSPHRASE_OWNER_SUBJECT,
  readAdmissionConfig,
  roleForAdmittedEmail,
  type EnvReader,
} from "./AdmissionPolicy.ts";

export const SESSION_COOKIE = "lelu_session";
export const SESSION_CLAIM_VERSION = "v1";
export const DEFAULT_SESSION_DAYS = 30;

/** One per process when no secret is configured, so signing and verifying agree. */
let processSecret: string | null = null;

export function sessionSecret(readEnv: EnvReader): string {
  const configured = (readEnv("LELU_SESSION_SECRET") ?? "").trim();
  if (configured) return configured;
  if (!processSecret) processSecret = randomBytes(32).toString("hex");
  return processSecret;
}

/** Test seam only: forget a generated process secret. */
export function resetProcessSessionSecretForTests(): void {
  processSecret = null;
}

export function sessionDays(readEnv: EnvReader): number {
  const raw = Number(readEnv("LELU_SESSION_DAYS") ?? DEFAULT_SESSION_DAYS);
  return Math.max(1, Math.min(365, Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_SESSION_DAYS));
}

/** Bump LELU_SESSION_EPOCH to revoke every issued session at once. */
export function sessionEpoch(readEnv: EnvReader): number {
  const raw = Number((readEnv("LELU_SESSION_EPOCH") ?? "0").trim());
  return Number.isFinite(raw) && raw >= 0 ? Math.trunc(raw) : 0;
}

export interface LeluSessionClaims {
  version: typeof SESSION_CLAIM_VERSION;
  subject: string;
  email: string | null;
  role: LeluRole;
  issuedAt: number;
  expiresAt: number;
  epoch: number;
}

export type SessionVerification =
  | { ok: true; claims: LeluSessionClaims }
  | { ok: false; reason: string };

function mac(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function sameMac(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** The legacy passphrase token: `<expiry>.<hmac of lelu:<expiry>>`. */
export function issueLegacySessionToken(
  readEnv: EnvReader,
  days = sessionDays(readEnv),
  now = Date.now(),
): string {
  const expiry = now + days * 86_400_000;
  return `${expiry}.${mac(sessionSecret(readEnv), `lelu:${expiry}`)}`;
}

export function verifyLegacySessionToken(
  token: string | undefined | null,
  readEnv: EnvReader,
  now = Date.now(),
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const expiry = Number(parts[0]);
  if (!Number.isFinite(expiry) || expiry < now) return false;
  return sameMac(parts[1], mac(sessionSecret(readEnv), `lelu:${expiry}`));
}

export interface IssueSessionInput {
  subject: string;
  email?: string | null;
  role: LeluRole;
  days?: number;
}

/** Issue a v1 LÉLU session token. */
export function issueLeluSession(
  input: IssueSessionInput,
  readEnv: EnvReader,
  now = Date.now(),
): string {
  const days = input.days ?? sessionDays(readEnv);
  const claims: LeluSessionClaims = {
    version: SESSION_CLAIM_VERSION,
    subject: input.subject,
    email: input.email ?? null,
    role: input.role,
    issuedAt: now,
    expiresAt: now + days * 86_400_000,
    epoch: sessionEpoch(readEnv),
  };
  const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  return `${SESSION_CLAIM_VERSION}.${claims.expiresAt}.${payload}.${mac(sessionSecret(readEnv), `${claims.expiresAt}.${payload}`)}`;
}

function parseClaims(payload: string): LeluSessionClaims | null {
  try {
    const raw = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<LeluSessionClaims>;
    if (
      raw.version !== SESSION_CLAIM_VERSION ||
      typeof raw.subject !== "string" ||
      !raw.subject ||
      (raw.email !== null && typeof raw.email !== "string") ||
      typeof raw.role !== "string" ||
      typeof raw.expiresAt !== "number" ||
      typeof raw.issuedAt !== "number" ||
      typeof raw.epoch !== "number"
    ) {
      return null;
    }
    return raw as LeluSessionClaims;
  } catch {
    return null;
  }
}

/**
 * Verify a v1 token and check that it is STILL admissible.
 *
 * A valid signature is not enough: the epoch must match, and the address
 * must still be on the allowlist with the same role. That is what makes
 * revocation work for a session already in somebody's browser.
 */
export function verifyLeluSession(
  token: string | undefined | null,
  readEnv: EnvReader,
  now = Date.now(),
): SessionVerification {
  if (!token) return { ok: false, reason: "No LÉLU session was presented." };
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== SESSION_CLAIM_VERSION) {
    return { ok: false, reason: "That is not a LÉLU session token." };
  }
  const expiry = Number(parts[1]);
  if (!Number.isFinite(expiry) || expiry < now) {
    return { ok: false, reason: "That LÉLU session has expired. Sign in again." };
  }
  if (!sameMac(parts[3], mac(sessionSecret(readEnv), `${parts[1]}.${parts[2]}`))) {
    return { ok: false, reason: "That LÉLU session could not be verified." };
  }
  const claims = parseClaims(parts[2]);
  if (!claims || claims.expiresAt !== expiry) {
    return { ok: false, reason: "That LÉLU session could not be read." };
  }
  if (claims.epoch !== sessionEpoch(readEnv)) {
    return { ok: false, reason: "This session was revoked when the admission epoch changed. Sign in again." };
  }

  const admission = readAdmissionConfig(readEnv);
  if (claims.email) {
    // Revocation and owner changes take effect now, not at next sign-in.
    const currentRole = roleForAdmittedEmail(claims.email, admission);
    if (!currentRole || currentRole !== claims.role) {
      return { ok: false, reason: "This address no longer has the access this session was issued for. Sign in again." };
    }
  } else if (admission.mode === "email") {
    // Named users are required, and this token does not name one.
    return { ok: false, reason: "This session predates the address allowlist. Sign in again." };
  }

  return { ok: true, claims };
}

/**
 * The session as an identity record, or null.
 *
 * Legacy passphrase tokens yield the operator identity — the person holding
 * the owner passphrase — and only while the deployment is still in
 * passphrase mode.
 */
export function leluSessionIdentity(
  token: string | undefined | null,
  readEnv: EnvReader,
  now = Date.now(),
): LeluIdentityRecord | null {
  const verified = verifyLeluSession(token, readEnv, now);
  if (verified.ok) {
    const { claims } = verified;
    return {
      subject: claims.subject,
      email: claims.email,
      roles: [claims.role],
      provider: "lelu-session",
      verified: true,
      expiresAt: claims.expiresAt,
      roleClaim: claims.role,
      label: claims.email ?? claims.subject,
    };
  }

  const admission = readAdmissionConfig(readEnv);
  if (admission.mode === "email") return null;
  if (!verifyLegacySessionToken(token, readEnv, now)) return null;
  return {
    subject: PASSPHRASE_OWNER_SUBJECT,
    email: admission.ownerEmail,
    roles: ["owner"],
    provider: "lelu-session",
    verified: true,
    // The legacy token's expiry is inside the MAC but not parsed here; a
    // fresh check happens on every request, which is what matters.
    expiresAt: null,
    roleClaim: "owner",
    label: admission.ownerEmail ?? PASSPHRASE_OWNER_SUBJECT,
  };
}

/** Parse a Cookie header without a dependency. */
export function parseCookieHeader(header: string | undefined | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      out[name] = part.slice(index + 1).trim();
    }
  }
  return out;
}

/** Read the LÉLU session token from request headers, if any. */
export function readSessionCookie(
  headers: Record<string, string | string[] | undefined> | undefined,
): string | undefined {
  const raw = headers?.cookie ?? headers?.Cookie;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (typeof header !== "string") return undefined;
  return parseCookieHeader(header)[SESSION_COOKIE];
}

/** A status line for operators. Names and switches only, never a value. */
export function describeSessionConfig(readEnv: EnvReader): {
  secretConfigured: boolean;
  epoch: number;
  days: number;
  admission: string;
} {
  const admission = readAdmissionConfig(readEnv);
  return {
    secretConfigured: Boolean((readEnv("LELU_SESSION_SECRET") ?? "").trim()),
    epoch: sessionEpoch(readEnv),
    days: sessionDays(readEnv),
    admission: admission.mode,
  };
}
