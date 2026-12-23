/**
 * ==========================================================
 * LÉLU — TEST PLAN CHECKERS (H1.41)
 *
 * H1.40 checked that a drawing says the same thing as its table. H1.41 asks
 * whether the test plan says anything at all: a row that says "inspect" and
 * nothing else, a row that proves a dimension that does not exist, a row that
 * claims a pass with no file behind it, a critical dimension that no test
 * touches. Each checker below returns findings and each one can fail.
 *
 * The evidence check takes an `exists` callback, so the module stays pure and
 * the test can hand it a fake file system.
 * ==========================================================
 */

import type { ProductSpecification, TestPlanRow } from "./Specification";
import { buildToleranceStack } from "./Specification";
import type { CheckFinding } from "./DrawingChecks";

const finding = (rule: string, where: string, problem: string): CheckFinding => ({ rule, where, problem });

/** Words that say nothing on their own. A row may use them only with a number. */
const EMPTY_VERBS = /^(inspect|check|verify|test|confirm|review|examine)\b/i;

/** Every plan row in a package, in test order. */
export function planRows(spec: ProductSpecification): TestPlanRow[] {
  return spec.tests.map((test) => test.plan).filter((row): row is TestPlanRow => Boolean(row));
}

/** Counts for the top of the plan: rows, blocked, passed, not started. */
export function planCounts(spec: ProductSpecification): {
  rows: number;
  blocked: number;
  passed: number;
  notStarted: number;
} {
  const rows = planRows(spec);
  return {
    rows: rows.length,
    blocked: rows.filter((row) => row.status === "blocked").length,
    passed: rows.filter((row) => row.status === "passed").length,
    notStarted: rows.filter((row) => row.status === "not started").length,
  };
}

/* 1 ------------------------- acceptance is a number ------------------------ */

/**
 * Every test row must carry an acceptance number with a tolerance and a unit,
 * or be blocked on a named row. A method that opens with "inspect" or "check"
 * must go on to say what is measured and against what.
 */
export function checkTestAcceptance(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  for (const test of spec.tests) {
    const row = test.plan;
    if (!row) {
      out.push(finding("test-acceptance", test.id, "no plan row: the test has no acceptance number, instrument or status"));
      continue;
    }
    const { value, tolerance, unit } = row.acceptance;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      out.push(finding("test-acceptance", test.id, "acceptance value is not a number"));
    }
    if (typeof tolerance !== "number" || !Number.isFinite(tolerance) || tolerance < 0) {
      out.push(finding("test-acceptance", test.id, "acceptance tolerance is missing or negative"));
    }
    if (!unit.trim()) {
      out.push(finding("test-acceptance", test.id, "acceptance has no unit"));
    }
    if (row.status === "blocked" && !row.blockerId) {
      out.push(finding("test-acceptance", test.id, "blocked with no blocker id"));
    }
    if (row.status !== "blocked" && row.blockerId) {
      out.push(finding("test-acceptance", test.id, `names blocker ${row.blockerId} but is not blocked`));
    }
    if (EMPTY_VERBS.test(row.method.trim()) && !/\d/.test(row.method)) {
      out.push(finding("test-acceptance", test.id, `method says only "${row.method.trim()}" with no number`));
    }
    if (!row.instrument.trim()) {
      out.push(finding("test-acceptance", test.id, "no instrument named"));
    }
    if (!row.calibration.trim()) {
      out.push(finding("test-acceptance", test.id, "no calibration need stated"));
    }
    if (!(row.sampleSize > 0)) {
      out.push(finding("test-acceptance", test.id, "sample size is not a positive number"));
    }
  }
  return out;
}

/* 2 ------------------------- coverage both ways ---------------------------- */

/**
 * Every row must prove something that exists: a dimension id, a tolerance-stack
 * id, or a bill ref. Every critical dimension and every stack contributor must
 * be proved by at least one row. A test that proves nothing is a test nobody
 * can act on; a dimension no test proves is a number nobody checks.
 */
