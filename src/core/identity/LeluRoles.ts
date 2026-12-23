/**
 * ==========================================================
 * LÉLU — ROLES AND CAPABILITIES, WITHOUT A PROVIDER
 *
 * Who somebody is to LÉLU, and what that lets them do, is
 * LÉLU's own decision. It is not a Supabase concept, and it
 * must not disappear when an infrastructure provider is
 * unreachable.
 *
 * A provider's only job is to say WHICH principal is
 * speaking and to prove it. Everything after that — owner,
 * authorized user, what each may reach — is answered here,
 * in one table that every gate consults.
 *
 * `admin` is kept because Supabase's server-written
 * app_metadata.lelu_role already uses that word in existing
 * deployments. It is an alias of owner authority, not a
 * second tier, so an installation cannot end up with two
 * different ideas of "administrator".
 *
 * A newly registered user is a MEMBER. Nothing here promotes
 * a principal because it exists, and nothing reads a role
 * from user_metadata (which its owner can edit).
 * ==========================================================
 */

export type LeluRole = "owner" | "admin" | "engineer" | "member" | "guest" | "service";

export type LeluCapability =
  | "chat"
  | "memory"
  | "sandbox"
  | "engineering"
  | "project.apply"
  | "administration";

/**
 * The single role → capability table.
 *
 * - owner/admin: every capability. `project.apply` is still gated by the
 *   autonomy level and an explicit, expiring human grant — this table says
 *   the principal is ELIGIBLE, not that the change is authorized.
 * - member: an admitted user. This preserves the existing production rule
 *   (any authenticated user with project autonomy may grant an apply); it
 *   does not confer administration.
 * - engineer: sandbox and engineering runtime, no real-project writes.
 * - service: a machine credential. It may drive the sandbox but may never
 *   authorize a write to the real project.
 * - guest: conversation and memory only, for an invited-but-unvetted user.
 */
export const ROLE_CAPABILITIES: Readonly<Record<LeluRole, readonly LeluCapability[]>> = {
  owner: ["chat", "memory", "sandbox", "engineering", "project.apply", "administration"],
  admin: ["chat", "memory", "sandbox", "engineering", "project.apply", "administration"],
  member: ["chat", "memory", "sandbox", "engineering", "project.apply"],
  engineer: ["chat", "memory", "sandbox", "engineering"],
  guest: ["chat", "memory"],
  service: ["sandbox", "engineering"],
};

/** The capability that gates changing the REAL project. */
export const APPLY_CAPABILITY: LeluCapability = "project.apply";

/** The capability that gates owner-only administration. */
export const ADMINISTRATION_CAPABILITY: LeluCapability = "administration";

/** Read a provider's role claim without trusting anything else about it. */
export function normalizeLeluRole(raw: unknown): LeluRole | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(ROLE_CAPABILITIES, value) ? (value as LeluRole) : null;
}

/** The union of what a set of roles may do. Unknown roles contribute nothing. */
export function capabilitiesForRoles(roles: readonly LeluRole[]): LeluCapability[] {
  const out = new Set<LeluCapability>();
  for (const role of roles) {
    for (const capability of ROLE_CAPABILITIES[role] ?? []) out.add(capability);
  }
  return [...out];
}

/** Does any of these roles carry the capability? */
export function rolesHaveCapability(
  roles: readonly LeluRole[],
  capability: LeluCapability,
): boolean {
  return roles.some((role) => (ROLE_CAPABILITIES[role] ?? []).includes(capability));
}

/**
 * Older role strings that appear in existing deployments. Kept explicit so
 * a stored `superuser` or `user` does not silently become nothing.
 */
export function legacyRoleAlias(raw: unknown): LeluRole | null {
  if (typeof raw !== "string") return null;
  switch (raw.trim().toLowerCase()) {
    case "superuser":
    case "supervisor":
    case "operator":
      return "owner";
    case "user":
    case "authorized":
    case "authorised":
      return "member";
    case "bot":
    case "agent":
    case "machine":
      return "service";
    default:
      return null;
  }
}
