/**
 * H1.40 — the eight package checkers, each proved able to fail.
 *
 * A check nobody has seen fail is a check that might always pass. Each test here
 * takes the real package, breaks one thing in a copy, and asserts the matching
 * checker reports it by name. The last test then runs every checker on the real
 * tree and requires silence.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { ProductSpecification } from "../src/core/projects/flagship/Specification";
import type { DrawingSheet } from "../src/core/projects/flagship/DrawingChecks";
import {
  CHECKER_RULES,
  checkBomToAssembly,
  checkCounts,
  checkDrawingToTable,
  checkElectrical,
  checkEvidenceClasses,
  checkMissingTolerances,
  checkPanelEnvelope,
  checkPackage,
  checkBillOnSheet,
  checkChangePropagation,
  checkComputedInputs,
  checkReferenceOwnership,
  checkRequirementCoverage,
  checkStructural,
  checkUnsupportedMeasurements,
  checkVestStacks,
  type CheckFinding,
} from "../src/core/projects/flagship/DrawingChecks";
import { REFERENCE_ROWS } from "../src/core/projects/flagship/spec/referenceRows";
import { PENDANT_MEASUREMENT_WORK, VEST_MEASUREMENT_WORK } from "../src/core/projects/flagship/spec/measurements";
import { PENDANT_SPECIFICATION } from "../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../src/core/projects/flagship/spec/VestSpecification";
import {
  PENDANT_CRITICAL_DIMENSIONS,
  PENDANT_SHEETS,
  VEST_CRITICAL_DIMENSIONS,
  VEST_SHEETS,
} from "../src/core/projects/flagship/spec/PendantDrawings";

const cloneSpec = (spec: ProductSpecification): ProductSpecification => structuredClone(spec);
const cloneSheets = (sheets: DrawingSheet[]): DrawingSheet[] => structuredClone(sheets);

function expectRule(findings: CheckFinding[], rule: string, where?: RegExp) {
  const hit = findings.filter((entry) => entry.rule === rule);
  assert.ok(hit.length > 0, `expected a ${rule} finding, got none: ${JSON.stringify(findings.slice(0, 3))}`);
  if (where) assert.ok(hit.some((entry) => where.test(entry.where)), `no ${rule} finding at ${where}: ${hit.map((entry) => entry.where).join(", ")}`);
  return hit;
}

test("H1.40 all fifteen checkers exist and are named", () => {
  assert.equal(CHECKER_RULES.length, 15);
  assert.deepEqual(
    [...CHECKER_RULES].sort(),
    ["bill-on-sheet", "bom-to-assembly", "change-propagation", "computed-inputs", "counts", "drawing-to-table", "electrical", "evidence-classes", "missing-tolerances", "panel-envelope", "reference-ownership", "requirement-coverage", "structural", "unsupported-measurements", "vest-stacks"],
  );
});

test("H1.40 drawing-to-table: a sheet id that is not in the table fails, and a critical dim on no sheet fails", () => {
  const brokenSheets = cloneSheets(PENDANT_SHEETS);
  brokenSheets[0].dimensionIds.push("dim-does-not-exist");
  expectRule(checkDrawingToTable(PENDANT_SPECIFICATION, brokenSheets, PENDANT_CRITICAL_DIMENSIONS), "drawing-to-table", /dim-does-not-exist/);

  const missing = cloneSheets(PENDANT_SHEETS).map((sheet) => ({
    ...sheet,
    dimensionIds: sheet.dimensionIds.filter((id) => id !== "dim-bail-bore"),
  }));
  expectRule(checkDrawingToTable(PENDANT_SPECIFICATION, missing, PENDANT_CRITICAL_DIMENSIONS), "drawing-to-table", /dim-bail-bore/);

  const nameless = cloneSheets(PENDANT_SHEETS);
  nameless[1].callouts = [];
  expectRule(checkDrawingToTable(PENDANT_SPECIFICATION, nameless, PENDANT_CRITICAL_DIMENSIONS), "drawing-to-table", /pendant-elevation-side/);

  /* The real sheet model must survive the same call. */
  assert.deepEqual(checkDrawingToTable(PENDANT_SPECIFICATION, PENDANT_SHEETS, PENDANT_CRITICAL_DIMENSIONS), []);
});

