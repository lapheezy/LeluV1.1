/**
 * ==========================================================
 * LÉLU — DRAWING AND PACKAGE CHECKERS (H1.40)
 *
 * H1.39 made the numbers add up. H1.40 asks a different question: does the
 * drawing say the same thing as the table it came from? A sheet and a table
 * drift apart silently — a bore grows to 1.8 mm in the table while the sheet
 * still draws 1.6 mm, a bill gains a part that no step installs, a force figure
 * appears with no item named as carrying it. None of that is visible by reading
 * either file alone.
 *
 * Each checker below returns findings, and each one can fail. The test suite
 * breaks a copy of a real package on purpose and asserts the finding appears,
 * then runs the same checker on the real package and asserts it is clean.
 *
 * The sheet model is data, not markup: a sheet declares which dimension rows it
 * draws and which part callouts it carries, and the renderer draws from that
 * same list. So "the table rows match the sheet" is checkable, not a promise.
 * ==========================================================
 */

import type { ProductSpecification } from "./Specification";
import { buildToleranceStack, sumMassG, lineMassG } from "./Specification";
import { REFERENCE_ROWS } from "./spec/referenceRows";
import { DIMENSION_BASELINE } from "./spec/dimensionBaseline";
import { priceFigures } from "./Specification";
import { buildVariant } from "./spec/variants";
import { QUOTE_TRACKER, type QuoteRow } from "./spec/quoteTracker";
import { RFQ_INDEX, type RfqIndexEntry } from "./spec/rfqIndex";

export type SheetView =
  | "front"
  | "side"
  | "rear"
  | "section"
  | "detail"
  | "exploded"
  | "wiring"
  | "assembly";

export interface SheetCallout {
  /** Part number the leader points at. Must exist in the component register. */
  ref: string;
  /** What the label says, in the words a builder would use. */
  note: string;
}

export interface DrawingSheet {
  id: string;
  view: SheetView;
  /** File the renderer writes, relative to the sheets directory. */
  file: string;
  title: string;
  subtitle: string;
  scale: string;
  /** Dimension ids drawn on this sheet. Every one must exist in section 2. */
  dimensionIds: string[];
  /** Part callouts drawn on this sheet, in the order they appear in its table. */
  callouts: SheetCallout[];
  /** Width of the drawing canvas in the SVG, px. Defaults to 1240. */
  canvasWidth?: number;
  /** Smallest type used for a key label on the sheet, px. Defaults to 9. */
  keyTextPx?: number;
  /** True when a read card exists for phone use: `<id>-read.svg` at 800 px, 20 px text. */
  readCard?: boolean;
}

export interface CheckFinding {
  rule: string;
  where: string;
  problem: string;
}

const finding = (rule: string, where: string, problem: string): CheckFinding => ({ rule, where, problem });

/** A force in newtons, but not a torque: 0.45 N·m is a torque, not a load. */
const FORCE = /(\d+(?:\.\d+)?)\s*N\b(?!\s*[·.\u00b7]?\s*m\b)/;
/** A part number: PN-01, V-12, P27a. */
const PART_REF = /\b[PV]N?-\d{2}\b|\bP\d{2}a?\b/;

/* 1 --------------------------- drawing to table --------------------------- */

/**
 * Every dimension line on a sheet must carry an id that exists in section 2, and
 * every dimension the package calls critical must appear on at least one sheet.
 * A sheet that draws a number nobody can look up is a drawing from memory.
 */
export function checkDrawingToTable(
  spec: ProductSpecification,
  sheets: DrawingSheet[],
  criticalIds: string[],
): CheckFinding[] {
  const found: CheckFinding[] = [];
  const known = new Set(spec.dimensions.map((entry) => entry.id));
  const parts = new Set(spec.components.map((entry) => entry.ref));
  const drawn = new Set<string>();

  for (const sheet of sheets) {
    for (const id of sheet.dimensionIds) {
      if (!known.has(id)) found.push(finding("drawing-to-table", `${sheet.id}: ${id}`, "Dimension id on the sheet is not in section 2."));
      drawn.add(id);
    }
    for (const callout of sheet.callouts) {
      if (!parts.has(callout.ref)) found.push(finding("drawing-to-table", `${sheet.id}: ${callout.ref}`, "Callout names a part that is not in the register."));
    }
    const geometric = ["front", "side", "rear", "section", "detail"].includes(sheet.view);
    if (geometric && sheet.dimensionIds.length === 0) {
      found.push(finding("drawing-to-table", sheet.id, "A geometric view carries no dimension."));
    }
    if (sheet.callouts.length === 0) found.push(finding("drawing-to-table", sheet.id, "A sheet carries no callout: nothing says what is drawn."));
  }

  for (const id of criticalIds) {
    if (!known.has(id)) found.push(finding("drawing-to-table", id, "Declared critical but not in section 2."));
    else if (!drawn.has(id)) found.push(finding("drawing-to-table", id, "Critical dimension is drawn on no sheet."));
  }
  return found;
}

/* 2 -------------------------- bill to assembly ---------------------------- */

