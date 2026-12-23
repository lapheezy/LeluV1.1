/**
 * H1.37 — reference reading, reconstruction, directions and engineering.
 *
 * These tests check the things a reader cannot check by looking at a
 * render: that every observation cites an input that exists, that a count
 * labelled `assumed` is not counted as verified, that the bill of materials
 * adds up to the mass it claims, that a cross-section's layers sum to the
 * stack it reports, and that a direction's numbers are recomputed rather
 * than typed.
 *
 * No provider is called. No file outside the mission folder is read.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  REFERENCE_INPUTS,
  comparisonFor,
  deviationsFor,
  referenceSpec,
  unreadViews,
} from "../src/core/projects/flagship/Reference";
import { bomCsv, engineeringPackage } from "../src/core/projects/flagship/Engineering";
import { directionsFor, directionLine, recommendedDirections } from "../src/core/projects/flagship/Directions";
import { developmentDrawings, developmentViews } from "../src/core/projects/flagship/DevelopmentDrawings";
import { developmentPackage, baseSpecFor, developmentSheetIds } from "../src/core/projects/flagship/Development";
import { buildSpec } from "../src/core/projects/flagship/Spec";

const PENDANT = baseSpecFor("eeg-pendant");
const VEST = baseSpecFor("slime-vest");

/* ------------------------------- reference -------------------------------- */

test("H1.37 an original photograph is declared, and the record says it was read, not measured", () => {
  for (const id of ["eeg-pendant", "slime-vest"] as const) {
    const reference = referenceSpec(id);
    const originals = REFERENCE_INPUTS[id].filter((input) => input.kind === "original-photo");
    assert.ok(originals.length >= 1, `${id} has no original photograph`);
    assert.ok(originals.every((input) => input.usableForFidelity));
    assert.equal(reference.fidelityPossible, true);
    assert.ok(reference.note.toLowerCase().includes("measured"));
    /* The picture was seen in the conversation, not stored here: no measurement is possible. */
    assert.ok(originals.every((input) => input.path === null));
    assert.ok(
      reference.observations.every((entry) => entry.basis !== "measured"),
      `${id} claims a pixel measurement it cannot have made`,
    );
  }
});

test("H1.37 every observation cites an input that is declared", () => {
  for (const id of ["eeg-pendant", "slime-vest"] as const) {
    const reference = referenceSpec(id);
    const ids = new Set(reference.inputs.map((input) => input.id));
    for (const observation of reference.observations) {
      assert.ok(ids.has(observation.source), `${observation.id} cites ${observation.source}, which is not declared`);
      assert.ok(observation.statement.length > 20);
    }
  }
});

test("H1.37 the count ledger separates a stated count from an assumed one", () => {
  const pendant = referenceSpec("eeg-pendant");
  const vest = referenceSpec("slime-vest");
  const pads = pendant.counts.find((entry) => entry.id === "n-pads");
  assert.ok(pads);
  assert.equal(pads.basis, "assumed", "the pad count is not stated anywhere and must not be marked stated");
  const closures = vest.counts.find((entry) => entry.id === "n-closures");
  assert.ok(closures);
  assert.equal(closures.basis, "specified", "'two per side' gives four closures as a stated count");
  for (const entry of [...pendant.counts, ...vest.counts]) {
    assert.ok(entry.confirms.length > 10, `${entry.id} does not say what would confirm it`);
    assert.ok(entry.count > 0);
  }
});

test("H1.37 facet coverage is computed, not asserted", () => {
  const reference = referenceSpec("eeg-pendant");
  assert.equal(reference.facets.length, 8);
  /* Every facet now rests on the photograph, and none of it was measured. */
  const empty = reference.facets.filter((facet) => facet.written === 0);
  assert.equal(empty.length, 0, `no observation for ${empty.map((facet) => facet.facet).join(", ")}`);
  const fromPhoto = reference.observations.filter((entry) => entry.source === "in-pendant-photo");
  assert.ok(fromPhoto.length >= 10, `only ${fromPhoto.length} observations cite the photograph`);
  assert.equal(reference.facets.filter((facet) => facet.status === "covered").length, 0, "nothing was measured, so nothing is covered");
  assert.equal(reference.verifiedObservations, 0);
  const unverified = reference.facets.filter((facet) => facet.status === "unverified");
  assert.ok(unverified.every((facet) => facet.note.toLowerCase().includes("nothing here")));
  assert.ok(reference.unresolved.length >= 5);
});

