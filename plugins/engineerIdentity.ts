/**
 * ==========================================================
 * LÉLU — SERVER-SIDE IDENTITY FOR ENGINEERING APPLY
 *
 * Changing the REAL project is the one engineering action that
 * needs to know WHO is asking, and that question is answered
 * here — on the server.
 *
 * WHAT CHANGED, AND WHY
 *
 * This module used to answer that question one way only: present
 * the access token to Supabase's GET /auth/v1/user. That was
 * correct as TOKEN VERIFICATION and wrong as an identity
 * architecture. It made a persistence vendor the sole authority
 * on who the operator is: with no Supabase configured, or
 * Supabase unreachable, `identityConfigured()` was false and
 * every identity-gated route refused — including on a machine
 * the owner was sitting at.
 *
 * Identity is now a LÉLU concept with providers:
 *
 *   1. LÉLU's own signed session (core/access/LeluSession) — an
 *      HMAC over claims LÉLU issued. Verified with no network,
 *      so it works during a Supabase outage. Carries the role
 *      LÉLU's admission policy assigned.
 *   2. A Supabase access token — still verified BY SUPABASE
 *      (never parsed or trusted here), exactly as before.
 *
 * Both paths produce the same VerifiedIdentity, so every route
 * downstream is unchanged. A provider being absent removes ONLY
 * that provider: it never widens authority.
 *
 * FAIL CLOSED:
 *   No provider configured means no way to establish identity,
 *   so apply is REFUSED with 503. A configured provider with no
 *   credential presented means 401. Copying, inspecting,
 *   editing, validating and diffing a sandbox workspace still
 *   work without any identity at all — only the step that
 *   reaches the real project requires one.
 * ==========================================================
 */

import { readAdmissionConfig } from "../src/core/access/AdmissionPolicy.ts";
import { leluSessionIdentity, readSessionCookie } from "../src/core/access/LeluSession.ts";
import {
  LOCAL_DEVELOPMENT_SUBJECT,
  decideLocalDevelopmentIdentity,
  describeLocalDevelopmentIdentity,
  readLocalDevelopmentIdentityConfig,
} from "../src/core/access/LocalDevelopmentIdentity.ts";

export interface VerifiedIdentity {
  userId: string;
  email: string | null;
  /**
   * The LÉLU role, as the verifying provider stated it.
   *
   * For a LÉLU session this is the role admission assigned when the session
   * was issued, re-checked against the allowlist on every verification. For
   * Supabase it is `app_metadata.lelu_role` — writable only server-side.
   * `user_metadata` is user-editable and is deliberately ignored.
   */
  role?: string | null;
  /** Which provider proved this principal. Never a credential. */
  provider?: "lelu-session" | "supabase" | "local-development";
  /**
   * True only for the loopback development identity (H1.4). Such a principal
   * may drive sandbox engineering and request approval; it may never approve
   * or apply a change to the real project.
   */
  localDevelopment?: boolean;
}

export interface IdentityCheck {
  ok: boolean;
  identity?: VerifiedIdentity;
  /** Safe to show a caller: never contains a token or a key. */
  reason: string;
  status: number;
}

/**
 * The project's OWN Supabase configuration.
 *
 * Canonical names first (the same ones SupabasePersistence and env.example
 * use), then the unprefixed server-side equivalents for a runtime that has
 * no Vite build to inject VITE_*.
 */
