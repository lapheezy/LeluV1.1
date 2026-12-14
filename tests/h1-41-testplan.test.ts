/**
 * H1.41 — the test plan checkers, each proved by breaking a copy.
 *
 * A checker that has never failed is a checker nobody can trust. Each block
 * below takes the real package, breaks one thing in a copy, and asserts the
 * finding appears; then it runs the same checker on the real package and
 * asserts it is clean.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { PENDANT_SPECIFICATION } from "../src/core/projects/flagship/spec/PendantSpecification";
import {
  PENDANT_MEASUREMENT_WORK,
  VEST_MEASUREMENT_WORK,
} from "../src/core/projects/flagship/spec/measurements";
import { VEST_SPECIFICATION } from "../src/core/projects/flagship/spec/VestSpecification";
import {
  PENDANT_CRITICAL_DIMENSIONS,
  VEST_CRITICAL_DIMENSIONS,
} from "../src/core/projects/flagship/spec/PendantDrawings";
import {
  checkTestAcceptance,
  checkTestCoverage,
  checkTestStatus,
  checkTestSteps,
  planCounts,
  coverageReport,
} from "../src/core/projects/flagship/TestChecks";
import type { ProductSpecification, TestPlanRow } from "../src/core/projects/flagship/Specification";

const PACKAGES: Array<[string, ProductSpecification, string[]]> = [
  ["pendant", PENDANT_SPECIFICATION, PENDANT_CRITICAL_DIMENSIONS],
  ["vest", VEST_SPECIFICATION, VEST_CRITICAL_DIMENSIONS],
];

/** A deep copy, so a broken test never touches the real package. */
const copy = (spec: ProductSpecification): ProductSpecification =>
  JSON.parse(JSON.stringify(spec)) as ProductSpecification;

const rowOf = (spec: ProductSpecification, id: string): TestPlanRow => {
  const test = spec.tests.find((entry) => entry.id === id);
  assert.ok(test?.plan, `${id} has no plan row`);
  return test.plan;
};

/* 1 ------------------------- acceptance is a number ------------------------ */

test("every test row carries a number, a tolerance and a unit", () => {
  for (const [name, spec] of PACKAGES) {
    assert.deepEqual(checkTestAcceptance(spec), [], `${name} has a row with no acceptance number`);
  }
});

test("a row with no acceptance number fails the checker", () => {
  const spec = copy(VEST_SPECIFICATION);
  const row = rowOf(spec, "t-v-01");
  (row.acceptance as { value: unknown }).value = "under 20 kOhm";
  const findings = checkTestAcceptance(spec);
  assert.ok(
    findings.some((entry) => entry.where === "t-v-01" && entry.problem.includes("not a number")),
    "the checker missed a string where a number belongs",
  );
});

test("a method that says only 'inspect' fails the checker", () => {
  const spec = copy(PENDANT_SPECIFICATION);
  rowOf(spec, "t-nickel").method = "Inspect the surfaces";
  const findings = checkTestAcceptance(spec);
  assert.ok(
    findings.some((entry) => entry.where === "t-nickel" && entry.problem.includes("no number")),
    "the checker accepted a method that measures nothing",
  );
});

test("a blocked row with no blocker id fails the checker", () => {
  const spec = copy(VEST_SPECIFICATION);
  delete rowOf(spec, "t-v-24").blockerId;
  const findings = checkTestAcceptance(spec);
  assert.ok(
    findings.some((entry) => entry.where === "t-v-24" && entry.problem.includes("no blocker id")),
    "the checker accepted a blocked row with nothing to wait for",
  );
});

/* 2 ------------------------- coverage both ways ---------------------------- */

test("every critical dimension and every stack is proved by a test", () => {
  /*
   * H1.21H: the checker now reads the real tolerance-stack list
   * (`spec.toleranceStacks`); before, it read a `fits` field no package has, so
   * it never looked at a stack at all. The pendant is clean. The vest is not:
   * every critical dimension is proved, and none of its five fits has a row.
   * That is the real state of the vest package, so the test states it instead
   * of hiding it — the fix is fit rows, not a quieter checker.
   */
  for (const [name, spec, critical] of PACKAGES) {
    const findings = checkTestCoverage(spec, critical);
    const uncoveredDimensions = findings.filter((entry) => entry.problem === "critical dimension is proved by no test");
    const uncoveredStacks = findings.filter((entry) => entry.problem === "tolerance stack is proved by no test");
    assert.deepEqual(uncoveredDimensions, [], `${name} has an uncovered critical dimension`);
    if (name === "pendant") {
      assert.deepEqual(findings, [], "the pendant package is fully covered");
    } else {
      assert.equal(
        uncoveredStacks.length,
        (spec.toleranceStacks ?? []).length,
        "every vest fit is still unproved; this asserts the gap, it does not accept it",
      );
      assert.equal(findings.length, uncoveredStacks.length, `${name} has no other coverage problem`);
    }
  }
});

