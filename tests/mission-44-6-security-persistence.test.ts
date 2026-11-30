/**
 * ==========================================================
 * LÉLU — MISSION 44.6 ACCEPTANCE
 *
 * CATEGORY: unit. No Supabase project, no account, no network.
 *
 * Pins what this mission actually established, and — just as
 * importantly — what it did not:
 *
 *   - the engineering runtime's role decision comes from the ONE role
 *     table, and a guest is refused while an absent claim is a member;
 *   - an authorization grant is scoped to one workspace;
 *   - the local persistence provider writes through the application's
 *     own KvStore instead of a second, parallel local store;
 *   - every application domain is locally recoverable, and none of them
 *     falsely claims to be provider-mediated;
 *   - a conflict is never reported as synchronized.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

if (typeof globalThis.window === "undefined") {
  (globalThis as Record<string, unknown>).window = globalThis;
}
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      for (const key of Object.keys(store)) delete store[key];
    },
    get length() {
      return Object.keys(store).length;
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
  };
}

import { engineeringRole, mayDriveEngineeringRuntime } from "../src/core/engineering/EngineeringAccess";
import IdentityContext from "../src/core/identity/IdentityContext";
import AutonomyGate from "../src/core/cognition/AutonomyGate";
import EngineeringAuthorization from "../src/core/engineering/EngineeringAuthorization";
import KvStore from "../src/core/storage/KvStore";
import { LocalPersistenceProvider } from "../src/core/persistence/LocalPersistenceProvider";
import { locallyRecoverableDomains, mediationScope, persistenceDomains } from "../src/core/persistence/domainInventory";
import { describe, EMPTY_MISSION_SYNC_SUMMARY } from "../src/core/persistence/PersistenceState";

/* ------------------------- engineering capability ------------------------ */

test("the engineering runtime reads the one role table, not a second rule", () => {
  assert.equal(mayDriveEngineeringRuntime("owner"), true);
  assert.equal(mayDriveEngineeringRuntime("admin"), true);
  assert.equal(mayDriveEngineeringRuntime("member"), true);
  assert.equal(mayDriveEngineeringRuntime("engineer"), true);
  assert.equal(mayDriveEngineeringRuntime("service"), true);
  assert.equal(mayDriveEngineeringRuntime("guest"), false, "a guest holds chat and memory only");
  assert.equal(mayDriveEngineeringRuntime("not-a-role"), false, "an unknown explicit claim is not a promotion");

  // An ABSENT claim preserves existing production behaviour: a verified
  // Supabase account with no app_metadata.lelu_role is a member.
  assert.equal(engineeringRole(null), "member");
  assert.equal(mayDriveEngineeringRuntime(null), true);
  assert.equal(mayDriveEngineeringRuntime(undefined), true);

  // Legacy claims go through the same alias table every other gate uses.
  assert.equal(mayDriveEngineeringRuntime("operator"), true);
  assert.equal(mayDriveEngineeringRuntime("bot"), true);
  assert.equal(mayDriveEngineeringRuntime("user"), true);
});

/* ------------------------- cross-workspace grants ------------------------ */

test("a grant authorizes exactly one workspace and is consumed by that workspace", () => {
  const context = IdentityContext.getInstance();
  context.reset();
  context.setAmbient({
    subject: "owner@test",
    email: "owner@test",
    roles: ["owner"],
    provider: "lelu-session",
    verified: true,
    expiresAt: null,
    roleClaim: "owner",
    label: "owner@test",
  });
  AutonomyGate.getInstance().setLevel(4);

  const auth = EngineeringAuthorization.getInstance();
  auth.revoke("ws-a");
  auth.revoke("ws-b");

  const granted = auth.authorize("ws-a", ["src/x.ts"]);
  assert.equal(granted.allowed, true, granted.reason);
  assert.ok(auth.authorizationFor("ws-a"));
  assert.equal(auth.authorizationFor("ws-b"), null, "one workspace's grant must not authorize another");
  assert.equal(auth.authorize("ws-b", ["src/y.ts"]).allowed, true, "a second workspace needs its own grant");
  assert.deepEqual(auth.authorizedWorkspaces().sort(), ["ws-a", "ws-b"]);

  auth.consume("ws-a");
  assert.equal(auth.authorizationFor("ws-a"), null, "a consumed grant is gone");
  assert.ok(auth.authorizationFor("ws-b"), "consuming one workspace must not consume another");

  auth.revoke("ws-b");
  context.reset();
});