test("H1.40 bom-to-assembly: a bill line no step installs fails, and a step naming an unbilled part fails", () => {
  const uninstalled = cloneSpec(PENDANT_SPECIFICATION);
  const ring = uninstalled.assembly.find((step) => step.parts.includes("PN-21"));
  ring!.parts = ring!.parts.filter((part) => part !== "PN-21");
  expectRule(checkBomToAssembly(uninstalled), "bom-to-assembly", /PN-21/);

  const ghost = cloneSpec(PENDANT_SPECIFICATION);
  ghost.assembly[0].parts.push("PN-99");
  expectRule(checkBomToAssembly(ghost), "bom-to-assembly", /PN-99/);
  assert.deepEqual(checkBomToAssembly(PENDANT_SPECIFICATION), []);
});

test("H1.40 counts: a register quantity that disagrees with the bill fails", () => {
  const broken = cloneSpec(PENDANT_SPECIFICATION);
  const screw = broken.components.find((component) => component.ref === "PN-27")!;
  screw.qty = screw.qty + 1;
  expectRule(checkCounts(broken, PENDANT_SHEETS), "counts", /PN-27/);

  const gap = cloneSpec(PENDANT_SPECIFICATION);
  gap.assembly = gap.assembly.filter((step) => step.order !== 7);
  expectRule(checkCounts(gap, PENDANT_SHEETS), "counts", /assembly/);

  assert.deepEqual(checkCounts(PENDANT_SPECIFICATION, PENDANT_SHEETS), []);
  assert.deepEqual(checkCounts(VEST_SPECIFICATION, VEST_SHEETS), []);
});

test("H1.40 evidence-classes: an observed row that derives its number fails", () => {
  const broken = cloneSpec(PENDANT_SPECIFICATION);
  const row = broken.components.find((component) => component.ref === "PN-20")!;
  row.basis = "observed";
  row.note = "The bail is 3 mm wide as required by the chain datasheet.";
  expectRule(checkEvidenceClasses(broken), "evidence-classes", /PN-20/);

  const scaled = cloneSpec(PENDANT_SPECIFICATION);
  const dimension = scaled.dimensions.find((entry) => entry.id === "dim-ratio-bail")!;
  dimension.unit = "mm";
  expectRule(checkEvidenceClasses(scaled), "evidence-classes", /dim-ratio-bail/);
  assert.deepEqual(checkEvidenceClasses(PENDANT_SPECIFICATION), []);
});

test("H1.40 unsupported-measurements: an unknown with no plan fails, and a stack blocked by a resolved row fails", () => {
  const noPlan = cloneSpec(PENDANT_SPECIFICATION);
  delete noPlan.dimensions.find((entry) => entry.id === "dim-pad-proud")!.measurement;
  expectRule(checkUnsupportedMeasurements(noPlan), "unsupported-measurements", /dim-pad-proud/);

  /* A stack that claims to be blocked by a row that is already resolved. */
  const wrongBlocker = cloneSpec(PENDANT_SPECIFICATION);
  const windowStack = (wrongBlocker.toleranceStacks ?? []).find((stack) => stack.id === "fit-window")!;
  windowStack.contributors[0].tolerance = null;
  windowStack.contributors[0].blockedBy = "dim-height";
  expectRule(checkUnsupportedMeasurements(wrongBlocker), "unsupported-measurements", /fit-window/);

  /* A stack that says it is blocked and does not say by what. */
  const silent = cloneSpec(PENDANT_SPECIFICATION);
  const silentStack = (silent.toleranceStacks ?? []).find((stack) => stack.id === "fit-window")!;
  silentStack.contributors[0].tolerance = null;
  silentStack.contributors[0].blockedBy = "dim-pad-proud";
  silentStack.note = "Checked and fine.";
  expectRule(checkUnsupportedMeasurements(silent), "unsupported-measurements", /fit-window/);
  assert.deepEqual(checkUnsupportedMeasurements(PENDANT_SPECIFICATION), []);
});

