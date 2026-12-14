/**
 * ==========================================================
 * LÉLU — PRODUCT SPECIFICATION PACKAGES (H1.38)
 *
 * H1.37 proved she can read a reference and score herself against it.
 * H1.38 is the harder ask: take two photographs and turn each into a
 * package an engineer could build from — every component, every interface,
 * every tolerance, every test, every stage, every cost.
 *
 * The one rule this file enforces is the label. Nothing in a package may
 * exist without saying what kind of knowledge it is:
 *
 *   observed              seen in the reference photograph
 *   inferred              follows from what was seen
 *   proposed               chosen by this design, not by the reference
 *   requires-measurement  nobody knows yet, and here is how to find out
 *
 * A dimension with no basis, a test with no pass condition, a bill of
 * materials whose lines do not add up, or an assembly step that names a
 * part the component register does not contain, is a defect. The
 * validator below finds them, so a package can be checked instead of
 * believed.
 * ==========================================================
 */

import type { FlagshipId } from "./Spec";

/* --------------------------------- labels --------------------------------- */

export type Basis = "observed" | "inferred" | "proposed" | "computed" | "requires-measurement";

export const BASIS_LABEL: Record<Basis, string> = {
  observed: "Directly observed",
  inferred: "Inferred",
  proposed: "Proposed engineering specification",
  computed: "Computed from cited inputs",
  "requires-measurement": "Requires measurement or research",
};

export const BASIS_ORDER: Basis[] = ["observed", "inferred", "proposed", "computed", "requires-measurement"];

/**
 * How an unknown would be settled. A `requires-measurement` row without this
 * is a dead end: it names a hole and no way to fill it.
 */
export interface MeasurementPlan {
  /** Exactly what is measured, in one sentence with no adjectives. */
  quantity: string;
  /** The part or reference it is measured on. */
  part: string;
  /** The instrument or source that produces the number. */
  instrument: string;
  /** How closely it must be known before the value can be used. */
  tolerance: string;
}

/** A number in a package: value, unit, where it came from, and why. */
export interface Dimension {
  id: string;
  name: string;
  /** `null` when the value is unknown and the entry exists to say so. */
  value: number | null;
  unit: string;
  /** Tolerance as a string, e.g. "±0.15". Empty when none is proposed. */
  tolerance: string;
  basis: Basis;
  /** Required when `basis` is `requires-measurement`. */
  measurement?: MeasurementPlan;
  /** Required when `basis` is `computed`: the ids every number in the derivation comes from. */
  inputs?: string[];
  /** Required when `basis` is `computed`: the arithmetic, with its terms named. */
  derivation?: string;
  /**
   * Who answers for this row. `reference-index` means the row is read from a
   * reference picture, and `referenceRow` must name the index row that says what
   * it will be checked against.
   */
  ownedBy?: "reference-index";
  referenceRow?: string;
  note: string;
}

/* -------------------------------- components ------------------------------ */

export interface Component {
  /** Part number, unique in the package. */
  ref: string;
  name: string;
  qty: number;
  /** What it does. One sentence. */
  purpose: string;
  /** How it is made: process, and the shape it is made to. */
  construction: string;
  material: string;
  /** Named interfaces: connectors, fits, bonds, seams. */
  interfaces: string[];
  /** Refs this part cannot be assembled without. */
  dependsOn: string[];
  /** Refs this part physically touches or connects to. */
  connectsTo: string[];
  /**
   * The part's flat pattern at the tool, mm. A panel that must be moulded in one
   * shot has to fit the process envelope; if it does not, `segments` says how
   * many pieces it is made in.
   */
  flatMm?: { width: number; height: number };
  /** Pieces the part is made in. Absent means one. */
  segments?: number;
  basis: Basis;
  note: string;
}

/* --------------------------------- surfaces ------------------------------- */

export interface Surface {
  id: string;
  area: string;
  finish: string;
  colour: string;
  texture: string;
  basis: Basis;
  note: string;
}

/* -------------------------------- fabrication ----------------------------- */

export interface Fabrication {
  id: string;
  part: string;
  method: string;
  /** Pattern, mould or jig this method needs, in plain words. */
  patternOrMould: string;
  equipment: string;
  tolerance: string;
  /** Batch size the method suits. */
  batch: string;
  basis: Basis;
  note: string;
}

export interface AssemblyStep {
  order: number;
  id: string;
  action: string;
  parts: string[];
  method: string;
  tooling: string;
  /** How the operator knows the step is right. */
  check: string;
  /** Tests that run after this step. Stamped from the test plan. */
  testIds?: string[];
  minutes: number;
  risk: string;
}

/* --------------------------------- power ---------------------------------- */