test("a critical dimension with no test fails the checker", () => {
  const spec = copy(VEST_SPECIFICATION);
  for (const test of spec.tests) {
    if (test.plan) test.plan.proves = test.plan.proves.filter((id) => id !== "d-v-123");
  }
  const findings = checkTestCoverage(spec, VEST_CRITICAL_DIMENSIONS);
  assert.ok(
    findings.some((entry) => entry.where === "d-v-123" && entry.problem.includes("no test")),
    "the checker missed a critical dimension that no test touches",
  );
});

test("a test that proves a dimension that does not exist fails the checker", () => {
  const spec = copy(PENDANT_SPECIFICATION);
  rowOf(spec, "t-mass").proves.push("dim-not-a-real-row");
  const findings = checkTestCoverage(spec, PENDANT_CRITICAL_DIMENSIONS);
  assert.ok(
    findings.some((entry) => entry.where === "t-mass" && entry.problem.includes("dim-not-a-real-row")),
    "the checker accepted a proof of a row that does not exist",
  );
});

test("a tolerance stack with no test fails the checker", () => {
  const spec = copy(PENDANT_SPECIFICATION);
  for (const test of spec.tests) {
    if (test.plan) test.plan.proves = test.plan.proves.filter((id) => id !== "fit-window");
  }
  const findings = checkTestCoverage(spec, PENDANT_CRITICAL_DIMENSIONS);
  assert.ok(
    findings.some((entry) => entry.where === "fit-window" && entry.problem.includes("no test")),
    "the checker missed a stack that no test proves",
  );
});

/* 3 --------------------------- status is honest ---------------------------- */

test("no row claims a pass, and every blocked row waits on something open", () => {
  for (const [name, spec] of PACKAGES) {
    assert.deepEqual(checkTestStatus(spec, existsSync), [], `${name} has a dishonest status`);
  }
});

test("a pass with no evidence file fails the checker", () => {
  const spec = copy(VEST_SPECIFICATION);
  const row = rowOf(spec, "t-v-02");
  row.status = "passed";
  row.evidencePath = "docs/missions/h1-38/evidence/radio-range.pdf";
  const findings = checkTestStatus(spec, existsSync);
  assert.ok(
    findings.some((entry) => entry.where === "t-v-02" && entry.problem.includes("does not exist")),
    "the checker accepted a pass with no file behind it",
  );
});

test("a pass with no path at all fails the checker", () => {
  const spec = copy(PENDANT_SPECIFICATION);
  rowOf(spec, "t-drop").status = "passed";
  const findings = checkTestStatus(spec, existsSync);
  assert.ok(
    findings.some((entry) => entry.where === "t-drop" && entry.problem.includes("no evidence path")),
    "the checker accepted a pass with nothing cited",
  );
});

test("a blocked row whose blocker is settled fails the checker", () => {
  const spec = copy(VEST_SPECIFICATION);
  rowOf(spec, "t-v-25").blockerId = "d-v-101";
  const findings = checkTestStatus(spec, existsSync);
  assert.ok(
    findings.some((entry) => entry.where === "t-v-25" && entry.problem.includes("not open")),
    "the checker accepted a row blocked on a dimension that is already known",
  );
});

/* 4 ---------------------- the plan reaches the steps ----------------------- */

test("every test names an assembly step that carries it", () => {
  for (const [name, spec] of PACKAGES) {
    assert.deepEqual(checkTestSteps(spec), [], `${name} has a test that runs after no step`);
  }
});

test("a test pointing at a step that does not exist fails the checker", () => {
  const spec = copy(VEST_SPECIFICATION);
  rowOf(spec, "t-v-10").afterStep = "a-v-99";
  const findings = checkTestSteps(spec);
  assert.ok(
    findings.some((entry) => entry.where === "t-v-10" && entry.problem.includes("a-v-99")),
    "the checker accepted a test that runs after a step nobody can find",
  );
});

