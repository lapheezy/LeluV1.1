import test from "node:test";
import assert from "node:assert/strict";
import {
  ARCH_LAYERS,
  ARCH_LAYER_ORDER,
  ARCH_NODES,
  ARCH_LAYER_ORDER as ORDER,
  getArchitectureSnapshot,
  getArchUi,
  resetArchView,
  selectArchNode,
  setLayerVisible,
} from "../src/app/scene/genesis/eagleEye/architecture";

/**
 * Eagle Eye Core architecture — pure contract checks.
 * These run without a browser: the store must build from safe defaults
 * when stores are not initialised, never throw, and never invent fixtures.
 */

test("architecture has all five layers and real named systems", () => {
  assert.deepEqual(ARCH_LAYER_ORDER, ["nucleus", "cognitive", "operational", "observation", "external"]);
  for (const id of ORDER) {
    assert.ok(ARCH_NODES.some((n) => n.layer === id), `layer ${id} has nodes`);
    assert.ok(ARCH_LAYERS[id].radius > 2.1 && ARCH_LAYERS[id].radius < 3, `layer ${id} sits outside the core radius`);
  }
  const labels = ARCH_NODES.map((n) => n.label);
  for (const name of ["SHAMAN", "Executive Board", "Executive Galaxies", "Agent Universes", "Engineering", "Memory Garden", "Caretaker", "M.S. Ma'at Sentinel", "Governor", "Agent Forge"]) {
    assert.ok(labels.includes(name), `${name} is present as an operational node`);
  }
  for (const node of ARCH_NODES) {
    assert.ok(node.panel.length > 0, `${node.id} opens a real panel`);
    assert.ok(node.local && node.local.every((v) => Number.isFinite(v)), `${node.id} has a finite 3D position`);
  }
});

test("snapshot reports honest evidence states, never simulated fixtures", () => {
  const snap = getArchitectureSnapshot();
  assert.equal(snap.nodes.length, ARCH_NODES.length);
  for (const node of snap.nodes) {
    assert.ok(["live", "idle", "unavailable", "history"].includes(node.status), `${node.id} has a known status`);
    assert.ok(node.statusLabel.length > 0, `${node.id} has a plain status label`);
    assert.ok(Array.isArray(node.facts), `${node.id} has facts`);
  }
  const sum = snap.counts.live + snap.counts.idle + snap.counts.unavailable + snap.counts.history;
  assert.equal(sum, snap.nodes.length);
});

test("architecture ui separates layers and resets to core", () => {
  resetArchView();
  assert.equal(getArchUi().selectedId, null);
  assert.deepEqual(getArchUi().hiddenLayers, []);
  selectArchNode("op-shaman");
  assert.equal(getArchUi().selectedId, "op-shaman");
  setLayerVisible("external", false);
  assert.deepEqual(getArchUi().hiddenLayers, ["external"]);
  resetArchView();
  assert.equal(getArchUi().selectedId, null);
  assert.deepEqual(getArchUi().hiddenLayers, []);
});