test("H1.37 the pendant comparison now names what the photograph contradicts", () => {
  const comparison = comparisonFor("eeg-pendant");
  assert.equal(comparison.against, "against-original");
  const blocking = comparison.deviations.filter((entry) => entry.severity === "blocking" && !entry.resolved);
  assert.ok(blocking.length >= 3, `only ${blocking.length} blocking deviations`);
  assert.ok(blocking.some((entry) => entry.trait.includes("Side sensor")), "the side sensor pad is not recorded as blocking");
  assert.ok(blocking.some((entry) => entry.trait.includes("emblem")), "the wrong emblem is not recorded as blocking");
  assert.ok(blocking.some((entry) => entry.trait.includes("micro-controller")), "the missing side module is not recorded as blocking");
  assert.ok(comparison.verdict.includes("photograph"));
  assert.equal(deviationsFor("slime-vest").length, comparisonFor("slime-vest").deviations.length);
  assert.ok(unreadViews("eeg-pendant").length <= 8);
});

/* ------------------------------- engineering ------------------------------ */

test("H1.37 the bill of materials adds up to the mass it reports", () => {
  for (const spec of [PENDANT, VEST]) {
    const pkg = engineeringPackage(spec);
    const summed = pkg.bom.reduce((sum, line) => sum + line.unitMassG * line.qty, 0);
    assert.ok(Math.abs(summed - pkg.mass.sumG) < 0.15, `${spec.id}: lines sum to ${summed}, roll-up says ${pkg.mass.sumG}`);
    assert.equal(pkg.mass.lines.length, pkg.bom.length);
    assert.ok(pkg.mass.note.length > 20);
    /* The gap against the specification is stated, never hidden. */
    assert.ok(Math.abs(pkg.mass.deltaG - (pkg.mass.sumG - pkg.mass.specTotalG)) < 0.05);
  }
});

test("H1.37 a cross-section's layers sum to its stack", () => {
  for (const spec of [PENDANT, VEST]) {
    const pkg = engineeringPackage(spec);
    const sum = pkg.section.layers.reduce((total, layer) => total + layer.thicknessMm, 0);
    assert.ok(Math.abs(sum - pkg.section.stackMm) < 0.05, `${spec.id}: layers ${sum} vs stack ${pkg.section.stackMm}`);
    assert.equal(pkg.section.slackMm, Math.round((pkg.section.availableMm - pkg.section.stackMm) * 100) / 100);
    assert.equal(pkg.section.fits, pkg.section.slackMm >= 0);
    assert.equal(pkg.section.check.status, pkg.section.fits ? "pass" : "fail");
  }
});

test("H1.37 the pendant section does not fit at v1, and the service direction fixes it", () => {
  const pkg = engineeringPackage(PENDANT);
  assert.equal(pkg.section.fits, false, "the display stack, board and cell do not fit a 9.2 mm shell");
  assert.ok(pkg.feasibility.blockers.some((blocker) => blocker.includes("too deep")));
  const service = directionsFor(PENDANT).find((direction) => direction.id === "dir-p-service");
  assert.ok(service);
  const deeper = buildSpec("eeg-pendant", { ...PENDANT.params, shellDepthMm: 14, batteryMah: 140, chainLengthMm: 400, wallMm: 1 });
  assert.equal(engineeringPackage(deeper).section.fits, true);
});

test("H1.37 the electrical rails reproduce the specification's load", () => {
  for (const spec of [PENDANT, VEST]) {
    const pkg = engineeringPackage(spec);
    const sum = Math.round(pkg.electrical.rails.reduce((total, rail) => total + rail.loadMw, 0) * 10) / 10;
    assert.ok(Math.abs(sum - pkg.electrical.totalLoadMw) < 0.15);
    assert.ok(pkg.electrical.reconciled, `${spec.id}: rails ${pkg.electrical.totalLoadMw} mW vs spec ${pkg.electrical.specLoadMw} mW`);
    assert.ok(pkg.electrical.runtimeH > 0);
    assert.ok(pkg.electrical.protection.length >= 3);
    assert.equal(pkg.electrical.channels.length, spec.params.sensorCount ?? spec.params.nodeCount);
  }
});