/** Every bill line is installed somewhere, and every step installs a bill line. */
export function checkBomToAssembly(spec: ProductSpecification): CheckFinding[] {
  const found: CheckFinding[] = [];
  const installed = new Set(spec.assembly.flatMap((step) => step.parts));
  const billed = new Set(spec.bom.map((entry) => entry.ref));
  for (const entry of spec.bom) {
    if (!installed.has(entry.ref)) found.push(finding("bom-to-assembly", entry.ref, "On the bill but no assembly step installs it."));
  }
  for (const step of spec.assembly) {
    for (const part of step.parts) {
      if (!billed.has(part)) found.push(finding("bom-to-assembly", `${step.id}: ${part}`, `Installs ${part}, which is on no bill line.`));
    }
  }
  return found;
}

/* 3 --------------------------------- counts ------------------------------- */

/**
 * Parts, quantities, steps and sheets agree across the table, the bill and the
 * sheet model. A quantity that only exists in one of them is a stock error
 * waiting for the build.
 */
export function checkCounts(spec: ProductSpecification, sheets: DrawingSheet[]): CheckFinding[] {
  const found: CheckFinding[] = [];
  const parts = new Map(spec.components.map((entry) => [entry.ref, entry.qty]));
  const lines = new Map<string, number>();
  for (const entry of spec.bom) lines.set(entry.ref, (lines.get(entry.ref) ?? 0) + 1);
  for (const [ref, qty] of parts) {
    if (!lines.has(ref)) found.push(finding("counts", ref, "In the register but on no bill line."));
    const line = spec.bom.find((entry) => entry.ref === ref);
    if (line && line.qty !== qty) found.push(finding("counts", ref, `Register says ${qty}, the bill says ${line.qty}.`));
  }
  for (const [ref, count] of lines) {
    if (count > 1) found.push(finding("counts", ref, `Appears on ${count} bill lines.`));
    if (!parts.has(ref)) found.push(finding("counts", ref, "On the bill but not in the register."));
  }
  const orders = spec.assembly.map((step) => step.order).sort((a, b) => a - b);
  if (orders.length === 0) found.push(finding("counts", "assembly", "No steps."));
  else if (orders[0] !== 1 || orders[orders.length - 1] !== orders.length) {
    found.push(finding("counts", "assembly", `Steps run ${orders[0]}..${orders[orders.length - 1]} for ${orders.length} steps.`));
  }
  if (new Set(orders).size !== orders.length) found.push(finding("counts", "assembly", "Two steps share an order."));
  const sheetIds = new Set(sheets.map((sheet) => sheet.id));
  if (sheetIds.size !== sheets.length) found.push(finding("counts", "sheets", "Two sheets share an id."));
  const files = new Set(sheets.map((sheet) => sheet.file));
  if (files.size !== sheets.length) found.push(finding("counts", "sheets", "Two sheets write the same file."));
  return found;
}

/* 4 ------------------------------ evidence -------------------------------- */

/** No `observed` row may name a proposal, an inference or a requirement. */
export function checkEvidenceClasses(spec: ProductSpecification): CheckFinding[] {
  const found: CheckFinding[] = [];
  const basisOk = new Set(["observed", "inferred", "proposed", "computed", "requires-measurement"]);
  const rows: Array<{ where: string; basis: string; note: string }> = [
    ...spec.dimensions.map((entry) => ({ where: `dimension ${entry.id}`, basis: entry.basis, note: entry.note })),
    ...spec.surfaces.map((entry) => ({ where: `surface ${entry.id}`, basis: entry.basis, note: entry.note })),
    ...spec.components.map((entry) => ({ where: entry.ref, basis: entry.basis, note: entry.note })),
    ...spec.fabrication.map((entry) => ({ where: entry.id, basis: entry.basis, note: entry.note })),
    ...spec.tests.map((entry) => ({ where: entry.id, basis: entry.basis, note: entry.criterion })),
    ...spec.electrical.blocks.map((entry) => ({ where: entry.id, basis: entry.basis, note: entry.note })),
  ];
  for (const row of rows) {
    if (!basisOk.has(row.basis)) found.push(finding("evidence-classes", row.where, `Basis "${row.basis}" is not a label.`));
    if (row.basis !== "observed") continue;
    const text = row.note.toLowerCase();
    if (/\b(propos|infer|assum|design choice|requir|minimum|datasheet|standard)\w*\b/.test(text) && /\d/.test(text)) {
      /* A count that a requirement justifies is a proposal, not an observation. */
      found.push(finding("evidence-classes", row.where, "Labelled observed, but the note derives the number."));
    }
    if (/\b(unknown|cannot be|not visible|not shown|no scale)\b/.test(text)) {
      found.push(finding("evidence-classes", row.where, "Labelled observed, but the note says it cannot be seen."));
    }
  }
  for (const dimension of spec.dimensions) {
    if (dimension.basis === "observed" && !["ratio", "count"].includes(dimension.unit)) {
      found.push(finding("evidence-classes", dimension.id, `Observed in ${dimension.unit}: an unscaled photograph cannot give that.`));
    }
  }
  return found;
}

/* 5 ------------------------- unsupported measurements --------------------- */

/**
 * Every `requires-measurement` row carries its four-field plan, and no stated
 * number leans on an unresolved row without saying so. The second half is the
 * one that catches a stack that quietly used a nominal for an unknown.
 */
