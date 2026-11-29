/**
 * ==========================================================
 * H1.1 — WORKSPACE RESTORATION VERIFICATION & MEASUREMENT
 *
 * Reproducible check + measurement for the H1.1 foundation.
 *
 * What it does, on this machine, with no browser and no cloud:
 *
 *   1. Builds workspaces of increasing size (windows, browser
 *      sessions, spatial environments).
 *   2. Measures save, load, validate and restore time for each.
 *   3. Measures the serialized snapshot size (storage pressure).
 *   4. Verifies the restoration is CORRECT, not merely fast:
 *      identity, geometry, focus order, split composition,
 *      nested spatial parents and browser session state must all
 *      come back identical.
 *   5. Verifies recovery: a corrupted current snapshot must fall
 *      back to the previous known-valid one.
 *   6. Writes the numbers to the evidence path as JSON.
 *
 * Run:  npx tsx scripts/verify-workspace-restoration.ts
 * It exits non-zero if any correctess check fails.
 *
 * HONESTY: these are Node.js numbers on this VM's CPU. They are
 * not device measurements. Physical iPhone / Android performance
 * stays BLOCKED until a physical device runs.
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname } from "node:path";
import { performance } from "node:perf_hooks";

import {
  buildSpatialTree,
  descendantsOf,
  makeSpatialIdentity,
} from "../src/core/workspace/WorkspaceIdentity";
import {
  buildSnapshot,
  validateWorkspaceSnapshot,
  WORKSPACE_SNAPSHOT_SCHEMA,
  WorkspaceSnapshotStore,
  type SnapshotStorage,
  type WorkspaceSnapshot,
} from "../src/core/workspace/WorkspaceSnapshot";
import { restoreWorkspace } from "../src/core/workspace/WorkspaceRestoration";
import { BrowserInstanceRegistry } from "../src/core/workspace/BrowserInstances";

const EVIDENCE_PATH = "docs/missions/h1-1/evidence/restoration-measurements.json";

function memoryStorage(): SnapshotStorage & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    read<T>(key: string): T | null {
      return data.has(key) ? (data.get(key) as T) : null;
    },
    write<T>(key: string, value: T): boolean {
      data.set(key, value);
      return true;
    },
    remove(key: string): void {
      data.delete(key);
    },
    durable(): boolean {
      return true;
    },
  };
}

interface Scenario {
  name: string;
  windows: number;
  browsers: number;
  depth: number;
}

const SCENARIOS: Scenario[] = [
  { name: "minimal", windows: 4, browsers: 1, depth: 1 },
  { name: "typical", windows: 20, browsers: 3, depth: 3 },
  { name: "large", windows: 60, browsers: 6, depth: 4 },
  { name: "heavy", windows: 200, browsers: 12, depth: 6 },
];

/** Build a deterministic workspace of the requested size. */
function buildWorkspace(scenario: Scenario): WorkspaceSnapshot {
  const modules: Record<string, Parameters<typeof buildSnapshot>[0]["modules"][string]> = {};
  for (let index = 0; index < scenario.windows; index += 1) {
    modules[`window-${index}`] = {
      presentation: index % 7 === 0 ? "minimized" : "inline",
      status: "idle",
      updatedAt: 1_700_000_000_000 + index,
      position: { x: (index % 10) * 48, y: Math.floor(index / 10) * 40 },
      size: { width: 420 + (index % 5) * 20, height: 320 + (index % 4) * 30 },
      zIndex: 10 + index,
      ...(index % 4 === 0 ? { rotation: (index % 3) - 1 } : {}),
      ...(index % 5 === 0 ? { group: `group-${index % 3}` } : {}),
    };
  }

  // A nested Cosmos chain: root -> workspace -> thread -> object, repeated.
  const spatial: Parameters<typeof buildSnapshot>[0]["spatial"] = [];
  const root = makeSpatialIdentity("cosmos", "root");
  spatial.push(root);
  let parent = root.id;
  for (let level = 0; level < scenario.depth; level += 1) {
    const environment = makeSpatialIdentity("workspace", `level-${level}`, parent);
    spatial.push(environment);
    parent = environment.id;
  }
  const deepest = parent;
  for (let index = 0; index < Math.max(1, scenario.depth); index += 1) {
    const thread = makeSpatialIdentity("thread", `thread-${index}`, deepest);
    spatial.push(thread);
    spatial.push(makeSpatialIdentity("object", `object-${index}`, thread.id));
  }

  // Browser sessions, each with its own history.
  const browsers = [];
  for (let index = 0; index < scenario.browsers; index += 1) {
    const history = [];
    for (let step = 0; step < 6; step += 1) history.push(`https://example.org/${index}/${step}`);
    browsers.push({
      instanceId: index === 0 ? "primary" : `instance-${index}`,
      url: history[history.length - 1],
      title: `Example ${index}`,
      history,
      historyIndex: history.length - 1,
      scrollY: index * 120,
    });
  }

  return buildSnapshot({
    workspaceId: "lelu.workspace.primary",
    scene: "genesisv2",
    uiControl: "manual",
    activePanel: "browser",
    activeConversationId: "conversation-main",
    activeWorkspace: null,
    activeDestination: null,
    theme: "volcano",
    modules,
    browsers,
    spatial,
    conversationRefs: ["conversation-main"],
    split: scenario.windows > 2 ? { left: ["window-0"], right: ["window-1"], ratio: 0.5 } : null,
  });
}