export interface ElectricalBlock {
  id: string;
  name: string;
  role: string;
  part: string;
  /** Bus or net it sits on. */
  interface: string;
  /**
   * The hardware the block lives on, in plain words. `part` is a part number, so
   * a block can be found on the bill; this is the chip or module it describes.
   */
  hardware?: string;
  /** Supply rail, e.g. "3V0". */
  rail: string;
  currentMa: number;
  basis: Basis;
  note: string;
}

export interface Net {
  id: string;
  name: string;
  from: string;
  to: string[];
  signal: string;
  /** Why it matters if this net is wrong. */
  risk: string;
}

export interface PowerBudget {
  batteryMah: number;
  nominalV: number;
  /** Hours at the summed load. */
  runtimeH: number;
  /** Sum of the block currents, mA. */
  loadMa: number;
  /**
   * Fraction of the cell that the runtime figure is allowed to use. A pouch cell
   * run to cutoff is a cell that dies early, so runtime is quoted on the usable
   * part and the fraction is stated instead of being folded into the arithmetic.
   */
  usableFraction?: number;
  note: string;
}

export interface Electrical {
  blocks: ElectricalBlock[];
  nets: Net[];
  power: PowerBudget;
  /** Safety requirements that are not optional. */
  safety: string[];
  thermal: string[];
  connectivity: string;
  basis: Basis;
  note: string;
}

/* ------------------------------- wearability ------------------------------ */

export interface SizingRow {
  size: string;
  /** Body dimension the size is cut for, mm. */
  bodyMm: number;
  /** Finished garment or product dimension, mm. */
  productMm: number;
  massG: number;
  note: string;
}

export interface Wearability {
  sizing: SizingRow[];
  weightDistribution: string;
  contact: string;
  mobility: string;
  durability: string;
  maintenance: string;
  accessibility: string;
  basis: Basis;
  note: string;
}

/* -------------------------------- bill of materials ----------------------- */

/**
 * Mass groups. A single total hides what is worn from what is shipped, and it
 * hides which part of the product is heavy. Every bill line belongs to one of
 * these, so the rollup can say "the gel is half the garment" rather than "the
 * product weighs 900 g".
 */
export type MassGroup =
  | "body"
  | "chain"
  | "fabric"
  | "gel"
  | "electronics"
  | "fixings"
  | "packaging";

export const MASS_GROUP_LABEL: Record<MassGroup, string> = {
  body: "Body and structure",
  chain: "Suspension and chain",
  fabric: "Fabric and carrier",
  gel: "Gel web and moulding",
  electronics: "Electronics and power",
  fixings: "Fixings, seals and adhesives",
  packaging: "Packaging and accessories (not worn)",
};

/**
 * The mass of one bill line, and where it came from.
 *
 * `computed` is arithmetic on nominal geometry and a stated density: the number
 * can be checked. `estimate` is a judgement about a catalogue part. `unknown`
 * is a line nobody can weigh yet, and it must carry a measurement plan and an
 * upper bound, so a total can say "this much, plus at most this much".
 */
export interface MassEntry {
  /** Grams per unit. `null` only when `basis` is `unknown`. */
  massG: number | null;
  basis: "computed" | "estimate" | "unknown";
  group: MassGroup;
  /** How the number was reached, in one sentence. */
  note: string;
  /** Upper bound for an unknown line, grams. */
  maxG?: number;
  /** Required when `basis` is `unknown`. */
  measurement?: MeasurementPlan;
}

/** A per-ref table of masses, merged into a bill so the bill literals stay short. */
export type MassTable = Record<string, MassEntry>;

/**
 * One part of a line's price. A custom part is material plus work, and only one
 * of those can usually be verified: a supplier lists plate by the kilogram, a
 * machine shop quotes a one-off by the hour. Splitting the line keeps the
 * verified part visible instead of hiding it inside a guess.
 */
export interface CostComponent {
  label: string;
  aud: number;
  basis: "verified" | "estimate";
  /** Where the price was seen. Required when `basis` is `verified`. */
  source?: string;
  /** The date the price was read. Required when `basis` is `verified`. */
  checkedOn?: string;
  /** The arithmetic from the source figure to this number. Required when verified. */
  arithmetic?: string;
}

/** One tool, priced as its own row. A tool is bought once; the bill is per garment. */
export interface ToolingRow {
  id: string;
  what: string;
  aud: number;
  basis: "estimate" | "verified";
  /** Cavities the tool carries, when that is what moved the price. */
  cavities?: number;
  /** What the figure was before the design changed, when it moved. */
  previousAud?: number;
  /** What the previous figure assumed. */
  previousAssumption?: string;
  note: string;
}

