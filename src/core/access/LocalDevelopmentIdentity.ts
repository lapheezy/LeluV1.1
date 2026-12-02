/**
 * ==========================================================
 * LÉLU — LOCAL DEVELOPMENT IDENTITY
 *
 * H1.3 ended at a boundary: the in-app engineering workflow
 * needs an authenticated LÉLU Cloud Identity, and no operator
 * credential exists on a development machine. Creating an
 * account or weakening the production gate were both forbidden.
 *
 * This module is the third option the mission asks for: an
 * identity that exists ONLY on the owner's own machine, that
 * requires the owner's explicit opt-in, and that cannot be
 * reached from a network.
 *
 * It is a policy module, not a credential store. There is no
 * token, no cookie, no account and no secret anywhere in it:
 * the identity is "the process on this machine was explicitly
 * told to trust loopback", which is a property of the request,
 * not a value anybody can copy.
 *
 * SIX CONDITIONS, ALL REQUIRED
 *
 *   1. LELU_LOCAL_DEV_IDENTITY must be exactly "1" (explicit
 *      owner authorization; absent means the feature does not
 *      exist, and the production gate behaves exactly as before).
 *   2. The socket peer must be a loopback address.
 *   3. No forwarding header may be present. A reverse proxy makes
 *      every remote request arrive from 127.0.0.1, so the peer
 *      address alone is not evidence of locality — that is the
 *      same reason plugins/engineerAuth.ts refuses to add a
 *      loopback exemption. Here the exemption exists ONLY because
 *      the feature is off by default, and a proxied request is
 *      refused outright rather than treated as local.
 *   4. The Host header, when present, must itself be loopback.
 *      A tunnel that strips forwarding headers still presents the
 *      public hostname.
 *   5. The Origin header, when present, must be loopback (CSRF).
 *   6. The runtime must not identify itself as production
 *      (NODE_ENV / LELU_PRODUCTION / LELU_ENVIRONMENT), and must
 *      be a development runtime this project actually serves.
 *
 * WHAT THE IDENTITY MAY DO
 *
 * It is the owner for ENGINEERING SANDBOX work: read source, copy
 * the project, generate and check a change, produce a diff. It is
 * NOT a production principal:
 *
 *   • allowsProductionApply is false, permanently, for this
 *     provider — approval and application of a change to the real
 *     project stay on the owner's authenticated session path.
 *   • The server autonomy store is keyed by subject
 *     ("local-dev:owner") and starts at the default level, which
 *     is below the apply level, so the existing apply gate refuses
 *     even if a caller reaches it.
 *
 * A refusal ALWAYS explains why, in words that contain no
 * credential and no host detail beyond what the caller already
 * sent.
 * ==========================================================
 */

import type { EnvReader } from "./AdmissionPolicy.ts";

/** The single switch. Anything other than exactly "1" leaves this disabled. */
export const LOCAL_DEVELOPMENT_IDENTITY_FLAG = "LELU_LOCAL_DEV_IDENTITY";

/** The subject this identity acts as. Stable, so its autonomy level is its own. */
export const LOCAL_DEVELOPMENT_SUBJECT = "local-dev:owner";

/** Header names that prove a request passed through something else. */
const FORWARDING_HEADERS = [
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
  "forwarded",
  "cf-connecting-ip",
  "true-client-ip",
] as const;

export interface LocalDevelopmentRequestFacts {
  /** Socket peer, e.g. req.socket.remoteAddress. */
  remoteAddress?: string | null;
  /** Host header exactly as sent. */
  host?: string | null;
  /** Origin header exactly as sent. */
  origin?: string | null;
  /** Every request header, for the forwarding check. */
  headers?: Record<string, string | string[] | undefined>;
  /** The runtime that is serving this request (adapter.runtime). */
  runtime: string;
}

export type LocalDevelopmentDecision =
  | { ok: true }
  | { ok: false; reason: string };

export interface LocalDevelopmentIdentityConfig {
  enabled: boolean;
  /** Why it is off, when it is off. Names only — never a value. */
  reason: string;
}

/** Is 127.0.0.0/8, ::1, or an IPv4-mapped loopback address? */
export function isLoopbackAddress(address: string | null | undefined): boolean {
  if (typeof address !== "string") return false;
  let value = address.trim().toLowerCase();
  if (!value) return false;
  // Node reports IPv4 on a dual-stack socket as ::ffff:127.0.0.1.
  if (value.startsWith("::ffff:")) value = value.slice("::ffff:".length);
  if (value === "::1" || value === "0:0:0:0:0:0:0:1") return true;
  // A zone index (fe80::1%lo0) is never loopback, but strip it defensively.
  const zone = value.indexOf("%");
  if (zone >= 0) value = value.slice(0, zone);
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  if (octets.some((octet) => Number.isNaN(octet) || octet > 255)) return false;
  return octets[0] === 127;
}

/** Is a Host value a loopback host (with an optional port)? */
export function isLoopbackHost(host: string | null | undefined): boolean {
  if (typeof host !== "string" || !host.trim()) return false;
  const value = host.trim().toLowerCase();
  const withoutPort = value.startsWith("[")
    ? value.slice(0, value.indexOf("]") + 1)
    : value.split(":")[0];
  return withoutPort === "localhost" || withoutPort === "[::1]" || isLoopbackAddress(withoutPort);
}

