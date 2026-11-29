/**
 * ==========================================================
 * LÉLU — SUPABASE AS AN IDENTITY PROVIDER, NOT THE IDENTITY
 *
 * Supabase can prove a principal. It cannot define what a
 * principal is to LÉLU.
 *
 * This adapter translates an existing Supabase session into a
 * LÉLU identity record. It is deliberately thin and
 * deliberately replaceable: removing its registration leaves
 * the identity context working, with whatever else is
 * registered.
 *
 * ROLE HANDLING:
 *   The only role claim read is `app_metadata.lelu_role`.
 *   app_metadata is writable only server-side (service role /
 *   SQL); `user_metadata` is editable by the user and is never
 *   consulted. A principal with no claim is a MEMBER — not an
 *   administrator — so registering an account cannot silently
 *   confer owner authority.
 * ==========================================================
 */

import SupabasePersistence from "../persistence/SupabasePersistence.ts";
import IdentityContext, { type IdentityProvider, type LeluIdentityRecord } from "./IdentityContext.ts";
import { legacyRoleAlias, normalizeLeluRole, type LeluRole } from "./LeluRoles.ts";

/** The role a provider claim maps to, or member when it says nothing usable. */
function roleFromClaim(claim: unknown): { role: LeluRole; roleClaim: string | null } {
  const normalized = normalizeLeluRole(claim) ?? legacyRoleAlias(claim);
  return {
    role: normalized ?? "member",
    roleClaim: typeof claim === "string" ? claim : null,
  };
}

/**
 * The current Supabase principal as a LÉLU identity, or null.
 *
 * No network request and no token parsing: it reads the session the
 * persistence layer already holds. Server-side token verification is
 * `plugins/engineerIdentity.verifyRequestIdentity`, which asks Supabase and
 * then installs the result as an ambient identity.
 */
export function supabaseIdentityRecord(): LeluIdentityRecord | null {
  try {
    const persistence = SupabasePersistence.getInstance();
    const auth = persistence.getAuthState();
    const user = auth.session?.user;
    if (!user?.id) return null;
    const { role, roleClaim } = roleFromClaim(user.app_metadata?.lelu_role);
    const email = auth.email ?? user.email ?? null;
    return {
      subject: user.id,
      email,
      roles: [role],
      provider: "supabase",
      // The session exists and supabase-js holds it; the server re-verifies
      // the access token on every route that acts on the real project.
      verified: true,
      // Deliberately null: supabase-js refreshes the token in place, and a
      // stale expires_at would revoke a live session locally without ever
      // asking the project. Emptiness of the session is the real signal.
      expiresAt: null,
      roleClaim,
      label: email ?? `supabase:${user.id.slice(0, 8)}`,
    };
  } catch {
    return null;
  }
}

export const supabaseIdentityProvider: IdentityProvider = {
  id: "supabase",
  resolve: supabaseIdentityRecord,
};

/** Idempotent registration of the Supabase adapter. */
export function registerSupabaseIdentityProvider(): void {
  IdentityContext.getInstance().register(supabaseIdentityProvider);
}