export function checkTestCoverage(spec: ProductSpecification, criticalIds: string[]): CheckFinding[] {
  const out: CheckFinding[] = [];
  const dimensionIds = new Set(spec.dimensions.map((dim) => dim.id));
  const stackIds = new Set((spec.toleranceStacks ?? []).map((stack) => stack.id));
  const billRefs = new Set(spec.bom.map((line) => line.ref));
  const proved = new Set<string>();

  for (const row of planRows(spec)) {
    for (const target of row.proves) {
      const known = dimensionIds.has(target) || stackIds.has(target) || billRefs.has(target);
      if (!known) {
        out.push(finding("test-coverage", row.id, `proves ${target}, which is not a dimension, a fit or a bill line`));
      }
      proved.add(target);
    }
  }

  for (const id of criticalIds) {
    if (!dimensionIds.has(id)) {
      out.push(finding("test-coverage", id, "critical dimension does not exist in section 2"));
      continue;
    }
    if (!proved.has(id)) {
      out.push(finding("test-coverage", id, "critical dimension is proved by no test"));
    }
  }

  for (const stack of spec.toleranceStacks ?? []) {
    if (!proved.has(stack.id)) {
      out.push(finding("test-coverage", stack.id, "tolerance stack is proved by no test"));
    }
  }

  return out;
}

/** Which critical dimensions have no test, and which tests prove no dimension. */
export function coverageReport(spec: ProductSpecification, criticalIds: string[]): {
  untestedDimensions: string[];
  dimensionlessTests: string[];
} {
  const proved = new Set(planRows(spec).flatMap((row) => row.proves));
  return {
    untestedDimensions: criticalIds.filter((id) => !proved.has(id)),
    dimensionlessTests: planRows(spec)
      .filter((row) => row.proves.length === 0)
      .map((row) => row.id),
  };
}

/* 3 --------------------------- status is honest ---------------------------- */

/**
 * A `passed` row must cite an evidence file that exists. A `blocked` row must
 * cite a blocker that is still open: a dimension still marked
 * requires-measurement, or a stack that still computes as blocked. A blocker
 * that has been settled makes the row stale, not passed.
 */
export function checkTestStatus(
  spec: ProductSpecification,
  exists: (path: string) => boolean,
): CheckFinding[] {
  const out: CheckFinding[] = [];
  const openDimensions = new Set(
    spec.dimensions.filter((dim) => dim.basis === "requires-measurement").map((dim) => dim.id),
  );
  const openStacks = new Set(
    (spec.toleranceStacks ?? [])
      .filter((stack) => buildToleranceStack(stack).computed.verdict === "blocked")
      .map((stack) => stack.id),
  );

  for (const row of planRows(spec)) {
    if (row.status === "passed") {
      if (!row.evidencePath) {
        out.push(finding("test-status", row.id, "passed with no evidence path"));
      } else if (!exists(row.evidencePath)) {
        out.push(finding("test-status", row.id, `passed, but ${row.evidencePath} does not exist`));
      }
    }
    if (row.status === "blocked") {
      if (!row.blockerId) {
        out.push(finding("test-status", row.id, "blocked with no blocker id"));
      } else if (!openDimensions.has(row.blockerId) && !openStacks.has(row.blockerId)) {
        out.push(finding("test-status", row.id, `blocked on ${row.blockerId}, which is not open`));
      }
    }
    if (row.status === "not started" && row.evidencePath) {
      out.push(finding("test-status", row.id, `not started but cites ${row.evidencePath}`));
    }
  }
  return out;
}

/* 4 ---------------------- the plan reaches the steps ----------------------- */

/**
 * Every row must name an assembly step that exists, and that step must carry the
 * test id. A test that runs after a step nobody can find is a test that runs
 * nowhere.
 */
export function checkTestSteps(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  const steps = new Map(spec.assembly.map((step) => [step.id, step]));
  for (const row of planRows(spec)) {
    const step = steps.get(row.afterStep);
    if (!step) {
      out.push(finding("test-steps", row.id, `runs after ${row.afterStep}, which is not an assembly step`));
      continue;
    }
    if (!(step.testIds ?? []).includes(row.id)) {
      out.push(finding("test-steps", row.id, `step ${row.afterStep} does not carry ${row.id}`));
    }
  }
  return out;
}

export const TEST_CHECKER_RULES = [
  "test-acceptance",
  "test-coverage",
  "test-status",
  "test-steps",
] as const;

export type TestCheckerRule = (typeof TEST_CHECKER_RULES)[number];
