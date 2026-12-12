/**
 * H1.39 — the repairs, kept repaired.
 *
 * Each test here exists because something in H1.38 was wrong in a way that a
 * reader would not have caught: a proposal labelled as an observation, a
 * working load above the break load, a drawing that disagreed with its own
 * table, an unknown with no way to settle it. The tests fail if any of those
 * come back.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  validateSpecification,
  findingTally,
  observedContradiction,
  type ProductSpecification,
} from "../src/core/projects/flagship/Specification";
import { PENDANT_SPECIFICATION } from "../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../src/core/projects/flagship/spec/VestSpecification";

const PACKAGES: ProductSpecification[] = [PENDANT_SPECIFICATION, VEST_SPECIFICATION];
const ROOT = join("docs", "missions", "h1-38");

test("H1.39 an observed label cannot contradict its own note", () => {
  /* LÉLU's original P27 basis text, quoted from lelu/CORRECTIONS.md. */
  const herClaim = "observed: brief describes a raised pad (singular) but EEG requires minimum 3 contacts";
  assert.ok(
    observedContradiction("observed", herClaim) !== null,
    "a count justified by a requirement must be rejected",
  );
  assert.equal(
    observedContradiction("observed", "one raised pad is visible on the left wall"),
    null,
    "a note that describes what is visible must pass",
  );
  assert.equal(
    observedContradiction("proposed", "three more contacts would be needed for two channels"),
    null,
    "the rule only applies to observed rows",
  );

  for (const spec of PACKAGES) {
    for (const dimension of spec.dimensions) {
      assert.equal(
        observedContradiction(dimension.basis, dimension.note),
        null,
        `${spec.id}: ${dimension.id} is labelled observed and its note says otherwise`,
      );
    }
    for (const surface of spec.surfaces) {
      assert.equal(observedContradiction(surface.basis, surface.note), null, `${spec.id}: ${surface.id}`);
    }
    for (const component of spec.components) {
      assert.equal(observedContradiction(component.basis, component.note), null, `${spec.id}: ${component.ref}`);
    }
  }
});

test("H1.39 every unknown says what to measure, on what, with what, and how closely", () => {
  const unknown = PACKAGES.flatMap((spec) =>
    spec.dimensions.filter((entry) => entry.basis === "requires-measurement").map((entry) => ({ spec, entry })),
  );
  assert.equal(unknown.length, 21, `expected 21 unknown rows, found ${unknown.length}`);
  for (const { spec, entry } of unknown) {
    const plan = entry.measurement;
    assert.ok(plan, `${spec.id}: ${entry.id} has no measurement plan`);
    for (const field of ["quantity", "part", "instrument", "tolerance"] as const) {
      assert.ok((plan[field] ?? "").length > 3, `${spec.id}: ${entry.id} plan has no ${field}`);
    }
  }
  /* And the validator must reject a plan-less unknown, not just the tests. */
  const broken = structuredClone(PENDANT_SPECIFICATION);
  delete broken.dimensions.find((entry) => entry.basis === "requires-measurement")!.measurement;
  assert.ok(
    findingTally(validateSpecification(broken)).blocker > 0,
    "a package with an unexplained unknown must fail its own validator",
  );
});

test("H1.39 the chain gauge is arithmetic, not assertion", () => {
  const wire = PENDANT_SPECIFICATION.dimensions.find((entry) => entry.id === "dim-link-wire-proposed");
  assert.ok(wire && typeof wire.value === "number");
  assert.equal(wire.value, 1.2);
  assert.match(wire.note, /237 N/, "the break load must be stated");
  assert.match(wire.note, /59 N/, "the working load must be stated");
  assert.match(wire.note, /not the 25 kg/, "the note must name the load it replaces, and only to reject it");

  const gauge = PENDANT_SPECIFICATION.dimensions.find((entry) => entry.id === "dim-link-wire");
  assert.ok(gauge);
  assert.equal(gauge.basis, "requires-measurement", "the real gauge is still unknown");
  assert.equal(gauge.value, null);

  const note = readFileSync(join(ROOT, "evidence", "chain-derivation.md"), "utf8");
  for (const fact of ["13.3 g", "238 N", "59 N", "83.4 g"]) {
    assert.ok(note.includes(fact), `chain-derivation.md must carry ${fact}`);
  }
  /* Mass: body 28.5 + chain 13.3 = 41.8, and the sizing rows must agree with it. */
  assert.ok(Math.abs(PENDANT_SPECIFICATION.massG - 41.8) < 0.05);
  const standard = PENDANT_SPECIFICATION.wearability.sizing.find((row) => row.size === "Standard");
  assert.ok(standard && Math.abs(standard.massG - 41.8) < 0.05, "the standard size must total 41.8 g");
});

