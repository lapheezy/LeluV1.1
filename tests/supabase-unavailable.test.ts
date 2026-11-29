/**
 * ==========================================================
 * LÉLU — SUPABASE UNAVAILABLE
 *
 * CATEGORY: unit/acceptance. No Supabase project, no network, no account.
 *
 * Configuration B from the mission: the provider is absent.
 *
 *   - LÉLU boots and reports local-only without crashing;
 *   - internal identity is still available (LÉLU's own session);
 *   - a refusal is a refusal, not a 500;
 *   - no boot path makes a network request;
 *   - persistence never falsely reports a successful remote write;
 *   - engineering authorization stays fail-closed and still needs the
 *     autonomy level and an explicit grant.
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
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
}

import SupabasePersistence from "../src/core/persistence/SupabasePersistence";
import { describe } from "../src/core/persistence/PersistenceState";
import { identityAuthorities, identityConfigured, verifyRequestIdentity } from "../plugins/engineerIdentity";
import { issueLegacySessionToken, issueLeluSession } from "../src/core/access/LeluSession";
import { resetDefaultIdentityProvidersForTests } from "../src/core/identity/defaults";
import IdentityContext, { type LeluIdentityRecord } from "../src/core/identity/IdentityContext";
import EngineeringAuthorization from "../src/core/engineering/EngineeringAuthorization";
import AutonomyGate from "../src/core/cognition/AutonomyGate";

const SUPABASE_NAMES = [
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "VITE_SUPABASE_USE_PUBLIC_DEFAULT",
  "SUPABASE_USE_PUBLIC_DEFAULT",
];

const SESSION_NAMES = [
  "LELU_ACCESS_PASSWORD",
  "LELU_ACCESS_EMAILS",
  "LELU_OWNER_EMAIL",
  "LELU_SESSION_SECRET",
  "LELU_SESSION_DAYS",
  "LELU_SESSION_EPOCH",
];

/** Clear the given names, returning a restore function. */
function clear(names: string[]): () => void {
  const saved = new Map<string, string | undefined>();
  for (const name of names) {
    saved.set(name, process.env[name]);
    delete process.env[name];
  }
  return () => {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}

const envReader = (name: string) => process.env[name];

/* ------------------------------- boot ---------------------------------- */

test("LÉLU boots with no Supabase configured and makes no request", async () => {
  const restore = clear([...SUPABASE_NAMES, ...SESSION_NAMES]);
  const realFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = (async () => {
    requests += 1;
    throw new Error("no request may be made without configuration");
  }) as typeof fetch;
  try {
    SupabasePersistence.getInstance().resetForTests();
    const status = await SupabasePersistence.getInstance().initialize();
    assert.equal(status, "disabled");
    assert.equal(requests, 0, "an unconfigured boot must not touch the network");
    assert.equal(SupabasePersistence.getInstance().isConnected(), false);

    // Booting again is safe and stays local.
    assert.equal(await SupabasePersistence.getInstance().initialize(), "disabled");
  } finally {
    globalThis.fetch = realFetch;
    restore();
  }
});

test("persistence reports local-only, never synchronized, without Supabase", () => {
  const snapshot = describe("disabled");
  assert.equal(snapshot.mode, "local");
  assert.equal(snapshot.cloud, false);
  assert.equal(snapshot.identified, false);
  assert.equal(snapshot.domains.cloud.remote, "local-only");
  assert.equal(snapshot.domains.cloud.synchronized, false);
  assert.equal(snapshot.domains.missionLedger.synchronized, false);

  // A degraded cloud read must not be laundered into "synchronized" by the
  // mission ledger either, even when its own counts look complete.
  const degraded = describe("degraded", true, {
    total: 2,
    local: 0,
    queued: 0,
    synchronizing: 0,
    synchronized: 2,
    conflict: 0,
    failed: 0,
  });
  assert.equal(degraded.mode, "degraded");
  assert.equal(degraded.domains.missionLedger.synchronized, false);
});

/* ---------------------------- no provider ------------------------------- */

test("with no identity provider at all, identity is refused with 503 rather than crashing", async () => {
  const restore = clear([...SUPABASE_NAMES, ...SESSION_NAMES]);
  try {
    assert.equal(identityConfigured(), false);
    assert.deepEqual(identityAuthorities(), []);
    const check = await verifyRequestIdentity({ headers: { authorization: "Bearer anything" } });
    assert.equal(check.ok, false);
    assert.equal(check.status, 503);
    assert.match(check.reason, /cannot verify who is asking/);
  } finally {
    restore();
  }
});

/* ------------------------- LÉLU session identity ------------------------ */

test("an owner session establishes identity with no Supabase and no network", async () => {
  const restore = clear([...SUPABASE_NAMES, ...SESSION_NAMES]);
  const realFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = (async () => {
    requests += 1;
    throw new Error("identity must not need the network when LÉLU can prove the session");
  }) as typeof fetch;
  try {
    process.env.LELU_ACCESS_PASSWORD = "correct horse";
    process.env.LELU_SESSION_SECRET = "test-session-secret";
    const token = issueLegacySessionToken(envReader);

    assert.equal(identityConfigured(), true);
    const check = await verifyRequestIdentity({ headers: { cookie: `lelu_session=${token}` } });
    assert.equal(check.ok, true);
    assert.equal(check.identity?.provider, "lelu-session");
    assert.equal(check.identity?.role, "owner");
    assert.equal(requests, 0, "LÉLU's own session must verify without a network call");
  } finally {
    globalThis.fetch = realFetch;
    restore();
  }
});

test("a forged or expired session cookie is refused", async () => {
  const restore = clear([...SUPABASE_NAMES, ...SESSION_NAMES]);
  try {
    process.env.LELU_ACCESS_PASSWORD = "correct horse";
    process.env.LELU_SESSION_SECRET = "test-session-secret";
    const forged = await verifyRequestIdentity({ headers: { cookie: "lelu_session=9999999999999.forged" } });
    assert.equal(forged.ok, false);
    assert.equal(forged.status, 401);

    const expired = issueLegacySessionToken(envReader, 30, Date.now() - 31 * 86_400_000);
    const refused = await verifyRequestIdentity({ headers: { cookie: `lelu_session=${expired}` } });
    assert.equal(refused.ok, false);
    assert.equal(refused.status, 401);
  } finally {
    restore();
  }
});

test("a named member session verifies, and losing the address revokes it", async () => {
  const restore = clear([...SUPABASE_NAMES, ...SESSION_NAMES]);
  try {
    process.env.LELU_ACCESS_EMAILS = "owner@example.com,member@example.com";
    process.env.LELU_OWNER_EMAIL = "owner@example.com";
    process.env.LELU_SESSION_SECRET = "test-session-secret";

    const member = issueLeluSession(
      { subject: "member-1", email: "member@example.com", role: "member" },
      envReader,
    );
    const accepted = await verifyRequestIdentity({ headers: { cookie: `lelu_session=${member}` } });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.identity?.role, "member");

    // Revocation is checked at verification time, not only at sign-in.
    process.env.LELU_ACCESS_EMAILS = "owner@example.com";
    const revoked = await verifyRequestIdentity({ headers: { cookie: `lelu_session=${member}` } });
    assert.equal(revoked.ok, false);
    assert.equal(revoked.status, 401);
  } finally {
    restore();
  }
});

