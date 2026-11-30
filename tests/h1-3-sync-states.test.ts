/**
 * ==========================================================
 * LÉLU — H1.3 WORK PACKAGE 04: SYNCHRONIZATION STATES
 *
 * H1.2 collapsed "local-only" and "remote unavailable" into one
 * label. These tests pin all ten distinguished states and the
 * live transition between "no network" and "provider refusing",
 * which are the two conditions a person remedies differently.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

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
const runtime = globalThis as Record<string, unknown>;
runtime.window = globalThis;
runtime.localStorage = local;
runtime.sessionStorage = session;

const { deriveOverallState } = await import("../src/core/sync/ContinuityEngine");
const { default: ContinuityEngine } = await import("../src/core/sync/ContinuityEngine");
const { default: ContinuityStore } = await import("../src/core/sync/ContinuityStore");
const { presentContinuity, describe } = await import("../src/core/persistence/PersistenceState");
const { EMPTY_MISSION_SYNC_SUMMARY } = await import("../src/core/persistence/PersistenceState");

const base = {
  conflicts: 0,
  uploading: 0,
  pending: 0,
  records: 0,
  synced: 0,
  authFailure: false,
  providerUnavailable: false,
  transport: "simulated" as const,
  online: true,
  recoveryRequired: false,
  persistenceFailure: false,
  lastUnavailable: null,
};

test("all ten distinguished states are reachable and distinct", () => {
  const cases: Array<[string, Parameters<typeof deriveOverallState>[0]]> = [
    ["local-only", { ...base, transport: null }],
    ["offline", { ...base, online: false }],
    ["remote-unavailable", { ...base, lastUnavailable: "cloud_unavailable" }],
    ["remote-auth-failure", { ...base, lastUnavailable: "authentication_required" }],
    ["sync-pending", { ...base, pending: 2 }],
    ["sync-in-progress", { ...base, uploading: 1, pending: 1 }],
    ["synchronized", { ...base, records: 3, synced: 3 }],
    ["conflict", { ...base, conflicts: 1, records: 3, synced: 3 }],
    ["recovery-required", { ...base, recoveryRequired: true }],
    ["persistence-failure", { ...base, persistenceFailure: true }],
  ];
  const seen = new Set<string>();
  for (const [expected, input] of cases) {
    assert.equal(deriveOverallState(input), expected, `expected ${expected}`);
    seen.add(expected);
  }
  assert.equal(seen.size, 10, "all ten states must be distinguishable");
});

test("priority: a conflict is never reported as synchronized", () => {
  assert.equal(
    deriveOverallState({ ...base, conflicts: 1, records: 4, synced: 4 }),
    "conflict",
  );
});

test("priority: offline is not remote-unavailable", () => {
  assert.equal(deriveOverallState({ ...base, online: false }), "offline");
  assert.equal(
    deriveOverallState({ ...base, online: false, lastUnavailable: "cloud_unavailable" }),
    "offline",
    "a lost network wins over a provider refusal: reconnecting is the remedy",
  );
});

test("live: a refusing provider reports remote-unavailable, not offline", async () => {
  ContinuityEngine.resetForTests();
  ContinuityStore.reset();
  local.clear();
  session.clear();
  const engine = ContinuityEngine.getInstance();
  engine.setTransport({
    kind: "simulated",
    availability: () => "cloud_unavailable",
    push: async () => ({ status: "cloud_unavailable", reason: "provider refusing" }),
    pull: async () => ({ records: [] }),
  });
  engine.setNetworkProbe(() => true);
  const status = await engine.processOutbox();
  assert.equal(status.networkOnline, true);
  assert.equal(status.overall, "remote-unavailable");
});

test("live: with no network the same refusal reports offline", async () => {
  ContinuityEngine.resetForTests();
  ContinuityStore.reset();
  local.clear();
  session.clear();
  const engine = ContinuityEngine.getInstance();
  engine.setTransport({
    kind: "simulated",
    availability: () => "cloud_unavailable",
    push: async () => ({ status: "cloud_unavailable", reason: "provider refusing" }),
    pull: async () => ({ records: [] }),
  });
  engine.setNetworkProbe(() => false);
  const status = await engine.processOutbox();
  assert.equal(status.networkOnline, false);
  assert.equal(status.overall, "offline");
});

test("live: an expired session reports remote-auth-failure", async () => {
  ContinuityEngine.resetForTests();
  ContinuityStore.reset();
  local.clear();
  session.clear();
  const engine = ContinuityEngine.getInstance();
  engine.setTransport({
    kind: "simulated",
    availability: () => "authentication_required",
    push: async () => ({ status: "authentication_required", reason: "signed out" }),
    pull: async () => ({ records: [] }),
  });
  engine.setNetworkProbe(() => true);
  const status = await engine.processOutbox();
  assert.equal(status.overall, "remote-auth-failure");
});

test("live: no transport is local-only, not a failure", async () => {
  ContinuityEngine.resetForTests();
  ContinuityStore.reset();
  local.clear();
  session.clear();
  const engine = ContinuityEngine.getInstance();
  engine.setTransport(null);
  const status = await engine.processOutbox();
  assert.equal(status.overall, "local-only");
  assert.equal(status.transport, null);
});

test("the status surface shows different words for the different situations", () => {
  const snapshot = describe("connected", true, EMPTY_MISSION_SYNC_SUMMARY, false);
  const labels = new Set<string>();
  for (const state of [
    "offline",
    "remote-unavailable",
    "remote-auth-failure",
    "sync-pending",
    "sync-in-progress",
    "synchronized",
    "conflict",
    "recovery-required",
    "persistence-failure",
  ] as const) {
    const presented = presentContinuity(state, snapshot);
    assert.equal(presented.syncState, state);
    labels.add(presented.label);
  }
  assert.equal(labels.size, 9, `each state needs its own label, got ${[...labels].join(", ")}`);
});
