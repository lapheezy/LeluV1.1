/**
 * ==========================================================
 * LÉLU — H1.4: INTERNAL AUTONOMY ACCESS
 *
 * Pins the boundary H1.3 could not cross and the guarantees
 * that make crossing it safe:
 *
 *   1. Nothing is granted by default. No flag, no grant.
 *   2. A grant can only narrow the operator's declared scope.
 *   3. Expiry, epoch and revocation are re-checked on every
 *      decision, not only at issue time.
 *   4. A domain grant cannot write another domain's keys.
 *   5. The runtime file store is a REAL store: the bytes are on
 *      disk and readable by a second provider instance.
 *   6. The principal never becomes an operator: it installs no
 *      identity and cannot apply to the real project.
 *
 * The store used here is the production `RuntimeFileStore` and the
 * production `MediatedStore`; only the file path is temporary.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import InternalAutonomyAuthority, {
  type InternalAutonomyGrant,
  INTERNAL_AUTONOMY_SUBJECT,
  readInternalAutonomyConfig,
} from "../src/core/access/InternalAutonomyAuthority";
import AutonomyDomainAccess, {
  DOMAIN_KEY_NAMESPACES,
  declaredNamespaces,
} from "../src/core/persistence/AutonomyDomainAccess";
import MediatedStore from "../src/core/persistence/MediatedStore";
import { resetDefaultPersistenceProvidersForTests } from "../src/core/persistence/defaultProviders";
import { persistenceDomains, type PersistenceDomainId } from "../src/core/persistence/domainInventory";
import {
  activeRuntimeStore,
  installRuntimePersistence,
  resetRuntimePersistenceForTests,
} from "../plugins/runtimePersistence";

const ALL_DOMAINS = persistenceDomains().map((domain) => domain.id);

function envWith(overrides: Record<string, string | undefined> = {}) {
  const env: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: ALL_DOMAINS.join(","),
    ...overrides,
  };
  return (name: string) => env[name];
}

function authorityFor(overrides: Record<string, string | undefined> = {}): InternalAutonomyAuthority {
  return new InternalAutonomyAuthority(envWith(overrides));
}

/** A store that records calls, so refusal can be proven before storage. */
function spyStore() {
  const calls: string[] = [];
  const data = new Map<string, unknown>();
  return {
    calls,
    store: {
      get<T>(key: string): T | null {
        calls.push(`get:${key}`);
        return (data.get(key) as T) ?? null;
      },
      set<T>(key: string, value: T): boolean {
        calls.push(`set:${key}`);
        data.set(key, value);
        return true;
      },
      remove(key: string): void {
        calls.push(`remove:${key}`);
        data.delete(key);
      },
      providerId(): string {
        return "spy";
      },
    },
  };
}

test("nothing is accessible until an operator enables it", () => {
  const disabled = new InternalAutonomyAuthority(() => undefined);
  const decision = disabled.issue();
  assert.equal(decision.ok, false);
  assert.match((decision as { reason: string }).reason, /disabled/i);

  const access = new AutonomyDomainAccess({ authority: disabled, grant: null });
  const read = access.read("chat-history", "multichat.workspace.v1");
  assert.equal(read.ok, false);

  // An enabled flag with NO declared domain is still no authority.
  const empty = new InternalAutonomyAuthority((name) =>
    name === "LELU_INTERNAL_AUTONOMY" ? "1" : undefined,
  );
  assert.equal(empty.issue().ok, false);
  assert.equal(readInternalAutonomyConfig((name) => (name === "LELU_INTERNAL_AUTONOMY" ? "1" : undefined)).domains.length, 0);
});

test("unknown domain names are rejected, never coerced", () => {
  const config = readInternalAutonomyConfig(
    envWith({ LELU_INTERNAL_AUTONOMY_DOMAINS: "chat-history,not-a-domain,agent-state" }),
  );
  assert.deepEqual(config.domains, ["chat-history", "agent-state"]);
  assert.deepEqual(config.rejectedDomains, ["not-a-domain"]);
});