/** What the assembly costs at a stated rate. */
export interface LabourBasis {
  rateAudPerHour: number;
  /** `published-minimum` means the rate is in a published pay guide, not a shop's quote. */
  basis: "published-minimum" | "estimate";
  source: string;
  assemblyMinutes: number;
  assemblyCostAud: number;
  /** True only when `assemblyCostAud` is already inside `costAud`. */
  includedInCostAud: boolean;
  note: string;
}

export interface BomEntry {
  ref: string;
  name: string;
  qty: number;
  /** What to buy, as a purchaser would read it. */
  spec: string;
  /** Realistic sourcing class: catalogue, custom, commodity. */
  sourcing: string;
  unitCostAud: number;
  /** `verified` only when a price was seen at a supplier. */
  costBasis: "verified" | "estimate" | "unquoted";
  /** Catalogue parts are bought; custom parts are quoted. */
  kind?: "catalogue" | "custom";
  leadTimeDays: number;
  note: string;
  /** Material and work, when the line has been taken apart. Must sum to `unitCostAud`. */
  price?: CostComponent[];
  /**
   * Cast pieces this one line covers, and the cavities the tool needs for them.
   * A line for a bonded panel must say four, not hide eight castings behind the
   * word "panel".
   */
  pieces?: number;
  cavities?: number;
  /** Grams per unit, from the mass table. */
  massG?: number | null;
  massBasis?: MassEntry["basis"];
  massGroup?: MassGroup;
  massNote?: string;
  massMaxG?: number;
  massMeasurement?: MeasurementPlan;
}

/** Merge a mass table into bill lines. A line with no entry stays unknown, on purpose. */
export function withMass(entries: BomEntry[], table: MassTable): BomEntry[] {
  return entries.map((entry) => {
    const mass = table[entry.ref];
    if (!mass) return entry;
    return {
      ...entry,
      massG: mass.massG,
      massBasis: mass.basis,
      massGroup: mass.group,
      massNote: mass.note,
      massMaxG: mass.maxG,
      massMeasurement: mass.measurement,
    };
  });
}

/** Grams contributed by one bill line: unit mass times quantity. */
export function lineMassG(entry: BomEntry): number {
  if (entry.massG === null || entry.massG === undefined) return 0;
  return entry.massG * entry.qty;
}

/** The mass total of a bill: the only place a total may come from. */
export function sumMassG(bom: BomEntry[]): number {
  return Number(bom.reduce((sum, entry) => sum + lineMassG(entry), 0).toFixed(2));
}

/** Upper bound of the lines nobody can weigh yet. */
export function unknownMassMaxG(bom: BomEntry[]): number {
  return Number(
    bom
      .filter((entry) => (entry.massG === null || entry.massG === undefined) && typeof entry.massMaxG === "number")
      .reduce((sum, entry) => sum + (entry.massMaxG ?? 0) * entry.qty, 0)
      .toFixed(2),
  );
}

export interface MassRollupRow {
  group: MassGroup;
  label: string;
  lines: number;
  grams: number;
  share: number;
}

/** Mass by group, for a document that has to say where the weight is. */
export function massRollup(bom: BomEntry[]): MassRollupRow[] {
  const total = sumMassG(bom);
  const groups: MassGroup[] = ["body", "chain", "fabric", "gel", "electronics", "fixings", "packaging"];
  return groups
    .map((group) => {
      const lines = bom.filter((entry) => entry.massGroup === group);
      const grams = Number(lines.reduce((sum, entry) => sum + lineMassG(entry), 0).toFixed(2));
      return {
        group,
        label: MASS_GROUP_LABEL[group],
        lines: lines.length,
        grams,
        share: total === 0 ? 0 : Number(((grams / total) * 100).toFixed(1)),
      };
    })
    .filter((row) => row.lines > 0);
}

/* ------------------------------ tolerance stacks --------------------------- */

/** One part of a fit: a nominal size and how far it may move. */
export interface ToleranceContributor {
  name: string;
  nominal: number;
  /** Half-width of the tolerance band, mm. `null` when nobody knows it. */
  tolerance: number | null;
  /** The dimension or measurement row that owns the unknown, when it is unknown. */
  blockedBy?: string;
  basis: Basis;
}

/**
 * A critical fit, worst-cased.
 *
 * The arithmetic is done here and never typed into a document: `nominal` is the
 * sum of the contributors, `worstCaseMin` and `worstCaseMax` add every tolerance
 * in the same direction. A contributor with no tolerance stops the stack, because
 * a stack that assumes a value for an unknown is worse than no stack at all.
 */