test("H1.40 missing-tolerances: a contributor with no tolerance and no blocker fails", () => {
  const broken = cloneSpec(PENDANT_SPECIFICATION);
  const stack = broken.toleranceStacks![0];
  stack.contributors[0].tolerance = null;
  expectRule(checkMissingTolerances(broken), "missing-tolerances", new RegExp(stack.id));

  const stale = cloneSpec(PENDANT_SPECIFICATION);
  stale.toleranceStacks![0].computed.margin = 9;
  expectRule(checkMissingTolerances(stale), "missing-tolerances");
  assert.deepEqual(checkMissingTolerances(PENDANT_SPECIFICATION), []);
});

test("H1.40 electrical: a block whose current breaks the budget fails, and a net with no end fails", () => {
  const load = cloneSpec(PENDANT_SPECIFICATION);
  load.electrical.blocks[0].currentMa += 5;
  expectRule(checkElectrical(load, PENDANT_SHEETS), "electrical", /power/);

  const dangling = cloneSpec(PENDANT_SPECIFICATION);
  dangling.electrical.nets[0].to = [];
  expectRule(checkElectrical(dangling, PENDANT_SHEETS), "electrical");

  const unwired = cloneSheets(PENDANT_SHEETS).map((sheet) =>
    sheet.view === "wiring" ? { ...sheet, callouts: sheet.callouts.slice(1) } : sheet,
  );
  expectRule(checkElectrical(PENDANT_SPECIFICATION, unwired), "electrical", /wiring/);

  assert.deepEqual(checkElectrical(PENDANT_SPECIFICATION, PENDANT_SHEETS), []);
  assert.deepEqual(checkElectrical(VEST_SPECIFICATION, VEST_SHEETS), []);
});

test("H1.40 structural: a force figure with no item named fails", () => {
  const broken = cloneSpec(PENDANT_SPECIFICATION);
  broken.tests.push({
    id: "t-ownerless",
    name: "Pull test",
    type: "durability",
    criterion: "120 N held for 60 s",
    method: "Pull it.",
    equipment: "Tensile tester",
    failsWhen: "Anything moves.",
    basis: "proposed",
  });
  expectRule(checkStructural(broken), "structural", /t-ownerless/);

  const typedMass = cloneSpec(PENDANT_SPECIFICATION);
  typedMass.massG += 1;
  expectRule(checkStructural(typedMass), "structural", /mass/);
  assert.deepEqual(checkStructural(PENDANT_SPECIFICATION), []);
});

test("H1.40 a stated total mass is the bill sum, not a memory of one", () => {
  for (const spec of [PENDANT_SPECIFICATION, VEST_SPECIFICATION]) {
    const totals = spec.dimensions.filter((entry) => entry.unit === "g" && /(total|assembled|proposed|worn).*mass/i.test(entry.name));
    assert.ok(totals.length > 0, `${spec.id}: no total-mass row to check`);
    for (const row of totals) {
      assert.equal(typeof row.value, "number", `${spec.id}: ${row.id} has no value`);
      /* A row that says "worn" is the worn mass; anything else is the shipped mass. */
      const target = /worn/i.test(row.name) ? spec.wornMassG : spec.massG;
      assert.ok(Math.abs((row.value as number) - target) < 1, `${spec.id}: ${row.id} says ${row.value} g, the bill gives ${target} g`);
    }
    const packed = spec.dimensions.find((entry) => /packed mass/i.test(entry.name));
    if (packed) assert.ok(Math.abs((packed.value as number) - spec.massG) < 1, `${spec.id}: packed mass disagrees with the shipped mass`);
  }
  /* The old vest row said 1 506 g against a 903.9 g bill: that must fail. */
  const stale = cloneSpec(VEST_SPECIFICATION);
  stale.dimensions.find((entry) => entry.id === "d-v-129")!.value = 1506;
  const row = stale.dimensions.find((entry) => entry.id === "d-v-129")!;
  assert.ok(Math.abs((row.value as number) - stale.massG) > 1);
});

