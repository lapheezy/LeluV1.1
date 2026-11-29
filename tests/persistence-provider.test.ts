/**
 * ==========================================================
 * LÉLU — PERSISTENCE PROVIDERS
 *
 * CATEGORY: unit. No Supabase project, no network.
 *
 * Pins the persistence half of the recalibration:
 *   - local persistence is a real provider and works alone;
 *   - a cloud provider's health is reported honestly, including
 *     `remote: false` when it cannot prove writes;
 *   - an unconfigured cloud is "unconfigured", not a crash and not a
 *     reason local storage stops working;
 *   - a provider that throws is reported as unavailable, not fatal.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import PersistenceRegistry from "../src/core/persistence/PersistenceProvider";
import { LocalPersistenceProvider } from "../src/core/persistence/LocalPersistenceProvider";
import {
  cloudPersistenceStatus,
  installDefaultPersistenceProviders,
  persistenceProviderHealth,
  resetDefaultPersistenceProvidersForTests,
} from "../src/core/persistence/defaultProviders";
import SupabasePersistence from "../src/core/persistence/SupabasePersistence";

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
}

/* --------------------------- local persistence -------------------------- */

test("the local provider reads and writes without any network or account", () => {
  const local = new LocalPersistenceProvider(new MemoryStorage());
  assert.equal(local.durable(), true);
  assert.equal(local.write("profile", { name: "Lélu", tid: 7 }), true);
  assert.deepEqual(local.read<{ name: string; tid: number }>("profile"), { name: "Lélu", tid: 7 });
  local.remove("profile");
  assert.equal(local.read("profile"), null);
  assert.equal(local.health().state, "available");
  assert.equal(local.health().remote, false, "local persistence must never claim remote writes");
});

test("with no durable storage the provider is honest that it is memory-only", () => {
  const local = new LocalPersistenceProvider(null);
  assert.equal(local.durable(), false);
  assert.equal(local.write("k", "v"), true);
  assert.equal(local.read("k"), "v");
  const health = local.health();
  assert.equal(health.local, true);
  assert.match(health.detail, /memory only/);
});

/* ------------------------------- registry ------------------------------- */

test("the registry reports every provider's health and isolates a broken one", () => {
  const registry = PersistenceRegistry.getInstance();
  registry.reset();
  registry.register({
    id: "fake-cloud",
    label: "Fake cloud",
    kind: "cloud",
    health: () => ({ state: "degraded", local: true, remote: false, authenticated: true, detail: "waiting" }),
  });
  registry.register({ id: "local", label: "Local", kind: "local", health: () => ({ state: "available", local: true, remote: false, authenticated: false, detail: "ok" }) });
  registry.register({
    id: "exploding",
    label: "Exploding",
    kind: "cloud",
    health: () => {
      throw new Error("no health today");
    },
  });

  assert.equal(registry.cloud().length, 2);
  assert.equal(registry.local().length, 1);
  assert.equal(registry.primaryCloud()?.id, "fake-cloud");
  assert.equal(registry.hasLocal(), true);

  const health = registry.health();
  const exploding = health.find((entry) => entry.id === "exploding");
  assert.equal(exploding?.state, "unavailable", "a broken provider is reported down, not thrown");
  assert.equal(health.find((entry) => entry.id === "fake-cloud")?.remote, false);

  registry.reset();
  assert.deepEqual(registry.all(), []);
});

/* --------------------------- Supabase unavailable ----------------------- */

test("with no Supabase configured, cloud is unconfigured while local remains available", () => {
  resetDefaultPersistenceProvidersForTests();
  SupabasePersistence.getInstance().resetForTests();
  assert.equal(cloudPersistenceStatus(), "disabled");

  const health = persistenceProviderHealth();
  const cloud = health.find((entry) => entry.id === "supabase");
  const local = health.find((entry) => entry.id === "local");
  assert.equal(cloud?.state, "unconfigured");
  assert.equal(cloud?.remote, false);
  assert.equal(local?.state, "available");
  assert.equal(local?.local, true);

  // Local work continues during the outage.
  const provider = PersistenceRegistry.getInstance().get("local") as LocalPersistenceProvider;
  assert.equal(provider.write("memory/note", { text: "kept locally" }), true);
  assert.deepEqual(provider.read<{ text: string }>("memory/note"), { text: "kept locally" });
});

test("a cloud provider that recovers starts reporting remote, and local never disappears", () => {
  const registry = PersistenceRegistry.getInstance();
  registry.reset();
  let up = false;
  registry.register({
    id: "recovering",
    label: "Recovering",
    kind: "cloud",
    health: () => ({
      state: up ? "available" : "degraded",
      local: true,
      remote: up,
      authenticated: up,
      detail: up ? "synced" : "waiting for the network",
    }),
  });
  registry.register(new LocalPersistenceProvider(new MemoryStorage()));

  assert.equal(registry.primaryCloud()?.health().remote, false);
  assert.equal(registry.hasLocal(), true);

  up = true;
  assert.equal(registry.primaryCloud()?.health().remote, true);
  assert.equal(registry.hasLocal(), true, "local persistence must not depend on the cloud recovering");

  registry.reset();
});

test("default providers are idempotent and safe to install repeatedly", () => {
  resetDefaultPersistenceProvidersForTests();
  installDefaultPersistenceProviders();
  installDefaultPersistenceProviders();
  const ids = PersistenceRegistry.getInstance().all().map((provider) => provider.id).sort();
  assert.deepEqual(ids, ["local", "supabase"]);
  resetDefaultPersistenceProvidersForTests();
});