export interface ToleranceStack {
  id: string;
  fit: string;
  question: string;
  /** How the contributors combine: `sum` adds them, `clearance` subtracts A from B. */
  mode: "sum" | "clearance";
  contributors: ToleranceContributor[];
  /** What the fit must keep, mm, and which way it must not fail. */
  limit: { description: string; value: number; direction: "at-least" | "at-most" };
  /** Computed by `buildToleranceStack`. */
  computed: {
    nominal: number;
    worstCaseMin: number | null;
    worstCaseMax: number | null;
    margin: number | null;
    verdict: "pass" | "fail" | "blocked";
    blockedBy: string | null;
  };
  /** What was changed because of the result, or why it is blocked. */
  note: string;
}

/**
 * Worst-case a fit. Clearance mode subtracts the first contributor from the
 * second, which is how a bore-to-wire or a cavity-to-stack fit is asked: does B
 * still fit inside A once both are at their worst?
 */
export function buildToleranceStack(stack: ToleranceStack): ToleranceStack {
  const unknown = stack.contributors.find((entry) => entry.tolerance === null);
  const nominal = stack.contributors.reduce((sum, entry, index) => {
    if (stack.mode === "sum") return sum + entry.nominal;
    return index === 0 ? entry.nominal : sum - entry.nominal;
  }, 0);
  const rounded = (value: number) => Number(value.toFixed(3));
  if (unknown) {
    return {
      ...stack,
      computed: {
        nominal: rounded(nominal),
        worstCaseMin: null,
        worstCaseMax: null,
        margin: null,
        verdict: "blocked",
        blockedBy: unknown.blockedBy ?? unknown.name,
      },
    };
  }
  const band = stack.contributors.reduce((sum, entry) => sum + Math.abs(entry.tolerance ?? 0), 0);
  const worstCaseMin = rounded(nominal - band);
  const worstCaseMax = rounded(nominal + band);
  const against = stack.limit.direction === "at-least" ? worstCaseMin : worstCaseMax;
  const margin = rounded(stack.limit.direction === "at-least" ? against - stack.limit.value : stack.limit.value - against);
  return {
    ...stack,
    computed: {
      nominal: rounded(nominal),
      worstCaseMin,
      worstCaseMax,
      margin,
      verdict: margin >= 0 ? "pass" : "fail",
      blockedBy: null,
    },
  };
}

/** Build every stack in a package, so a document can print only computed numbers. */
export function buildToleranceStacks(stacks: ToleranceStack[]): ToleranceStack[] {
  return stacks.map(buildToleranceStack);
}

/* ---------------------------------- tests --------------------------------- */

export interface TestSpec {
  id: string;
  name: string;
  type: "functional" | "durability" | "safety" | "manufacturing";
  /** The measurable condition. No adjective without a number. */
  criterion: string;
  method: string;
  equipment: string;
  /** What counts as failure. */
  failsWhen: string;
  basis: Basis;
  /** The plan row: what is measured, with what, and where it stands. */
  plan?: TestPlanRow;
}

/** A number with a tolerance and a direction. No test row is complete without one. */
export interface Acceptance {
  value: number;
  tolerance: number;
  unit: string;
  direction: "at-least" | "at-most" | "within";
}

export type TestStatus = "not started" | "blocked" | "passed";

/**
 * One row of the manufacturing and QC plan. A row is a plan, never a result:
 * `passed` needs an evidence file that exists, and nothing here has one.
 */
export interface TestPlanRow {
  id: string;
  /** The failure this test guards against, in plain words. */
  guards: string;
  method: string;
  instrument: string;
  /** What the instrument needs before its number means anything. */
  calibration: string;
  sampleSize: number;
  acceptance: Acceptance;
  /** Dimension ids, fit ids or bill refs this test proves. */
  proves: string[];
  /** The assembly step this test runs after. */
  afterStep: string;
  status: TestStatus;
  /** Set only when status is `blocked`: the row that stops it. */
  blockerId?: string;
  /** Set only when status is `passed`: the file that proves it. */
  evidencePath?: string;
}

/** Attach the plan rows to the tests they describe. */
export function withTestPlan(tests: TestSpec[], plan: TestPlanRow[]): TestSpec[] {
  const byId = new Map(plan.map((entry) => [entry.id, entry]));
  return tests.map((test) => {
    const entry = byId.get(test.id);
    return entry ? { ...test, plan: entry } : test;
  });
}

/** Stamp each assembly step with the test it triggers, if any. */
export function withTestSteps(steps: AssemblyStep[], plan: TestPlanRow[]): AssemblyStep[] {
  const byStep = new Map<string, string[]>();
  for (const entry of plan) {
    const list = byStep.get(entry.afterStep) ?? [];
    list.push(entry.id);
    byStep.set(entry.afterStep, list);
  }
  return steps.map((step) => {
    const ids = byStep.get(step.id);
    return ids ? { ...step, testIds: ids } : step;
  });
}

/* --------------------------------- planning -------------------------------- */