/* ------------------------ engineering security -------------------------- */

const ownerRecord = (over: Partial<LeluIdentityRecord> = {}): LeluIdentityRecord => ({
  subject: "owner:offline",
  email: "owner@offline.test",
  roles: ["owner"],
  provider: "lelu-session",
  verified: true,
  expiresAt: null,
  roleClaim: "owner",
  label: "owner@offline.test",
  ...over,
});

test("engineering security is unchanged while Supabase is unavailable", () => {
  resetDefaultIdentityProvidersForTests();
  SupabasePersistence.getInstance().resetForTests();
  IdentityContext.getInstance().setAmbient(ownerRecord());
  const auth = EngineeringAuthorization.getInstance();

  try {
    AutonomyGate.getInstance().setLevel(3);
    assert.equal(auth.identity(), "owner@offline.test");
    assert.equal(auth.preflight().ready, false, "the autonomy gate still decides");
    assert.equal(auth.authorize("ws-offline-2").allowed, false);

    AutonomyGate.getInstance().setLevel(4);
    const granted = auth.authorize("ws-offline-2");
    assert.equal(granted.allowed, true);

    // A service credential is not a human authority, whatever provider
    // produced it — an outage must never widen who may write.
    IdentityContext.getInstance().setAmbient(ownerRecord({ subject: "service:worker", roles: ["service"], roleClaim: "service" }));
    assert.equal(auth.identity(), null);
    assert.equal(auth.authorize("ws-service").allowed, false);
  } finally {
    AutonomyGate.getInstance().setLevel(3);
    auth.revoke("ws-offline-2");
    auth.revoke("ws-service");
    IdentityContext.getInstance().reset();
  }
});