export function checkUnsupportedMeasurements(spec: ProductSpecification): CheckFinding[] {
  const found: CheckFinding[] = [];
  const unknownIds = new Set<string>();
  for (const dimension of spec.dimensions) {
    if (dimension.basis !== "requires-measurement") continue;
    unknownIds.add(dimension.id);
    const plan = dimension.measurement;
    if (!plan) {
      found.push(finding("unsupported-measurements", dimension.id, "Unknown with no plan."));
      continue;
    }
    for (const field of ["quantity", "part", "instrument", "tolerance"] as const) {
      if (!plan[field] || plan[field].trim().length < 3) {
        found.push(finding("unsupported-measurements", dimension.id, `Plan has no ${field}.`));
      }
    }
  }
  for (const entry of spec.bom) {
    if (entry.massG !== null && entry.massG !== undefined) continue;
    if (typeof entry.massMaxG !== "number") found.push(finding("unsupported-measurements", entry.ref, "Unknown mass with no upper bound."));
    const plan = entry.massMeasurement;
    if (!plan) found.push(finding("unsupported-measurements", entry.ref, "Unknown mass with no plan."));
    else for (const field of ["quantity", "part", "instrument", "tolerance"] as const) {
      if (!plan[field]) found.push(finding("unsupported-measurements", entry.ref, `Mass plan has no ${field}.`));
    }
  }
  for (const stack of spec.toleranceStacks ?? []) {
    const computed = buildToleranceStack(stack).computed;
    if (computed.verdict !== "blocked") continue;
    const blocker = computed.blockedBy ?? "";
    if (!blocker) found.push(finding("unsupported-measurements", stack.id, "Blocked with no row named."));
    else if (!unknownIds.has(blocker)) {
      const exists = spec.dimensions.some((entry) => entry.id === blocker);
      found.push(finding("unsupported-measurements", stack.id, `Blocked by ${blocker}, which ${exists ? "is resolved" : "does not exist"}.`));
    }
    const says = stack.note.toLowerCase();
    if (!says.includes(blocker.toLowerCase()) && !says.includes("blocked") && !says.includes("unknown")) {
      found.push(finding("unsupported-measurements", stack.id, "Blocked stack does not admit it in its own note."));
    }
  }
  return found;
}

/* 6 --------------------------- missing tolerances ------------------------- */

/** Every critical fit has a nominal and a tolerance per contributor, or a named blocker. */
export function checkMissingTolerances(spec: ProductSpecification): CheckFinding[] {
  const found: CheckFinding[] = [];
  for (const stack of spec.toleranceStacks ?? []) {
    if (stack.contributors.length < 2) found.push(finding("missing-tolerances", stack.id, "A fit needs at least two contributors."));
    if (typeof stack.limit.value !== "number") found.push(finding("missing-tolerances", stack.id, "No limit value."));
    for (const contributor of stack.contributors) {
      if (typeof contributor.nominal !== "number" || Number.isNaN(contributor.nominal)) {
        found.push(finding("missing-tolerances", stack.id, `${contributor.name} has no nominal.`));
      }
      if (contributor.tolerance === null && !contributor.blockedBy) {
        found.push(finding("missing-tolerances", stack.id, `${contributor.name} has no tolerance and names no blocker.`));
      }
      if (contributor.tolerance !== null && contributor.tolerance < 0) {
        found.push(finding("missing-tolerances", stack.id, `${contributor.name} has a negative tolerance.`));
      }
    }
    const recomputed = buildToleranceStack(stack).computed;
    if (JSON.stringify(recomputed) !== JSON.stringify(stack.computed)) {
      found.push(finding("missing-tolerances", stack.id, "Stored result is not the computed one."));
    }
    if (recomputed.verdict === "fail") found.push(finding("missing-tolerances", stack.id, "A failed stack is published."));
  }
  return found;
}

/* 7 ------------------------------- electrical ------------------------------ */

/** Nets, contacts and supply figures agree with the blocks and the wiring sheet. */
export function checkElectrical(spec: ProductSpecification, sheets: DrawingSheet[]): CheckFinding[] {
  const found: CheckFinding[] = [];
  const blocks = new Map(spec.electrical.blocks.map((block) => [block.id, block]));
  const parts = new Set(spec.components.map((entry) => entry.ref));
  for (const net of spec.electrical.nets) {
    if (!blocks.has(net.from)) found.push(finding("electrical", net.id, `Starts at ${net.from}, which is not a block.`));
    for (const to of net.to) if (!blocks.has(to)) found.push(finding("electrical", net.id, `Ends at ${to}, which is not a block.`));
    if (net.to.length === 0) found.push(finding("electrical", net.id, "Net goes nowhere."));
  }
  const ids = spec.electrical.nets.map((net) => net.id);
  if (new Set(ids).size !== ids.length) found.push(finding("electrical", "nets", "Two nets share an id."));
  for (const block of spec.electrical.blocks) {
    if (!parts.has(block.part)) found.push(finding("electrical", block.id, `Sits on ${block.part}, which is not a component.`));
    if (!block.rail) found.push(finding("electrical", block.id, "No supply rail."));
  }
  const load = spec.electrical.blocks.reduce((sum, block) => sum + block.currentMa, 0);
  if (Math.abs(load - spec.electrical.power.loadMa) > 1) {
    found.push(finding("electrical", "power", `Blocks sum to ${load} mA, the budget says ${spec.electrical.power.loadMa} mA.`));
  }
  const usable = spec.electrical.power.usableFraction ?? 1;
  if (usable <= 0 || usable > 1) found.push(finding("electrical", "power", `Usable fraction ${usable} is not between 0 and 1.`));
  const runtime = (spec.electrical.power.batteryMah * usable) / Math.max(load, 1);
  if (Math.abs(runtime - spec.electrical.power.runtimeH) > 0.06) {
    found.push(
      finding("electrical", "power", `Runtime ${spec.electrical.power.runtimeH} h is not ${runtime.toFixed(2)} h from ${spec.electrical.power.batteryMah} mAh × ${usable} at ${spec.electrical.power.loadMa} mA.`),
    );
  }
  const wiring = sheets.filter((sheet) => sheet.view === "wiring");
  if (wiring.length !== 1) found.push(finding("electrical", "sheets", `${wiring.length} wiring sheets for one product.`));
  else {
    const drawn = new Set(wiring[0].callouts.map((callout) => callout.ref));
    for (const block of spec.electrical.blocks) {
      if (!drawn.has(block.part)) found.push(finding("electrical", wiring[0].id, `Block ${block.id} (${block.part}) is on no callout.`));
    }
  }
  return found;
}