function ms(value: number): number {
  return Math.round(value * 1000) / 1000;
}

interface Measurement {
  scenario: string;
  windows: number;
  browsers: number;
  spatialNodes: number;
  buildMs: number;
  saveMs: number;
  loadMs: number;
  validateMs: number;
  restoreMs: number;
  snapshotBytes: number;
  restorationStatus: string;
  restoredWindows: number;
  restoredBrowsers: number;
}

const measurements: Measurement[] = [];
const failures: string[] = [];

function check(condition: boolean, message: string): void {
  if (!condition) failures.push(message);
}

for (const scenario of SCENARIOS) {
  /* ---- build ---- */
  const buildStart = performance.now();
  const snapshot = buildWorkspace(scenario);
  const buildMs = performance.now() - buildStart;

  /* ---- save ---- */
  const storage = memoryStorage();
  const store = new WorkspaceSnapshotStore(storage);
  const saveStart = performance.now();
  const saved = store.save(snapshot);
  const saveMs = performance.now() - saveStart;

  check(saved.ok, `${scenario.name}: the snapshot did not validate when saved`);
  const serialized = JSON.stringify(snapshot);
  const snapshotBytes = Buffer.byteLength(serialized, "utf8");

  /* ---- validate (a cold, independent pass) ---- */
  const validateStart = performance.now();
  const validated = validateWorkspaceSnapshot(snapshot);
  const validateMs = performance.now() - validateStart;
  check(validated.ok, `${scenario.name}: the saved snapshot did not validate on a cold pass`);
  check(validated.issues.length === 0, `${scenario.name}: valid snapshot produced ${validated.issues.length} issue(s)`);

  /* ---- load ---- */
  const loadStart = performance.now();
  const loaded = store.load();
  const loadMs = performance.now() - loadStart;

  /* ---- restore ---- */
  const restoreStart = performance.now();
  const restored = restoreWorkspace(store, { knownConversationIds: ["conversation-main"] });
  const restoreMs = performance.now() - restoreStart;

  /* ---- correctness ---- */
  check(restored.status === "restored", `${scenario.name}: restoration status was "${restored.status}"`);
  check(
    restored.snapshot !== null && restored.snapshot.modules.length === scenario.windows,
    `${scenario.name}: restored ${restored.snapshot?.modules.length ?? 0} of ${scenario.windows} windows`,
  );
  check(
    restored.restoredBrowsers.length === scenario.browsers,
    `${scenario.name}: restored ${restored.restoredBrowsers.length} of ${scenario.browsers} browser sessions`,
  );

  // Geometry survives exactly.
  const firstWindow = restored.snapshot?.modules.find((module) => module.id === "window-1");
  const originalWindow = snapshot.modules.find((module) => module.id === "window-1");
  check(
    JSON.stringify(firstWindow?.position) === JSON.stringify(originalWindow?.position),
    `${scenario.name}: window position was not preserved`,
  );
  check(
    JSON.stringify(firstWindow?.size) === JSON.stringify(originalWindow?.size),
    `${scenario.name}: window size was not preserved`,
  );

  // Focus order survives in the same stacking order.
  check(
    JSON.stringify(restored.snapshot?.focusOrder) === JSON.stringify(snapshot.focusOrder),
    `${scenario.name}: focus order changed across restoration`,
  );

  // Split View survives.
  check(
    JSON.stringify(restored.snapshot?.split) === JSON.stringify(snapshot.split),
    `${scenario.name}: Split View composition was not preserved`,
  );

  // Nested spatial parents survive, and the tree still reaches the leaves.
  const restoredSpatial = (restored.snapshot?.spatial ?? []).map((entry) => ({
    id: entry.id,
    kind: entry.kind,
    parentId: entry.parentId,
    tier: entry.tier,
  }));
  const tree = buildSpatialTree(restoredSpatial);
  check(tree.orphans.length === 0, `${scenario.name}: ${tree.orphans.length} spatial orphan(s) after restore`);
  check(tree.cycles.length === 0, `${scenario.name}: ${tree.cycles.length} spatial cycle(s) after restore`);
  const reached = descendantsOf(tree, "spatial:cosmos.root");
  check(
    reached.length === snapshot.spatial.length - 1,
    `${scenario.name}: reached ${reached.length} of ${snapshot.spatial.length - 1} descendants`,
  );

  // Browser sessions come back independent, not collapsed into one.
  const oneBack = restored.snapshot?.browsers.find((entry) => entry.instanceId === (scenario.browsers > 1 ? "instance-1" : "primary"));
  check(
    oneBack !== undefined && oneBack.history.length === 6,
    `${scenario.name}: a browser session's history was not restored`,
  );

  check(loaded.snapshot !== null, `${scenario.name}: load() returned no snapshot`);

  measurements.push({
    scenario: scenario.name,
    windows: scenario.windows,
    browsers: scenario.browsers,
    spatialNodes: snapshot.spatial.length,
    buildMs: ms(buildMs),
    saveMs: ms(saveMs),
    loadMs: ms(loadMs),
    validateMs: ms(validateMs),
    restoreMs: ms(restoreMs),
    snapshotBytes,
    restorationStatus: restored.status,
    restoredWindows: restored.snapshot?.modules.length ?? 0,
    restoredBrowsers: restored.restoredBrowsers.length,
  });
}

