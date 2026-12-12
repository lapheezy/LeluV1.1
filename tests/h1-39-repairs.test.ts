/**
 * H1.39 — the repairs, kept repaired.
 *
 * Each test here exists because something in H1.38 was wrong in a way that a
 * reader would not have caught: a proposal labelled as an observation, a
 * working load above the break load, a total that was typed instead of summed,
 * a fit nobody worst-cased, a drawing that disagreed with its own table. The
 * tests fail if any of those come back.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  validateSpecification,
  findingTally,
  observedContradiction,
  sumMassG,
  unknownMassMaxG,
  lineMassG,
  massRollup,
  buildToleranceStack,
  type ProductSpecification,
} from "../src/core/projects/flagship/Specification";
import { PENDANT_SPECIFICATION } from "../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../src/core/projects/flagship/spec/VestSpecification";

const PACKAGES: ProductSpecification[] = [PENDANT_SPECIFICATION, VEST_SPECIFICATION];
const ROOT = join("docs", "missions", "h1-38");

test("H1.39 an observed label cannot contradict its own note", () => {
  /* LÉLU's original P27 basis text, quoted from lelu/CORRECTIONS.md. */
  const herClaim = "observed: brief describes a raised pad (singular) but EEG requires minimum 3 contacts";
  assert.ok(observedContradiction("observed", herClaim) !== null, "a count justified by a requirement must be rejected");
  assert.equal(observedContradiction("observed", "one raised pad is visible on the left wall"), null);
  assert.equal(observedContradiction("proposed", "three more contacts would be needed for two channels"), null);

  for (const spec of PACKAGES) {
    for (const dimension of spec.dimensions) {
      assert.equal(observedContradiction(dimension.basis, dimension.note), null, `${spec.id}: ${dimension.id}`);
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
  const broken = structuredClone(PENDANT_SPECIFICATION);
  delete broken.dimensions.find((entry) => entry.basis === "requires-measurement")!.measurement;
  assert.ok(findingTally(validateSpecification(broken)).blocker > 0);
});

test("H1.39 every bill line carries a mass and every total is the sum of its lines", () => {
  for (const spec of PACKAGES) {
    assert.equal(spec.massG, sumMassG(spec.bom), `${spec.id}: stated mass is not the sum`);
    assert.ok(spec.bom.every((entry) => entry.massGroup), `${spec.id}: a line has no mass group`);
    assert.ok(spec.bom.every((entry) => entry.massBasis), `${spec.id}: a line has no mass basis`);
    for (const entry of spec.bom) {
      if (entry.massG === null || entry.massG === undefined) {
        assert.equal(entry.massBasis, "unknown", `${spec.id}: ${entry.ref} has no mass but is not marked unknown`);
        assert.ok(typeof entry.massMaxG === "number", `${spec.id}: ${entry.ref} has no upper bound`);
        assert.ok(entry.massMeasurement, `${spec.id}: ${entry.ref} has no measurement plan`);
      }
    }
    const packaging = spec.bom
      .filter((entry) => entry.massGroup === "packaging")
      .reduce((sum, entry) => sum + lineMassG(entry), 0);
    assert.ok(packaging > 0, `${spec.id}: packaging is on no line`);
    assert.ok(
      Math.abs(spec.massG - packaging - spec.wornMassG) < 0.05,
      `${spec.id}: worn mass is not shipped mass less packaging`,
    );
    assert.equal(spec.massUnknownMaxG, unknownMassMaxG(spec.bom), `${spec.id}: unknown remainder disagrees`);
    for (const row of massRollup(spec.bom)) assert.ok(row.grams > 0, `${spec.id}: empty group ${row.group}`);
  }
  /* The rollup must cover the shipped total exactly. */
  const rows = massRollup(PENDANT_SPECIFICATION.bom);
  const sum = Number(rows.reduce((total, row) => total + row.grams, 0).toFixed(2));
  assert.equal(sum, PENDANT_SPECIFICATION.massG);
});

test("H1.39 a total that is not the sum fails the validator", () => {
  const broken = structuredClone(PENDANT_SPECIFICATION);
  broken.massG = broken.massG + 2;
  assert.ok(findingTally(validateSpecification(broken)).blocker > 0, "a typed total must be rejected");

  const ungrouped = structuredClone(PENDANT_SPECIFICATION);
  delete ungrouped.bom[0].massGroup;
  assert.ok(findingTally(validateSpecification(ungrouped)).blocker > 0, "an ungrouped line must be rejected");

  const noPlan = structuredClone(PENDANT_SPECIFICATION);
  delete noPlan.bom.find((entry) => entry.massG === null)!.massMeasurement;
  assert.ok(findingTally(validateSpecification(noPlan)).major > 0, "an unweighed line needs a plan");
});

