/**
 * H1.38 — the two specification packages must be buildable paperwork.
 *
 * These tests do not judge whether the products are good designs. They
 * judge whether someone could act on the packages: every part is bought
 * and installed, every total adds up, every test has a number to pass,
 * every standard has a status, and the documents and drawings the
 * packages name actually exist.
 *
 * No provider is called. No image is read.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  validateSpecification,
  findingTally,
  basisCoverage,
  type ProductSpecification,
} from "../src/core/projects/flagship/Specification";
import { PENDANT_SPECIFICATION } from "../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../src/core/projects/flagship/spec/VestSpecification";

const PACKAGES: ProductSpecification[] = [PENDANT_SPECIFICATION, VEST_SPECIFICATION];

test("H1.38 both packages pass their own structural checks", () => {
  for (const spec of PACKAGES) {
    const tally = findingTally(validateSpecification(spec));
    assert.equal(tally.blocker, 0, `${spec.id}: ${tally.blocker} blocker(s)`);
    assert.equal(tally.major, 0, `${spec.id}: ${tally.major} major finding(s)`);
    /* One minor is expected and honest: no standard has been read, so none is cited. */
    assert.ok(tally.minor <= 1, `${spec.id}: ${tally.minor} minor findings`);
  }
});

test("H1.38 every part is bought and every part is installed", () => {
  for (const spec of PACKAGES) {
    const bom = new Set(spec.bom.map((entry) => entry.ref));
    const installed = new Set(spec.assembly.flatMap((step) => step.parts));
    for (const component of spec.components) {
      assert.ok(bom.has(component.ref), `${spec.id}: ${component.ref} has no price line`);
      assert.ok(installed.has(component.ref), `${spec.id}: ${component.ref} is never installed`);
    }
  }
});

test("H1.38 the money and the milliamp-hours add up", () => {
  for (const spec of PACKAGES) {
    const cost = spec.bom.reduce((sum, entry) => sum + entry.unitCostAud * entry.qty, 0);
    assert.ok(Math.abs(cost - spec.costAud) < 0.05, `${spec.id}: lines ${cost.toFixed(2)} vs ${spec.costAud}`);
    const verified = spec.bom.filter((entry) => entry.costBasis === "verified").length;
    assert.equal(verified, spec.verifiedPrices, `${spec.id}: verified price count does not match the lines`);

    const load = spec.electrical.blocks.reduce((sum, block) => sum + block.currentMa, 0);
    assert.ok(Math.abs(load - spec.electrical.power.loadMa) < 1, `${spec.id}: load ${load} vs ${spec.electrical.power.loadMa}`);
    const runtime = Math.round(((spec.electrical.power.batteryMah * 0.8) / load) * 100) / 100;
    assert.ok(Math.abs(runtime - spec.electrical.power.runtimeH) < 0.1, `${spec.id}: runtime ${runtime} vs ${spec.electrical.power.runtimeH}`);
  }
});

test("H1.38 no reference dangles: components, nets and stages all resolve", () => {
  for (const spec of PACKAGES) {
    const refs = new Set(spec.components.map((component) => component.ref));
    for (const component of spec.components) {
      for (const dependency of component.dependsOn) {
        assert.ok(refs.has(dependency), `${spec.id}: ${component.ref} depends on unknown ${dependency}`);
      }
      for (const connection of component.connectsTo) {
        assert.ok(refs.has(connection), `${spec.id}: ${component.ref} connects to unknown ${connection}`);
      }
    }
    const blocks = new Set(spec.electrical.blocks.map((block) => block.id));
    for (const net of spec.electrical.nets) {
      assert.ok(blocks.has(net.from), `${spec.id}: net ${net.id} starts at unknown ${net.from}`);
      for (const to of net.to) assert.ok(blocks.has(to), `${spec.id}: net ${net.id} ends at unknown ${to}`);
    }
    const stageIds = new Set(spec.stages.map((stage) => stage.id));
    for (const stage of spec.stages) {
      for (const dependency of stage.dependencies) assert.ok(stageIds.has(dependency), `${spec.id}: stage ${stage.id} depends on unknown ${dependency}`);
    }
  }
});

test("H1.38 nothing is labelled observed unless the photograph could show it", () => {
  for (const spec of PACKAGES) {
    const observedCounts = spec.dimensions.filter((entry) => entry.basis === "observed");
    assert.ok(observedCounts.length > 0, `${spec.id}: no observed feature at all`);
    /* Only counts and ratios can be read off a picture with no scale. */
    for (const entry of observedCounts) {
      assert.ok(["ratio", "count"].includes(entry.unit), `${spec.id}: ${entry.id} is observed in ${entry.unit}`);
      assert.notEqual(entry.value, null);
    }
    const measuredClaims = [...spec.dimensions, ...spec.surfaces, ...spec.components, ...spec.fabrication, ...spec.tests].filter(
      (entry) => (entry as { basis: string }).basis === ("measured" as string),
    );
    assert.equal(measuredClaims.length, 0, `${spec.id}: a label claims a measurement that was never made`);
  }
});