test("a grant can narrow the declared scope, never widen it", () => {
  const authority = authorityFor({ LELU_INTERNAL_AUTONOMY_DOMAINS: "chat-history,agent-state" });
  const widened = authority.issue({ domains: ["cosmos-spatial"] });
  assert.equal(widened.ok, false);
  assert.match((widened as { reason: string }).reason, /outside the operator-declared scope/);

  const narrowed = authority.issue({ domains: ["agent-state"] });
  assert.equal(narrowed.ok, true);
  assert.deepEqual((narrowed as { grant: InternalAutonomyGrant }).grant.domains, ["agent-state"]);
});

test("operations and lifetimes are bounded", () => {
  const authority = authorityFor();
  assert.equal(authority.issue({ ttlMs: 0 }).ok, false);
  assert.equal(authority.issue({ ttlMs: 60 * 60 * 1000 + 1 }).ok, false);
  assert.equal(authority.issue({ operations: ["delete" as never] }).ok, false);

  const readOnly = authority.issue({ operations: ["read"] });
  assert.equal(readOnly.ok, true);
  const { calls, store } = spyStore();
  const access = new AutonomyDomainAccess({
    authority,
    grant: (readOnly as { grant: InternalAutonomyGrant }).grant,
    store,
  });
  assert.equal(access.read("chat-history", "multichat.workspace.v1").ok, true);
  assert.equal(access.write("chat-history", "multichat.workspace.v1", { x: 1 }).ok, false);
  assert.deepEqual(calls, ["get:multichat.workspace.v1"], "a refused write must never reach storage");
});

test("expiry is measured, not assumed", () => {
  const authority = authorityFor();
  const issued = authority.issue({ ttlMs: 1 }, 1_000);
  assert.equal(issued.ok, true);
  const grant = (issued as { grant: InternalAutonomyGrant }).grant;
  assert.equal(authority.authorize(grant, "chat-history", "read", 1_000).allowed, true);
  const expired = authority.authorize(grant, "chat-history", "read", 1_001);
  assert.equal(expired.allowed, false);
  assert.match((expired as { reason: string }).reason, /expired/);
});

test("bumping the epoch revokes a grant already in hand", () => {
  const env: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: "chat-history",
    LELU_INTERNAL_AUTONOMY_EPOCH: "0",
  };
  const authority = new InternalAutonomyAuthority((name) => env[name]);
  const grant = (authority.issue() as { grant: InternalAutonomyGrant }).grant;
  assert.equal(authority.authorize(grant, "chat-history", "read").allowed, true);
  env.LELU_INTERNAL_AUTONOMY_EPOCH = "1";
  const revoked = authority.authorize(grant, "chat-history", "read");
  assert.equal(revoked.allowed, false);
  assert.match((revoked as { reason: string }).reason, /epoch/);
});

test("an explicit revoke refuses grants issued before it", () => {
  const authority = authorityFor();
  const grant = (authority.issue() as { grant: InternalAutonomyGrant }).grant;
  authority.revoke();
  const decision = authority.authorize(grant, "chat-history", "read");
  assert.equal(decision.allowed, false);
  assert.match((decision as { reason: string }).reason, /revoked/);
});

test("a domain grant cannot write another domain's key", () => {
  const authority = authorityFor({ LELU_INTERNAL_AUTONOMY_DOMAINS: "chat-history" });
  const grant = (authority.issue() as { grant: InternalAutonomyGrant }).grant;
  const { calls, store } = spyStore();
  const access = new AutonomyDomainAccess({ authority, grant, store });

  const foreign = access.write("chat-history", "cosmos.objects.v1", { id: "x" });
  assert.equal(foreign.ok, false);
  assert.match((foreign as { reason: string }).reason, /does not belong to the "chat-history" domain/);
  assert.deepEqual(calls, [], "a cross-domain write must never reach storage");

  // And a domain outside the GRANT (though inside the operator's scope) is
  // refused before ownership is considered.
  const fullAuthority = authorityFor();
  const narrowed = fullAuthority.issue({ domains: ["chat-history"] });
  assert.equal(narrowed.ok, true);
  const narrowedAccess = new AutonomyDomainAccess({
    authority: fullAuthority,
    grant: (narrowed as { grant: InternalAutonomyGrant }).grant,
  });
  const outOfScope = narrowedAccess.read("agent-state", "agents.v1");
  assert.equal(outOfScope.ok, false);
  assert.match((outOfScope as { reason: string }).reason, /not in this grant/);
});

