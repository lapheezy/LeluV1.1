/**
 * ==========================================================
 * LÉLU — H1.36 FLAGSHIP SPECIFICATIONS
 *
 * CATEGORY: integration. The real store, the real specification
 * engine, the real drawing renderer. The model is replaced only by an
 * injected interpreter, so the turns themselves are the code under test.
 *
 * Pinned shut:
 *   - every quantity is computed from the parameters, with a basis;
 *   - a failing check is recorded, not rounded away;
 *   - a turn writes a new version and leaves the earlier one whole;
 *   - the drawings come from the changed numbers;
 *   - provider-minted intent is recorded as `model`, her reading as `reading`.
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

import ProjectStore from "../src/core/projects/ProjectStore";
import {
  PENDANT_PARAMS,
  VEST_PARAMS,
  buildSpec,
  specFailures,
  specHash,
  targetsFor,
  type FlagshipSpec,
} from "../src/core/projects/flagship/Spec";
import { flagshipDrawings, viewsFor } from "../src/core/projects/flagship/Drawings";
import {
  ensureFlagshipSpec,
  flagshipConversation,
  flagshipGallery,
  flagshipIdOf,
  flagshipJudgement,
  flagshipSpec,
  normalizeFlagshipIntent,
  readFlagshipIntent,
  runFlagshipTurn,
  specVersions,
} from "../src/core/projects/flagship/Turn";

const projects = ProjectStore.getInstance();

function project(name: string) {
  return projects.create({ name, description: "Flagship design project" }).id;
}

test("H1.36 the pendant computes every quantity from its parameters", () => {
  const spec = buildSpec("eeg-pendant", {});
  assert.equal(spec.id, "eeg-pendant");
  assert.ok(spec.quantities.length >= 15);
  assert.ok(spec.quantities.every((quantity) => Number.isFinite(quantity.value)));
  assert.ok(spec.quantities.every((quantity) => quantity.formula.length > 0));
  const mass = spec.quantities.find((quantity) => quantity.id === "q-mass");
  const runtime = spec.quantities.find((quantity) => quantity.id === "q-runtime");
  assert.ok(mass && mass.value > 0 && mass.value < 40, `mass ${mass?.value}`);
  assert.ok(runtime && runtime.value > 0, `runtime ${runtime?.value}`);
  assert.equal(spec.hash.length, 8);
});

test("H1.36 the teardrop fails its own wall check at 0.8 mm", () => {
  const spec = buildSpec("eeg-pendant", { wallMm: 0.8 });
  const wall = spec.checks.find((check) => check.id === "ch-wall-land");
  assert.equal(wall?.status, "fail");
  const thickened = buildSpec("eeg-pendant", { wallMm: 1.2 });
  assert.equal(thickened.checks.find((check) => check.id === "ch-wall-land")?.status, "pass");
  assert.ok(spec.checks.some((check) => check.detail.includes("0.9 mm")));
});

test("H1.36 the vest closes its openings when the strands are too wide", () => {
  const spec = buildSpec("slime-vest", { strandWidthMm: 30, webPitchMm: 38 });
  const open = spec.checks.find((check) => check.id === "ch-open-area");
  assert.equal(open?.status, "fail");
  assert.ok(open?.blocks);
  const open2 = buildSpec("slime-vest", {});
  assert.equal(open2.checks.find((check) => check.id === "ch-open-area")?.status, "pass");
});

test("H1.36 a hash names the numbers, not the version", () => {
  assert.equal(specHash("eeg-pendant", PENDANT_PARAMS), specHash("eeg-pendant", { ...PENDANT_PARAMS }));
  assert.notEqual(specHash("eeg-pendant", PENDANT_PARAMS), specHash("eeg-pendant", { ...PENDANT_PARAMS, wallMm: 1.2 }));
  assert.notEqual(specHash("eeg-pendant", PENDANT_PARAMS), specHash("slime-vest", PENDANT_PARAMS));
});

test("H1.36 her reading ties a sentence to one target", () => {
  const pendant = buildSpec("eeg-pendant", {});
  const taller = readFlagshipIntent("Make the teardrop taller.", pendant);
  assert.equal(taller?.quantityId, "f-pendant-height");
  assert.equal(taller?.source, "reading");
  const vest = buildSpec("slime-vest", {});
  const web = readFlagshipIntent("Open the web pitch so the vest vents.", vest);
  assert.equal(web?.quantityId, "f-vest-pitch");
  assert.equal(readFlagshipIntent("Hello there", pendant), null);
});

test("H1.36 an intent naming a number outside the targets is refused", () => {
  const spec = buildSpec("eeg-pendant", {});
  assert.equal(normalizeFlagshipIntent({ kind: "revise", quantityId: "q-mass", targetValue: 10 }, spec), null);
  const accepted = normalizeFlagshipIntent({ kind: "revise", quantityId: "f-pendant-height", targetValue: 40, summary: "taller" }, spec);
  assert.equal(accepted?.targetValue, 40);
  assert.equal(accepted?.source, "model");
});

test("H1.36 every view draws from the specification", () => {
  const spec = buildSpec("eeg-pendant", {});
  const drawings = flagshipDrawings(spec);
  assert.equal(drawings.length, viewsFor("eeg-pendant").length);
  for (const drawing of drawings) {
    assert.ok(drawing.svg.startsWith("<svg"));
    assert.ok(drawing.svg.includes(spec.hash));
    assert.ok(drawing.geometry.length > 0);
    assert.equal(drawing.hash.length, 8);
  }
  const vest = buildSpec("slime-vest", {});
  assert.equal(flagshipDrawings(vest).length, viewsFor("slime-vest").length);
});

test("H1.36 a project is recognised by its own name", () => {
  const store = ProjectStore.getInstance();
  assert.equal(flagshipIdOf({ ...store.get(project("EEG Pendant"))!, name: "EEG Pendant" }), "eeg-pendant");
  assert.equal(flagshipIdOf({ ...store.get(project("Slime Vest"))!, name: "Slime Vest" }), "slime-vest");
  assert.equal(flagshipIdOf({ ...store.get(project("Ceramics"))!, name: "Ceramics" }), null);
});

test("H1.36 a turn writes a new version and keeps the first", async () => {
  const id = project("EEG Pendant — acceptance");
  const first = ensureFlagshipSpec(id);
  assert.ok(first);
  const result = await runFlagshipTurn(id, "Make the teardrop taller.", {
    interpret: async (): Promise<{ intent: { kind: "revise"; quantityId: string; targetValue: number; summary: string; source: "model" }; inference: { provider: string; model: string; latencyMs: number } }> => ({
      intent: { kind: "revise", quantityId: "f-pendant-height", targetValue: 42, summary: "lengthen the silhouette", source: "model" },
      inference: { provider: "test-provider", model: "test-model", latencyMs: 7 },
    }),
  });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.changes[0]?.from, 34);
  assert.equal(result.changes[0]?.to, 42);
  assert.equal(result.spec?.version, 2);
  assert.equal(result.spec?.params.teardropHeightMm, 42);
  assert.equal(result.spec?.interpretedBy, "model");
  assert.ok(result.recorded >= 1);

  const reloaded = ProjectStore.getInstance().get(id)!;
  const versions = specVersions(reloaded);
  assert.equal(versions.length, 2);
  assert.equal(versions[0]?.params.teardropHeightMm, PENDANT_PARAMS.teardropHeightMm);
  assert.equal(versions[1]?.version, 2);
  assert.equal(flagshipSpec(reloaded)?.version, 2);

  const gallery = flagshipGallery(reloaded);
  assert.ok(gallery.some((drawing) => drawing.version === 1));
  assert.ok(gallery.some((drawing) => drawing.version === 2));

  const messages = flagshipConversation(reloaded);
  assert.equal(messages.length, 2);
  assert.equal(messages[0]?.role, "you");
  assert.equal(messages[1]?.role, "lelu");
  assert.equal(messages[1]?.provider, "test-provider");
  assert.equal(messages[1]?.interpretedBy, "model");
});

test("H1.36 her own reading is recorded as a reading, not as a model intent", async () => {
  const id = project("Slime Vest — acceptance");
  ensureFlagshipSpec(id);
  const result = await runFlagshipTurn(id, "Open the web pitch.", { inference: false });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.spec?.version, 2);
  const messages = flagshipConversation(ProjectStore.getInstance().get(id)!);
  assert.equal(messages.at(-1)?.interpretedBy, "reading");
});

test("H1.36 a model value that contradicts the request direction is not obeyed", async () => {
  const id = project("Slime Vest — direction");
  ensureFlagshipSpec(id);
  const result = await runFlagshipTurn(id, "Reduce the gel thickness to 4 mm.", {
    interpret: async () => ({
      intent: { kind: "revise", quantityId: "f-vest-gel", targetValue: 6, summary: "thicker gel", source: "model" },
      inference: { provider: "test-provider", model: "test-model", latencyMs: 5 },
    }),
  });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.changes[0]?.from, VEST_PARAMS.gelThicknessMm);
  assert.ok((result.changes[0]?.to ?? 99) < VEST_PARAMS.gelThicknessMm, `gel went to ${result.changes[0]?.to}`);
  assert.match(result.reply, /moved against the words/);
});

test("H1.36 a sentence with no number behind it changes nothing", async () => {
  const id = project("Slime Vest — no change");
  const first = ensureFlagshipSpec(id);
  const before = specVersions(ProjectStore.getInstance().get(id)!).length;
  const result = await runFlagshipTurn(id, "Hello there.", { inference: false });
  assert.equal(result.ok, false);
  assert.equal(specVersions(ProjectStore.getInstance().get(id)!).length, before);
  assert.equal(flagshipSpec(ProjectStore.getInstance().get(id)!)?.hash, first?.hash);
});

test("H1.36 judgement is computed from the numbers", () => {
  const failing = buildSpec("eeg-pendant", { wallMm: 0.8 });
  const findings = flagshipJudgement(failing);
  assert.ok(findings.some((finding) => finding.id === "ch-wall-land"));
  const fixed = buildSpec("eeg-pendant", { wallMm: 1.2, displayDiaMm: 14, sensorSpacingMm: 5.5, shellDepthMm: 12 });
  assert.ok(!flagshipJudgement(fixed).some((finding) => finding.id === "ch-wall-land"));
  assert.equal(specFailures(fixed).filter((check) => check.id === "ch-wall-land").length, 0);
});

test("H1.36 both flagship targets cover the numbers their missions ask for", () => {
  const pendant = targetsFor("eeg-pendant").map((target) => target.key);
  for (const key of ["teardropHeightMm", "wallMm", "displayDiaMm", "sensorCount", "bailBoreMm", "batteryMah"]) {
    assert.ok(pendant.includes(key), key);
  }
  const vest = targetsFor("slime-vest").map((target) => target.key);
  for (const key of ["nodeCount", "coreNodeDiaMm", "webPitchMm", "closureCount", "ledZones", "batteryMah"]) {
    assert.ok(vest.includes(key), key);
  }
  const spec: FlagshipSpec = buildSpec("slime-vest", VEST_PARAMS);
  assert.ok(spec.limitations.some((limitation) => /proposed/i.test(limitation)));
});