export interface StagePlan {
  id: string;
  name: string;
  weeks: number;
  deliverables: string[];
  dependencies: string[];
  resources: string[];
  /** The gate: what must be true before the next stage starts. */
  exitCriterion: string;
}

export interface StandardRef {
  id: string;
  code: string;
  title: string;
  appliesTo: string;
  /** `cited` when the source was read for this package; `to-verify` otherwise. */
  status: "cited" | "to-verify";
  source: string;
}

/* --------------------------------- package -------------------------------- */

export interface ProductSpecification {
  id: FlagshipId;
  title: string;
  /** One paragraph: what this product is and what it must do. */
  summary: string;
  /** The reference inputs this package was built from. */
  references: string[];
  /** Decorative or functional: the honest answer, with the reason. */
  productClass: string;
  dimensions: Dimension[];
  surfaces: Surface[];
  components: Component[];
  fabrication: Fabrication[];
  assembly: AssemblyStep[];
  electrical: Electrical;
  wearability: Wearability;
  bom: BomEntry[];
  tests: TestSpec[];
  stages: StagePlan[];
  standards: StandardRef[];
  /** What is still unknown, each with the measurement that would settle it. */
  openQuestions: string[];
  risks: string[];
  /** Critical fits, worst-cased. Optional: a product with no stack says nothing. */
  toleranceStacks?: ToleranceStack[];
  /**
   * Dimension ids that state a performance requirement rather than a geometry.
   * Each must be proved by a test row, or its own note must say why it cannot be
   * tested. A requirement with no test is a gap, not a feature.
   */
  performanceRequirements?: string[];
  /**
   * The largest flat part a process can make in one piece, with its source. A
   * part bigger than this must be segmented, and the checker enforces it.
   */
  processEnvelope?: { widthMm: number; heightMm: number; process: string; source: string };
  /** Tools, each priced on its own. Not part of the per-unit bill. */
  tooling?: ToolingRow[];
  /** What the assembly costs at a stated rate, and whether the bill carries it. */
  labour?: LabourBasis;
  /** Mass groups this product must account for. */
  requiredMassGroups?: MassGroup[];
  /** Assembled mass from the bill of materials, grams. Never typed: a sum. */
  massG: number;
  /** Mass worn on the body, grams: the total less packaging. */
  wornMassG: number;
  /** Upper bound of the bill lines whose mass nobody can weigh yet. */
  massUnknownMaxG: number;
  /** Money, AUD, sum of the priced lines only. Unquoted lines are not in it. */
  costAud: number;
  /** Parts with a verified price. */
  verifiedPrices: number;
  /** Price components whose figure was read at a source, across the whole bill. */
  verifiedCostComponents: number;
}

/** The four figures a priced package has to keep apart. */
export interface PriceFigures {
  /** Lines whose every component was read at a source. */
  verifiedAud: number;
  verifiedLines: number;
  /** Lines that are a sum of material and process time at the stated rate. */
  estimatedAud: number;
  estimatedLines: number;
  /** verified + estimated. This is the only total the package may call a price. */
  pricedAud: number;
  /** Lines with no supplier price. They carry no money. */
  unquotedCount: number;
  unquotedAud: number;
}

export function priceFigures(spec: ProductSpecification): PriceFigures {
  const round = (value: number) => Math.round(value * 100) / 100;
  const lines = spec.bom;
  const of = (basis: BomEntry["costBasis"]) => lines.filter((entry) => entry.costBasis === basis);
  const sum = (entries: BomEntry[]) => round(entries.reduce((total, entry) => total + entry.unitCostAud * entry.qty, 0));
  const verified = of("verified");
  const estimated = of("estimate");
  const unquoted = of("unquoted");
  return {
    verifiedAud: sum(verified),
    verifiedLines: verified.length,
    estimatedAud: sum(estimated),
    estimatedLines: estimated.length,
    pricedAud: round(sum(verified) + sum(estimated)),
    unquotedCount: unquoted.length,
    unquotedAud: sum(unquoted),
  };
}

/* --------------------------------- checking -------------------------------- */

export interface Finding {
  id: string;
  severity: "blocker" | "major" | "minor";
  where: string;
  problem: string;
}

/**
 * Why an `observed` row may not be labelled observed.
 *
 * The label means one thing: the picture shows it. A note that says the number
 * was required, chosen or assumed is the row admitting the label is wrong, and
 * that is exactly how a proposal gets dressed as an observation. Returned as a
 * short reason so the validator can print it, or `null` when the row is sound.
 */