/* 8 ------------------------------- structural ------------------------------ */

/**
 * Every load figure cites the item that carries it. A pull test of "100 N" with
 * no part named is a number with no owner: nobody knows whether the chain, the
 * bail or the seam is being pulled.
 */
export function checkStructural(spec: ProductSpecification): CheckFinding[] {
  const found: CheckFinding[] = [];
  const rows: Array<{ where: string; text: string }> = [
    ...spec.tests.map((test) => ({ where: test.id, text: `${test.name}. ${test.criterion} ${test.method} ${test.failsWhen}` })),
    ...spec.components.map((component) => ({ where: component.ref, text: component.note })),
    ...spec.risks.map((risk, index) => ({ where: `risk ${index + 1}`, text: risk })),
    ...spec.wearability.sizing.map((row) => ({ where: `sizing ${row.size}`, text: row.note })),
  ];
  for (const row of rows) {
    if (!FORCE.test(row.text)) continue;
    if (!PART_REF.test(row.text)) found.push(finding("structural", row.where, "Quotes a force but names no item that carries it."));
  }
  /* A mass figure in prose must be a sum the bill can reproduce. */
  const total = sumMassG(spec.bom);
  const packaged = spec.bom.filter((entry) => entry.massGroup === "packaging").reduce((sum, entry) => sum + lineMassG(entry), 0);
  const worn = Number((total - packaged).toFixed(2));
  if (Math.abs(total - spec.massG) > 0.05) found.push(finding("structural", "mass", `Bill sums to ${total} g, the package states ${spec.massG} g.`));
  if (Math.abs(worn - spec.wornMassG) > 0.05) found.push(finding("structural", "mass", `Worn mass is ${worn} g, the package states ${spec.wornMassG} g.`));
  return found;
}

/* 9 --------------------------- bill on a sheet ----------------------------- */

/**
 * Every bill line must appear on at least one sheet by id. A part that appears
 * only in the bill and the exploded list has no view, no size and no place: the
 * builder cannot find it, and nobody notices until it is missing from the piece.
 */
export function checkBillOnSheet(spec: ProductSpecification, sheets: DrawingSheet[]): CheckFinding[] {
  const out: CheckFinding[] = [];
  const drawn = new Set(sheets.flatMap((sheet) => sheet.callouts.map((entry) => entry.ref)));
  for (const line of spec.bom) {
    if (!drawn.has(line.ref)) {
      out.push(
        finding("bill-on-sheet", line.ref, "bill line appears on no sheet: the drawing set cannot show where it goes"),
      );
    }
  }
  return out;
}

/* 10 -------------------------- computed inputs ------------------------------ */

/**
 * A `computed` row is arithmetic, not a reading. It must cite every input by id,
 * each cited id must exist, and each cited id must appear in the derivation text:
 * an input that is cited but never used is a wrong input, and a wrong input makes
 * the number a guess with a citation stapled to it.
 */
export function checkComputedInputs(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  const dimensionIds = new Set(spec.dimensions.map((dim) => dim.id));
  const partRefs = new Set(spec.components.map((component) => component.ref));
  for (const dim of spec.dimensions) {
    if (dim.basis !== "computed") {
      if (dim.inputs?.length || dim.derivation) {
        out.push(finding("computed-inputs", dim.id, "cites inputs or a derivation but is not labelled computed"));
      }
      continue;
    }
    if (dim.value === null) {
      out.push(finding("computed-inputs", dim.id, "labelled computed with no value"));
    }
    if (!dim.inputs?.length) {
      out.push(finding("computed-inputs", dim.id, "computed with no cited inputs"));
    }
    for (const input of dim.inputs ?? []) {
      if (!dimensionIds.has(input) && !partRefs.has(input)) {
        out.push(finding("computed-inputs", dim.id, `cites ${input}, which is not a dimension or a part`));
      } else if (!(dim.derivation ?? "").includes(input)) {
        out.push(finding("computed-inputs", dim.id, `cites ${input} but never uses it in the derivation`));
      }
    }
    if (!dim.derivation || !/\d/.test(dim.derivation)) {
      out.push(finding("computed-inputs", dim.id, "computed with no arithmetic in the derivation"));
    }
  }
  return out;
}