test("declared namespaces are anchored to the H1.3 inventory", () => {
  const inventory = new Map(persistenceDomains().map((domain) => [domain.id, domain.storageKeys]));
  for (const { domain, namespace } of declaredNamespaces()) {
    const keys = inventory.get(domain) ?? [];
    assert.ok(
      keys.some((key) => key.includes(namespace)),
      `${domain} claims namespace "${namespace}" but its inventory keys are ${keys.join(", ")}`,
    );
  }
  assert.deepEqual(
    persistenceDomains().map((domain) => domain.id).sort(),
    Object.keys(DOMAIN_KEY_NAMESPACES).sort(),
    "every inventoried domain must have an ownership rule",
  );
});

test("the runtime file store is real: bytes on disk, readable by a second instance", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "lelu-h1-4-"));
  const file = path.join(directory, "runtime-store.json");
  try {
    resetDefaultPersistenceProvidersForTests();
    MediatedStore.resetForTests();
    resetRuntimePersistenceForTests();

    const installation = installRuntimePersistence({ file });
    assert.equal(installation.installed, true);
    assert.equal(installation.providerId, "runtime-file");

    const store = MediatedStore.getInstance();
    assert.equal(store.providerId(), "runtime-file");

    const authority = authorityFor();
    const grant = (authority.issue() as { grant: InternalAutonomyGrant }).grant;
    const access = new AutonomyDomainAccess({ authority, grant });

    const markers = new Map<PersistenceDomainId, { nonce: string }>();
    for (const domain of ALL_DOMAINS) {
      const key = keyFor(domain);
      const marker = { mission: "h1-4", domain, nonce: `nonce-${domain}` };
      const written = access.write(domain, key, marker);
      assert.equal(written.ok, true, `write to ${domain} failed: ${written.ok ? "" : written.reason}`);
      const read = access.read<{ nonce: string }>(domain, key);
      assert.equal(read.ok, true);
      assert.deepEqual((read as { value: { nonce: string } }).value, marker);
      markers.set(domain, marker);
    }

    assert.ok(existsSync(file), "the runtime store did not create a file");
    const onDisk = readFileSync(file, "utf8");
    for (const [domain, marker] of markers) {
      assert.ok(onDisk.includes(marker.nonce), `${domain}'s value is not in the file`);
    }

    // A SECOND provider instance over the same file: this is durability, not a
    // process-local map. It is read directly, without the MediatedStore cache.
    const fresh = activeRuntimeStore();
    assert.ok(fresh);
    const reread = fresh!.read<{ nonce: string }>(keyFor("development-records"));
    assert.deepEqual(reread, markers.get("development-records"));
    assert.equal(fresh!.health().local, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
    resetDefaultPersistenceProvidersForTests();
    MediatedStore.resetForTests();
    resetRuntimePersistenceForTests();
  }
});

test("the internal principal never becomes an operator", async () => {
  const authority = authorityFor();
  const grant = (authority.issue() as { grant: InternalAutonomyGrant }).grant;
  assert.equal(grant.subject, INTERNAL_AUTONOMY_SUBJECT);

  const { default: IdentityContext } = await import("../src/core/identity/IdentityContext");
  const { installDefaultIdentityProviders } = await import("../src/core/identity/defaults");
  const { default: EngineeringAuthorization } = await import("../src/core/engineering/EngineeringAuthorization");
  installDefaultIdentityProviders();

  // Issuing a grant installs no identity and grants no apply authority.
  assert.equal(IdentityContext.getInstance().current(), null);
  assert.equal(IdentityContext.getInstance().canApplyToRealProject(), false);
  assert.equal(EngineeringAuthorization.getInstance().identity(), null);
  assert.equal(EngineeringAuthorization.getInstance().preflight().ready, false);
});

function keyFor(domain: PersistenceDomainId): string {
  switch (domain) {
    case "chat-history":
      return "multichat.workspace.v1";
    case "thread-identity":
      return "lelu.wp18.threads.v1";
    case "workspace-layout":
      return "interfaces.compositions.v1";
    case "cosmos-spatial":
      return "lelu.cosmos.objects.v1";
    case "neural-map":
      return "lelu.neural.multiverse.views.v1";
    case "user-preferences":
      return "lelu.experience.v1";
    case "agent-state":
      return "agents.v1";
    case "development-records":
      return "lelu.selfdev.journal.v1";
  }
}