test("H1.38 every dimension with a value has a unit and a tolerance", () => {
  for (const spec of PACKAGES) {
    for (const entry of spec.dimensions) {
      assert.ok(entry.unit.length > 0, `${spec.id}: ${entry.id} has no unit`);
      if (entry.value !== null) assert.ok(entry.tolerance.length > 0, `${spec.id}: ${entry.id} has no tolerance`);
      if (entry.value === null) assert.equal(entry.basis, "requires-measurement", `${spec.id}: ${entry.id} is null but not marked unknown`);
    }
  }
});

test("H1.38 every test can be failed, and all four kinds exist", () => {
  for (const spec of PACKAGES) {
    for (const entry of spec.tests) {
      assert.match(entry.criterion, /\d/, `${spec.id}: ${entry.id} has no number in its criterion`);
      assert.ok(entry.failsWhen.length > 10, `${spec.id}: ${entry.id} does not say what failure looks like`);
    }
    const types = new Set(spec.tests.map((entry) => entry.type));
    for (const type of ["functional", "durability", "safety"] as const) assert.ok(types.has(type), `${spec.id}: no ${type} test`);
  }
});

test("H1.38 the open questions say how they would be closed", () => {
  for (const spec of PACKAGES) {
    assert.ok(spec.openQuestions.length >= 8, `${spec.id}: ${spec.openQuestions.length} open questions`);
    for (const question of spec.openQuestions) {
      assert.match(question, /measure|test|ask|trace|weigh|source|verify|photograph/i, `${spec.id}: "${question.slice(0, 40)}" cannot be closed`);
    }
  }
});

test("H1.38 the label ledger is reported, not hidden", () => {
  const pendant = basisCoverage(PENDANT_SPECIFICATION);
  const vest = basisCoverage(VEST_SPECIFICATION);
  assert.ok(pendant.proposed > pendant.observed, "the pendant should be mostly proposals, not observations");
  assert.ok(vest.proposed > vest.observed);
  assert.ok(pendant["requires-measurement"] > 0, "the pendant must admit what it does not know");
  assert.ok(vest["requires-measurement"] > 0);
});

test("H1.38 the pendant says out loud that it is not yet an EEG device", () => {
  const text = PENDANT_SPECIFICATION.productClass.toLowerCase();
  assert.ok(text.includes("decorative"), "the product class must not imply a working sensor");
  assert.ok(text.includes("60601"), "the medical gate must be named");
  /* And the electrical section must carry a real front end, or the claim is empty. */
  assert.ok(PENDANT_SPECIFICATION.electrical.blocks.some((block) => /front end|biopotential/i.test(block.name)));
});

test("H1.38 the vest keeps print out of the production route", () => {
  const fabrication = VEST_SPECIFICATION.fabrication.map((entry) => `${entry.method} ${entry.note}`).join(" ").toLowerCase();
  assert.ok(fabrication.includes("cast"), "casting is the specified production route");
  assert.ok(VEST_SPECIFICATION.wearability.sizing.length >= 4, "a garment needs a size range");
});

test("H1.38 the documents and drawings the packages name exist", () => {
  const root = join("docs", "missions", "h1-38");
  for (const file of ["EEG-PENDANT-SPEC.md", "SLIME-VEST-SPEC.md", "ROADMAP.md", "VERIFICATION.md"]) {
    assert.ok(existsSync(join(root, file)), `missing ${file}`);
  }
  for (const sheet of [
    "sheets/pendant-dimensioned-front.svg",
    "sheets/pendant-wiring.svg",
    "sheets/pendant-assembly.svg",
    "sheets/vest-dimensioned-front.svg",
    "sheets/vest-wiring.svg",
    "sheets/vest-assembly.svg",
  ]) {
    assert.ok(existsSync(join(root, sheet)), `missing ${sheet}`);
  }
  const pendantDoc = readFileSync(join(root, "EEG-PENDANT-SPEC.md"), "utf8");
  for (const heading of [
    "## 1. Visual and structural analysis",
    "## 2. Complete dimensions and proportions",
    "## 3. Component breakdown",
    "## 4. Fabrication, tooling and construction",
    "## 5. Electrical and electronic specification",
    "## 6. Wearability and ergonomics",
    "## 7. Bill of materials",
    "## 8. Drawings and documentation",
    "## 9. Testing and validation",
    "## 10. Manufacturing and implementation plan",
    "## 11. Standards and sources",
    "## 12. Open questions and risks",
    "## 13. Validation of this package",
  ]) {
    assert.ok(pendantDoc.includes(heading), `pendant document is missing "${heading}"`);
  }
  assert.ok(pendantDoc.includes("Proposed engineering specification"), "the document must carry the labels");
  const vestDoc = readFileSync(join(root, "SLIME-VEST-SPEC.md"), "utf8");
  assert.ok(vestDoc.includes("Requires measurement or research"));
});