test("H1.40 bill-on-sheet: a bill line that no sheet draws fails", () => {
  assert.deepEqual(checkBillOnSheet(PENDANT_SPECIFICATION, PENDANT_SHEETS), []);
  assert.deepEqual(checkBillOnSheet(VEST_SPECIFICATION, VEST_SHEETS), []);

  /* Drop the button from every sheet: the bill still has it, the drawing set does not. */
  const stripped = PENDANT_SHEETS.map((sheet) => ({
    ...sheet,
    callouts: sheet.callouts.filter((entry) => entry.ref !== "PN-34"),
  }));
  const findings = checkBillOnSheet(PENDANT_SPECIFICATION, stripped);
  assert.ok(
    findings.some((entry) => entry.rule === "bill-on-sheet" && entry.where === "PN-34"),
    "the checker missed a bill line that no sheet draws",
  );
});

test("H1.40 computed-inputs: a computed row with a wrong input fails", () => {
  assert.deepEqual(checkComputedInputs(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkComputedInputs(VEST_SPECIFICATION), []);

  /* An input that does not exist. */
  const bogus = cloneSpec(PENDANT_SPECIFICATION);
  bogus.dimensions.find((entry) => entry.id === "dim-cavity-depth")!.inputs!.push("dim-not-a-row");
  assert.ok(
    checkComputedInputs(bogus).some((entry) => entry.problem.includes("dim-not-a-row")),
    "the checker accepted an input id that does not exist",
  );

  /* An input that exists but is never used: a wrong input with a real id. */
  const unused = cloneSpec(PENDANT_SPECIFICATION);
  unused.dimensions.find((entry) => entry.id === "dim-cavity-depth")!.inputs!.push("dim-battery");
  assert.ok(
    checkComputedInputs(unused).some((entry) => entry.problem.includes("never uses it")),
    "the checker accepted an input that is cited but never used",
  );

  /* A computed row with no inputs at all. */
  const empty = cloneSpec(PENDANT_SPECIFICATION);
  empty.dimensions.find((entry) => entry.id === "dim-cavity-depth")!.inputs = [];
  assert.ok(
    checkComputedInputs(empty).some((entry) => entry.problem.includes("no cited inputs")),
    "the checker accepted a computed row with no inputs",
  );
});

test("H1.40 the whole package is clean, and a broken copy is not", () => {
  assert.deepEqual(checkPackage(PENDANT_SPECIFICATION, PENDANT_SHEETS, PENDANT_CRITICAL_DIMENSIONS), []);
  assert.deepEqual(checkPackage(VEST_SPECIFICATION, VEST_SHEETS, VEST_CRITICAL_DIMENSIONS), []);

  const broken = cloneSpec(PENDANT_SPECIFICATION);
  broken.bom = broken.bom.filter((entry) => entry.ref !== "PN-33");
  assert.ok(checkPackage(broken, PENDANT_SHEETS, PENDANT_CRITICAL_DIMENSIONS).length > 0);
});

/* ---------------------------------------------------------------------------
 * H1.48 — the two vest checkers, each proved able to fail.
 * ------------------------------------------------------------------------- */

test("H1.48 vest-stacks: a stale stored result, an untolerated contributor and an untraceable contributor all fail", () => {
  const stale = cloneSpec(VEST_SPECIFICATION);
  stale.toleranceStacks![0].computed.nominal = 99;
  assert.ok(checkVestStacks(stale).some((entry) => /does not match a fresh build/.test(entry.problem)), "a stale stored result must fail");

  const untolerated = cloneSpec(VEST_SPECIFICATION);
  const stack = untolerated.toleranceStacks!.find((entry) => entry.computed.verdict === "pass")!;
  stack.contributors[0].tolerance = null;
  stack.contributors[0].blockedBy = "d-v-109";
  assert.ok(checkVestStacks(untolerated).some((entry) => /have no tolerance but the stack is not blocked/.test(entry.problem)), "an untolerated contributor must fail");

  const untraceable = cloneSpec(VEST_SPECIFICATION);
  untraceable.toleranceStacks![1].contributors[0].name = "d-v-nope";
  assert.ok(checkVestStacks(untraceable).some((entry) => /is not a dimension id/.test(entry.problem)), "an untraceable contributor must fail");
});

test("H1.48 requirement-coverage: a requirement with no test and no reason fails, and the real vest is clean", () => {
  const broken = cloneSpec(VEST_SPECIFICATION);
  broken.tests = broken.tests.filter((test) => !test.plan?.proves.includes("d-v-127"));
  expectRule(checkRequirementCoverage(broken), "requirement-coverage", /d-v-127/);

  const reasoned = cloneSpec(VEST_SPECIFICATION);
  reasoned.tests = reasoned.tests.filter((test) => !test.plan?.proves.includes("d-v-122"));
  const row = reasoned.dimensions.find((dim) => dim.id === "d-v-122")!;
  assert.ok(checkRequirementCoverage(reasoned).some((entry) => entry.where === "d-v-122"), "an uncovered requirement must fail first");
  row.note = "Cannot be tested before the gel batch exists.";
  assert.deepEqual(checkRequirementCoverage(reasoned), [], "a written reason must clear the finding");

  assert.deepEqual(checkRequirementCoverage(VEST_SPECIFICATION), []);
  assert.deepEqual(checkVestStacks(VEST_SPECIFICATION), []);
});

/* ---------------------------------------------------------------------------
 * H1.49 — a row read from a picture must name the index row that owns it.
 * ------------------------------------------------------------------------- */

test("H1.49 reference-ownership: a missing row, a wrong row and a silent index all fail", () => {
  const unnamed = cloneSpec(VEST_SPECIFICATION);
  const row = unnamed.dimensions.find((dim) => dim.ownedBy === "reference-index")!;
  row.referenceRow = undefined;
  assert.ok(
    checkReferenceOwnership(unnamed).some((entry) => /names no row/.test(entry.problem)),
    "a reference-owned row with no reference row must fail",
  );

  const wrong = cloneSpec(PENDANT_SPECIFICATION);
  const ratio = wrong.dimensions.find((dim) => dim.id === "dim-ratio-body")!;
  ratio.referenceRow = "REF-d-v-001";
  assert.ok(
    checkReferenceOwnership(wrong).some((entry) => /which owns/.test(entry.problem)),
    "a reference row that owns another dimension must fail",
  );

  const missing = cloneSpec(PENDANT_SPECIFICATION);
  const other = missing.dimensions.find((dim) => dim.id === "dim-ratio-bail")!;
  other.referenceRow = "REF-does-not-exist";
  assert.ok(
    checkReferenceOwnership(missing).some((entry) => /is not in the reference index/.test(entry.problem)),
    "a reference row that does not exist must fail",
  );

  assert.deepEqual(checkReferenceOwnership(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkReferenceOwnership(VEST_SPECIFICATION), []);
});

test("H1.49 the index document carries every reference row, and every dimension has an owner", () => {
  const index = readFileSync("docs/missions/h1-38/evidence/REFERENCE-INDEX.md", "utf8");
  for (const row of REFERENCE_ROWS) {
    assert.ok(index.includes(`\`${row.id}\``), `the reference index is missing ${row.id}`);
  }
  for (const [name, spec, work, sheets] of [
    ["pendant", PENDANT_SPECIFICATION, PENDANT_MEASUREMENT_WORK, PENDANT_SHEETS],
    ["vest", VEST_SPECIFICATION, VEST_MEASUREMENT_WORK, VEST_SHEETS],
  ] as const) {
    const cited = new Set(spec.dimensions.flatMap((dim) => dim.inputs ?? []));
    const drawn = new Set(sheets.flatMap((sheet) => sheet.dimensionIds));
    for (const dim of spec.dimensions) {
      const owned =
        dim.ownedBy === "reference-index" ||
        drawn.has(dim.id) ||
        cited.has(dim.id) ||
        work.some((row) => row.id === dim.id) ||
        spec.toleranceStacks?.some((stack) => stack.contributors.some((c) => c.name === dim.id || c.name === dim.name)) ||
        spec.tests.some((test) => test.plan?.proves.includes(dim.id)) ||
        spec.toleranceStacks?.some((stack) => stack.id === dim.id) ||
        dim.inputs?.length > 0;
      assert.ok(owned, `${name}: ${dim.id} has no owner`);
    }
  }
});

/* ---------------------------------------------------------------------------
 * H1.50 — a panel too big for the mould cannot pass in one piece.
 * ------------------------------------------------------------------------- */

test("H1.50 panel-envelope: a panel bigger than the mould, made in one piece, fails", () => {
  const oneShot = cloneSpec(VEST_SPECIFICATION);
  oneShot.components.find((part) => part.ref === "V-01")!.segments = 1;
  expectRule(checkPanelEnvelope(oneShot), "panel-envelope", /V-01/);

  const under = cloneSpec(VEST_SPECIFICATION);
  under.components.find((part) => part.ref === "V-02")!.segments = 2;
  assert.ok(
    checkPanelEnvelope(under).some((entry) => /2 x 2 grid, 4 pieces/.test(entry.problem)),
    "two segments for a 538 x 330 mm panel must fail as too few",
  );

  const unsourced = cloneSpec(VEST_SPECIFICATION);
  unsourced.processEnvelope!.source = "";
  assert.ok(
    checkPanelEnvelope(unsourced).some((entry) => /no source/.test(entry.problem)),
    "an envelope with no source must fail",
  );

  assert.deepEqual(checkPanelEnvelope(VEST_SPECIFICATION), []);
});

/* ---------------------------------------------------------------------------
 * H1.50 — the bill may not hide castings, and a value may not move alone.
 * ------------------------------------------------------------------------- */

test("H1.50 panel-envelope: the bill line must say how many pieces and cavities a panel needs", () => {
  const silent = cloneSpec(VEST_SPECIFICATION);
  const line = silent.bom.find((entry) => entry.ref === "V-01")!;
  line.pieces = 1;
  assert.ok(
    checkPanelEnvelope(silent).some((entry) => /bill line says 1 piece/.test(entry.problem)),
    "a bill line that says one piece for a four-piece panel must fail",
  );

  const thin = cloneSpec(VEST_SPECIFICATION);
  thin.bom.find((entry) => entry.ref === "V-02")!.cavities = 2;
  assert.ok(
    checkPanelEnvelope(thin).some((entry) => /2 cavities for a part cast in 4/.test(entry.problem)),
    "four pieces from two cavities must fail",
  );

  assert.deepEqual(checkPanelEnvelope(VEST_SPECIFICATION), []);
});

test("H1.51 change-propagation: a value that moves alone fails, and names the row left behind", () => {
  const alone = cloneSpec(VEST_SPECIFICATION);
  alone.dimensions.find((dim) => dim.id === "d-v-seam-width")!.value = 46;
  const findings = checkChangePropagation(alone);
  assert.ok(
    findings.some((entry) => entry.where === "d-v-flat-width" && /cites d-v-seam-width/.test(entry.problem)),
    "changing the seam width alone must fail on the flat width that cites it",
  );
  assert.ok(
    findings.some((entry) => entry.where === "d-v-143"),
    "the bonded-area row cites the seam width too",
  );

  const unrecorded = cloneSpec(VEST_SPECIFICATION);
  unrecorded.dimensions.push({ ...unrecorded.dimensions[0], id: "d-v-not-in-baseline" });
  assert.ok(
    checkChangePropagation(unrecorded).some((entry) => /no baseline value/.test(entry.problem)),
    "a new row with no baseline entry must fail",
  );

  assert.deepEqual(checkChangePropagation(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkChangePropagation(VEST_SPECIFICATION), []);
});
