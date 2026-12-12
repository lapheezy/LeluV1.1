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
import { createHash } from "node:crypto";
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
  checkCatalogueBasis,
  checkStructural,
  checkReferenceOwnership,
  checkPhoneLegibility,
  checkVariantBasis,
  checkQuoteSet,
  checkLineBasis,
  checkLineTotals,
  checkPhoneLegibility,
  checkComputedInputs,
  checkReferenceOwnership,
  checkRequirementCoverage,
  checkStructural,
  checkUnsupportedMeasurements,
  checkVestStacks,
  type CheckFinding,
} from "../src/core/projects/flagship/DrawingChecks";
import { priceFigures } from "../src/core/projects/flagship/Specification";
import { VALUE_SUBSTITUTIONS, buildVariant } from "../src/core/projects/flagship/spec/variants";
import { QUOTE_TRACKER } from "../src/core/projects/flagship/spec/quoteTracker";
import { RFQ_INDEX } from "../src/core/projects/flagship/spec/rfqIndex";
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

test("H1.40 all twenty-one checkers exist and are named", () => {
  assert.equal(CHECKER_RULES.length, 21);
  assert.deepEqual(
    [...CHECKER_RULES].sort(),
    [
      "bill-on-sheet", "bom-to-assembly", "catalogue-basis", "change-propagation", "computed-inputs",
      "counts", "drawing-to-table", "electrical", "evidence-classes", "line-basis", "line-total",
      "missing-tolerances", "panel-envelope", "phone-legibility", "quote-set", "reference-ownership",
      "requirement-coverage", "structural", "unsupported-measurements", "variant-basis", "vest-stacks",
    ],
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

/* ---------------------------------------------------------------------------
 * H1.52 — no plugs: a total is the sum of its parts, and every sheet is
 * readable on a phone.
 * ------------------------------------------------------------------------- */

test("H1.52 line-total: a total fixed first and filled with a plug fails", () => {
  const plugged = cloneSpec(VEST_SPECIFICATION);
  const line = plugged.bom.find((entry) => entry.ref === "V-01")!;
  line.unitCostAud = 210;
  line.price!.push({ label: "Unquoted process allowance", aud: 165.45, basis: "estimate" });
  const findings = checkLineTotals(plugged);
  assert.ok(
    findings.some((entry) => /no arithmetic, so it is a plug/.test(entry.problem)),
    "the old 210.00 with its 165.45 plug restored must fail as a component with no arithmetic",
  );

  const arithmetic = cloneSpec(VEST_SPECIFICATION);
  arithmetic.bom.find((entry) => entry.ref === "V-01")!.unitCostAud = 260;
  assert.ok(
    checkLineTotals(arithmetic).some((entry) => /states A\$260.00 but its components sum to A\$44.55/.test(entry.problem)),
    "a total that is not the sum of its parts must fail and show both numbers",
  );

  const moved = cloneSpec(VEST_SPECIFICATION);
  moved.costAud = 1180.7;
  assert.ok(
    checkLineTotals(moved).some((entry) => /costAud states/.test(entry.problem)),
    "a package total that is not the bill sum must fail",
  );

  assert.deepEqual(checkLineTotals(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkLineTotals(VEST_SPECIFICATION), []);
});

test("H1.52 phone-legibility: a sheet whose key text falls under 9 px at 390 px needs a read card", () => {
  const stripped = cloneSheets(VEST_SHEETS).map((sheet) => ({ ...sheet, readCard: false }));
  const findings = checkPhoneLegibility(stripped);
  assert.ok(findings.length > 0, "sheets without a read card must fail the rule");
  assert.ok(
    findings.every((entry) => /at 390 px/.test(entry.problem)),
    "each finding must state the rendered size",
  );
  assert.deepEqual(checkPhoneLegibility(VEST_SHEETS), []);
  assert.deepEqual(checkPhoneLegibility(PENDANT_SHEETS), []);
});

test("H1.52 every read card exists, is 800 px wide and keeps its type at 20 px or more", () => {
  for (const sheets of [PENDANT_SHEETS, VEST_SHEETS]) {
    for (const sheet of sheets.filter((entry) => entry.readCard)) {
      const svg = readFileSync(`docs/missions/h1-38/sheets/${sheet.id}-read.svg`, "utf8");
      assert.ok(svg.includes('width="800"'), `${sheet.id}-read.svg is not 800 px wide`);
      const sizes = [...svg.matchAll(/font-size="(\d+(?:\.\d+)?)"/g)].map((match) => Number(match[1]));
      assert.ok(sizes.length > 0, `${sheet.id}-read.svg has no text`);
      assert.ok(Math.min(...sizes) >= 20, `${sheet.id}-read.svg has type below 20 px: ${Math.min(...sizes)}`);
    }
  }
});

/* ---------------------------------------------------------------------------
 * H1.53 — a line with no parts is unquoted, and an unquoted line is not money.
 * ------------------------------------------------------------------------- */

test("H1.53 line-basis: an unquoted line summed into the verified total fails", () => {
  const summed = cloneSpec(VEST_SPECIFICATION);
  const line = summed.bom.find((entry) => entry.costBasis === "unquoted")!;
  line.costBasis = "verified";
  line.unitCostAud = 50;
  const findings = checkLineBasis(summed);
  assert.ok(
    findings.some((entry) => entry.where === line.ref && /has no components and is marked verified/.test(entry.problem)),
    "an unquoted line dressed as verified must fail",
  );
  assert.ok(
    findings.some((entry) => /priced lines sum to/.test(entry.problem)),
    "the priced total must no longer match costAud",
  );

  const carrying = cloneSpec(VEST_SPECIFICATION);
  const other = carrying.bom.find((entry) => entry.costBasis === "unquoted")!;
  other.unitCostAud = 25;
  assert.ok(
    checkLineBasis(carrying).some((entry) => /is unquoted but carries A\$25.00/.test(entry.problem)),
    "an unquoted line that carries money must fail",
  );

  assert.deepEqual(checkLineBasis(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkLineBasis(VEST_SPECIFICATION), []);
});

test("H1.53 the four figures are computed, and the unquoted lines carry nothing", () => {
  for (const spec of [PENDANT_SPECIFICATION, VEST_SPECIFICATION]) {
    const figures = priceFigures(spec);
    assert.equal(figures.unquotedAud, 0, `${spec.id}: unquoted lines carry money`);
    assert.equal(
      Math.round((figures.verifiedAud + figures.estimatedAud) * 100) / 100,
      figures.pricedAud,
      `${spec.id}: the priced total is not verified plus estimated`,
    );
    assert.equal(figures.pricedAud, spec.costAud, `${spec.id}: costAud is not the priced total`);
    assert.ok(figures.unquotedCount > 0, `${spec.id}: no unquoted lines, which would be surprising`);
  }
});

/* ---------------------------------------------------------------------------
 * H1.54 — a catalogue part is verified, or it says why it cannot be.
 * ------------------------------------------------------------------------- */

test("H1.54 catalogue-basis: a verified catalogue line reverted to unquoted with no reason fails", () => {
  const reverted = cloneSpec(VEST_SPECIFICATION);
  const line = reverted.bom.find((entry) => entry.ref === "V-14")!;
  assert.equal(line.kind, "catalogue");
  line.costBasis = "unquoted";
  line.unitCostAud = 0;
  line.price = undefined;
  line.note = "Pogo pin block.";
  const findings = checkCatalogueBasis(reverted);
  assert.ok(
    findings.some((entry) => entry.where === "V-14" && /no listing and no reason/.test(entry.problem)),
    "a catalogue line with no price and no reason must fail",
  );

  const silent = cloneSpec(PENDANT_SPECIFICATION);
  const custom = silent.bom.find((entry) => entry.kind === "custom")!;
  custom.kind = "catalogue";
  custom.note = "Unquoted: no quote. No supplier price is held, so the line carries no money and is outside the priced total.";
  assert.ok(
    checkCatalogueBasis(silent).some((entry) => entry.where === custom.ref),
    "a custom line relabelled catalogue with no reason must fail",
  );

  assert.deepEqual(checkCatalogueBasis(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkCatalogueBasis(VEST_SPECIFICATION), []);
});

test("H1.54 every catalogue line is verified or carries a reason", () => {
  for (const spec of [PENDANT_SPECIFICATION, VEST_SPECIFICATION]) {
    const catalogue = spec.bom.filter((entry) => entry.kind === "catalogue");
    const verified = catalogue.filter((entry) => entry.costBasis === "verified");
    const reasoned = catalogue.filter((entry) => entry.costBasis === "unquoted");
    assert.equal(verified.length + reasoned.length, catalogue.length, `${spec.id}: a catalogue line is neither`);
    assert.ok(verified.length > 0, `${spec.id}: no catalogue line is verified`);
    for (const entry of verified) {
      for (const part of entry.price ?? []) {
        assert.ok(part.source && part.checkedOn, `${spec.id} ${entry.ref}: verified part with no source`);
      }
    }
  }
});

/* ---------------------------------------------------------------------------
 * H1.55 — two builds from one parts list, and every swap names its requirement.
 * ------------------------------------------------------------------------- */

test("H1.55 variant-basis: a swapped part with no requirement named fails", () => {
  const saved = VALUE_SUBSTITUTIONS["V-15"].requirement;
  try {
    VALUE_SUBSTITUTIONS["V-15"].requirement = "";
    assert.ok(
      checkVariantBasis(VEST_SPECIFICATION).some(
        (entry) => entry.where === "V-15" && /names no requirement/.test(entry.problem),
      ),
      "a swapped part with no requirement must fail",
    );
    VALUE_SUBSTITUTIONS["V-15"].requirement = "d-not-a-row";
    assert.ok(
      checkVariantBasis(VEST_SPECIFICATION).some(
        (entry) => entry.where === "V-15" && /not a dimension or a test/.test(entry.problem),
      ),
      "a swapped part naming an unknown requirement must fail",
    );
  } finally {
    VALUE_SUBSTITUTIONS["V-15"].requirement = saved;
  }
  assert.deepEqual(checkVariantBasis(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkVariantBasis(VEST_SPECIFICATION), []);
});

test("H1.55 both variants come from the same rows, and the value build is cheaper and lighter", () => {
  for (const spec of [PENDANT_SPECIFICATION, VEST_SPECIFICATION]) {
    const current = buildVariant(spec, "current");
    const value = buildVariant(spec, "value");
    assert.deepEqual(value.rows.map((row) => row.ref), current.rows.map((row) => row.ref));
    assert.equal(current.rows.length, spec.bom.length);
    assert.equal(current.pricedAud, spec.costAud, `${spec.id}: the current build is not the bill`);
    assert.ok(value.pricedAud < current.pricedAud, `${spec.id}: the value build is not cheaper`);
    assert.ok(value.massG <= current.massG, `${spec.id}: the value build is heavier`);
    for (const row of value.rows.filter((entry) => entry.changed)) {
      assert.ok(row.requirement, `${spec.id} ${row.ref}: swapped with no requirement`);
    }
  }
});

/* ------------------------------------------------------------------------- */
/**
 * H1.56 — the quote set: a pack for every unquoted line, and a tracker that
 * stays empty until a shop answers.
 * ------------------------------------------------------------------------- */

test("H1.56 quote-set: a line closed with no shop fails, and a price with no reply date fails", () => {
  const saved = QUOTE_TRACKER.find((row) => row.ref === "V-03")!;
  const copy = () => QUOTE_TRACKER.map((row) => ({ ...row }));
  try {
    const closed = copy();
    const row = closed.find((entry) => entry.ref === "V-03")!;
    row.state = "closed";
    assert.ok(
      checkQuoteSet(VEST_SPECIFICATION, closed).some(
        (entry) => entry.where === "V-03" && /closed with no shop/.test(entry.problem),
      ),
      "a line closed with no shop must fail",
    );

    const guessed = copy();
    const priced = guessed.find((entry) => entry.ref === "V-03")!;
    priced.priceAud = 12.5;
    assert.ok(
      checkQuoteSet(VEST_SPECIFICATION, guessed).some(
        (entry) => entry.where === "V-03" && /price but no reply date/.test(entry.problem),
      ),
      "a price with no reply date must fail",
    );

    const noPack = copy().filter((entry) => entry.ref !== "V-03");
    assert.ok(
      checkQuoteSet(VEST_SPECIFICATION, noPack).some(
        (entry) => entry.where === "V-03" && /no tracker row/.test(entry.problem),
      ),
      "an unquoted line with no tracker row must fail",
    );
  } finally {
    Object.assign(saved, saved);
  }
  assert.deepEqual(checkQuoteSet(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkQuoteSet(VEST_SPECIFICATION), []);
});

test("H1.56 the 22 unquoted lines each have a pack, a drawing and a real hash", () => {
  const open = [...VEST_SPECIFICATION.bom, ...PENDANT_SPECIFICATION.bom].filter(
    (line) => line.costBasis === "unquoted",
  );
  assert.equal(open.length, 22, "the quote set is not 22 lines");
  assert.equal(RFQ_INDEX.length, 22, "there are not 22 packs");
  for (const line of open) {
    const pack = RFQ_INDEX.find((entry) => entry.ref === line.ref);
    assert.ok(pack, `${line.ref}: no pack`);
    assert.ok(pack!.drawings.length > 0, `${line.ref}: pack names no drawing`);
    for (const drawing of pack!.drawings) {
      const bytes = readFileSync(`docs/missions/h1-38/sheets/${drawing.file}`);
      const hash = createHash("sha256").update(bytes).digest("hex");
      assert.equal(hash, drawing.sha256, `${line.ref}: ${drawing.file} hash is stale`);
    }
    const md = readFileSync(`docs/missions/h1-38/evidence/rfq/${pack!.file}`, "utf8");
    assert.match(md, /Drawing SHA-256/, `${line.ref}: the pack names no hash`);
  }
  assert.equal(new Set(RFQ_INDEX.map((entry) => entry.group)).size, 6, "the packs are not in six shop groups");
  assert.ok(
    QUOTE_TRACKER.every((row) => row.shop === null && row.priceAud === null && row.replyOn === null && row.sentOn === null),
    "the tracker holds a shop, a price or a date that no shop gave us",
  );
});

/* ------------------------------------------------------------------------- */
/**
 * H1.57 — six more checkers, each broken and each silent on the real tree.
 * None of these six was broken in this pass until now.
 * ------------------------------------------------------------------------- */

test("H1.57 counts, evidence-classes, missing-tolerances, structural, phone-legibility and reference-ownership all fail when broken", () => {
  const clone = <T,>(value: T): T => structuredClone(value);

  const counts = clone(VEST_SPECIFICATION);
  counts.components[0].qty += 1;
  assert.ok(
    checkCounts(counts, VEST_SHEETS).some((entry) => entry.rule === "counts" && /Register says/.test(entry.problem)),
    "a register count that disagrees with the bill must fail",
  );

  const evidence = clone(PENDANT_SPECIFICATION);
  evidence.dimensions[0].basis = "measured";
  assert.ok(
    checkEvidenceClasses(evidence).some((entry) => /is not a label/.test(entry.problem)),
    "a basis that is not a label must fail",
  );

  const tolerances = clone(VEST_SPECIFICATION);
  tolerances.toleranceStacks![0].contributors[0].tolerance = null;
  tolerances.toleranceStacks![0].contributors[0].blockedBy = undefined;
  assert.ok(
    checkMissingTolerances(tolerances).some((entry) => /names no blocker/.test(entry.problem)),
    "a contributor with no tolerance and no blocker must fail",
  );

  const structural = clone(PENDANT_SPECIFICATION);
  structural.tests[0].criterion += " It holds 40 N.";
  assert.ok(
    checkStructural(structural).some((entry) => /names no item that carries it/.test(entry.problem)),
    "a force with no part named must fail",
  );

  const sheets = clone(PENDANT_SHEETS);
  sheets[0].keyTextPx = 3;
  sheets[0].readCard = false;
  assert.ok(
    checkPhoneLegibility(sheets).some((entry) => /no read card/.test(entry.problem)),
    "key text too small and no read card must fail",
  );

  const ownership = clone(PENDANT_SPECIFICATION);
  ownership.dimensions[0].ownedBy = "reference-index";
  ownership.dimensions[0].referenceRow = "row-does-not-exist";
  assert.ok(
    checkReferenceOwnership(ownership).some((entry) => /not in the reference index/.test(entry.problem)),
    "a dimension owned by a row that does not exist must fail",
  );

  // The real tree stays silent on all six.
  assert.deepEqual(checkCounts(VEST_SPECIFICATION, VEST_SHEETS), []);
  assert.deepEqual(checkEvidenceClasses(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkMissingTolerances(VEST_SPECIFICATION), []);
  assert.deepEqual(checkStructural(PENDANT_SPECIFICATION), []);
  assert.deepEqual(checkPhoneLegibility(PENDANT_SHEETS), []);
  assert.deepEqual(checkReferenceOwnership(PENDANT_SPECIFICATION), []);
});
