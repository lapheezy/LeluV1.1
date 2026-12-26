/**
 * ==========================================================
 * LÉLU SOCIETY — GOVERNANCE
 *
 * What an agent may do is computed here, every time, from who it is.
 * It is never stored on the agent and there is no tool that changes
 * it, so an agent cannot raise its own authority: there is nothing to
 * write to. The owner changes it by changing this file or the agent's
 * registry record.
 *
 * Three rings:
 *   everyone      observe, remember, communicate
 *   by role       internal, reversible work on her own environment
 *   owner only    applying code, deploying, money, secrets, deletion,
 *                 publishing, and governance or the supervisor itself
 * ==========================================================
 */

import type { Permission, SocietyIdentity } from "./contract";

export const OWNER_ONLY: readonly Permission[] = [
  "engineering.apply",
  "deploy.production",
  "spend.money",
  "secrets.read",
  "delete.permanent",
  "publish.external",
  "governance.modify",
  "supervisor.control",
];

const EVERYONE: readonly Permission[] = [
  "society.observe",
  "cosmos.observe",
  "ledger.read",
  "memory.write.own",
  "message.send",
  "knowledge.share",
];

const EXECUTIVE: readonly Permission[] = ["work.assign", "work.review"];

/** Extra grants by stable identity key or template id. */
const BY_ROLE: Record<string, readonly Permission[]> = {
  lelu: ["cosmos.create", "cosmos.modify"],
  shaman: ["work.route"],
  maat: ["governance.audit", "agent.quarantine", "repo.read"],
  architect: ["repo.read"],
  engineering: ["repo.read", "cosmos.repair", "engineering.isolated"],
  engineer: ["repo.read", "engineering.isolated", "cosmos.repair"],
  builder: ["repo.read", "cosmos.create", "cosmos.modify", "cosmos.repair"],
  designer: ["cosmos.modify"],
  artist: ["cosmos.modify"],
  renderer: ["work.review"],
  jewelry: ["cosmos.create", "cosmos.modify"],
  fashion: ["cosmos.create", "cosmos.modify"],
  "dream-engineering": ["cosmos.create"],
  video: ["cosmos.modify"],
  "life-engineering": ["cosmos.modify"],
  "contingency-intelligence": ["backup.write"],
};

/**
 * An agent forged by a person or the Agent Forge gets grants from the
 * tools on its registry record, and never more than reversible work on
 * the environment.
 */
const BY_TOOL: Record<string, readonly Permission[]> = {
  sketch: ["cosmos.modify"],
  render: ["cosmos.modify"],
  sandbox: ["cosmos.repair"],
  engineering: ["cosmos.repair", "repo.read"],
};

export function grantsFor(identity: Pick<SocietyIdentity, "key" | "templateId" | "rank" | "tools" | "enabled">): Set<Permission> {
  if (!identity.enabled) return new Set();
  const grants = new Set<Permission>(EVERYONE);
  if (identity.rank !== "agent") for (const p of EXECUTIVE) grants.add(p);
  const role = BY_ROLE[identity.key] ?? (identity.templateId ? BY_ROLE[identity.templateId] : undefined);
  if (role) for (const p of role) grants.add(p);
  else if (identity.rank === "agent") for (const tool of identity.tools) for (const p of BY_TOOL[tool] ?? []) grants.add(p);
  for (const p of OWNER_ONLY) grants.delete(p);
  return grants;
}

export interface PermissionVerdict {
  allowed: boolean;
  ownerOnly: boolean;
  reason: string;
}

export function authorize(identity: SocietyIdentity, permission: Permission): PermissionVerdict {
  if (OWNER_ONLY.includes(permission)) {
    return { allowed: false, ownerOnly: true, reason: `"${permission}" belongs to the owner. No agent holds it.` };
  }
  if (!identity.enabled) return { allowed: false, ownerOnly: false, reason: `${identity.name} is not enabled.` };
  return grantsFor(identity).has(permission)
    ? { allowed: true, ownerOnly: false, reason: `${identity.name} holds "${permission}".` }
    : { allowed: false, ownerOnly: false, reason: `${identity.name} does not hold "${permission}".` };
}

/** Agents nothing in the society may suspend: only the owner can. */
export const PROTECTED_AGENTS: readonly string[] = ["lelu", "shaman", "maat"];

/** May `by` quarantine `target`? The guardian cannot be turned on the hierarchy that checks it. */
export function mayQuarantine(by: SocietyIdentity, target: SocietyIdentity): PermissionVerdict {
  const verdict = authorize(by, "agent.quarantine");
  if (!verdict.allowed) return verdict;
  if (by.key === target.key) return { allowed: false, ownerOnly: false, reason: "An agent cannot quarantine itself." };
  if (PROTECTED_AGENTS.includes(target.key) || target.rank === "executive") {
    return { allowed: false, ownerOnly: true, reason: `Only the owner may suspend ${target.name}.` };
  }
  return { allowed: true, ownerOnly: false, reason: `${by.name} may quarantine ${target.name}.` };
}