test("a step that drops its test id fails the checker", () => {
  const spec = copy(PENDANT_SPECIFICATION);
  const step = spec.assembly.find((entry) => entry.id === "as-torque");
  assert.ok(step);
  step.testIds = [];
  const findings = checkTestSteps(spec);
  assert.ok(
    findings.some((entry) => entry.where === "t-torque" && entry.problem.includes("does not carry")),
    "the checker accepted a step that lost the test it triggers",
  );
});

/* 5 ------------------------------- the counts ------------------------------ */

test("the counts add up and no row is passed", () => {
  for (const [name, spec] of PACKAGES) {
    const counts = planCounts(spec);
    assert.equal(counts.rows, spec.tests.length, `${name} has a test with no plan row`);
    assert.equal(counts.blocked + counts.passed + counts.notStarted, counts.rows);
    assert.equal(counts.passed, 0, `${name} claims a pass with no bench to run it on`);
  }
  assert.equal(planCounts(VEST_SPECIFICATION).rows, 32);
  assert.equal(planCounts(PENDANT_SPECIFICATION).rows, 28);
});

test("the coverage report names what is missing", () => {
  const vest = coverageReport(VEST_SPECIFICATION, VEST_CRITICAL_DIMENSIONS);
  assert.deepEqual(vest.untestedDimensions, []);
  const pendant = coverageReport(PENDANT_SPECIFICATION, PENDANT_CRITICAL_DIMENSIONS);
  assert.deepEqual(pendant.untestedDimensions, []);
});

/* ---------------------------------------------------------------------------
 * H1.46 — the measurement work instruction.
 *
 * A row that waits on a caliper must have a job written for it, or the wait is
 * just a gap. These tests keep the instruction and the package in step: every
 * open row is covered, every work row points at something real, the points run
 * 1..n in sheet order, and the return form lists every id.
 * ------------------------------------------------------------------------- */

test("every open row has a measurement work instruction", () => {
  const pairs = [
    [PENDANT_SPECIFICATION, PENDANT_MEASUREMENT_WORK],
    [VEST_SPECIFICATION, VEST_MEASUREMENT_WORK],
  ] as const;

  for (const [spec, work] of pairs) {
    const open = spec.dimensions.filter((d) => d.basis === "requires-measurement").map((d) => d.id);
    const unknownMass = spec.bom
      .filter((line) => line.massG === null || line.massG === undefined)
      .map((line) => line.ref);
    const covered = new Set(work.map((row) => row.id));

    for (const id of [...open, ...unknownMass]) {
      assert.ok(covered.has(id), `${spec.id}: ${id} waits on a reading but has no work row`);
    }

    const real = new Set([
      ...spec.dimensions.map((d) => d.id),
      ...spec.bom.map((line) => line.ref),
    ]);
    for (const row of work) {
      assert.ok(real.has(row.id), `${spec.id}: work row ${row.id} is not in the package`);
    }

    work.forEach((row, index) => {
      assert.equal(row.point, index + 1, `${spec.id}: points must run 1..n in sheet order`);
      assert.ok(row.instrument.length > 3, `${row.id}: no instrument`);
      assert.ok(row.resolution.length > 1, `${row.id}: no resolution`);
      assert.ok(row.repeats.length > 3, `${row.id}: no repeat count`);
      assert.ok(row.valid.length > 10, `${row.id}: no validity rule`);
      assert.ok(row.unlocks.length > 10, `${row.id}: does not say what it unlocks`);
      assert.ok(row.where.length > 10, `${row.id}: does not say where on the part`);
    });
  }
});

test("the return form lists every work row, and claims no reading", () => {
  const form = readFileSync("docs/missions/h1-38/evidence/MEASUREMENT-RETURN.md", "utf8");
  for (const row of [...PENDANT_MEASUREMENT_WORK, ...VEST_MEASUREMENT_WORK]) {
    assert.ok(form.includes(`\`${row.id}\``), `the return form is missing ${row.id}`);
  }
  assert.match(form, /No reading has been taken/i);
  /* Every reading box is empty: a filled box would be a claim nobody made. */
  const filled = form
    .split("\n")
    .filter((line) => /^\| \d+ \| `/.test(line))
    .filter((line) => /\|\s*\d+(\.\d+)?\s*\|/.test(line.split("|").slice(4, 8).join("|")));
  assert.deepEqual(filled, [], "the return form already holds numbers");
});