test("a service credential can drive the sandbox but can never authorize a real-project write", () => {
  const context = IdentityContext.getInstance();
  context.reset();
  context.setAmbient({
    subject: "service:worker",
    email: null,
    roles: ["service"],
    provider: "ambient",
    verified: true,
    expiresAt: null,
    roleClaim: "service",
    label: "service:worker",
  });
  AutonomyGate.getInstance().setLevel(4);
  assert.equal(mayDriveEngineeringRuntime("service"), true);
  assert.equal(EngineeringAuthorization.getInstance().identity(), null);
  assert.equal(EngineeringAuthorization.getInstance().authorize("ws-service").allowed, false);
  context.reset();
});

/* ------------------------ local persistence authority -------------------- */

test("the local provider and the application stores are ONE local authority", () => {
  const provider = new LocalPersistenceProvider();
  assert.equal(provider.write("mission46/probe", { restored: true, n: 2 }), true);

  // Written by the provider, readable through the store every application
  // domain uses — not a second namespace.
  assert.deepEqual(KvStore.getInstance().get("persistence.mission46/probe"), { restored: true, n: 2 });

  // And the other direction: a value an application store wrote is visible
  // to the provider, which is what makes the registry's local claim true.
  KvStore.getInstance().set("persistence.mission46/application", { from: "KvStore" });
  assert.deepEqual(provider.read("mission46/application"), { from: "KvStore" });

  const health = provider.health();
  assert.equal(health.local, true);
  assert.equal(health.remote, false, "local persistence must never claim remote writes");

  provider.remove("mission46/probe");
  assert.equal(provider.read("mission46/probe"), null);
  assert.equal(KvStore.getInstance().get("persistence.mission46/probe"), null);
});

/* --------------------------- measured honesty ---------------------------- */

test("every application domain is locally recoverable and no domain overclaims provider mediation", () => {
  const domains = persistenceDomains();
  assert.equal(domains.length, 8);
  assert.deepEqual(
    domains.map((domain) => domain.id).sort(),
    [
      "agent-state",
      "chat-history",
      "cosmos-spatial",
      "development-records",
      "neural-map",
      "thread-identity",
      "user-preferences",
      "workspace-layout",
    ],
  );
  for (const domain of domains) {
    assert.equal(domain.local, true, `${domain.id} must be locally recoverable`);
    assert.ok(domain.owner.length > 0, `${domain.id} must name its owner`);
    assert.ok(domain.storageKeys.length > 0, `${domain.id} must name its keys`);
    // This is the distinction the mission demands: provider-level abstraction
    // is not application-level independence, and the inventory must say so.
    // H1.2 moved chat history through the registered local provider; every
    // other domain still writes to KvStore directly, and the inventory must
    // keep saying that until it is actually true.
    if (domain.id === "chat-history") {
      assert.equal(domain.providerMediated, true, "chat history reads and writes through the provider contract");
    } else {
      // H1.3 migrated the remaining seven domains onto MediatedStore. The
      // inventory must say so, because a domain that regressed to a direct
      // backend call would otherwise still be reported as mediated.
      assert.equal(domain.providerMediated, true, `${domain.id} reads and writes through the provider contract`);
    }
  }
  assert.deepEqual(locallyRecoverableDomains().length, 8);
  // Mediation is claimed per domain, never for the whole application.
  assert.equal(mediationScope().applicationWide, false);
});

test("connectivity is not synchrony, and a conflict is never synchronized", () => {
  const connected = describe("connected", true, EMPTY_MISSION_SYNC_SUMMARY, false);
  assert.equal(connected.mode, "connected");
  assert.equal(connected.domains.cloud.synchronized, false);

  const conflict = describe("connected", true, { ...EMPTY_MISSION_SYNC_SUMMARY, total: 3, conflict: 1 }, true);
  assert.equal(conflict.domains.missionLedger.remote, "conflict");
  assert.equal(conflict.domains.missionLedger.synchronized, false);
  assert.equal(conflict.domains.cloud.synchronized, false);

  const localOnly = describe("disabled", true, EMPTY_MISSION_SYNC_SUMMARY, false);
  assert.equal(localOnly.mode, "local");
  assert.equal(localOnly.cloud, false);
  assert.equal(localOnly.domains.cloud.remote, "local-only");
  assert.equal(localOnly.domains.cloud.synchronized, false);
});