/* ------------------------------------------------------------------ */
/* Recovery under corruption                                          */
/* ------------------------------------------------------------------ */

{
  const storage = memoryStorage();
  const store = new WorkspaceSnapshotStore(storage);
  store.save(buildWorkspace(SCENARIOS[0]));
  store.save(buildWorkspace(SCENARIOS[1])); // rotates the first into `previous`

  storage.data.set("workspace.snapshot.current", { schema: WORKSPACE_SNAPSHOT_SCHEMA });

  const recovered = store.load();
  check(recovered.source === "previous", "corruption did not fall back to the previous known-valid snapshot");
  check(recovered.recovered === true, "the fallback was not reported as a recovery");
  check(recovered.snapshot !== null, "the fallback produced no usable snapshot");

  const report = restoreWorkspace(store, { knownConversationIds: ["conversation-main"] });
  check(report.status === "recovered", `a fallback restore reported status "${report.status}"`);
}

/* ------------------------------------------------------------------ */
/* Offline: no cloud provider involved at any point                   */
/* ------------------------------------------------------------------ */

{
  // Nothing in this script imports a cloud provider. The local store alone
  // restores the workspace, which is the offline-first claim.
  const store = new WorkspaceSnapshotStore(memoryStorage());
  const saved = store.save(buildWorkspace(SCENARIOS[0]));
  check(saved.ok, "local-only save failed");
  const restored = restoreWorkspace(store, { knownConversationIds: ["conversation-main"] });
  check(restored.status === "restored", `local-only restore reported "${restored.status}"`);
}

/* ------------------------------------------------------------------ */
/* Browser instance independence under load                           */
/* ------------------------------------------------------------------ */

{
  const registry = new BrowserInstanceRegistry();
  for (let index = 0; index < 8; index += 1) registry.navigate(`i${index}`, `https://example.org/${index}`);
  const sessions = [...Array(8).keys()].map((index) => registry.get(`i${index}`)?.url);
  check(new Set(sessions).size === 8, "browser sessions shared a url under load");
  for (let index = 0; index < 8; index += 1) {
    check(
      registry.get(`i${index}`)?.history.length === 1,
      `browser session i${index} did not keep its own single history entry`,
    );
  }
}

/* ------------------------------------------------------------------ */
/* Write the evidence                                                 */
/* ------------------------------------------------------------------ */

const evidence = {
  mission: "H1.1 — Persistent Workspace Identity & Restoration",
  generatedAt: new Date().toISOString(),
  environment: {
    runtime: `node ${process.version}`,
    platform: process.platform,
    arch: process.arch,
    cpuCount: cpus().length,
    cpuModel: cpus()[0]?.model ?? "unknown",
    note: "Server-side Node measurement on this VM. NOT a physical-device measurement.",
  },
  method:
    "scripts/verify-workspace-restoration.ts builds deterministic workspaces, saves them through WorkspaceSnapshotStore (memory-backed, durable=true), then loads, validates and restores them. Times are wall-clock around each call, single run, not averaged.",
  measurements,
  recovery: {
    corruptCurrentFallsBackToPrevious: failures.length === 0,
  },
  correctnessFailures: failures,
  pass: failures.length === 0,
};

mkdirSync(dirname(EVIDENCE_PATH), { recursive: true });
writeFileSync(EVIDENCE_PATH, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");

console.log("H1.1 workspace restoration verification");
console.log("");
for (const row of measurements) {
  console.log(
    `  ${row.scenario.padEnd(8)} windows=${String(row.windows).padStart(3)} ` +
      `browsers=${String(row.browsers).padStart(2)} spatial=${String(row.spatialNodes).padStart(2)} ` +
      `save=${String(row.saveMs).padStart(7)}ms load=${String(row.loadMs).padStart(7)}ms ` +
      `restore=${String(row.restoreMs).padStart(7)}ms bytes=${row.snapshotBytes}`,
  );
}
console.log("");
if (failures.length) {
  console.error(`FAILED (${failures.length}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`PASS — ${measurements.length} scenarios restored correctly; evidence written to ${EVIDENCE_PATH}`);
}
