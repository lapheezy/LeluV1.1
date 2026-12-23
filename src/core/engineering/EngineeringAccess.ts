/**
 * ==========================================================
 * LÉLU — WHO MAY DRIVE THE ENGINEERING RUNTIME
 *
 * The engineering routes used to ask one question: "is this
 * principal verified?" The role table in core/identity answers a
 * sharper one: "does this principal hold the `engineering`
 * capability?" Two authorities for one decision is exactly the
 * parallel-implementation problem this mission exists to remove.
 *
 * This module is the single translation between the two. It is
 * deliberately permissive about a MISSING claim and strict about an
 * explicit one:
 *
 *   • no role claim        → member. That preserves the existing
 *                            production rule for a Supabase account
 *                            whose app_metadata carries no role: an
 *                            authenticated human could already drive
 *                            the runtime, and narrowing that silently
 *                            would break live deployments.
 *   • `guest`              → refused. A guest was never granted
 *                            engineering work by the role table.
 *   • unknown/legacy claim → mapped through the same alias table every
 *                            other gate uses, or refused.
 *
 * A service credential keeps the `engineering` capability it already
 * had. What it may NEVER do — authorize a write to the real project —
 * is enforced separately by EngineeringAuthorization.canApplyToRealProject.
 * ==========================================================
 */

import { legacyRoleAlias, normalizeLeluRole, rolesHaveCapability, type LeluRole } from "../identity/LeluRoles.ts";

/**
 * The role an identity holds. An ABSENT claim is `member`; an EXPLICIT
 * claim that matches nothing is null (not a promotion).
 */
export function engineeringRole(role: string | null | undefined): LeluRole | null {
  if (typeof role !== "string" || role.trim() === "") return "member";
  return normalizeLeluRole(role) ?? legacyRoleAlias(role);
}

/**
 * May this verified principal drive the engineering runtime
 * (read source, run whitelisted commands, use workspace copies)?
 *
 * Verification is the caller's job; this answers only the capability
 * half. A null role is NOT "no identity" here — the route has already
 * verified somebody. It is an unclaimed role, which the rest of LÉLU
 * treats as member.
 */
export function mayDriveEngineeringRuntime(role: string | null | undefined): boolean {
  const normalized = engineeringRole(role);
  return normalized !== null && rolesHaveCapability([normalized], "engineering");
}