test("H1.39 the pendant elevation draws a teardrop, not a circle", () => {
  const svg = readFileSync(join(ROOT, "sheets", "pendant-dimensioned-front.svg"), "utf8");
  assert.doesNotMatch(svg, /rx="190"/, "the old rounded box is back");
  assert.match(svg, /POINT R8/, "the radiused point must be on the sheet");
  assert.match(svg, /WIDTH 25 mm/);
  assert.match(svg, /HEIGHT 40 mm/);
  const polygon = svg.match(/<polygon points="([^"]+)"/);
  assert.ok(polygon, "the outline must be a real path");
  assert.ok(
    polygon[1].split(" ").length > 100,
    "the outline must be sampled from the tangent geometry, not four corners",
  );
  /* The window is a tapered pane: it must not be drawn as a rectangle wider than the body allows. */
  const low = PENDANT_SPECIFICATION.dimensions.find((entry) => entry.id === "dim-window-width-low");
  assert.ok(low && low.value === 17.4, "the band-line width must be the tapered value");
});

test("H1.39 her corrected rows stay corrected, and the originals are on record", () => {
  const stage = readFileSync(join(ROOT, "lelu", "02-pendant-dimensions.md"), "utf8");
  assert.ok(stage.includes("P27a"), "the proposed contact count needs its own row");
  assert.doesNotMatch(stage, /EEG requires minimum 3 contacts/, "the over-claimed row is back");
  assert.match(stage, /corrected 2026-12-12/);
  const merged = readFileSync(join(ROOT, "lelu", "LELU-REPRODUCTION.md"), "utf8");
  assert.match(merged, /P27a/);
  assert.doesNotMatch(merged, /\*observed\* \(excessive mass/);
  assert.ok(existsSync(join(ROOT, "lelu", "CORRECTIONS.md")));
  const corrections = readFileSync(join(ROOT, "lelu", "CORRECTIONS.md"), "utf8");
  assert.match(corrections, /EEG requires minimum 3 contacts/, "the original wording must be kept");
});

test("H1.39 the checklist owns the backlog and the evidence index labels every image", () => {
  const checklist = readFileSync(join(ROOT, "CHECKLIST.md"), "utf8");
  for (const heading of ["Baseline", "The requirement table", "Repairs made this turn", "Open, in priority order"]) {
    assert.ok(checklist.includes(heading), `CHECKLIST.md is missing ${heading}`);
  }
  for (const repair of ["P27 classification", "Pendant teardrop", "3 mm chain link", "21 unknown rows"]) {
    assert.ok(checklist.includes(repair), `CHECKLIST.md does not record the ${repair} repair`);
  }
  const index = readFileSync(join(ROOT, "evidence", "INDEX.md"), "utf8");
  for (const word of ["reconstruction", "real render", "Why there are no browser screenshots"]) {
    assert.ok(index.includes(word), `INDEX.md must use the word ${word}`);
  }
  for (const file of [
    "evidence/drawings/pendant-dimensioned-front-before.png",
    "evidence/drawings/pendant-dimensioned-front-after.png",
    "evidence/screens/run-02-pendant-dimensions.png",
  ]) {
    assert.ok(existsSync(join(ROOT, file)), `missing ${file}`);
    assert.ok(index.includes(file.split("/").pop()!), `INDEX.md does not list ${file}`);
  }
});

test("H1.39 both packages still pass their own validator after the repairs", () => {
  for (const spec of PACKAGES) {
    const tally = findingTally(validateSpecification(spec));
    assert.equal(tally.blocker, 0, `${spec.id}: ${tally.blocker} blocker(s)`);
    assert.equal(tally.major, 0, `${spec.id}: ${tally.major} major finding(s)`);
  }
});