test("H1.37 the placement map clears the space it claims", () => {
  const pendant = engineeringPackage(PENDANT).placement;
  assert.equal(pendant.items.length, PENDANT.params.sensorCount);
  /* At v1 the row is 25.5 mm wide on an 18.8 mm inner face: the map must say so. */
  assert.equal(pendant.fits, false);
  /* Four pads at a 4.5 mm pitch make a 16.5 mm field, which fits the 17.8 mm face. */
  const closed = buildSpec("eeg-pendant", { ...PENDANT.params, sensorSpacingMm: 4.5 });
  const closedMap = engineeringPackage(closed).placement;
  assert.equal(closedMap.fits, true, `field ${closedMap.measuredClearanceMm} at a 4.5 mm pitch`);
  assert.ok(pendant.note.includes("17.8"), pendant.note);
  const vest = engineeringPackage(VEST).placement;
  assert.equal(vest.items.length, VEST.params.nodeCount + 1);
  assert.equal(vest.fits, true, `measured ${vest.measuredClearanceMm} mm against a required ${vest.requiredClearanceMm} mm`);
});

test("H1.37 the risk register is ranked and every risk has a mitigation", () => {
  for (const spec of [PENDANT, VEST]) {
    const risks = engineeringPackage(spec).risks;
    assert.ok(risks.length >= 5);
    for (const risk of risks) {
      assert.equal(risk.score, risk.severity * risk.likelihood);
      assert.ok(risk.mitigation.length > 20, `${risk.id} has no mitigation`);
    }
    for (let index = 1; index < risks.length; index += 1) {
      assert.ok(risks[index - 1].score >= risks[index].score, "risks are not sorted by score");
    }
    const feasibility = engineeringPackage(spec).feasibility;
    assert.ok(["buildable", "marginal", "not-buildable"].includes(feasibility.verdict));
    assert.ok(feasibility.note.length > 20);
  }
});

test("H1.37 the parts table exports as CSV with one row per part", () => {
  const pkg = engineeringPackage(PENDANT);
  const rows = bomCsv(pkg).trim().split("\n");
  assert.equal(rows.length, pkg.bom.length + 1);
  assert.ok(rows[1].startsWith('"PN-01"'));
});

/* -------------------------------- directions ------------------------------ */

test("H1.37 every direction changes architecture and pays for it", () => {
  for (const spec of [PENDANT, VEST]) {
    const directions = directionsFor(spec);
    assert.ok(directions.length >= 4, `${spec.id}: only ${directions.length} directions`);
    for (const direction of directions) {
      assert.ok(direction.tradeoffs.length >= 2, `${direction.id} claims a win with no cost`);
      assert.ok(direction.accomplishes.length >= 2);
      assert.ok(direction.changes.length >= 2);
      assert.ok(Number.isFinite(direction.evidence.massG) && direction.evidence.massG > 0);
      assert.ok(direction.evidence.checksTotal >= spec.checks.length - 1);
      assert.ok(direction.specHash.length === 8);
      assert.equal(direction.numbersFrom, "engine");
      if (direction.verdict === "rejected") assert.ok(direction.reason.length > 30, `${direction.id} is rejected without a reason`);
      assert.match(directionLine(direction), /parts/);
    }
    const viable = directions.filter((direction) => direction.verdict !== "rejected");
    assert.ok(viable.length >= 3, `${spec.id}: only ${viable.length} viable directions`);
  }
});

test("H1.37 a direction's mass delta follows from its parameters, not from a constant", () => {
  const base = engineeringPackage(PENDANT);
  const crown = directionsFor(PENDANT).find((direction) => direction.id === "dir-p-crown");
  assert.ok(crown);
  const crownSpec = buildSpec("eeg-pendant", { ...PENDANT.params, sensorCount: 8, sensorPadDiaMm: 2.6, sensorSpacingMm: 3.6, shellDepthMm: 13, teardropWidthMm: 24, teardropHeightMm: 34 });
  const crownMass = crownSpec.quantities.find((entry) => entry.id === "q-mass")?.value ?? 0;
  assert.equal(crown.evidence.massG, Math.round(crownMass * 10) / 10);
  assert.notEqual(crown.evidence.massG, base.mass.specTotalG);
});

test("H1.37 the vest directions include a real mass win and a real refusal", () => {
  const directions = directionsFor(VEST);
  const panel = directions.find((direction) => direction.id === "dir-v-panel");
  assert.ok(panel);
  assert.ok(panel.delta.massG < -300, `panel-only direction removed ${panel.delta.massG} g`);
  const textile = directions.find((direction) => direction.id === "dir-v-textile");
  assert.ok(textile);
  assert.equal(textile.verdict, "rejected");
  assert.ok(textile.reason.toLowerCase().includes("name"));
  const ranked = recommendedDirections(VEST);
  assert.equal(ranked[0].verdict, "recommended");
});