/* 11 ----------------------------- vest stacks ------------------------------ */

/**
 * A tolerance stack is arithmetic, so it can be recomputed. This checker does
 * that: every stack's stored verdict must equal a fresh build, every contributor
 * must name a real dimension id, and a contributor with no tolerance must stop
 * the stack and name the row that owns the unknown.
 */
export function checkVestStacks(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  const ids = new Set(spec.dimensions.map((dim) => dim.id));
  for (const stack of spec.toleranceStacks ?? []) {
    const fresh = buildToleranceStack(stack).computed;
    const stored = stack.computed;
    if (
      fresh.verdict !== stored.verdict ||
      fresh.nominal !== stored.nominal ||
      fresh.worstCaseMin !== stored.worstCaseMin ||
      fresh.worstCaseMax !== stored.worstCaseMax
    ) {
      out.push(
        finding("vest-stacks", stack.id, `stored result ${stored.verdict} ${stored.nominal} does not match a fresh build ${fresh.verdict} ${fresh.nominal}`),
      );
    }
    const unknown = stack.contributors.filter((entry) => entry.tolerance === null);
    /* The record must not claim a pass while a term is unknown. */
    if (unknown.length > 0 && stored.verdict !== "blocked") {
      out.push(finding("vest-stacks", stack.id, `${unknown.length} contributor(s) have no tolerance but the stack is not blocked`));
    }
    for (const entry of unknown) {
      if (!entry.blockedBy) out.push(finding("vest-stacks", stack.id, `${entry.name} has no tolerance and names no row`));
      else if (!ids.has(entry.blockedBy)) out.push(finding("vest-stacks", stack.id, `blocked by ${entry.blockedBy}, which is not a dimension`));
    }
    if (stored.verdict === "blocked" && !stored.blockedBy) {
      out.push(finding("vest-stacks", stack.id, "blocked with no row named"));
    }
    for (const entry of stack.contributors) {
      /* A contributor written in plain words is a description; one written as an
         id is a citation, and a citation must resolve. */
      const looksLikeId = /^(dim-|d-v-|PN-|V-)/.test(entry.name);
      if (looksLikeId && !ids.has(entry.name) && !spec.components.some((part) => part.ref === entry.name)) {
        out.push(finding("vest-stacks", stack.id, `contributor ${entry.name} is not a dimension id`));
      }
    }
    if (stack.contributors.length < 2) out.push(finding("vest-stacks", stack.id, "a fit needs at least two contributors"));
  }
  return out;
}

/* 12 ------------------------ requirement coverage -------------------------- */

/**
 * Every stated performance requirement must be proved by a test row, or say in
 * its own note why it cannot be tested. Silence is the one answer refused.
 */
export function checkRequirementCoverage(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  const proved = new Set(spec.tests.flatMap((test) => test.plan?.proves ?? []));
  for (const id of spec.performanceRequirements ?? []) {
    const dimension = spec.dimensions.find((entry) => entry.id === id);
    if (!dimension) {
      out.push(finding("requirement-coverage", id, "listed as a requirement but not in section 2"));
      continue;
    }
    if (proved.has(id)) continue;
    if (/cannot be tested/i.test(dimension.note)) continue;
    out.push(finding("requirement-coverage", id, `${dimension.name}: no test row proves it and the note gives no reason`));
  }
  return out;
}

/* 13 ------------------------ reference ownership -------------------------- */

/**
 * A row read from a reference picture must name the index row that owns it, and
 * that row must exist and own this same dimension. "Seen in the picture" is an
 * owner only when a reader can find the sentence that says what it will be
 * checked against.
 */
export function checkReferenceOwnership(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  for (const dimension of spec.dimensions) {
    if (dimension.ownedBy !== "reference-index") continue;
    const id = dimension.referenceRow;
    if (!id) {
      out.push(finding("reference-ownership", dimension.id, "owned by the reference index but names no row"));
      continue;
    }
    const row = REFERENCE_ROWS.find((entry) => entry.id === id);
    if (!row) out.push(finding("reference-ownership", dimension.id, `names ${id}, which is not in the reference index`));
    else if (row.dimensionId !== dimension.id) {
      out.push(finding("reference-ownership", dimension.id, `names ${id}, which owns ${row.dimensionId}`));
    }
  }
  for (const row of REFERENCE_ROWS) {
    const dimension = spec.dimensions.find((entry) => entry.id === row.dimensionId);
    if (dimension && dimension.ownedBy !== "reference-index") {
      out.push(finding("reference-ownership", row.id, `owns ${row.dimensionId}, which does not claim the reference index`));
    }
    if (!row.checkedAgainst || row.checkedAgainst.trim().length < 20) {
      out.push(finding("reference-ownership", row.id, "does not say what it is checked against"));
    }
  }
  return out;
}

/* 14 --------------------------- panel envelope ---------------------------- */