export function observedContradiction(basis: Basis, note: string): string | null {
  if (basis !== "observed") return null;
  const rules: Array<{ pattern: RegExp; why: string }> = [
    {
      pattern: /\b(requir\w*|need\w*|minimum|at least|no fewer than|datasheet|standard)\b[^.]{0,80}\d/i,
      why: "the note says the quantity is required or specified, not seen",
    },
    { pattern: /\b(not visible|not measurable|not shown|unknown|no scale|cannot be (seen|measured))\b/i, why: "the note says the quantity cannot be seen" },
    { pattern: /\b(propos\w*|infer\w*|assum\w*|design choice|this design'?s?)\b/i, why: "the note names another basis for the number" },
    { pattern: /\b(extrapolat\w*|estimated? from)\b/i, why: "the note says the number was worked out, not read" },
  ];
  for (const rule of rules) if (rule.pattern.test(note)) return rule.why;
  return null;
}

const REQUIRED_SECTIONS: Array<{ key: keyof ProductSpecification; label: string }> = [
  { key: "dimensions", label: "Dimensions and proportions" },
  { key: "surfaces", label: "Surfaces, finishes and colours" },
  { key: "components", label: "Component breakdown" },
  { key: "fabrication", label: "Fabrication and tooling" },
  { key: "assembly", label: "Assembly sequence" },
  { key: "electrical", label: "Electrical and electronic specification" },
  { key: "wearability", label: "Wearability and ergonomics" },
  { key: "bom", label: "Bill of materials" },
  { key: "tests", label: "Testing and validation" },
  { key: "stages", label: "Manufacturing and implementation plan" },
  { key: "standards", label: "Standards and references" },
];

/**
 * What a package must contain before anyone may call it a specification.
 * These are structural: they do not judge the design, only whether the
 * paperwork can be acted on.
 */
export function validateSpecification(spec: ProductSpecification): Finding[] {
  const findings: Finding[] = [];
  const add = (severity: Finding["severity"], where: string, problem: string) =>
    findings.push({ id: `v-${findings.length + 1}`, severity, where, problem });

  for (const section of REQUIRED_SECTIONS) {
    const value = spec[section.key];
    const empty = Array.isArray(value) ? value.length === 0 : value === null || value === undefined;
    if (empty) add("blocker", section.label, "Section is empty: nothing to build from, nothing to check.");
  }

  /* Dimensions: a number must carry a basis, a tolerance and a unit. */
  for (const dimension of spec.dimensions) {
    if (!BASIS_LABEL[dimension.basis]) add("blocker", `dimension ${dimension.id}`, "No basis label.");
    if (!dimension.unit) add("major", `dimension ${dimension.id}`, "No unit.");
    if (dimension.value !== null && !dimension.tolerance) add("minor", `dimension ${dimension.id}`, "No tolerance proposed.");
    if (dimension.value === null && dimension.basis !== "requires-measurement") {
      add("major", `dimension ${dimension.id}`, "Value is null but the basis is not 'requires-measurement'.");
    }
    if (dimension.value !== null && dimension.basis === "requires-measurement") {
      add("major", `dimension ${dimension.id}`, "A value is given for something labelled unknown: pick one story.");
    }
    /* An unknown must say what to measure, on what, with what, to what tolerance. */
    if (dimension.basis === "requires-measurement") {
      const plan = dimension.measurement;
      if (!plan) {
        add("blocker", `dimension ${dimension.id}`, "Unknown with no measurement plan: nothing says how to settle it.");
      } else {
        for (const field of ["quantity", "part", "instrument", "tolerance"] as const) {
          if (!plan[field] || plan[field].trim().length < 3) {
            add("major", `dimension ${dimension.id}`, `Measurement plan has no ${field}.`);
          }
        }
      }
    }
    /* A label that its own note contradicts is worse than no label. */
    const contradiction = observedContradiction(dimension.basis, dimension.note);
    if (contradiction) add("blocker", `dimension ${dimension.id}`, `Labelled observed, but ${contradiction}.`);
    /* With no scale on the reference, only ratios and counts can be observed. */
    if (dimension.basis === "observed" && !["ratio", "count"].includes(dimension.unit)) {
      add("major", `dimension ${dimension.id}`, `Observed in ${dimension.unit}: an unscaled photograph cannot give that.`);
    }
  }
  for (const surface of spec.surfaces) {
    const contradiction = observedContradiction(surface.basis, surface.note);
    if (contradiction) add("major", `surface ${surface.id}`, `Labelled observed, but ${contradiction}.`);
  }
  for (const component of spec.components) {
    const contradiction = observedContradiction(component.basis, component.note);
    if (contradiction) add("major", `${component.ref}`, `Labelled observed, but ${contradiction}.`);
  }

  /* Components: unique refs, resolvable dependencies, named interfaces. */
  const refs = new Set(spec.components.map((component) => component.ref));
  if (refs.size !== spec.components.length) add("blocker", "components", "Duplicate part numbers.");
  for (const component of spec.components) {
    if (component.interfaces.length === 0) add("major", component.ref, "No interface named: how does it connect?");
    for (const dependency of component.dependsOn) {
      if (dependency === component.ref) continue;
      if (!refs.has(dependency)) add("blocker", component.ref, `Depends on ${dependency}, which is not in the register.`);
    }
    for (const connection of component.connectsTo) {
      if (!refs.has(connection)) add("major", component.ref, `Connects to ${connection}, which is not in the register.`);
    }
    if (component.purpose.length < 10) add("minor", component.ref, "Purpose is too short to be useful.");
  }

  /* Assembly: ordered, every part known, every step has a check. */
  const orders = spec.assembly.map((step) => step.order);
  if (new Set(orders).size !== orders.length) add("blocker", "assembly", "Two steps share an order number.");
  if (Math.min(...orders) !== 1) add("major", "assembly", "The sequence does not start at 1.");
  for (const step of spec.assembly) {
    for (const part of step.parts) {
      if (!refs.has(part)) add("blocker", step.id, `Names part ${part}, which is not in the register.`);
    }
    if (step.check.length < 10) add("major", step.id, "No way for the operator to know the step is right.");
    if (step.minutes <= 0) add("minor", step.id, "No time allowed.");
  }

  /* Bill of materials: total must match its own lines; costs labelled. */
  const bomTotal = spec.bom.reduce((sum, entry) => sum + entry.unitCostAud * entry.qty, 0);
  if (Math.abs(bomTotal - spec.costAud) > 0.05) {
    add("blocker", "bill of materials", `Lines total ${bomTotal.toFixed(2)} but the package reports ${spec.costAud.toFixed(2)}.`);
  }
  const verified = spec.bom.filter((entry) => entry.costBasis === "verified").length;
  if (verified !== spec.verifiedPrices) {
    add("major", "bill of materials", `Package says ${spec.verifiedPrices} verified prices; the lines hold ${verified}.`);
  }
  for (const entry of spec.bom) {
    if (!refs.has(entry.ref)) add("major", entry.ref, "Bill line with no component in the register.");
    if (entry.unitCostAud <= 0 && entry.costBasis !== "unquoted") {
      add("minor", entry.ref, "No cost: even a free sample is a decision.");
    }
    if (entry.price) {
      const sum = Number(entry.price.reduce((total, part) => total + part.aud, 0).toFixed(2));
      if (Math.abs(sum - entry.unitCostAud) > 0.01) {
        add("blocker", entry.ref, `Price parts total ${sum} but the line says ${entry.unitCostAud}.`);
      }
      for (const part of entry.price) {
        if (part.basis !== "verified") continue;
        if (!part.source || !part.checkedOn || !part.arithmetic) {
          add("major", entry.ref, `Verified price part "${part.label}" has no source, date and arithmetic.`);
        }
      }
    }
  }
  const verifiedParts = spec.bom.reduce((total, entry) => total + (entry.price ?? []).filter((part) => part.basis === "verified").length, 0);
  if (verifiedParts !== spec.verifiedCostComponents) {
    add("major", "bill of materials", `Package says ${spec.verifiedCostComponents} verified price parts; the lines hold ${verifiedParts}.`);
  }

  /* Mass: a total is a sum, and an unknown line must say how it will be weighed. */
  const massTotal = sumMassG(spec.bom);
  if (Math.abs(massTotal - spec.massG) > 0.05) {
    add("blocker", "mass", `Bill lines total ${massTotal} g but the package reports ${spec.massG} g.`);
  }
  const unknownMax = unknownMassMaxG(spec.bom);
  if (Math.abs(unknownMax - spec.massUnknownMaxG) > 0.05) {
    add("major", "mass", `Unknown lines allow up to ${unknownMax} g but the package reports ${spec.massUnknownMaxG} g.`);
  }
  const worn = Number((massTotal - spec.bom.filter((entry) => entry.massGroup === "packaging").reduce((sum, entry) => sum + lineMassG(entry), 0)).toFixed(2));
  if (Math.abs(worn - spec.wornMassG) > 0.05) {
    add("major", "mass", `Worn mass is ${worn} g but the package reports ${spec.wornMassG} g.`);
  }
  for (const entry of spec.bom) {
    if (!entry.massGroup) {
      add("blocker", entry.ref, "No mass group: the line cannot be rolled up.");
      continue;
    }
    if (entry.massG === null || entry.massG === undefined) {
      if (entry.massBasis !== "unknown") add("major", entry.ref, "No mass and not marked unknown.");
      if (typeof entry.massMaxG !== "number") add("major", entry.ref, "Unknown mass with no upper bound.");
      const plan = entry.massMeasurement;
      if (!plan || ["quantity", "part", "instrument", "tolerance"].some((field) => !plan[field as keyof MeasurementPlan])) {
        add("major", entry.ref, "Unknown mass with no measurement plan.");
      }
    } else if (entry.massG <= 0) {
      add("minor", entry.ref, "Mass is zero: even a fastener weighs something.");
    }
  }
  for (const group of spec.requiredMassGroups ?? []) {
    if (!spec.bom.some((entry) => entry.massGroup === group)) {
      add("major", "mass", `No line carries the ${group} mass: the rollup would hide it.`);
    }
  }
  for (const stack of spec.toleranceStacks ?? []) {
    if (stack.computed.verdict === "fail") {
      add("blocker", stack.id, `Worst case misses the limit by ${Math.abs(stack.computed.margin ?? 0)} mm and was published anyway.`);
    }
    if (stack.computed.verdict === "blocked" && !stack.computed.blockedBy) {
      add("major", stack.id, "Blocked stack with no row named as the blocker.");
    }
  }

  /* Electrical: nets must point at real blocks, load must sum. */
  const blockIds = new Set(spec.electrical.blocks.map((block) => block.id));
  for (const net of spec.electrical.nets) {
    if (!blockIds.has(net.from)) add("major", net.id, `Net starts at ${net.from}, which is not a block.`);
    for (const to of net.to) {
      if (!blockIds.has(to)) add("major", net.id, `Net ends at ${to}, which is not a block.`);
    }
  }
  const load = spec.electrical.blocks.reduce((sum, block) => sum + block.currentMa, 0);
  if (Math.abs(load - spec.electrical.power.loadMa) > 1) {
    add("blocker", "electrical", `Blocks sum to ${load} mA but the budget says ${spec.electrical.power.loadMa} mA.`);
  }
  if (spec.electrical.power.runtimeH <= 0) add("blocker", "electrical", "No runtime.");
  if (spec.electrical.safety.length === 0) add("blocker", "electrical", "No safety requirement.");

  /* Tests: a criterion with a number, and a failure condition. */
  for (const test of spec.tests) {
    if (!/\d/.test(test.criterion)) add("major", test.id, "Criterion has no measurable number.");
    if (test.failsWhen.length < 10) add("major", test.id, "No failure condition.");
  }
  const types = new Set(spec.tests.map((test) => test.type));
  for (const required of ["functional", "durability", "safety"] as const) {
    if (!types.has(required)) add("blocker", "tests", `No ${required} test is defined.`);
  }

  /* Plan: dependencies must point at earlier stages. */
  const stageIds = new Set(spec.stages.map((stage) => stage.id));
  const seen = new Set<string>();
  for (const stage of spec.stages) {
    for (const dependency of stage.dependencies) {
      if (!stageIds.has(dependency)) add("major", stage.id, `Depends on ${dependency}, which is not a stage.`);
      if (!seen.has(dependency)) add("major", stage.id, `Depends on ${dependency}, which is not earlier in the plan.`);
    }
    if (stage.exitCriterion.length < 20) add("major", stage.id, "No exit criterion: the gate cannot be closed.");
    seen.add(stage.id);
  }

  if (spec.standards.length === 0) add("blocker", "standards", "No standard is named for a product people wear.");
  if (spec.standards.every((standard) => standard.status === "to-verify")) {
    add("minor", "standards", "Every standard is unverified: the list is a to-do, not a reference.");
  }
  if (spec.openQuestions.length === 0) add("major", "open questions", "A package with no open questions is not honest.");
  for (const question of spec.openQuestions) {
    if (!/measure|test|ask|trace|weigh|source|verify|photograph/i.test(question)) {
      add("minor", "open questions", `"${question.slice(0, 40)}…" does not say how it would be settled.`);
    }
  }

  return findings;
}

/** Counts by severity, for a one-line verdict. */
export function findingTally(findings: Finding[]): { blocker: number; major: number; minor: number } {
  return {
    blocker: findings.filter((finding) => finding.severity === "blocker").length,
    major: findings.filter((finding) => finding.severity === "major").length,
    minor: findings.filter((finding) => finding.severity === "minor").length,
  };
}

/** Coverage by basis, so a package can say how much of itself is guesswork. */
export function basisCoverage(spec: ProductSpecification): Record<Basis, number> {
  /* Every basis the type names, including `computed`: a coverage table that
     omits one undercounts the package it describes. */
  const counts: Record<Basis, number> = { observed: 0, inferred: 0, proposed: 0, computed: 0, "requires-measurement": 0 };
  for (const dimension of spec.dimensions) counts[dimension.basis] += 1;
  for (const surface of spec.surfaces) counts[surface.basis] += 1;
  for (const component of spec.components) counts[component.basis] += 1;
  for (const fabrication of spec.fabrication) counts[fabrication.basis] += 1;
  for (const test of spec.tests) counts[test.basis] += 1;
  return counts;
}
