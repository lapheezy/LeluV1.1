/**
 * ==========================================================
 * LÉLU — H1.3 WORK PACKAGE 03: PROVIDER MEDIATION
 *
 * Pins three things the mission explicitly refuses to take on
 * trust:
 *
 *   1. No inventoried domain imports the storage backend. A
 *      domain that regresses to `KvStore` fails this test even
 *      if its behaviour still looks right.
 *   2. A mediated write lands in the provider's key space, not
 *      the legacy direct-write key, and a legacy value is
 *      imported once with its rollback copy kept.
 *   3. A refusing provider makes a real domain write fail. A
 *      store that bypassed the provider would keep "succeeding"
 *      while the provider says no, which is how fake mediation
 *      is detected.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

class MemoryStorage {
  public readonly data = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  public setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  public removeItem(key: string): void {
    this.data.delete(key);
  }
  public clear(): void {
    this.data.clear();
  }
  public get length(): number {
    return this.data.size;
  }
  public key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
}

const local = new MemoryStorage();
const session = new MemoryStorage();
// Must be installed BEFORE the storage modules are imported: KvStore reads
// `window` at call time, but the persistence providers capture the storage on
// construction.
const runtime = globalThis as Record<string, unknown>;
runtime.window = globalThis;
runtime.localStorage = local;
runtime.sessionStorage = session;

const { default: KvStore } = await import("../src/core/storage/KvStore");
const { default: MediatedStore } = await import("../src/core/persistence/MediatedStore");
const { default: PersistenceRegistry } = await import("../src/core/persistence/PersistenceProvider");
const { resetDefaultPersistenceProvidersForTests } = await import("../src/core/persistence/defaultProviders");
const { default: KnowledgeGraph } = await import("../src/core/cognition/KnowledgeGraph");
const { persistenceDomains, mediationScope } = await import("../src/core/persistence/domainInventory");

function freshProviders(): void {
  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  // Re-register the real defaults through the store's constructor.
  MediatedStore.getInstance();
  local.clear();
  session.clear();
}

test("no inventoried domain imports the storage backend", () => {
  const files = new Set<string>();
  for (const domain of persistenceDomains()) {
    for (const owner of domain.owner.split(",")) {
      files.add(owner.trim());
    }
  }
  assert.ok(files.size >= 8, `expected the inventory to name its owners (got ${files.size})`);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.ok(
      !/from\s+["'][^"']*storage\/KvStore["']/.test(text),
      `${file} still imports the storage backend directly`,
    );
    assert.ok(
      !/KvStore\.getInstance\(\)/.test(text),
      `${file} still calls KvStore.getInstance()`,
    );
  }
});

test("the inventory claims per-domain mediation, never application-wide", () => {
  for (const domain of persistenceDomains()) {
    assert.equal(domain.providerMediated, true, `${domain.id} must be mediated`);
  }
  assert.equal(mediationScope().mediated, 8);
  assert.equal(mediationScope().applicationWide, false);
});

test("a mediated write lands in the provider key space, not the legacy key", () => {
  freshProviders();
  const graph = new KnowledgeGraph();
  graph.addNode({ id: "mediated-node", type: "concept", label: "Mediated", data: {}, createdAt: 1 });

  const mediated = KvStore.getInstance().getRaw("persistence.lelu.cognition.knowledge.v1");
  assert.ok(mediated, "the knowledge graph must be written through the provider key space");
  assert.ok(mediated!.includes("mediated-node"));
  assert.equal(
    KvStore.getInstance().getRaw("lelu.cognition.knowledge.v1"),
    null,
    "the domain must not write the legacy direct key",
  );
  assert.equal(MediatedStore.getInstance().mediated(), true);
});

test("a legacy value is imported once and its rollback copy is kept", () => {
  freshProviders();
  KvStore.getInstance().setRaw("lelu.legacy.sample.v1", "og");

  const value = MediatedStore.getInstance().getRaw("lelu.legacy.sample.v1");
  assert.equal(value, "og", "the legacy value is returned");
  assert.equal(
    KvStore.getInstance().getRaw("persistence.lelu.legacy.sample.v1"),
    "og",
    "the value is copied into the provider key space",
  );
  assert.equal(
    KvStore.getInstance().getRaw("lelu.legacy.sample.v1"),
    "og",
    "the legacy copy is never deleted: it is the rollback copy",
  );

  // A delete must clear both, or the legacy copy resurrects the value.
  MediatedStore.getInstance().remove("lelu.legacy.sample.v1");
  assert.equal(MediatedStore.getInstance().getRaw("lelu.legacy.sample.v1"), null);
});

test("a refusing provider makes a real domain write fail", () => {
  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  MediatedStore.getInstance();
  PersistenceRegistry.getInstance().register({
    id: "local",
    label: "Refusing local provider",
    kind: "local",
    health: () => ({
      state: "degraded",
      local: true,
      remote: false,
      authenticated: false,
      detail: "refusing every write for the test",
    }),
    read: () => null,
    write: () => false,
    remove: () => undefined,
    readRaw: () => null,
    writeRaw: () => false,
  });
  local.clear();
  session.clear();

  const graph = new KnowledgeGraph();
  graph.addNode({ id: "refused-node", type: "concept", label: "Refused", data: {}, createdAt: 1 });

  assert.equal(
    KvStore.getInstance().getRaw("persistence.lelu.cognition.knowledge.v1"),
    null,
    "a provider that refuses the write must not leave a stored value behind",
  );
  assert.equal(
    KvStore.getInstance().getRaw("lelu.cognition.knowledge.v1"),
    null,
    "and the domain must not fall back to writing the backend directly",
  );
  assert.equal(MediatedStore.getInstance().mediated(), true);
  assert.equal(MediatedStore.getInstance().set("lelu.probe.v1", { ok: true }), false);
});