test("H1.39 every critical fit is worst-cased from its contributors", () => {
  const stacks = PENDANT_SPECIFICATION.toleranceStacks ?? [];
  assert.equal(stacks.length, 5, "five critical fits are named");
  const ids = new Set(stacks.map((stack) => stack.id));
  for (const id of ["fit-window", "fit-pad-skin", "fit-chain-bail", "fit-cell-shell", "fit-pcb-shell"]) {
    assert.ok(ids.has(id), `missing ${id}`);
  }
  for (const stack of stacks) {
    /* Recompute independently: the stored result must be the builder's answer. */
    const again = buildToleranceStack({ ...stack, computed: { nominal: 0, worstCaseMin: null, worstCaseMax: null, margin: null, verdict: "blocked", blockedBy: null } });
    assert.deepEqual(again.computed, stack.computed, `${stack.id}: stored result is not recomputed`);
    if (stack.computed.verdict === "blocked") {
      const blocker = stack.computed.blockedBy ?? "";
      const owns = PENDANT_SPECIFICATION.dimensions.some((entry) => entry.id === blocker);
      assert.ok(owns, `${stack.id}: blocked by ${blocker}, which is not a dimension row`);
      assert.ok(stack.contributors.some((entry) => entry.tolerance === null), `${stack.id}: blocked with no unknown contributor`);
    } else {
      assert.ok((stack.computed.margin ?? -1) >= 0, `${stack.id}: a failed stack was published`);
    }
  }
  /* The bail fit passes only because the bore grew from 1.6 to 1.8 mm. */
  const bail = stacks.find((stack) => stack.id === "fit-chain-bail")!;
  const bore = PENDANT_SPECIFICATION.dimensions.find((entry) => entry.id === "dim-bail-bore");
  assert.equal(bore?.value, 1.8);
  assert.equal(bail.computed.worstCaseMin, 0.45);
  const before = buildToleranceStack({ ...bail, contributors: bail.contributors.map((entry) => (entry.name === "Bail bore" ? { ...entry, nominal: 1.6, tolerance: 0.2 } : entry)) });
  assert.equal(before.computed.verdict, "fail", "the old 1.6 ±0.2 bore must still fail");
});

test("H1.39 the chain gauge is arithmetic, not assertion", () => {
  const wire = PENDANT_SPECIFICATION.dimensions.find((entry) => entry.id === "dim-link-wire-proposed");
  assert.ok(wire && typeof wire.value === "number");
  assert.equal(wire.value, 1.2);
  assert.match(wire.note, /237 N/);
  assert.match(wire.note, /59 N/);
  assert.match(wire.note, /not the 25 kg/);

  const gauge = PENDANT_SPECIFICATION.dimensions.find((entry) => entry.id === "dim-link-wire");
  assert.ok(gauge);
  assert.equal(gauge.basis, "requires-measurement");
  assert.equal(gauge.value, null);

  const note = readFileSync(join(ROOT, "evidence", "chain-derivation.md"), "utf8");
  for (const fact of ["13.3 g", "238 N", "59 N", "83.4 g"]) assert.ok(note.includes(fact), `chain-derivation.md must carry ${fact}`);
  /* 4 mm links at 1.2 mm wire: inner eye 1.6 mm, so 3.2 mm wire cannot pass. */
  assert.ok(note.includes("4.0 − 2 × 3.0"));

  /* The chain mass is one line of the bill, and the bill carries the chain. */
  const chain = PENDANT_SPECIFICATION.bom.find((entry) => entry.ref === "PN-23")!;
  assert.equal(chain.massG, 13.3);
  const standard = PENDANT_SPECIFICATION.wearability.sizing.find((row) => row.size === "Standard")!;
  assert.ok(Math.abs(standard.massG - PENDANT_SPECIFICATION.wornMassG) < 0.1, "the standard size must equal the worn mass");
});

test("H1.39 her corrected rows stay corrected, and the originals are on record", () => {
  const stage = readFileSync(join(ROOT, "lelu", "02-pendant-dimensions.md"), "utf8");
  assert.ok(stage.includes("P27a"));
  assert.doesNotMatch(stage, /EEG requires minimum 3 contacts/);
  assert.match(stage, /corrected 2026-12-12/);
  const merged = readFileSync(join(ROOT, "lelu", "LELU-REPRODUCTION.md"), "utf8");
  assert.match(merged, /P27a/);
  assert.doesNotMatch(merged, /\*observed\* \(excessive mass/);
  const corrections = readFileSync(join(ROOT, "lelu", "CORRECTIONS.md"), "utf8");
  assert.match(corrections, /EEG requires minimum 3 contacts/, "the original wording must be kept");
});

test("H1.39 the checklist owns the backlog and the evidence index labels every image", () => {
  const checklist = readFileSync(join(ROOT, "CHECKLIST.md"), "utf8");
  for (const heading of [
    "## Baseline",
    "## The requirement table",
    "## Repairs made in the first pass (H1.39a)",
    "## Repairs made in the second pass (H1.39b)",
    "## Open, in priority order",
  ]) {
    assert.ok(checklist.includes(heading), `CHECKLIST.md is missing ${heading}`);
  }
  for (const repair of [
    "P27 classification",
    "Pendant teardrop",
    "3 mm chain link",
    "21 unknown rows",
    "Mass totals",
    "Fits nobody had stacked",
  ]) {
    assert.ok(checklist.includes(repair), `CHECKLIST.md does not record the ${repair} repair`);
  }
  /* Every row must carry a state, and the blocked rows must say why. */
  const required = checklist.split("## The requirement table")[1].split("## Repairs")[0];
  const rows = required.split("\n").filter((line) => /^\| \d+ \|/.test(line));
  assert.ok(rows.length >= 35, `expected at least 35 requirement rows, found ${rows.length}`);
  for (const row of rows) assert.match(row, /\| (done|wrong|missing|blocked) \|/, `row has no state: ${row.slice(0, 60)}`);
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