/** Read the switch. Disabled unless the owner set it to exactly "1". */
export function readLocalDevelopmentIdentityConfig(readEnv: EnvReader): LocalDevelopmentIdentityConfig {
  const raw = (readEnv(LOCAL_DEVELOPMENT_IDENTITY_FLAG) ?? "").trim();
  if (raw === "1") {
    return {
      enabled: true,
      reason:
        "Local development identity is enabled by explicit owner configuration. It accepts loopback requests only, " +
        "refuses every forwarded request, and never grants production apply.",
    };
  }
  if (raw.length === 0) {
    return {
      enabled: false,
      reason: `${LOCAL_DEVELOPMENT_IDENTITY_FLAG} is not set, so no local development identity exists on this runtime.`,
    };
  }
  return {
    enabled: false,
    reason:
      `${LOCAL_DEVELOPMENT_IDENTITY_FLAG} is set to a value other than "1", which does not enable the local ` +
      "development identity.",
  };
}

/** Is this runtime a development runtime this project actually serves? */
export function isDevelopmentRuntime(runtime: string | null | undefined): boolean {
  return runtime === "vite-dev" || runtime === "node-server";
}

/** Does the environment claim to be production? */
export function claimsProduction(readEnv: EnvReader): boolean {
  const nodeEnv = (readEnv("NODE_ENV") ?? "").trim().toLowerCase();
  const productionFlag = (readEnv("LELU_PRODUCTION") ?? "").trim();
  const environment = (readEnv("LELU_ENVIRONMENT") ?? "").trim().toLowerCase();
  return nodeEnv === "production" || productionFlag === "1" || environment === "production";
}

function forwardedHeader(headers: LocalDevelopmentRequestFacts["headers"]): string | null {
  if (!headers) return null;
  const found: string[] = [];
  for (const name of FORWARDING_HEADERS) {
    const raw = headers[name] ?? headers[name.toUpperCase()];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value === "string" && value.trim()) found.push(name);
  }
  return found.length > 0 ? found.join(", ") : null;
}

/**
 * The one decision. Every condition is checked; the first refusal is
 * reported with a reason, and no branch returns anything from the
 * environment except the name of the switch.
 */
export function decideLocalDevelopmentIdentity(
  facts: LocalDevelopmentRequestFacts,
  readEnv: EnvReader,
): LocalDevelopmentDecision {
  const config = readLocalDevelopmentIdentityConfig(readEnv);
  if (!config.enabled) return { ok: false, reason: config.reason };

  if (claimsProduction(readEnv)) {
    return {
      ok: false,
      reason:
        "This runtime identifies itself as a production environment, where the local development identity is never " +
        "available. Sign in as the owner instead.",
    };
  }

  if (!isDevelopmentRuntime(facts.runtime)) {
    return {
      ok: false,
      reason: `The local development identity is only available on a development runtime (this one reports "${facts.runtime}").`,
    };
  }

  const forwarded = forwardedHeader(facts.headers);
  if (forwarded) {
    return {
      ok: false,
      reason:
        `This request carries ${forwarded}, so it arrived through a proxy or tunnel rather than from this machine. ` +
        "A forwarded request is never treated as local.",
    };
  }

  if (!isLoopbackAddress(facts.remoteAddress)) {
    return {
      ok: false,
      reason: "The local development identity accepts loopback connections only; this request is not from this machine.",
    };
  }

  // Host and Origin are optional (curl without them), but when present they
  // must also be loopback: a tunnel that strips forwarding headers still
  // presents the public hostname in Host.
  if (typeof facts.host === "string" && facts.host.trim() && !isLoopbackHost(facts.host)) {
    return {
      ok: false,
      reason: "The Host header names a non-loopback host, so this request is not local even though its peer address is.",
    };
  }
  if (typeof facts.origin === "string" && facts.origin.trim()) {
    let originHost = "";
    try {
      originHost = new URL(facts.origin).host;
    } catch {
      originHost = "";
    }
    if (!originHost || !isLoopbackHost(originHost)) {
      return {
        ok: false,
        reason: "The Origin header names a non-loopback origin, so this request is not local.",
      };
    }
  }

  return { ok: true };
}

/**
 * The capabilities this identity holds. Deliberately a closed list, and
 * deliberately missing production apply: approval of a change to the real
 * project is the owner's decision on their authenticated session.
 */
export const LOCAL_DEVELOPMENT_CAPABILITIES = Object.freeze([
  "engineering-sandbox",
  "source-read",
  "workspace-copy",
  "checks-run",
  "diff-review",
  "approval-request",
] as const);

export type LocalDevelopmentCapability = (typeof LOCAL_DEVELOPMENT_CAPABILITIES)[number];

export function localDevelopmentHasCapability(capability: LocalDevelopmentCapability): boolean {
  // A compile-time reminder as much as a runtime one: adding
  // "production-apply" here would need a type change AND a review.
  return (LOCAL_DEVELOPMENT_CAPABILITIES as readonly string[]).includes(capability);
}

/** Never true. Stated once, in code, so nothing has to infer it. */
export const LOCAL_DEVELOPMENT_ALLOWS_PRODUCTION_APPLY = false;

/** A status line for operators and /status: names and booleans only. */
export function describeLocalDevelopmentIdentity(readEnv: EnvReader): {
  enabled: boolean;
  flag: string;
  loopbackOnly: true;
  allowsProductionApply: false;
  capabilities: readonly string[];
  reason: string;
} {
  const config = readLocalDevelopmentIdentityConfig(readEnv);
  return {
    enabled: config.enabled,
    flag: LOCAL_DEVELOPMENT_IDENTITY_FLAG,
    loopbackOnly: true,
    allowsProductionApply: LOCAL_DEVELOPMENT_ALLOWS_PRODUCTION_APPLY,
    capabilities: LOCAL_DEVELOPMENT_CAPABILITIES,
    reason: config.reason,
  };
}