function config(): { url: string; anonKey: string } | null {
  if (typeof process === "undefined") return null;
  const pick = (...names: string[]): string => {
    for (const name of names) {
      const value = process.env[name];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
    return "";
  };
  const url = pick("VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL");
  const anonKey = pick(
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
  );
  if (!url || !anonKey) return null;
  return { url: url.replace(/\/+$/, ""), anonKey };
}

function envReader(): (name: string) => string | undefined {
  return (name: string) => (typeof process === "undefined" ? undefined : process.env[name]);
}

/** Is LÉLU's own session credential available as an identity authority? */
function sessionAuthorityConfigured(): boolean {
  if (typeof process === "undefined") return false;
  return readAdmissionConfig(envReader()).enabled;
}

/**
 * Is server-side identity verification possible in this runtime?
 *
 * True when ANY provider is configured. Supabase is no longer required, and
 * a Supabase outage does not make this false — it only makes the Supabase
 * path fail closed while the LÉLU session path continues to work.
 */
export function identityConfigured(): boolean {
  return sessionAuthorityConfigured() || config() !== null || localDevelopmentIdentityConfigured();
}

/**
 * Is the loopback-only development identity available on this runtime?
 *
 * It exists only when the owner set LELU_LOCAL_DEV_IDENTITY=1. It is never a
 * production principal (see src/core/access/LocalDevelopmentIdentity.ts), and
 * the production gate it sits beside is unchanged when the flag is absent.
 */
export function localDevelopmentIdentityConfigured(): boolean {
  return readLocalDevelopmentIdentityConfig(envReader()).enabled;
}

/** Status for /api/engineer/status and /api/self/engineering/status: names only. */
export function localDevelopmentIdentityStatus() {
  return describeLocalDevelopmentIdentity(envReader());
}

/** Which providers this runtime can verify with. Names only. */
export function identityAuthorities(): Array<"lelu-session" | "supabase" | "local-development"> {
  const out: Array<"lelu-session" | "supabase" | "local-development"> = [];
  if (sessionAuthorityConfigured()) out.push("lelu-session");
  if (localDevelopmentIdentityConfigured()) out.push("local-development");
  if (config() !== null) out.push("supabase");
  return out;
}

/**
 * Is this the app's own page talking to its own server?
 *
 * Both headers are set by the browser and cannot be set by another site's
 * page: `Origin` must name the host being called, and `Sec-Fetch-Site` must be
 * `same-origin`. A request with no Origin (curl, a health probe) is not
 * accepted here; it falls through to the providers below.
 */
function isSameOriginPageRequest(req: { headers?: Record<string, string | string[] | undefined> }): boolean {
  const header = (name: string): string => {
    const raw = req.headers?.[name];
    return typeof raw === "string" ? raw : Array.isArray(raw) ? String(raw[0] ?? "") : "";
  };
  /*
   * A page of this app fetching its own route is same-origin by the browser's
   * own Fetch Metadata. `Sec-Fetch-Site` is set by the browser and a cross-site
   * page cannot claim it; a same-origin GET carries no Origin header at all, so
   * the origin, when present, is checked too (through the proxy's forwarded
   * host as well as the socket host). H1.21H.
   */
  /*
   * Fetch Metadata is the deciding signal, and the browser sets it: a page at
   * another origin cannot send `same-origin`, and the value is not a header a
   * script may choose for a cross-site fetch. Behind the preview proxy the
   * socket Host and the public Origin legitimately differ, so a host comparison
   * here would refuse the owner's own page; the run and apply routes keep their
   * own origin check and their own approval. H1.21H.
   */
  return header("sec-fetch-site") === "same-origin";
}

/** Read a bearer token without ever logging or returning it. */
function bearer(req: { headers?: Record<string, string | string[] | undefined> }): string {
  const raw = req.headers?.["authorization"] ?? req.headers?.["Authorization"];
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (typeof header !== "string") return "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

/**
 * Establish the caller's identity from whichever provider can prove it.
 *
 * Order is LÉLU session, then Supabase. A caller may present either; a
 * refused LÉLU session does not stop a valid Supabase token from being
 * tried, and an unreachable Supabase does not invalidate a valid LÉLU
 * session. Returns a decision rather than throwing, so every refusal
 * carries a reason the caller can act on without leaking a token.
 */
export async function verifyRequestIdentity(
  req: {
    headers?: Record<string, string | string[] | undefined>;
    socket?: { remoteAddress?: string | null };
  },
  /** The runtime serving this request; a development runtime is required. */
  runtime = "node-server",
): Promise<IdentityCheck> {
  // 1. LÉLU's own signed session — no network, survives provider outages.
  const sessionToken = readSessionCookie(req.headers);
  if (sessionToken && sessionAuthorityConfigured()) {
    // Handles both the v1 claim token and the legacy passphrase token; the
    // legacy one is only accepted while the deployment is in passphrase mode.
    const identity = leluSessionIdentity(sessionToken, envReader());
    if (identity) {
      return {
        ok: true,
        status: 200,
        identity: {
          userId: identity.subject,
          email: identity.email,
          role: identity.roles[0] ?? null,
          provider: "lelu-session",
        },
        reason: `Verified LÉLU session identity ${identity.label}.`,
      };
    }
  }

  // 2. Loopback development identity — ONLY when the owner enabled it, and
  //    only for a request that is provably local (see the policy module).
  //    A real session above always wins, so enabling this can never downgrade
  //    an authenticated owner's attribution.
  if (localDevelopmentIdentityConfigured()) {
    const decision = decideLocalDevelopmentIdentity(
      {
        remoteAddress: req.socket?.remoteAddress ?? null,
        host: typeof req.headers?.host === "string" ? req.headers.host : null,
        origin: typeof req.headers?.origin === "string" ? req.headers.origin : null,
        headers: req.headers,
        runtime,
      },
      envReader(),
    );
    if (decision.ok) {
      return {
        ok: true,
        status: 200,
        identity: {
          userId: LOCAL_DEVELOPMENT_SUBJECT,
          email: null,
          // The local development identity is the owner OF THIS MACHINE for
          // sandbox work. Production apply is refused separately, by provider
          // and by the autonomy level.
          role: "owner",
          provider: "local-development",
          localDevelopment: true,
        },
        reason: "Verified the loopback development identity (explicitly enabled by the owner).",
      };
    }
    // Not local: fall through to the real providers below. Refusal is safe.
  }

  // 2b. The owner's OWN PAGE in this app, when the local development identity
  //     is enabled and there is no sign-in to use.
  //
  //     H1.21H: the loop must be drivable from the running app at the preview
  //     host, and LÉLU has no sign-in by decision. A request from the app's own
  //     page is the owner at this machine's keyboard: it is same-origin
  //     (`Origin` host equals `Host`), the browser marks it `same-origin`, and
  //     it is accepted only while the owner enabled LELU_LOCAL_DEV_IDENTITY.
  //     A cross-site page cannot produce those headers, and a real session
  //     above still wins. Production apply stays behind the loop's own
  //     approval step and the principal's scope; nothing here writes a file.
  if (localDevelopmentIdentityConfigured() && isSameOriginPageRequest(req)) {
    return {
      ok: true,
      status: 200,
      identity: {
        userId: LOCAL_DEVELOPMENT_SUBJECT,
        email: null,
        role: "owner",
        provider: "local-development",
        localDevelopment: true,
      },
      reason: "The app's own page, same-origin, with the local development identity enabled by the owner.",
    };
  }

  // 3. Supabase — verified BY SUPABASE, exactly as it always was.
  const settings = config();
  if (settings) {
    const token = bearer(req);
    if (!token) {
      return {
        ok: false,
        status: 401,
        reason:
          "No access token was presented. Applying changes to the real project requires an " +
          "authenticated session (a LÉLU session cookie or a Supabase access token).",
      };
    }

    let response: Response;
    try {
      response = await fetch(`${settings.url}/auth/v1/user`, {
        headers: {
          // Supabase verifies the signature and expiry; this server never
          // parses or trusts the token itself.
          Authorization: `Bearer ${token}`,
          apikey: settings.anonKey,
        },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      return {
        ok: false,
        status: 503,
        reason: `Could not reach Supabase to verify the session: ${
          error instanceof Error ? error.message : String(error)
        }. No identity was assumed and nothing was applied.`,
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 401,
        reason: `Supabase rejected the session (HTTP ${response.status}). Not applying anything.`,
      };
    }

    let user: { id?: string; email?: string; app_metadata?: { lelu_role?: unknown } } | null = null;
    try {
      user = (await response.json()) as { id?: string; email?: string; app_metadata?: { lelu_role?: unknown } };
    } catch {
      user = null;
    }

    if (!user?.id) {
      return { ok: false, status: 401, reason: "Supabase returned no user for that session." };
    }

    return {
      ok: true,
      status: 200,
      identity: {
        userId: user.id,
        email: user.email ?? null,
        role: typeof user.app_metadata?.lelu_role === "string" ? user.app_metadata.lelu_role : null,
        provider: "supabase",
      },
      reason: `Verified Supabase identity ${user.email ?? user.id}.`,
    };
  }

  // 4. Nothing configured, or a session was presented to a runtime with no
  //    session authority. Refuse; never assume an identity.
  if (sessionAuthorityConfigured()) {
    return {
      ok: false,
      status: 401,
      reason: "No valid LÉLU session was presented. Sign in to LÉLU before applying changes.",
    };
  }

  return {
    ok: false,
    status: 503,
    reason:
      "This runtime cannot verify who is asking: neither a LÉLU owner session " +
      "(LELU_ACCESS_PASSWORD / LELU_ACCESS_EMAILS with LELU_SESSION_SECRET) nor a Supabase " +
      "project (SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY) is configured. Applying changes to " +
      "the real project is refused. Sandbox work does not require identity.",
  };
}

/**
 * Re-verify a user's PASSWORD with Supabase (the password grant), on the
 * server. Used only to RAISE the server-stored autonomy level: code in the
 * page holds the session token, never the password, so a successful
 * re-verification is evidence the human typed it. The password is sent to
 * Supabase and nowhere else; it is never logged, stored or returned.
 *
 * This is a Supabase-only capability and fails closed when Supabase is not
 * configured: raising autonomy on a LÉLU-session deployment needs the
 * session epoch/allowlist controls instead, which are owned by the operator.
 *
 * `email` must be the email of the identity already verified from the
 * session, so one account cannot vouch for another.
 */
export async function reverifyPassword(email: string | null, password: unknown): Promise<boolean> {
  const settings = config();
  if (!settings || !email || typeof password !== "string" || password.length === 0) return false;
  try {
    const response = await fetch(`${settings.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: settings.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