/**
 * A part that must be moulded in one shot has to fit the process. If its flat
 * size is bigger than the published envelope, it must be segmented into enough
 * pieces that each one fits. A panel that cannot be made is not a drawing
 * problem, so this is a blocker, not a note.
 */
export function checkPanelEnvelope(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  const envelope = spec.processEnvelope;
  if (!envelope) return out;
  for (const part of spec.components) {
    if (!part.flatMm) continue;
    const { width, height } = part.flatMm;
    const fits = width <= envelope.widthMm && height <= envelope.heightMm;
    if (fits) continue;
    const needed = Math.ceil(width / envelope.widthMm) * Math.ceil(height / envelope.heightMm);
    const pieces = part.segments ?? 1;
    if (pieces < needed) {
      out.push(
        finding(
          "panel-envelope",
          part.ref,
          `flat ${width} x ${height} mm exceeds the ${envelope.widthMm} x ${envelope.heightMm} mm ${envelope.process} envelope and is made in ${pieces} piece(s); it needs a ${Math.ceil(width / envelope.widthMm)} x ${Math.ceil(height / envelope.heightMm)} grid, ${needed} pieces`,
        ),
      );
    }
    if (!envelope.source || envelope.source.trim().length < 20) {
      out.push(finding("panel-envelope", part.ref, "the envelope has no source that can be read"));
    }
    const line = spec.bom.find((entry) => entry.ref === part.ref);
    if (line) {
      if (line.pieces !== pieces) {
        out.push(
          finding(
            "panel-envelope",
            part.ref,
            `the bill line says ${line.pieces ?? 1} piece(s) but the part is cast in ${pieces}`,
          ),
        );
      }
      if ((line.cavities ?? 1) < pieces) {
        out.push(
          finding(
            "panel-envelope",
            part.ref,
            `the bill line claims ${line.cavities ?? 1} cavities for a part cast in ${pieces} pieces`,
          ),
        );
      }
    }
  }
  return out;
}

/* 18 ------------------------------- line basis ------------------------------ */

/**
 * A line with no components is not a price, it is a wish. Such a line must be
 * marked `unquoted`, must carry no money, and must stay out of the priced
 * total. A verified line must have every component read at a source.
 */
export function checkLineBasis(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  for (const line of spec.bom) {
    const hasParts = Boolean(line.price && line.price.length > 0);
    if (!hasParts && line.costBasis !== "unquoted") {
      out.push(
        finding(
          "line-basis",
          line.ref,
          `has no components and is marked ${line.costBasis}; a line with no parts must be unquoted`,
        ),
      );
    }
    if (line.costBasis === "unquoted" && line.unitCostAud !== 0) {
      out.push(finding("line-basis", line.ref, `is unquoted but carries A$${line.unitCostAud.toFixed(2)}`));
    }
    if (line.costBasis === "verified") {
      for (const part of line.price ?? []) {
        if (part.basis !== "verified" || !part.source) {
          out.push(finding("line-basis", line.ref, `is verified but "${part.label}" is not`));
        }
      }
    }
  }
  const figures = priceFigures(spec);
  if (Math.abs(figures.unquotedAud) > 0.005) {
    out.push(finding("line-basis", spec.id, `unquoted lines carry A$${figures.unquotedAud.toFixed(2)} between them`));
  }
  if (Math.abs(figures.pricedAud - spec.costAud) > 0.005) {
    out.push(
      finding(
        "line-basis",
        spec.id,
        `priced lines sum to A$${figures.pricedAud.toFixed(2)} but costAud states A$${spec.costAud.toFixed(2)}`,
      ),
    );
  }
  return out;
}

/* 19 ---------------------------- catalogue basis --------------------------- */

/**
 * A catalogue part is something anyone can buy today. It must be verified
 * against a listing, or say in its own row why no listing becomes a price.
 * Silence is not allowed: a catalogue line with no price and no reason is a
 * guess waiting to happen.
 */
export function checkCatalogueBasis(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  for (const line of spec.bom) {
    if (line.kind !== "catalogue") continue;
    if (line.costBasis === "verified") {
      for (const part of line.price ?? []) {
        if (!part.source || !part.checkedOn) {
          out.push(finding("catalogue-basis", line.ref, `is verified but "${part.label}" names no source or date`));
        }
      }
      continue;
    }
    const reason = (line.note.match(/Unquoted: ([\s\S]*?)\. No supplier price/) ?? [])[1] ?? "";
    if (reason.trim().length < 40) {
      out.push(
        finding(
          "catalogue-basis",
          line.ref,
          `is a catalogue part with no listing and no reason; a catalogue line must be verified or say why it cannot be`,
        ),
      );
    }
  }
  return out;
}

/* 20 ------------------------------ variants -------------------------------- */

/**
 * Two builds, one parts list. The value build must be generated from the same
 * rows as the current build, and every part it swaps must name the requirement
 * it still meets. A cheaper part with no requirement named is a cost cut.
 */
