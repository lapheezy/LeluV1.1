/**
 * ==========================================================
 * LÉLU — IDENTITY INDEPENDENCE
 *
 * CATEGORY: unit. No Supabase project, no network, no account.
 *
 * Pins the recalibrated architecture:
 *   - role authority is LÉLU's own table, not a provider's;
 *   - a principal can be proved without Supabase;
 *   - an unverified, expired or service principal holds no authority;
 *   - a Supabase outage narrows access and never widens it;
 *   - an apply grant still needs the autonomy level AND a live identity,
 *     and is re-checked rather than remembered.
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

import IdentityContext, { type LeluIdentityRecord } from "../src/core/identity/IdentityContext";
import {
  capabilitiesForRoles,
  rolesHaveCapability,
  type LeluRole,
} from "../src/core/identity/LeluRoles";
import { resetDefaultIdentityProvidersForTests } from "../src/core/identity/defaults";
import EngineeringAuthorization from "../src/core/engineering/EngineeringAuthorization";
import AutonomyGate from "../src/core/cognition/AutonomyGate";
import SupabasePersistence from "../src/core/persistence/SupabasePersistence";

const record = (over: Partial<LeluIdentityRecord> = {}): LeluIdentityRecord => ({
  subject: "subject-owner",
  email: "owner@example.com",
  roles: ["owner"],
  provider: "ambient",
  verified: true,
  expiresAt: null,
  roleClaim: "owner",
  label: "owner@example.com",
  ...over,
});

/* ------------------------------ role table ------------------------------ */

test("role authority is LÉLU's own table", () => {
  assert.ok(rolesHaveCapability(["owner"], "project.apply"));
  assert.ok(rolesHaveCapability(["admin"], "administration"), "the legacy admin claim keeps owner authority");

  // Existing production rule preserved: an admitted user may be eligible to
  // apply, but is never an administrator.
  assert.ok(rolesHaveCapability(["member"], "project.apply"));
  assert.equal(rolesHaveCapability(["member"], "administration"), false, "a member must not become an administrator");

  // A machine credential can drive the sandbox and never the real project.
  assert.equal(rolesHaveCapability(["service"], "project.apply"), false);
  assert.equal(rolesHaveCapability(["service"], "engineering"), true);

  // An invited-but-unvetted user gets conversation and memory only.
  assert.equal(rolesHaveCapability(["guest"], "engineering"), false);
  assert.equal(rolesHaveCapability(["guest"], "chat"), true);
});

test("capability sets are the union of the roles held, and unknown roles add nothing", () => {
  const union = capabilitiesForRoles(["guest", "engineer"]);
  assert.ok(union.includes("engineering"));
  assert.ok(union.includes("chat"));
  assert.equal(union.includes("project.apply"), false);
  assert.deepEqual(capabilitiesForRoles([]), []);
  assert.deepEqual(capabilitiesForRoles(["nonsense" as LeluRole]), []);
});

/* ---------------------------- identity context -------------------------- */

test("with no provider and no principal there is no identity", () => {
  resetDefaultIdentityProvidersForTests();
  const context = IdentityContext.getInstance();
  assert.equal(context.current(), null);
  assert.equal(context.canApplyToRealProject(), false);
  assert.deepEqual(context.capabilities(), []);
});

test("an ambient identity is authoritative, and capability follows its role", () => {
  resetDefaultIdentityProvidersForTests();
  const context = IdentityContext.getInstance();
  context.setAmbient(record());
  assert.equal(context.current()?.subject, "subject-owner");
  assert.equal(context.canApplyToRealProject(), true);
  assert.ok(context.capabilities().includes("administration"));

  context.setAmbient(record({ roles: ["member"], roleClaim: "member" }));
  assert.equal(context.canApplyToRealProject(), true);
  assert.equal(context.capabilities().includes("administration"), false);

  context.setAmbient(null);
  assert.equal(context.current(), null);
});

test("an unverified principal holds no authority", () => {
  resetDefaultIdentityProvidersForTests();
  const context = IdentityContext.getInstance();
  context.setAmbient(record({ verified: false }));
  assert.equal(context.canApplyToRealProject(), false);
  assert.deepEqual(context.capabilities(), []);
});

test("a service credential is never eligible to apply, whatever else it claims", () => {
  resetDefaultIdentityProvidersForTests();
  const context = IdentityContext.getInstance();
  context.setAmbient(record({ roles: ["owner", "service"] }));
  assert.equal(context.canApplyToRealProject(), false, "a service principal must not authorize a real-project write");
});

test("an expired principal is dropped, not returned", () => {
  resetDefaultIdentityProvidersForTests();
  const context = IdentityContext.getInstance();
  context.setAmbient(record({ expiresAt: Date.now() - 1_000 }));
  assert.equal(context.current(), null);
  assert.equal(context.canApplyToRealProject(), false);
});

test("providers are consulted in order and a broken provider is an absent provider", () => {
  resetDefaultIdentityProvidersForTests();
  const context = IdentityContext.getInstance();
  context.register({
    id: "broken",
    resolve: () => {
      throw new Error("provider exploded");
    },
  });
  context.register({
    id: "member-provider",
    resolve: () => record({ subject: "member-1", email: "member@example.com", roles: ["member"], provider: "member-provider" }),
  });
  assert.equal(context.current()?.subject, "member-1", "a thrown provider must not take identity down");
  assert.equal(context.current()?.provider, "member-provider");
  context.reset();
});

/* ------------------------ governance without Supabase -------------------- */

test("a Supabase outage does not remove LÉLU identity, and does not grant anything", () => {
  resetDefaultIdentityProvidersForTests();
  SupabasePersistence.getInstance().resetForTests();
  const auth = EngineeringAuthorization.getInstance();

  // The provider is registered, but there is no session: fail closed.
  assert.equal(auth.identity(), null);
  assert.equal(auth.authorizationFor("ws-offline"), null);

  // A principal proved elsewhere still governs, with no Supabase present.
  IdentityContext.getInstance().setAmbient(record({ email: "owner@offline.test" }));
  assert.equal(auth.identity(), "owner@offline.test");
  assert.equal(auth.identityProvider(), "ambient");

  // ...but eligibility is not authorization: the autonomy gate still decides.
  AutonomyGate.getInstance().setLevel(3);
  assert.equal(auth.authorize("ws-offline").allowed, false);
  AutonomyGate.getInstance().setLevel(4);
  const decision = auth.authorize("ws-offline", ["src/core/identity/LeluRoles.ts"]);
  assert.equal(decision.allowed, true);
  assert.equal(decision.grant?.grantedBy, "owner@offline.test");

  // Losing the principal revokes a grant that was already given.
  IdentityContext.getInstance().setAmbient(null);
  assert.equal(auth.authorizationFor("ws-offline"), null);
  const afterLoss = auth.authorize("ws-offline");
  assert.equal(afterLoss.allowed, false);
  assert.match(afterLoss.reason, /No authenticated session/);

  AutonomyGate.getInstance().setLevel(3);
  IdentityContext.getInstance().reset();
});

test("the authorization module no longer imports a persistence client", async () => {
  const source = await import("node:fs").then(({ readFileSync }) =>
    readFileSync("src/core/engineering/EngineeringAuthorization.ts", "utf8"),
  );
  assert.ok(
    !/from "\.\.\/persistence\/SupabasePersistence"/.test(source),
    "EngineeringAuthorization must not depend on Supabase to know who is asking",
  );
  assert.match(source, /IdentityContext/, "it must read identity from the identity context");
});
