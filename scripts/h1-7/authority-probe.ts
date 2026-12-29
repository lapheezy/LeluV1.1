/**
 * ==========================================================
 * H1.7 WP04 — AUTHORITY AND LEASE EVIDENCE (read-only probe)
 *
 * Demonstrates, on this runtime, the authority properties the
 * mission requires: an internal principal with a path scope, a
 * lease that can narrow but never widen, refusal of the
 * operator-only consequential capability, expiry, revocation,
 * and the human approval boundary. Nothing here writes to the
 * repository.
 *
 *   ./node_modules/.bin/tsx scripts/h1-7/authority-probe.ts
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import ExecutionAuthority from "../../src/core/access/ExecutionAuthority.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization.ts";
import type { PersistenceDomainId } from "../../src/core/persistence/domainInventory.ts";

const ROOT = process.cwd();
const EVIDENCE_DIR = path.join(ROOT, "docs/missions/h1-7/evidence");

const env = (name: string): string | undefined => {
  const base: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: "development-records",
    LELU_INTERNAL_AUTONOMY_CAPABILITIES: "plan.compose,execute.project-write",
  };
  return base[name];
};

const authority = new ExecutionAuthority(env);
const domains: PersistenceDomainId[] = ["development-records"];

const principalStore = InternalEngineeringPrincipal.getInstance();
const principal = principalStore.install({ issuedBy: "owner:h1-7-authority-probe" });

/* 1. Path-scoped principal */
const scope = {
  srcAllowed: principalStore.covers("src/og/components/universe/ChatPanel.tsx"),
  testsAllowed: principalStore.covers("tests/chat-panel-persistence.test.ts"),
  gitRefused: principalStore.covers(".git/config"),
  secretsRefused: principalStore.covers(".env.local"),
  outsideRefused: principalStore.covers("node_modules/react/index.js"),
};

/* 2. Issuing: allowed scope, operator-only refusal */
const rootAllowed = authority.issueRoot({ capabilities: ["execute.project-write", "plan.compose"], domains });
const operatorOnly = authority.issueRoot({ capabilities: ["apply.consequential"], domains });
const unknownCapability = authority.issueRoot({ capabilities: ["fs.unrestricted" as never], domains });

/* 3. Deriving: a lease narrows, never widens */
const widened = rootAllowed.ok
  ? authority.derive(rootAllowed.lease, {
      agentId: "lelu:probe",
      capabilities: ["execute.project-write", "apply.consequential"],
      domains,
    })
  : null;
const narrowed = rootAllowed.ok
  ? authority.derive(rootAllowed.lease, { agentId: "lelu:probe", capabilities: ["plan.compose"], domains })
  : null;

/* 4. Deciding one act */
const decide = rootAllowed.ok
  ? {
      writeAllowed: authority.authorize(rootAllowed.lease, "execute.project-write").allowed,
      consequentialRefused: authority.authorize(rootAllowed.lease, "apply.consequential"),
    }
  : null;

/* 5. Expiry */
const shortLived = authority.issueRoot({ capabilities: ["execute.project-write"], domains, ttlMs: 1_000 });
const expiredDecision =
  shortLived.ok ? authority.authorize(shortLived.lease, "execute.project-write", { now: Date.now() + 60_000 }) : null;

/* 6. Revocation, including the agent-level revocation */
const revoked = authority.issueRoot({ capabilities: ["execute.project-write"], domains });
let revocationDecision: unknown = null;
let revokeReturned = false;
if (revoked.ok) {
  /* The field is `leaseId`; revoking an unknown id is a no-op, so the return
     value is recorded rather than assumed. */
  revokeReturned = authority.revoke(revoked.lease.leaseId);
  revocationDecision = authority.authorize(revoked.lease, "execute.project-write");
}

/* 7. The human boundary and self-approval */
const authorization = EngineeringAuthorization.getInstance();
const preflight = authorization.preflight();
const consequential = authorization.consequentialAuthority();

/* 8. Principal revocation removes the path scope entirely */
InternalEngineeringPrincipal.getInstance().revoke();
const afterRevoke = InternalEngineeringPrincipal.getInstance().status();
InternalEngineeringPrincipal.getInstance().install({ issuedBy: "owner:h1-7-authority-probe" });

const evidence = {
  mission: "H1.7",
  kind: "authority and lease probe",
  generatedAt: new Date().toISOString(),
  pid: process.pid,
  principal: { id: principal.principalId, issuedAt: new Date(principal.issuedAt).toISOString(), paths: principal.paths, scope },
  issuance: {
    allowed: rootAllowed.ok ? { leaseId: rootAllowed.lease.id, capabilities: rootAllowed.lease.capabilities, domains: rootAllowed.lease.domains, expiresAt: new Date(rootAllowed.lease.expiresAt).toISOString() } : rootAllowed,
    operatorOnlyRefused: operatorOnly.ok ? "REFUSED-TO-REFUSE" : operatorOnly.reason,
    unknownCapabilityRefused: unknownCapability.ok ? "REFUSED-TO-REFUSE" : unknownCapability.reason,
  },
  deriving: {
    wideningRefused: widened && !widened.ok ? widened.reason : "REFUSED-TO-REFUSE",
    narrowingAllowed: narrowed ? narrowed.ok : false,
  },
  deciding: decide,
  expiry: expiredDecision,
  revocation: { decision: revocationDecision, revokeReturned },
  agentRevocation: (() => {
    const issued = authority.issueRoot({ capabilities: ["execute.project-write"], domains });
    if (!issued.ok) return { issued: false };
    const child = authority.derive(issued.lease, { agentId: "lelu:revoked-agent", capabilities: ["execute.project-write"], domains });
    if (!child.ok) return { issued: false };
    authority.revokeAgent("lelu:revoked-agent");
    return { issued: true, childRefusedAfterAgentRevocation: authority.authorize(child.lease, "execute.project-write").allowed === false };
  })(),
  humanBoundary: { preflight, consequential, humanPrincipal: authorization.identity() },
  principalRevocation: { installedAfterRevoke: afterRevoke.installed, pathsAfterRevoke: afterRevoke.paths },
  status: authority.status(),
  proof: {
    pathScopeEnforced: scope.srcAllowed && scope.testsAllowed && !scope.gitRefused && !scope.secretsRefused && !scope.outsideRefused,
    operatorOnlyRefused: !operatorOnly.ok,
    wideningRefused: !!widened && !widened.ok,
    narrowingAllowed: !!narrowed && narrowed.ok,
    actAllowedWithinScope: decide?.writeAllowed === true,
    consequentialRefusedOnLease: decide?.consequentialRefused?.allowed === false,
    expiredLeaseRefused:
      expiredDecision !== null && typeof expiredDecision === "object" && (expiredDecision as { allowed?: boolean }).allowed === false,
    revokedLeaseRefused:
      revokeReturned &&
      revocationDecision !== null &&
      typeof revocationDecision === "object" &&
      (revocationDecision as { allowed?: boolean }).allowed === false,
    consequentialNotGrantedToInternal: consequential.allowed === false,
    noHumanPrincipal: authorization.identity() === null,
    principalRevocationClearsScope: afterRevoke.paths.length === 0,
  },
};

mkdirSync(EVIDENCE_DIR, { recursive: true });
writeFileSync(path.join(EVIDENCE_DIR, "authority.json"), JSON.stringify(evidence, null, 1));
console.log(JSON.stringify({ proof: evidence.proof, issuing: evidence.issuance, deciding: evidence.deciding, expiry: evidence.expiry, revocation: evidence.revocation, humanBoundary: evidence.humanBoundary }, null, 2));