export function checkVariantBasis(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  const current = buildVariant(spec, "current");
  const value = buildVariant(spec, "value");
  if (current.rows.length !== spec.bom.length || value.rows.length !== spec.bom.length) {
    out.push(finding("variant-basis", spec.id, "a variant does not carry one row per bill line"));
  }
  const refs = spec.bom.map((entry) => entry.ref).join(",");
  if (current.rows.map((row) => row.ref).join(",") !== refs) {
    out.push(finding("variant-basis", spec.id, "the current build does not follow the bill order"));
  }
  if (value.rows.map((row) => row.ref).join(",") !== refs) {
    out.push(finding("variant-basis", spec.id, "the value build does not follow the bill order"));
  }
  const known = new Set([...spec.dimensions.map((entry) => entry.id), ...spec.tests.map((entry) => entry.id)]);
  for (const row of value.rows) {
    if (!row.changed) continue;
    if (!row.requirement) {
      out.push(finding("variant-basis", row.ref, "is swapped in the value build but names no requirement"));
    } else if (!known.has(row.requirement)) {
      out.push(finding("variant-basis", row.ref, `names ${row.requirement}, which is not a dimension or a test`));
    }
  }
  if (Math.abs(value.pricedAud - value.rows.reduce((sum, row) => sum + row.lineAud, 0)) > 0.005) {
    out.push(finding("variant-basis", spec.id, "the value build total is not the sum of its rows"));
  }
  return out;
}

/* 16 ------------------------------ line totals ----------------------------- */

/** 9 px is the smallest type that reads on a 390 px wide phone at arm's length. */
export const PHONE_WIDTH_PX = 390;
export const PHONE_MIN_TEXT_PX = 9;

/**
 * A line total is the sum of its own components. No total is fixed first and
 * filled with a residual afterwards: a component with no arithmetic is a plug,
 * and a plug is not allowed in a total. The package total is checked the same
 * way against the bill.
 */
export function checkLineTotals(spec: ProductSpecification): CheckFinding[] {
  const out: CheckFinding[] = [];
  for (const line of spec.bom) {
    if (!line.price || line.price.length === 0) continue;
    const sum = Math.round(line.price.reduce((total, part) => total + part.aud, 0) * 100) / 100;
    if (Math.abs(sum - line.unitCostAud) > 0.005) {
      out.push(
        finding(
          "line-total",
          line.ref,
          `states A$${line.unitCostAud.toFixed(2)} but its components sum to A$${sum.toFixed(2)}`,
        ),
      );
    }
    for (const part of line.price) {
      if (part.basis === "verified" && !part.source) {
        out.push(finding("line-total", line.ref, `"${part.label}" is verified but names no source`));
      }
      if (part.basis === "estimate" && !(part.arithmetic && part.arithmetic.trim().length >= 10)) {
        out.push(finding("line-total", line.ref, `"${part.label}" is an estimate with no arithmetic, so it is a plug`));
      }
    }
  }
  const total = Math.round(spec.bom.reduce((sum, entry) => sum + entry.unitCostAud * entry.qty, 0) * 100) / 100;
  if (Math.abs(total - spec.costAud) > 0.005) {
    out.push(finding("line-total", spec.id, `bill lines sum to A$${total.toFixed(2)} but costAud states A$${spec.costAud.toFixed(2)}`));
  }
  return out;
}

/* 17 --------------------------- phone legibility --------------------------- */

/**
 * Heru reads on a phone. A sheet whose key labels fall below 9 px at 390 px is
 * not readable there, whatever it looks like on a desk. Such a sheet must carry
 * a read card: `<id>-read.svg`, drawn at 800 px with no type below 20 px, which
 * is 9.75 px at 390 px.
 */
export function checkPhoneLegibility(sheets: DrawingSheet[]): CheckFinding[] {
  const out: CheckFinding[] = [];
  for (const sheet of sheets) {
    const canvas = sheet.canvasWidth ?? 1240;
    const key = sheet.keyTextPx ?? 9;
    const rendered = Math.round(((key * PHONE_WIDTH_PX) / canvas) * 100) / 100;
    if (rendered >= PHONE_MIN_TEXT_PX) continue;
    if (!sheet.readCard) {
      out.push(
        finding(
          "phone-legibility",
          sheet.id,
          `key text is ${key} px on a ${canvas} px canvas, which is ${rendered} px at ${PHONE_WIDTH_PX} px, and the sheet has no read card`,
        ),
      );
    }
  }
  return out;
}

/* 15 -------------------------- change propagation -------------------------- */

export type DimensionBaseline = Record<string, number | null>;

/**
 * When a row that others cite changes value, every row that cites it has to
 * change too, in the same commit. A value that moves alone is the start of a
 * package that contradicts itself. `DIMENSION_BASELINE` is the memory of the
 * last accepted values; this checker compares the tree to it and names the row
 * that was left behind.
 */
export function checkChangePropagation(
  spec: ProductSpecification,
  baseline: DimensionBaseline = DIMENSION_BASELINE,
): CheckFinding[] {
  const out: CheckFinding[] = [];
  const known = new Set(spec.dimensions.map((dim) => dim.id));
  const changed = new Set<string>();

  for (const dim of spec.dimensions) {
    if (!(dim.id in baseline)) {
      out.push(finding("change-propagation", dim.id, "has no baseline value, so a change to it cannot be seen"));
      continue;
    }
    if (baseline[dim.id] !== dim.value) changed.add(dim.id);
  }

  const dependents = new Map<string, string[]>();
  for (const dim of spec.dimensions) {
    for (const input of dim.inputs ?? []) {
      if (!known.has(input)) continue;
      dependents.set(input, [...(dependents.get(input) ?? []), dim.id]);
    }
  }

  for (const id of changed) {
    for (const dependent of dependents.get(id) ?? []) {
      if (changed.has(dependent)) continue;
      const row = spec.dimensions.find((dim) => dim.id === dependent)!;
      out.push(
        finding(
          "change-propagation",
          dependent,
          `cites ${id}, which moved from ${baseline[id]} to ${spec.dimensions.find((dim) => dim.id === id)!.value}, but this row still holds ${row.value}`,
        ),
      );
    }
  }
  return out;
}