/* --------------------------------- drawings ------------------------------- */

test("H1.37 eight reconstruction views and three engineering sheets, per product", () => {
  for (const spec of [PENDANT, VEST]) {
    const views = developmentViews(spec.id);
    assert.equal(views.length, 11);
    assert.equal(views.filter((view) => view.reconstruction).length, 8);
    const drawings = developmentDrawings(spec, engineeringPackage(spec));
    assert.equal(drawings.length, 11);
    assert.equal(new Set(drawings.map((drawing) => drawing.devView)).size, 11);
    for (const drawing of drawings) {
      assert.ok(drawing.svg.startsWith("<svg"), `${drawing.devView} is not an SVG`);
      assert.ok(drawing.svg.includes("mm"), `${drawing.devView} carries no dimension in mm`);
      assert.equal(drawing.hash.length, 8);
      assert.ok(drawing.note.length > 20);
      assert.ok(drawing.width === 720 && drawing.height === 860);
    }
  }
});

test("H1.37 the sheets are rebuilt from the same numbers every time", () => {
  const first = developmentDrawings(PENDANT, engineeringPackage(PENDANT));
  const second = developmentDrawings(PENDANT, engineeringPackage(PENDANT));
  assert.deepEqual(first.map((drawing) => drawing.hash), second.map((drawing) => drawing.hash));
  const changed = buildSpec("eeg-pendant", { ...PENDANT.params, teardropWidthMm: 30 });
  const third = developmentDrawings(changed, engineeringPackage(changed));
  assert.notEqual(third[0].hash, first[0].hash, "a width change must change the front sheet");
});

test("H1.37 the sheet list names every required view", () => {
  const labels = developmentSheetIds("eeg-pendant");
  for (const label of ["Front", "Rear", "Left", "Right", "Side profile", "Top", "Bottom", "Exploded assembly", "Cross-section", "Placement map"]) {
    assert.ok(labels.includes(label), `missing ${label}`);
  }
});

/* -------------------------------- package --------------------------------- */

test("H1.37 the package scores each acceptance category from its own data", () => {
  for (const spec of [PENDANT, VEST]) {
    const pkg = developmentPackage(spec);
    assert.equal(pkg.acceptance.length, 10);
    const ids = pkg.acceptance.map((category) => category.id);
    for (const id of ["reference-ingestion", "reconstruction-comparison", "component-counts", "cross-view-consistency", "specs-drawings", "improvements", "feasibility-uncertainty", "rejected-generations", "responsive-ui", "regression"]) {
      assert.ok(ids.includes(id), `missing category ${id}`);
    }
    for (const category of pkg.acceptance) {
      assert.ok(["PASS", "PARTIAL PASS", "FAIL"].includes(category.status));
      assert.ok(category.evidence.length > 0);
      assert.ok(category.reason.length > 20);
    }
    assert.equal(pkg.tally.pass + pkg.tally.partial + pkg.tally.fail, 10);
  }
  const pendant = developmentPackage(PENDANT);
  /* The photograph arrived, so ingestion passes; the comparison stays partial because deviations are open. */
  assert.equal(pendant.acceptance.find((category) => category.id === "reference-ingestion")?.status, "PASS");
  assert.equal(pendant.acceptance.find((category) => category.id === "reconstruction-comparison")?.status, "PARTIAL PASS");
  assert.equal(pendant.acceptance.find((category) => category.id === "specs-drawings")?.status, "PASS");
});

test("H1.37 every render record names a file that exists and a verdict", () => {
  for (const spec of [PENDANT, VEST]) {
    const records = developmentPackage(spec).renders;
    assert.ok(records.length >= 3, `${spec.id} has ${records.length} render records`);
    for (const record of records) {
      assert.ok(["accepted", "rejected", "superseded"].includes(record.verdict));
      assert.ok(record.controlling.length > 10);
      assert.ok(record.note.length > 20);
      assert.match(record.sha256, /^[a-f0-9]{64}$/);
      assert.ok(existsSync(join("docs/missions/h1-37/renders", record.file)), `missing file ${record.file}`);
    }
    const rejected = records.filter((record) => record.verdict === "rejected");
    assert.ok(rejected.length >= 1, `${spec.id} kept no rejected generation`);
  }
});
