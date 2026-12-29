/**
 * ==========================================================
 * LÉLU — IS MY IDENTITY STILL MINE?
 *
 * Repeats, without a Supabase project, the architectural claims of the
 * 2026-11-29 Supabase recalibration:
 *
 *   1. engineering authorization does not import a persistence client;
 *   2. a LÉLU session verifies and becomes an identity with no network;
 *   3. there is no identity when nothing is configured (fail closed);
 *   4. local persistence is available while the cloud is not.
 *
 * It asserts the PROPERTY, not a test count. `npm test` remains the full
 * deterministic suite; this is the small check she can run herself.
 *
 * Usage: npx tsx scripts/verify-identity-independence.ts
 * Exit: 0 every property held; 1 something regressed.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
    clear: () => undefined,
    length: 0,
    key: () => null,
  };
}

const checks: Array<{ name: string; ok: boolean; detail: string }> = [];

async function check(name: string, run: () => Promise<string> | string): Promise<void> {
  try {
    checks.push({ name, ok: true, detail: await run() });
  } catch (error) {
    checks.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) });
  }
}

async function main(): Promise<void> {
  const saved = new Map<string, string | undefined>();
  const names = [
    "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY",
    "VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY",
    "LELU_ACCESS_PASSWORD", "LELU_ACCESS_EMAILS", "LELU_OWNER_EMAIL",
    "LELU_SESSION_SECRET", "LELU_SESSION_EPOCH",
  ];
  for (const name of names) {
    saved.set(name, process.env[name]);
    delete process.env[name];
  }

  try {
    const authorization = readFileSync("src/core/engineering/EngineeringAuthorization.ts", "utf8");
    await check("engineering authorization does not import a persistence client", () => {
      assert.ok(
        !/from "\.\.\/persistence\/SupabasePersistence/.test(authorization),
        "EngineeringAuthorization imports SupabasePersistence again",
      );
      assert.match(authorization, /IdentityContext/, "it must read identity from the identity context");
      return "reads IdentityContext only";
    });

    const { issueLeluSession, leluSessionIdentity } = await import("../src/core/access/LeluSession");
    await check("a LÉLU session verifies with no network", () => {
      process.env.LELU_ACCESS_EMAILS = "owner@example.com";
      process.env.LELU_OWNER_EMAIL = "owner@example.com";
      process.env.LELU_SESSION_SECRET = "verify-identity-independence";
      const readEnv = (name: string) => process.env[name];
      const token = issueLeluSession(
        { subject: "owner-1", email: "owner@example.com", role: "owner" },
        readEnv,
      );
      const identity = leluSessionIdentity(token, readEnv);
      assert.equal(identity?.roles[0], "owner");
      assert.equal(identity?.provider, "lelu-session");
      return "owner session resolved without Supabase";
    });

    const { verifyRequestIdentity, identityConfigured } = await import("../plugins/engineerIdentity");
    await check("the server accepts the LÉLU session as identity", async () => {
      const realFetch = globalThis.fetch;
      let requests = 0;
      globalThis.fetch = (async () => {
        requests += 1;
        throw new Error("no network call may be made");
      }) as typeof fetch;
      try {
        // An allowlist deployment uses the v1 token, which names the user.
        process.env.LELU_ACCESS_EMAILS = "owner@example.com";
        process.env.LELU_OWNER_EMAIL = "owner@example.com";
        process.env.LELU_SESSION_SECRET = "verify-identity-independence";
        const { issueLeluSession } = await import("../src/core/access/LeluSession");
        const token = issueLeluSession(
          { subject: "owner-1", email: "owner@example.com", role: "owner" },
          (name: string) => process.env[name],
        );
        const result = await verifyRequestIdentity({ headers: { cookie: `lelu_session=${token}` } });
        assert.equal(result.ok, true, result.reason);
        assert.equal(result.identity?.provider, "lelu-session");
        assert.equal(requests, 0, "verifying a LÉLU session must not need the network");
        return "identity verified with 0 requests";
      } finally {
        globalThis.fetch = realFetch;
      }
    });

    await check("nothing configured means no identity (fail closed)", async () => {
      for (const name of names) delete process.env[name];
      assert.equal(identityConfigured(), false);
      const result = await verifyRequestIdentity({ headers: { authorization: "Bearer anything" } });
      assert.equal(result.ok, false);
      assert.equal(result.status, 503);
      return "refused with 503";
    });

    const { persistenceProviderHealth, resetDefaultPersistenceProvidersForTests } = await import(
      "../src/core/persistence/defaultProviders"
    );
    const SupabasePersistence = (await import("../src/core/persistence/SupabasePersistence")).default;
    await check("local persistence works while the cloud does not", () => {
      resetDefaultPersistenceProvidersForTests();
      SupabasePersistence.getInstance().resetForTests();
      const health = persistenceProviderHealth();
      const cloud = health.find((entry) => entry.id === "supabase");
      const local = health.find((entry) => entry.id === "local");
      assert.equal(cloud?.remote, false);
      assert.equal(local?.state, "available");
      return "cloud unconfigured, local available";
    });
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }

  for (const entry of checks) {
    console.log(`${entry.ok ? "PASS" : "FAIL"}  ${entry.name} — ${entry.detail}`);
  }
  const failed = checks.filter((entry) => !entry.ok).length;
  console.log(`\n${checks.length - failed}/${checks.length} properties held.`);
  process.exit(failed === 0 ? 0 : 1);
}

void main();