/* 21 --------------------------- the quote set ------------------------------ */

/**
 * The unquoted lines. Every one needs a pack, every pack names a drawing and its
 * hash, and a line only leaves the unquoted pile when the tracker holds a shop,
 * a reply date and a price. A price with no reply date is a guess.
 */
export function checkQuoteSet(
  spec: ProductSpecification,
  tracker: QuoteRow[] = QUOTE_TRACKER,
  index: RfqIndexEntry[] = RFQ_INDEX,
): CheckFinding[] {
  const out: CheckFinding[] = [];
  const open = spec.bom.filter((line) => line.costBasis === "unquoted");

  for (const line of open) {
    const pack = index.find((entry) => entry.ref === line.ref);
    if (!pack) {
      out.push(finding("quote-set", line.ref, "is unquoted but has no RFQ pack"));
      continue;
    }
    if (pack.drawings.length === 0) {
      out.push(finding("quote-set", line.ref, "has a pack that names no drawing"));
    }
    for (const drawing of pack.drawings) {
      if (!drawing.file) {
        out.push(finding("quote-set", line.ref, `names drawing ${drawing.id} with no file`));
      }
      if (!/^[0-9a-f]{64}$/.test(drawing.sha256)) {
        out.push(finding("quote-set", line.ref, `names drawing ${drawing.file} with no SHA-256`));
      }
    }

    const row = tracker.find((entry) => entry.ref === line.ref);
    if (!row) {
      out.push(finding("quote-set", line.ref, "is unquoted but has no tracker row"));
      continue;
    }
    if (row.pack !== pack.file) {
      out.push(finding("quote-set", line.ref, `names pack ${row.pack}, but the pack is ${pack.file}`));
    }
    if (row.priceAud !== null && !row.replyOn) {
      out.push(finding("quote-set", line.ref, "holds a price but no reply date; a price with no date is a guess"));
    }
    if (row.priceAud !== null && !row.shop) {
      out.push(finding("quote-set", line.ref, "holds a price but names no shop"));
    }
    if (row.state === "closed") {
      if (!row.shop) {
        out.push(finding("quote-set", line.ref, "is closed with no shop; a line cannot leave the unquoted pile on its own"));
      }
      if (!row.replyOn) {
        out.push(finding("quote-set", line.ref, "is closed with no reply date"));
      }
      if (row.priceAud === null) {
        out.push(finding("quote-set", line.ref, "is closed with no price"));
      }
    }
  }

  // The other direction: a closed row means the bill must already say the line is priced.
  for (const row of tracker) {
    if (row.state !== "closed") continue;
    const line = spec.bom.find((entry) => entry.ref === row.ref);
    if (line && line.costBasis === "unquoted") {
      out.push(finding("quote-set", row.ref, "is closed in the tracker, but the bill still calls it unquoted"));
    }
  }

  return out;
}

/** Run every checker, for a one-line gate. */
export function checkPackage(spec: ProductSpecification, sheets: DrawingSheet[], criticalIds: string[]): CheckFinding[] {
  return [
    ...checkDrawingToTable(spec, sheets, criticalIds),
    ...checkBomToAssembly(spec),
    ...checkCounts(spec, sheets),
    ...checkEvidenceClasses(spec),
    ...checkUnsupportedMeasurements(spec),
    ...checkMissingTolerances(spec),
    ...checkElectrical(spec, sheets),
    ...checkStructural(spec),
    ...checkBillOnSheet(spec, sheets),
    ...checkComputedInputs(spec),
    ...checkVestStacks(spec),
    ...checkRequirementCoverage(spec),
    ...checkReferenceOwnership(spec),
    ...checkPanelEnvelope(spec),
    ...checkChangePropagation(spec),
    ...checkLineTotals(spec),
    ...checkPhoneLegibility(sheets),
    ...checkLineBasis(spec),
    ...checkCatalogueBasis(spec),
    ...checkVariantBasis(spec),
    ...checkQuoteSet(spec),
  ];
}

export const CHECKER_RULES = [
  "drawing-to-table",
  "bom-to-assembly",
  "counts",
  "evidence-classes",
  "unsupported-measurements",
  "missing-tolerances",
  "electrical",
  "structural",
  "bill-on-sheet",
  "computed-inputs",
  "vest-stacks",
  "requirement-coverage",
  "reference-ownership",
  "panel-envelope",
  "change-propagation",
  "line-total",
  "phone-legibility",
  "line-basis",
  "catalogue-basis",
  "variant-basis",
  "quote-set",
] as const;

export type CheckerRule = (typeof CHECKER_RULES)[number];
