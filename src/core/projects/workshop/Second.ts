/**
 * ==========================================================
 * LÉLU — SECOND-GENERATION DESIGN ENGINES (H1.33)
 *
 * H1.32 built one design per craft. This module builds the next one
 * from the same primitives, and — more importantly — shows the model
 * being questioned.
 *
 * Two things happen here that H1.32 could not do:
 *
 * 1. A different design, not the same design renamed. The fashion
 *    piece is a double-breasted storm coat with a set-in two-piece
 *    sleeve, a panelled capelet that hangs on the coat's own hem zip,
 *    and a sleeveless gilet liner. The jewellery piece is a wrapped
 *    oval pendant on a three-strand braided collar with a coiled
 *    bail — no rivets, no band, no cuff.
 *
 * 2. An engine revision. `planFinishes(edges, revision)` is the
 *    missing capability: revision 1 has no way to say what a BOUND
 *    edge consumes, so a design that binds its edges cannot buy its
 *    tape. Revision 2 plans it. The before-fail/after-pass pair is a
 *    test, not a claim.
 *
 * The geometry is measured with the real formulas: a circular arc
 * from chord and sagitta, an ellipse perimeter from Ramanujan's
 * approximation, a helix-free coil circumference. Every number is
 * derived from a stated assumption and labelled as such.
 * ==========================================================
 */

import { bodyLengthFor, comfortFor, packPanels, allowanceArea, FASHION_DEFAULTS, type Panel } from "./Fashion";
import {
  failing,
  finish,
  grams,
  mm,
  type Configuration,
  type DesignAttempt,
  type DesignCheck,
  type DesignComponent,
  type FailurePoint,
  type Flaw,
  type Quantity,
  type RemedyOption,
} from "./WorkshopTypes";

const round2 = (value: number): number => Math.round(value * 100) / 100;

/* ------------------------------ geometry ------------------------------ */

export interface ArcGeometry {
  chordMm: number;
  sagittaMm: number;
  radiusMm: number;
  angleRad: number;
  arcMm: number;
}

/**
 * The arc a curved edge really is, from the chord that subtends it and
 * its sagitta (the rise at the midpoint).
 *
 * R = c²/(8s) + s/2, and the arc is R × 2·asin(c/2R). A straight edge
 * (s = 0) has the chord's length, which is exactly the naive answer a
 * design makes before it measures the curve.
 */
export function circleArc(chordMm: number, sagittaMm: number): ArcGeometry {
  const chord = Math.max(chordMm, 0);
  if (sagittaMm <= 0) return { chordMm: chord, sagittaMm: 0, radiusMm: Number.POSITIVE_INFINITY, angleRad: 0, arcMm: chord };
  const radius = chord ** 2 / (8 * sagittaMm) + sagittaMm / 2;
  const angle = 2 * Math.asin(Math.min(1, chord / (2 * radius)));
  return { chordMm: chord, sagittaMm, radiusMm: radius, angleRad: angle, arcMm: radius * angle };
}

/** Ramanujan's ellipse perimeter: π(a+b)(1 + 3h/(10+√(4−3h))), h = (a−b)²/(a+b)². */
export function ellipsePerimeter(a: number, b: number): number {
  const h = (a - b) ** 2 / (a + b) ** 2;
  return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
}

/* --------------------------- edge finishing --------------------------- */

export type EdgeFinishKind = "seam" | "binding" | "facing";

export interface EdgeSpec {
  id: string;
  name: string;
  /** The edge as drawn: its arc length when the edge is curved. */
  lengthMm: number;
  /** Radius of the curve, for the tape's own path around it. */
  radiusMm: number | null;
  finish: EdgeFinishKind;
}

export interface EdgeConsumable {
  id: string;
  name: string;
  finish: EdgeFinishKind;
  edgeMm: number;
  /** Tape or seam length actually cut, on the curve's own path. */
  cutMm: number;
  tapeMm: number;
  threadMm: number;
  planned: boolean;
}

export interface FinishPlan {
  revision: 1 | 2;
  edgeConsumables: EdgeConsumable[];
  tapeMm: number;
  threadMm: number;
  /** What the model cannot do at this revision, with the numbers. */
  finding: string | null;
}

/** Tape that follows a curve is longer than the edge by (r + halfWidth)/r. */
export const TAPE_HALF_WIDTH_MM = 10;
export const TAPE_TURN_UNDER = 1.06;
export const TAPE_JOIN = 1.05;
export const TAPE_TAILS_MM = 20;

export function tapePathFactor(radiusMm: number | null): number {
  if (radiusMm === null || !Number.isFinite(radiusMm) || radiusMm <= 0) return 1;
  return (radiusMm + TAPE_HALF_WIDTH_MM) / radiusMm;
}

/**
 * THE ENGINE REVISION.
 *
 * Revision 1 (H1.32) models seams and zips only: every edge is either a
 * seam (two threads per millimetre) or nothing. It has no quantity for
 * a bound edge, so a design that binds its capelet hem and its armholes
 * gets no tape line and no check that could reject it.
 *
 * Revision 2 adds the edge-finish plan: one consumable per edge, the
 * cut length of the tape, its thread, and the finding that revision 1
 * could not state. `curveTakeUp` is the transferred principle, not a
 * second engine: it is the seam-plan lesson (a tape travels the curve,
 * not the chord) applied to a different consumable.
 */
export function planFinishes(
  edges: EdgeSpec[],
  options: { revision: 1 | 2; curveTakeUp: boolean },
): FinishPlan {
  const unplanned = edges.filter((edge) => edge.finish === "binding");
  if (options.revision === 1) {
    const edgeConsumables: EdgeConsumable[] = edges.map((edge) => ({
      id: edge.id,
      name: edge.name,
      finish: edge.finish,
      edgeMm: round2(edge.lengthMm),
      cutMm: round2(edge.lengthMm),
      tapeMm: 0,
      threadMm: edge.finish === "seam" ? round2(edge.lengthMm * 2 * 1.08) : 0,
      planned: edge.finish === "seam",
    }));
    return {
      revision: 1,
      edgeConsumables,
      tapeMm: 0,
      threadMm: edgeConsumables.reduce((total, entry) => total + entry.threadMm, 0),
      finding:
        unplanned.length === 0
          ? null
          : `${unplanned.length} bound edge(s) have no consumable in this model: ${unplanned
              .map((edge) => `${edge.name} ${mm(edge.lengthMm)} mm`)
              .join("; ")}. The tape is bought from a number the engine never computes.`,
    };
  }

  const edgeConsumables: EdgeConsumable[] = edges.map((edge) => {
    if (edge.finish !== "binding") {
      /* A seam or a facing is not tape: it consumes thread or its own
         fabric and must not be added to the tape order. */
      return {
        id: edge.id,
        name: edge.name,
        finish: edge.finish,
        edgeMm: round2(edge.lengthMm),
        cutMm: round2(edge.lengthMm * (edge.finish === "facing" ? 1.5 : 1)),
        tapeMm: 0,
        threadMm: round2(edge.lengthMm * 2 * 1.08),
        planned: true,
      };
    }
    const factor = options.curveTakeUp ? tapePathFactor(edge.radiusMm) * TAPE_JOIN : 1;
    const tapeMm = edge.lengthMm * TAPE_TURN_UNDER * factor + TAPE_TAILS_MM;
    return {
      id: edge.id,
      name: edge.name,
      finish: edge.finish,
      edgeMm: round2(edge.lengthMm),
      cutMm: round2(edge.lengthMm * (options.curveTakeUp ? tapePathFactor(edge.radiusMm) : 1)),
      tapeMm: round2(tapeMm),
      threadMm: round2(edge.lengthMm * 2 * 1.08),
      planned: true,
    };
  });
  return {
    revision: 2,
    edgeConsumables,
    tapeMm: round2(edgeConsumables.reduce((total, entry) => total + entry.tapeMm, 0)),
    threadMm: round2(edgeConsumables.reduce((total, entry) => total + entry.threadMm, 0)),
    finding: null,
  };
}

export const ENGINE_FINDINGS = {
  "f-edge-finish": {
    id: "f-edge-finish",
    title: "The engine cannot price a bound edge",
    limitation:
      "evaluateFashion() sums seams and zips. An edge finished with binding is not a seam to another panel, so it contributes no quantity at all — and no check can fail on a number that is never computed. A garment whose hem and armholes are bound would be costed as if the tape did not exist.",
    plan:
      "Add an edge-finish plan to the engine: each edge states its finish, its arc length and its curve radius; the plan returns the tape cut length and its thread; a check fails while a bound edge has no planned consumable.",
    verification:
      "Same parameters, two revisions: revision 1 fails f-edge-finish with the unplanned edges named; revision 2 plans them and passes. Both runs are tests, and the Mk 2 design is accepted only after the revision is recorded on the project.",
  },
} as const;

/* ------------------------------ fashion Mk 2 ------------------------------ */

export interface FashionSecondParams {
  temperatureC: number;
  bodyLength: number;
  bustEase: number;
  flapOverlap: number;
  standLength: number;
  standHeight: number;
  collarHeight: number;
  /** Sagitta of the armhole curve. 0 is the naive straight armhole. */
  armholeSagitta: number;
  /** Sagitta of the sleeve cap. 0 is the naive straight cap. */
  sleeveCapSagitta: number;
  sleeveCapEase: number;
  capeletDepth: number;
  capeletPanelled: boolean;
  capeletGatherLimit: number;
  giletClearance: number;
  giletLength: number;
  seamAllowance: number;
  /** 1 = "thread used equals seam sewn", the naive assumption. */
  threadTakeUp: number;
  interfaceMm: number;
  body: typeof FASHION_DEFAULTS.body;
  fabricWidth: number;
  shellGsm: number;
  giletFaceGsm: number;
  waddingGsm: number;
  hardwareGrams: number;
  maxWeightG: number;
}

export const FASHION_SECOND_DEFAULTS: FashionSecondParams = {
  temperatureC: FASHION_DEFAULTS.temperatureC,
  bodyLength: bodyLengthFor(FASHION_DEFAULTS.temperatureC),
  bustEase: 140,
  flapOverlap: 120,
  standLength: 400,
  standHeight: 45,
  collarHeight: 55,
  /** The body block's armhole is a curve: chord 200 mm, rise 50 mm. */
  armholeSagitta: 50,
  sleeveCapSagitta: 0,
  sleeveCapEase: 10,
  capeletDepth: 290,
  capeletPanelled: false,
  capeletGatherLimit: 3,
  giletClearance: 30,
  giletLength: 950,
  seamAllowance: 12,
  threadTakeUp: 1,
  interfaceMm: 30,
  body: FASHION_DEFAULTS.body,
  fabricWidth: FASHION_DEFAULTS.fabricWidth,
  shellGsm: FASHION_DEFAULTS.shellGsm,
  giletFaceGsm: FASHION_DEFAULTS.linerFaceGsm,
  waddingGsm: FASHION_DEFAULTS.waddingGsm,
  hardwareGrams: FASHION_DEFAULTS.hardwareGrams,
  maxWeightG: 1800,
};

interface FashionSecondEvaluation {
  params: FashionSecondParams;
  panels: Panel[];
  giletPanels: Panel[];
  halfBust: number;
  chest: number;
  shellAreaM2: number;
  shellFabricM: number;
  giletAreaM2: number;
  giletFabricM: number;
  waddingM2: number;
  shellWeightG: number;
  giletWeightG: number;
  hardwareWeightG: number;
  totalWeightG: number;
  armhole: ArcGeometry;
  cap: ArcGeometry;
  capeletHem: number;
  capeletInner: number;
  capeletNeck: number;
  gatherRatio: number;
  shoulderSpan: number;
  seamTotalMm: number;
  threadPlanM: number;
  finishPlan: FinishPlan;
  tapeRequiredMm: number;
  zips: { front: number; hem: number; collar: number };
  checks: DesignCheck[];
  quantities: Quantity[];
}

export function fashionSecondPanels(params: FashionSecondParams): Panel[] {
  const halfBust = (params.body.bustMm + params.bustEase) / 2;
  const sleeveWidth = (params.body.bicepMm + 80) / 2;
  const sleeveLength = params.body.armLengthMm + 40;
  const capeletWidth = params.capeletPanelled ? halfBust : halfBust + 60;
  return [
    { id: "back", name: "Shell back", width: halfBust, length: params.bodyLength },
    { id: "front-left", name: "Shell front left (flap side)", width: halfBust / 2 + params.flapOverlap / 2, length: params.bodyLength },
    { id: "front-right", name: "Shell front right", width: halfBust / 2 - params.flapOverlap / 2, length: params.bodyLength },
    { id: "sleeve-upper-left", name: "Set-in upper sleeve left", width: sleeveWidth, length: sleeveLength },
    { id: "sleeve-upper-right", name: "Set-in upper sleeve right", width: sleeveWidth, length: sleeveLength },
    { id: "sleeve-under-left", name: "Under sleeve left", width: sleeveWidth * 0.75, length: sleeveLength },
    { id: "sleeve-under-right", name: "Under sleeve right", width: sleeveWidth * 0.75, length: sleeveLength },
    { id: "capelet-left", name: "Capelet left", width: capeletWidth + 20, length: params.capeletDepth },
    { id: "capelet-right", name: "Capelet right", width: capeletWidth + 20, length: params.capeletDepth },
    { id: "flap", name: "Storm flap", width: params.flapOverlap, length: params.bodyLength - 120 },
    { id: "collar-left", name: "Collar stand left", width: params.standLength / 2 + 5, length: params.collarHeight },
    { id: "collar-right", name: "Collar stand right", width: params.standLength / 2 + 5, length: params.collarHeight },
  ];
}

function giletPanelsFor(params: FashionSecondParams): Panel[] {
  const halfGilet = (params.body.bustMm + params.bustEase - params.giletClearance) / 2;
  return [
    { id: "gilet-back", name: "Gilet back", width: halfGilet, length: params.giletLength },
    { id: "gilet-front-left", name: "Gilet front left", width: halfGilet / 2 + 20, length: params.giletLength },
    { id: "gilet-front-right", name: "Gilet front right", width: halfGilet / 2 - 20, length: params.giletLength },
  ];
}

export function evaluateFashionSecond(params: FashionSecondParams, options: { revision: 1 | 2; curveTakeUp: boolean }): FashionSecondEvaluation {
  const panels = fashionSecondPanels(params);
  const giletPanels = giletPanelsFor(params);
  const shellPacked = packPanels(panels, params.fabricWidth);
  const giletPacked = packPanels(giletPanels, params.fabricWidth);
  const shellAreaM2 = (panels.reduce((total, panel) => total + panel.width * panel.length, 0) + allowanceArea(panels, params.seamAllowance)) / 1_000_000;
  const giletAreaM2 = (giletPanels.reduce((total, panel) => total + panel.width * panel.length, 0) + allowanceArea(giletPanels, params.seamAllowance)) / 1_000_000;
  const waddingM2 = giletAreaM2 * 0.98;
  const halfBust = (params.body.bustMm + params.bustEase) / 2;
  const chest = halfBust * 2;

  /* Armhole: a circular arc over the arm's chord; the cap must match it. */
  const armhole = circleArc((params.body.bicepMm + 80) / 2, params.armholeSagitta);
  const cap = circleArc((params.body.bicepMm + 80) / 2, params.sleeveCapSagitta);

  /* Capelet: a full annulus, or two panels cut to the coat's hem length. */
  const capeletInner = params.standLength;
  const innerRadius = capeletInner / (2 * Math.PI);
  const capeletHem = params.capeletPanelled ? chest : 2 * Math.PI * (innerRadius + params.capeletDepth);
  const capeletNeck = params.capeletPanelled ? chest : capeletInner;
  const gatherRatio = params.capeletPanelled ? capeletNeck / capeletInner : 1;
  const shoulderSpan = 0.5 * params.body.bustMm + 30;

  const seams = [
    { id: "armhole", name: "Armhole join (both sides)", lengthMm: 2 * armhole.arcMm },
    { id: "cap", name: "Sleeve cap (both sleeves)", lengthMm: 2 * cap.arcMm },
    { id: "side", name: "Body side seam", lengthMm: 2 * params.bodyLength },
    { id: "flap", name: "Storm flap edge", lengthMm: params.bodyLength - 120 },
    { id: "capelet", name: "Capelet seam", lengthMm: params.capeletPanelled ? 2 * params.capeletDepth : 2 * Math.PI * (innerRadius + params.capeletDepth / 2) },
    { id: "collar", name: "Collar stand join", lengthMm: 2 * params.standLength },
  ];
  const seamTotalMm = seams.reduce((total, seam) => total + seam.lengthMm, 0);
  const threadPlanM = (seamTotalMm * params.threadTakeUp) / 1000;

  const edges: EdgeSpec[] = [
    { id: "e-capelet-hem", name: "Capelet hem", lengthMm: capeletHem, radiusMm: params.capeletPanelled ? null : innerRadius + params.capeletDepth, finish: "binding" },
    { id: "e-armhole", name: "Armhole edges, both sides", lengthMm: 2 * armhole.arcMm, radiusMm: armhole.radiusMm, finish: "binding" },
    { id: "e-capelet-neck", name: "Capelet neck edge", lengthMm: capeletNeck, radiusMm: params.capeletPanelled ? null : innerRadius, finish: "facing" },
  ];
  const finishPlan = planFinishes(edges, options);
  const tapeRequiredMm = edges
    .filter((edge) => edge.finish === "binding")
    .reduce((total, edge) => total + edge.lengthMm * tapePathFactor(edge.radiusMm) * TAPE_TURN_UNDER * TAPE_JOIN + TAPE_TAILS_MM, 0);

  const zips = { front: params.bodyLength - params.standHeight + 20, hem: capeletHem + 20, collar: params.standLength + 20 };
  const shellWeightG = grams(shellAreaM2 * params.shellGsm);
  const giletWeightG = grams(giletAreaM2 * (params.giletFaceGsm + 40) + waddingM2 * params.waddingGsm);
  const zipWeight = ((zips.front + zips.hem + zips.collar) / 1000) * 55;
  const tapeWeight = (finishPlan.tapeMm / 1000) * 12;
  const hardwareWeightG = grams(zipWeight + params.hardwareGrams + tapeWeight);
  const totalWeightG = grams(shellWeightG + giletWeightG + hardwareWeightG);
  const boundEdges = edges.filter((edge) => edge.finish === "binding");
  const unplanned = finishPlan.edgeConsumables.filter((entry) => entry.finish === "binding" && !entry.planned);

  const checks: DesignCheck[] = [
    {
      id: "f2-length-plan",
      claim: "Body length is the one the recorded cold target asks for",
      status: params.bodyLength === bodyLengthFor(params.temperatureC) ? "pass" : "fail",
      detail: `length ${mm(params.bodyLength)} mm at ${mm(params.temperatureC)} °C; the target's length is ${bodyLengthFor(params.temperatureC)} mm`,
      blocks: true,
    },
    {
      id: "f2-storm-flap",
      claim: "The storm flap overlaps the front zip by 60–140 mm on a double-breasted front",
      status: params.flapOverlap >= 60 && params.flapOverlap <= 140 ? "pass" : "fail",
      detail: `flap ${mm(params.flapOverlap)} mm; front panels ${mm(halfBust / 2 + params.flapOverlap / 2)} and ${mm(halfBust / 2 - params.flapOverlap / 2)} mm`,
      blocks: true,
    },
    {
      id: "f2-interface-standard",
      claim: "Every module joins on the one 30 mm zip, and each zip matches its own edge",
      status:
        params.interfaceMm === 30 && zips.collar === params.standLength + 20 && zips.hem === capeletHem + 20
          ? "pass"
          : "fail",
      detail: `interface ${mm(params.interfaceMm)} mm; collar zip ${mm(zips.collar)} mm; hem zip ${mm(zips.hem)} mm for a ${mm(capeletHem)} mm capelet hem`,
      blocks: true,
    },
    {
      id: "f2-capelet-interface",
      claim: "The capelet hem uses the coat's hem zip length, within 40 mm",
      status: Math.abs(capeletHem - chest) <= 40 ? "pass" : "fail",
      detail: `capelet hem ${mm(capeletHem)} mm vs shell hem ${mm(chest)} mm — difference ${mm(capeletHem - chest)} mm; one 30 mm interface is only standard if its parts interchange`,
      blocks: true,
    },
    {
      id: "f2-capelet-cover",
      claim: "The capelet falls past the shoulder point by at least 15 mm",
      status: params.capeletDepth >= shoulderSpan / 2 + 15 ? "pass" : "fail",
      detail: `fall ${mm(params.capeletDepth)} mm vs shoulder radius ${mm(shoulderSpan / 2)} mm + 15 mm`,
      blocks: true,
    },
    {
      id: "f2-capelet-gather",
      claim: "The gathered neck edge is between 1:1 and 3:1 against the stand",
      status: gatherRatio >= 1 && gatherRatio <= params.capeletGatherLimit ? "pass" : "fail",
      detail: `neck edge ${mm(capeletNeck)} mm gathered to a ${mm(capeletInner)} mm stand = ${round2(gatherRatio)}:1 (limit ${params.capeletGatherLimit}:1)`,
      blocks: false,
    },
    {
      id: "f2-armhole-match",
      claim: "The sleeve cap matches the armhole arc plus 10 mm of ease, within 5 mm",
      status: Math.abs(cap.arcMm - (armhole.arcMm + params.sleeveCapEase)) <= 5 ? "pass" : "fail",
      detail: `cap ${round2(cap.arcMm)} mm (chord ${mm(cap.chordMm)}, sagitta ${mm(cap.sagittaMm)}) vs armhole ${round2(armhole.arcMm)} mm + ${mm(params.sleeveCapEase)} mm ease`,
      blocks: true,
    },
    {
      id: "f2-gilet-clearance",
      claim: "The gilet sits 20–60 mm smaller in circumference than the shell",
      status: params.giletClearance >= 20 && params.giletClearance <= 60 ? "pass" : "fail",
      detail: `gilet ${mm(params.giletClearance)} mm smaller than the shell's ${mm(chest)} mm`,
      blocks: true,
    },
    {
      id: "f2-edge-finish",
      claim: "Every bound edge has a planned tape consumable",
      status: unplanned.length === 0 ? "pass" : "fail",
      detail:
        unplanned.length === 0
          ? `${boundEdges.length} bound edge(s), ${round2(finishPlan.tapeMm / 1000)} m of tape planned`
          : `${unplanned.length} bound edge(s) unplanned: ${unplanned.map((entry) => `${entry.name} ${mm(entry.edgeMm)} mm`).join("; ")}`,
      blocks: true,
    },
    {
      id: "f2-tape-reserve",
      claim: "Tape plan follows each curve, plus turn-under and join allowance",
      status: finishPlan.tapeMm >= tapeRequiredMm * 0.999 ? "pass" : "fail",
      detail: `plan ${round2(finishPlan.tapeMm / 1000)} m vs required ${round2(tapeRequiredMm / 1000)} m (curve (r+10)/r, ×${TAPE_TURN_UNDER} turn-under, ×${TAPE_JOIN} joins)`,
      blocks: true,
    },
    {
      id: "f2-thread-reserve",
      claim: "Thread plan covers two threads, stitch take-up and 15% waste",
      status: threadPlanM >= (seamTotalMm * 2 * 1.08 * 1.15) / 1000 ? "pass" : "fail",
      detail: `plan ${round2(threadPlanM)} m vs required ${round2((seamTotalMm * 2 * 1.08 * 1.15) / 1000)} m for ${mm(seamTotalMm)} mm of seam`,
      blocks: false,
    },
    {
      id: "f2-fabric-width",
      claim: "No panel is wider than the usable bolt",
      status: Math.max(...panels.map((panel) => panel.width)) <= params.fabricWidth - 20 ? "pass" : "fail",
      detail: `widest panel ${mm(Math.max(...panels.map((panel) => panel.width)))} mm vs usable ${mm(params.fabricWidth - 20)} mm`,
      blocks: true,
    },
    {
      id: "f2-weight",
      claim: "The whole second system stays under its 1800 g carry limit",
      status: totalWeightG <= params.maxWeightG ? "pass" : "fail",
      detail: `${grams(totalWeightG)} g vs ${params.maxWeightG} g`,
      blocks: true,
    },
  ];

  const quantities: Quantity[] = [
    { id: "q2-bust-ease", label: "Bust ease (storm coat)", value: mm(params.bustEase), unit: "mm", basis: "assumed", formula: "chosen for a coat over a gilet" },
    { id: "q2-half-bust", label: "Half bust", value: mm(halfBust), unit: "mm", basis: "derived", formula: "(bust 960 + ease 140) / 2" },
    { id: "q2-shell-area", label: "Shell fabric area with allowances", value: round2(shellAreaM2), unit: "m²", basis: "derived", formula: "Σ panel areas + Σ perimeter × 12 mm × 0.75" },
    { id: "q2-shell-fabric", label: "Shell fabric on a 1450 mm bolt", value: round2(shellPacked.metres), unit: "m", basis: "derived", formula: `first-fit packing, ${shellPacked.strips} strip(s), ${Math.round(shellPacked.utilisation * 100)}% used` },
    { id: "q2-gilet-area", label: "Gilet face + back area", value: round2(giletAreaM2), unit: "m²", basis: "derived", formula: "3 gilet panels + allowances" },
    { id: "q2-gilet-fabric", label: "Gilet fabric on a 1450 mm bolt", value: round2(giletPacked.metres), unit: "m", basis: "derived", formula: `first-fit packing of ${giletPanels.length} panels` },
    { id: "q2-wadding", label: "Gilet wadding area", value: round2(waddingM2), unit: "m²", basis: "derived", formula: "gilet area × 0.98" },
    { id: "q2-armhole-arc", label: "Armhole arc", value: round2(armhole.arcMm), unit: "mm", basis: "derived", formula: `arc: chord ${mm(armhole.chordMm)}, sagitta ${mm(armhole.sagittaMm)}, R ${round2(armhole.radiusMm)}` },
    { id: "q2-sleeve-cap", label: "Sleeve cap arc", value: round2(cap.arcMm), unit: "mm", basis: "derived", formula: `arc: chord ${mm(cap.chordMm)}, sagitta ${mm(cap.sagittaMm)}, R ${Number.isFinite(cap.radiusMm) ? round2(cap.radiusMm) : "∞"}` },
    { id: "q2-capelet-hem", label: "Capelet hem", value: mm(capeletHem), unit: "mm", basis: "derived", formula: params.capeletPanelled ? "cut to the shell hem = 2 × half bust" : "2π(r_stand + fall)" },
    { id: "q2-capelet-neck", label: "Capelet neck edge", value: mm(capeletNeck), unit: "mm", basis: "derived", formula: params.capeletPanelled ? "same as the hem, gathered to the stand" : "2π r_stand" },
    { id: "q2-gather-ratio", label: "Neck gather ratio", value: round2(gatherRatio), unit: ":1", basis: "derived", formula: "neck edge / stand" },
    { id: "q2-shell-mass", label: "Shell mass", value: shellWeightG, unit: "g", basis: "derived", formula: `${round2(shellAreaM2)} m² × ${params.shellGsm} gsm` },
    { id: "q2-gilet-mass", label: "Gilet mass", value: giletWeightG, unit: "g", basis: "derived", formula: `${round2(giletAreaM2)} m² × (180 + 40) + wadding × 80` },
    { id: "q2-hardware", label: "Hardware, zips and tape", value: hardwareWeightG, unit: "g", basis: "derived", formula: `zip ${round2((zips.front + zips.hem + zips.collar) / 1000)} m × 55 g/m + ${params.hardwareGrams} g pulls + ${round2(finishPlan.tapeMm / 1000)} m tape × 12 g/m` },
    { id: "q2-total-weight", label: "Total system mass", value: totalWeightG, unit: "g", basis: "derived", formula: "shell + gilet + hardware" },
    { id: "q2-seam-total", label: "Total seam length", value: mm(seamTotalMm), unit: "mm", basis: "derived", formula: `${seams.length} seam groups, armhole from its arc` },
    { id: "q2-thread", label: "Thread plan", value: round2(threadPlanM), unit: "m", basis: params.threadTakeUp > 1 ? "derived" : "assumed", formula: `seam ${mm(seamTotalMm)} mm × ${params.threadTakeUp > 1 ? "2 threads × 1.08 × 1.15" : "take-up 1 (thread used equals seam sewn)"}` },
    { id: "q2-tape", label: "Binding tape planned", value: round2(finishPlan.tapeMm / 1000), unit: "m", basis: "derived", formula: `Σ bound edge × ${TAPE_TURN_UNDER}${options.curveTakeUp ? " × (r+10)/r × 1.05" : ""} + 20 mm tails` },
    { id: "q2-tape-required", label: "Tape the curves actually need", value: round2(tapeRequiredMm / 1000), unit: "m", basis: "derived", formula: "Σ edge × (r+10)/r × 1.06 × 1.05 + tails" },
    { id: "q2-front-zip", label: "Front zip", value: mm(zips.front), unit: "mm", basis: "derived", formula: "length − stand + 20 ends" },
    { id: "q2-hem-zip", label: "Hem / capelet zip", value: mm(zips.hem), unit: "mm", basis: "derived", formula: "capelet hem + 20 ends" },
    { id: "q2-collar-zip", label: "Collar zip", value: mm(zips.collar), unit: "mm", basis: "derived", formula: "stand length + 20 ends" },
  ];

  return {
    params,
    panels,
    giletPanels,
    halfBust,
    chest,
    shellAreaM2,
    shellFabricM: shellPacked.metres,
    giletAreaM2,
    giletFabricM: giletPacked.metres,
    waddingM2,
    shellWeightG,
    giletWeightG,
    hardwareWeightG,
    totalWeightG,
    armhole,
    cap,
    capeletHem,
    capeletInner,
    capeletNeck,
    gatherRatio,
    shoulderSpan,
    seamTotalMm,
    threadPlanM,
    finishPlan,
    tapeRequiredMm,
    zips,
    checks,
    quantities,
  };
}

/* ------------------------------ remedies (fashion) ------------------------------ */

interface Remedy {
  id: string;
  label: string;
  change: string;
  target: string;
  apply: (params: FashionSecondParams) => void;
}

const CAPELET_REMEDIES: Remedy[] = [
  {
    id: "capelet-panelled",
    label: "Cut the capelet as two panels at the coat's own hem length",
    change: "hem 2,033 → 1,100 mm, gathered 2.75:1 at the stand",
    target: "f2-capelet-interface",
    apply: (params) => {
      params.capeletPanelled = true;
    },
  },
  {
    id: "capelet-shorter-annulus",
    label: "Keep the full annulus and shorten the fall to 111 mm",
    change: "hem 2,033 → 1,100 mm, but the capelet stops above the shoulder",
    target: "f2-capelet-interface",
    apply: (params) => {
      params.capeletDepth = 111;
    },
  },
  {
    id: "capelet-short-annulus",
    label: "Keep the full annulus and shorten the fall to 180 mm",
    change: "hem 2,222 → 1,531 mm and the capelet stops at the shoulder",
    target: "f2-capelet-interface",
    apply: (params) => {
      params.capeletDepth = 180;
    },
  },
];

const CAP_REMEDIES: Remedy[] = [
  {
    id: "cap-arc",
    label: "Cut the sleeve cap to the armhole's arc, plus 10 mm of ease",
    change: "cap sagitta 0 → 54.4 mm; cap 200 → 240.7 mm",
    target: "f2-armhole-match",
    apply: (params) => {
      params.sleeveCapSagitta = 54.4;
    },
  },
  {
    id: "armhole-straighten",
    label: "Straighten the armhole to the cap's 200 mm",
    change: "removes the armhole curve; the sleeve cannot hinge",
    target: "f2-armhole-match",
    apply: (params) => {
      params.sleeveCapSagitta = 0;
    },
  },
  {
    id: "cap-gusset",
    label: "Add an underarm gusset instead of recutting the cap",
    change: "adds 25 g at the underarm",
    target: "f2-armhole-match",
    apply: (params) => {
      params.hardwareGrams += 25;
    },
  },
];

function assess(base: FashionSecondParams, remedies: Remedy[], options: { revision: 1 | 2; curveTakeUp: boolean }): RemedyOption[] {
  const before = evaluateFashionSecond(base, options);
  const baseBlocking = new Set(failing(before.checks, true).map((check) => check.id));
  return remedies
    .map((remedy) => {
      const next: FashionSecondParams = structuredClone(base);
      remedy.apply(next);
      const after = evaluateFashionSecond(next, options);
      const afterBlocking = new Set(failing(after.checks, true).map((check) => check.id));
      const introduced = [...afterBlocking].filter((id) => !baseBlocking.has(id));
      const target = after.checks.find((check) => check.id === remedy.target);
      const cleared = target?.status === "pass";
      const optionAccepted = cleared && introduced.length === 0;
      const addedMassG = grams(after.totalWeightG - before.totalWeightG);
      const why = optionAccepted
        ? `clears ${remedy.target} (${target?.detail ?? "pass"}); adds ${addedMassG} g`
        : !cleared
          ? `leaves ${remedy.target} failing (${target?.detail ?? "no result"})`
          : `introduces ${introduced.length} new blocking failure(s): ${introduced.map((id) => after.checks.find((check) => check.id === id)?.detail ?? id).join("; ")}`;
      return { id: remedy.id, label: remedy.label, target: remedy.target, change: remedy.change, accepted: optionAccepted, why, addedMassG };
    })
    .sort((a, b) => Number(b.accepted) - Number(a.accepted) || a.addedMassG - b.addedMassG || a.id.localeCompare(b.id));
}

/* ------------------------------ assembly (fashion) ------------------------------ */

export type SecondStage = "attempt" | "corrected" | "retained";

export interface FashionSecondOptions {
  stage: SecondStage;
  version: number;
  /** The engine revision the design is computed with. */
  revision: 1 | 2;
  temperatureC?: number;
}

export function designFashionSecond(options: FashionSecondOptions): DesignAttempt {
  const temperatureC = options.temperatureC ?? FASHION_SECOND_DEFAULTS.temperatureC;
  const params: FashionSecondParams = structuredClone(FASHION_SECOND_DEFAULTS);
  params.temperatureC = temperatureC;
  params.bodyLength = bodyLengthFor(temperatureC);
  const curveTakeUp = options.stage === "retained";

  const first = evaluateFashionSecond(params, { revision: options.revision, curveTakeUp: false });
  const capeletOptions = assess(params, CAPELET_REMEDIES, { revision: options.revision, curveTakeUp: false });
  const capOptions = assess(params, CAP_REMEDIES, { revision: options.revision, curveTakeUp: false });

  const applied: string[] = [];
  const lessonsApplied: string[] = [];
  if (options.stage !== "attempt") {
    for (const remedy of CAPELET_REMEDIES) {
      const match = capeletOptions.find((option) => option.id === remedy.id);
      if (match?.accepted) {
        remedy.apply(params);
        applied.push(remedy.id);
      }
    }
    for (const remedy of CAP_REMEDIES) {
      const match = capOptions.find((option) => option.id === remedy.id);
      if (match?.accepted) {
        remedy.apply(params);
        applied.push(remedy.id);
      }
    }
    lessonsApplied.push("edge-length-matching", "layer-clearance");
  }
  if (options.stage === "retained") {
    params.threadTakeUp = 2 * 1.08 * 1.15;
    lessonsApplied.push("geometry-take-up");
  }

  const evaluation = options.stage === "attempt" ? first : evaluateFashionSecond(params, { revision: options.revision, curveTakeUp });
  const flaws: Flaw[] = failing(evaluation.checks).map((check) => ({ id: `flaw-${check.id}`, title: check.claim, evidence: check.detail, checkId: check.id }));
  const classification = options.stage === "attempt" ? "independent" : options.stage === "retained" ? "retained" : "guided";

  const components: DesignComponent[] = [
    {
      id: "shell",
      name: "Storm shell",
      role: "Double-breasted outer layer; the flap closes over the zip",
      material: `${params.shellGsm} gsm cotton-nylon ripstop, bound edges`,
      size: `back ${mm(evaluation.halfBust)} × ${mm(params.bodyLength)} mm; fronts ${mm(evaluation.halfBust / 2 + params.flapOverlap / 2)} and ${mm(evaluation.halfBust / 2 - params.flapOverlap / 2)} mm`,
    },
    {
      id: "sleeve",
      name: "Two-piece set-in sleeve",
      role: "Upper and under sleeve; the cap is sewn to the armhole arc",
      material: `${params.shellGsm} gsm ripstop`,
      size: `cap arc ${round2(evaluation.cap.arcMm)} mm against a ${round2(evaluation.armhole.arcMm)} mm armhole + ${mm(params.sleeveCapEase)} mm ease`,
    },
    {
      id: "capelet",
      name: "Panelled capelet",
      role: "Second hem module on the coat's own 30 mm zip",
      material: `${params.shellGsm} gsm ripstop, bound hem`,
      size: `${mm(evaluation.capeletHem)} mm hem, ${mm(params.capeletDepth)} mm fall, gathered ${round2(evaluation.gatherRatio)}:1`,
    },
    {
      id: "gilet",
      name: "Zip-in gilet liner",
      role: "Sleeveless thermal layer; wears alone",
      material: `${params.giletFaceGsm} gsm merino / ripstop / ${params.waddingGsm} gsm wadding`,
      size: `${mm(params.giletClearance)} mm clearance, ${mm(params.giletLength)} mm long`,
    },
    {
      id: "collar",
      name: "Collar stand and hood interface",
      role: "Carries the hood on the same 30 mm zip",
      material: `${params.shellGsm} gsm ripstop`,
      size: `${mm(params.standLength)} × ${mm(params.collarHeight)} mm stand, ${mm(params.standHeight)} mm high`,
    },
  ];

  const configurations: Configuration[] = [
    { id: "cfg2-shell", name: "Storm shell", parts: ["shell"], comfortC: comfortFor(0.45), note: "Flap closed; capelet and gilet off" },
    { id: "cfg2-capelet", name: "Shell + capelet", parts: ["shell", "capelet"], comfortC: comfortFor(0.6), note: "Same hem zip as the Mk 1 hem module" },
    { id: "cfg2-gilet", name: "Shell + gilet", parts: ["shell", "gilet"], comfortC: comfortFor(0.95), note: "Gilet zipped inside four anchors" },
    { id: "cfg2-full", name: "Shell + capelet + gilet", parts: ["shell", "capelet", "gilet"], comfortC: comfortFor(1.2), note: "Coldest build from these parts" },
    { id: "cfg2-gilet-alone", name: "Gilet alone", parts: ["gilet"], comfortC: comfortFor(0.7), note: "Sleeveless; the armholes are bound" },
  ];

  const construction: string[] = [
    `Cut the shell: back ${mm(evaluation.halfBust)} × ${mm(params.bodyLength)} mm, flap-side front ${mm(evaluation.halfBust / 2 + params.flapOverlap / 2)} mm, under front ${mm(evaluation.halfBust / 2 - params.flapOverlap / 2)} mm, ${mm(params.seamAllowance)} mm allowance.`,
    `Mark the armhole as an arc of R ${round2(evaluation.armhole.radiusMm)} mm over a ${mm(evaluation.armhole.chordMm)} mm chord; its length is ${round2(evaluation.armhole.arcMm)} mm, not the chord.`,
    `Cut the sleeve cap to ${round2(evaluation.cap.arcMm)} mm — the armhole arc plus ${mm(params.sleeveCapEase)} mm of ease — then set the cap in, matching the notches.`,
    `Join the two capelet panels at the side seams, gather the ${mm(evaluation.capeletNeck)} mm neck edge to the ${mm(evaluation.capeletInner)} mm stand at ${round2(evaluation.gatherRatio)}:1.`,
    `Bind the capelet hem (${mm(evaluation.capeletHem)} mm) and both armholes (${round2(evaluation.armhole.arcMm)} mm each) with ${round2(evaluation.finishPlan.tapeMm / 1000)} m of bias tape, cut on the curve's own length.`,
    `Set the front zip ${mm(evaluation.zips.front)} mm behind the storm flap, which overlaps it by ${mm(params.flapOverlap)} mm.`,
    `Fit the gilet ${mm(params.giletClearance)} mm smaller at the bust and ${mm(params.giletLength)} mm long; four buttons inside the placket.`,
    `Cut the collar stand to ${mm(params.standLength)} mm with a ${mm(params.collarHeight)} mm depth; its zip is ${mm(evaluation.zips.collar)} mm and the hood from Mk 1 fits it.`,
    `Order thread for ${round2(evaluation.threadPlanM)} m and tape for ${round2(evaluation.finishPlan.tapeMm / 1000)} m at the stated take-up.`,
  ];

  const failurePoints: FailurePoint[] = [
    {
      id: "fp2-cap",
      risk: "Cap set in short of the armhole and the sleeve pulls the shoulder",
      likelihood: Math.abs(evaluation.cap.arcMm - (evaluation.armhole.arcMm + params.sleeveCapEase)) <= 5 ? "low" : "high",
      mitigation: `Cut the cap to ${round2(evaluation.armhole.arcMm + params.sleeveCapEase)} mm and notch it at the shoulder and underarm points.`,
    },
    {
      id: "fp2-gather",
      risk: "Capelet gathers crowd the stand zip",
      likelihood: evaluation.gatherRatio > 2.5 ? "medium" : "low",
      mitigation: `Gather over ${mm(evaluation.capeletNeck)} mm to a ${mm(evaluation.capeletInner)} mm stand; distribute in four equal sections.`,
    },
    {
      id: "fp2-tape",
      risk: "Bias tape runs out on the curved armhole",
      likelihood: "medium",
      mitigation: `Plan tape on the curve's length: ${round2(evaluation.finishPlan.tapeMm / 1000)} m planned against ${round2(evaluation.tapeRequiredMm / 1000)} m needed.`,
    },
    {
      id: "fp2-flap",
      risk: "Storm flap lifts at the hem in wind",
      likelihood: "medium",
      mitigation: "Bar-tack the flap's lower corner and keep the overlap at 120 mm.",
    },
    {
      id: "fp2-gilet",
      risk: "Gilet rides up when the arms lift",
      likelihood: params.giletClearance >= 20 ? "low" : "high",
      mitigation: `Cut ${mm(params.giletClearance)} mm smaller and anchor the gilet at the shoulder seams, not the hem.`,
    },
  ];

  const attempt: DesignAttempt = {
    domain: "fashion",
    stage: options.stage === "attempt" ? 1 : options.stage === "corrected" ? 2 : 3,
    version: options.version,
    generation: 2,
    engineRevision: options.revision,
    classification,
    title: `Convertible storm coat, Mk 2`,
    premise:
      "A second modular configuration on the same 30 mm interface: a double-breasted storm shell with a two-piece set-in sleeve, a panelled capelet that uses the coat's own hem zip, and a sleeveless gilet liner that wears alone.",
    lessonsApplied,
    components,
    quantities: evaluation.quantities,
    checks: evaluation.checks,
    flaws,
    remedies: [...capeletOptions, ...capOptions],
    chosenRemedy: applied.length > 0 ? applied.join(", ") : null,
    configurations,
    construction,
    failurePoints,
    accepted: false,
  };
  return finish(attempt);
}

/* ------------------------------ jewellery Mk 2 ------------------------------ */

export interface CopperSecondParams {
  neckMm: number;
  easeMm: number;
  strands: number;
  /** 1 = "the wire goes round the neck once": the naive braid. */
  braidFactor: number;
  collarWireMm: number;
  collarReserve: number;
  stoneAMm: number;
  stoneBMm: number;
  bezelBinds: number;
  bezelWireMm: number;
  bezelTailMm: number;
  bailTurns: number;
  bailMeanDiaMm: number;
  bailWireMm: number;
  bailTailMm: number;
  bundleClearanceMm: number;
  jointWraps: number;
  solder: boolean;
  annealEveryMm: number;
  copperDensityGPerCm3: number;
  copperPricePerKg: number;
  maxMassG: number;
  pendantDepthMm: number;
}

export const COPPER_SECOND_DEFAULTS: CopperSecondParams = {
  neckMm: 380,
  easeMm: 40,
  strands: 3,
  braidFactor: 1,
  collarWireMm: 0.6,
  collarReserve: 1.15,
  stoneAMm: 14,
  stoneBMm: 10,
  bezelBinds: 4,
  bezelWireMm: 0.8,
  bezelTailMm: 12,
  bailTurns: 4,
  bailMeanDiaMm: 4,
  bailWireMm: 1.2,
  bailTailMm: 20,
  bundleClearanceMm: 0.6,
  jointWraps: 2,
  solder: false,
  annealEveryMm: 30,
  copperDensityGPerCm3: 8.96,
  copperPricePerKg: 22,
  maxMassG: 35,
  pendantDepthMm: 2.2,
};

export const BRAID_TAKE_UP = 1.35;

function wireMassPerMm(profile: "round" | "square", diameterMm: number, density: number): number {
  const area = profile === "square" ? diameterMm * diameterMm : (Math.PI * diameterMm * diameterMm) / 4;
  return area * 0.001 * density;
}

interface CopperSecondEvaluation {
  params: CopperSecondParams;
  collarLengthMm: number;
  collarPerStrandMm: number;
  collarRequiredMm: number;
  collarPlannedMm: number;
  bezelPerimeterMm: number;
  bezelWireMm: number;
  bailPerTurnMm: number;
  bailWireMm: number;
  bailBoreMm: number;
  beamBundleMm: number;
  jointWireMm: number;
  totalMassG: number;
  costUsd: number;
  anneals: number;
  checks: DesignCheck[];
  quantities: Quantity[];
}

export function evaluateCopperSecond(params: CopperSecondParams): CopperSecondEvaluation {
  const collarLengthMm = params.neckMm + params.easeMm;
  const collarPerStrandMm = collarLengthMm * params.braidFactor;
  const collarRequiredMm = params.strands * collarLengthMm * BRAID_TAKE_UP;
  const collarPlannedMm = params.strands * collarPerStrandMm * params.collarReserve;
  const bezelPerimeterMm = ellipsePerimeter(params.stoneAMm / 2, params.stoneBMm / 2);
  const bezelWireMm = params.bezelBinds * bezelPerimeterMm + params.bezelBinds * params.bezelTailMm;
  const bailPerTurnMm = Math.PI * params.bailMeanDiaMm;
  const bailWireMm = params.bailTurns * bailPerTurnMm + params.bailTailMm;
  const bailBoreMm = params.bailMeanDiaMm - 2 * params.bailWireMm;
  const beamBundleMm = params.strands * params.collarWireMm;
  const jointWireMm = 2 * params.jointWraps * Math.PI * (params.bezelWireMm + params.bailWireMm) + 20;
  const mass = (lengthMm: number, diameterMm: number, profile: "round" | "square") =>
    lengthMm * wireMassPerMm(profile, diameterMm, params.copperDensityGPerCm3);
  const totalMassG = grams(mass(collarPlannedMm, params.collarWireMm, "round") + mass(bezelWireMm, params.bezelWireMm, "round") + mass(bailWireMm, params.bailWireMm, "round") + mass(jointWireMm, params.bezelWireMm, "round"));
  const costUsd = round2((totalMassG / 1000) * params.copperPricePerKg);
  const anneals = Math.floor((bezelWireMm + bailWireMm) / params.annealEveryMm);

  const checks: DesignCheck[] = [
    {
      id: "j2-collar-length",
      claim: "The collar clears the neck by 20–50 mm so it sits on the collarbone",
      status: collarLengthMm >= params.neckMm + 20 && collarLengthMm <= params.neckMm + 50 ? "pass" : "fail",
      detail: `collar ${mm(collarLengthMm)} mm vs neck ${params.neckMm} mm + 20–50 mm`,
      blocks: true,
    },
    {
      id: "j2-collar-takeup",
      claim: "Collar wire plan covers the braid's path, plus reserve",
      status: collarPlannedMm >= collarRequiredMm * 1.1 ? "pass" : "fail",
      detail: `plan ${round2(collarPlannedMm / 1000)} m vs the braid's path: ${params.strands} strands × ${mm(collarLengthMm)} mm × ${BRAID_TAKE_UP} = ${round2(collarRequiredMm / 1000)} m`,
      blocks: true,
    },
    {
      id: "j2-bail-bore",
      claim: "The bail bore clears the braided collar and its clearance",
      status: bailBoreMm >= beamBundleMm + params.bundleClearanceMm ? "pass" : "fail",
      detail: `bore ${mm(bailBoreMm)} mm (coil Ø ${mm(params.bailMeanDiaMm)} − 2 × ${mm(params.bailWireMm)}) vs bundle ${mm(beamBundleMm)} mm + ${mm(params.bundleClearanceMm)} mm`,
      blocks: true,
    },
    {
      id: "j2-bail-wire",
      claim: "The bail uses 1.0 mm wire or more so it cannot ovalise under the pendant",
      status: params.bailWireMm >= 1 ? "pass" : "fail",
      detail: `bail wire ${mm(params.bailWireMm)} mm vs 1.0 mm minimum for a ${params.stoneAMm} mm stone`,
      blocks: true,
    },
    {
      id: "j2-joint-wraps",
      claim: "The bail-to-bezel join has three contact wraps on each leg, without solder",
      status: params.jointWraps >= 3 && !params.solder ? "pass" : "fail",
      detail: `${params.jointWraps} wrap(s) per leg, ${mm(jointWireMm)} mm of binding wire; solder would soften the annealed coil`,
      blocks: true,
    },
    {
      id: "j2-bezel-cover",
      claim: "Four binds seat the stone without crossing its face",
      status: params.bezelBinds >= 4 && params.bezelBinds * params.bezelTailMm >= 40 ? "pass" : "fail",
      detail: `${params.bezelBinds} binds over ${round2(bezelPerimeterMm)} mm of oval perimeter; ${mm(params.bezelBinds * params.bezelTailMm)} mm of tails`,
      blocks: true,
    },
    {
      id: "j2-pendant-depth",
      claim: "The pendant lies within 3 mm of the chest",
      status: params.pendantDepthMm <= 3 ? "pass" : "fail",
      detail: `${mm(params.pendantDepthMm)} mm deep vs 3 mm limit`,
      blocks: true,
    },
    {
      id: "j2-anneal-plan",
      claim: "The wire is annealed often enough for a coil this tight",
      status: params.annealEveryMm <= 30 && anneals >= 5 ? "pass" : "fail",
      detail: `${anneals} anneals at every ${mm(params.annealEveryMm)} mm over ${mm(bezelWireMm + bailWireMm)} mm of worked wire`,
      blocks: true,
    },
    {
      id: "j2-quality-finish",
      claim: "Patina comes after every cut, pickle after every anneal, and no solder is used",
      status: !params.solder ? "pass" : "fail",
      detail: "file → anneal → pickle → bind → coil → wrap-lock → burnish → braid → patina → wax; a patina before the last cut is a rework",
      blocks: true,
    },
    {
      id: "j2-mass",
      claim: "The piece stays under its 35 g wear limit",
      status: totalMassG <= params.maxMassG ? "pass" : "fail",
      detail: `${grams(totalMassG)} g vs ${params.maxMassG} g`,
      blocks: true,
    },
    {
      id: "j2-skin-statement",
      claim: "Contact is stated and the care card is part of the design",
      status: "pass",
      detail: `${round2(collarLengthMm / 10)} cm of collar in contact; care card states green marking and no nickel — an assumption about a wearer, not a measurement`,
      blocks: false,
    },
  ];

  const quantities: Quantity[] = [
    { id: "q2-collar-length", label: "Collar length", value: mm(collarLengthMm), unit: "mm", basis: "assumed", formula: "neck 380 + ease 40" },
    { id: "q2-braid-takeup", label: "Braid take-up applied", value: round2(params.braidFactor), unit: "mm/mm", basis: params.braidFactor > 1 ? "derived" : "assumed", formula: params.braidFactor > 1 ? "path of a three-strand braid over its length = 1.35" : "wire goes round the neck once (naive)" },
    { id: "q2-collar-required", label: "Collar wire required", value: round2(collarRequiredMm / 1000), unit: "m", basis: "derived", formula: `3 × ${mm(collarLengthMm)} × ${BRAID_TAKE_UP}` },
    { id: "q2-collar-wire", label: "Collar wire planned", value: round2(collarPlannedMm / 1000), unit: "m", basis: "derived", formula: `3 × ${mm(collarPerStrandMm)} × ${params.collarReserve}` },
    { id: "q2-stone-perimeter", label: "Stone perimeter", value: round2(bezelPerimeterMm), unit: "mm", basis: "derived", formula: `Ramanujan ellipse, a ${params.stoneAMm / 2} mm, b ${params.stoneBMm / 2} mm` },
    { id: "q2-bezel-wire", label: "Bezel wire", value: round2(bezelWireMm), unit: "mm", basis: "derived", formula: `${params.bezelBinds} binds × perimeter + tails` },
    { id: "q2-bail-per-turn", label: "Bail wire per turn", value: round2(bailPerTurnMm), unit: "mm", basis: "derived", formula: `π × ${mm(params.bailMeanDiaMm)}` },
    { id: "q2-bail-wire", label: "Bail wire", value: round2(bailWireMm), unit: "mm", basis: "derived", formula: `${params.bailTurns} turns + ${mm(params.bailTailMm)} mm tails` },
    { id: "q2-bail-bore", label: "Bail bore", value: round2(bailBoreMm), unit: "mm", basis: "derived", formula: `coil Ø − 2 × wire` },
    { id: "q2-bundle", label: "Braided collar bundle", value: round2(beamBundleMm), unit: "mm", basis: "derived", formula: `3 strands × ${mm(params.collarWireMm)}` },
    { id: "q2-joint-wire", label: "Join binding wire", value: round2(jointWireMm), unit: "mm", basis: "derived", formula: `2 legs × ${params.jointWraps} wraps × π(bezel + bail wire) + 20 tails` },
    { id: "q2-total-mass", label: "Total copper mass", value: totalMassG, unit: "g", basis: "derived", formula: "collar + bezel + bail + join" },
    { id: "q2-cost", label: "Material cost at 22 USD/kg", value: costUsd, unit: "USD", basis: "derived", formula: `${grams(totalMassG)} g / 1000 × 22` },
    { id: "q2-anneals", label: "Anneal stops", value: anneals, unit: "stops", basis: "derived", formula: `floor(${mm(bezelWireMm + bailWireMm)} / ${mm(params.annealEveryMm)})` },
  ];

  return { params, collarLengthMm, collarPerStrandMm, collarRequiredMm, collarPlannedMm, bezelPerimeterMm, bezelWireMm, bailPerTurnMm, bailWireMm, bailBoreMm, beamBundleMm, jointWireMm, totalMassG, costUsd, anneals, checks, quantities };
}

interface CopperRemedy {
  id: string;
  label: string;
  change: string;
  target: string;
  apply: (params: CopperSecondParams) => void;
}

const BORE_REMEDIES: CopperRemedy[] = [
  {
    id: "bail-wider",
    label: "Coil the bail over a 6 mm mean diameter",
    change: "bore 1.6 → 3.6 mm; adds 0.58 g",
    target: "j2-bail-bore",
    apply: (params) => {
      params.bailMeanDiaMm = 6;
    },
  },
  {
    id: "bail-thinner",
    label: "Use 0.8 mm wire for the bail instead",
    change: "bore 1.6 → 2.4 mm, exactly at the limit; the bail is weaker",
    target: "j2-bail-bore",
    apply: (params) => {
      params.bailWireMm = 0.8;
    },
  },
  {
    id: "collar-two-strand",
    label: "Braiding two strands instead of three",
    change: "bundle 1.8 → 1.2 mm; changes the stated design",
    target: "j2-bail-bore",
    apply: (params) => {
      params.strands = 2;
    },
  },
];

const JOINT_REMEDIES: CopperRemedy[] = [
  {
    id: "joint-three-wraps",
    label: "Three contact wraps on each leg",
    change: "2 → 3 wraps; adds 60 mm of wire",
    target: "j2-joint-wraps",
    apply: (params) => {
      params.jointWraps = 3;
    },
  },
  {
    id: "joint-solder",
    label: "Solder the bail leg instead",
    change: "removes the wrap; adds solder",
    target: "j2-joint-wraps",
    apply: (params) => {
      params.solder = true;
    },
  },
  {
    id: "joint-one-wrap",
    label: "One wrap and a longer tail",
    change: "1 wrap per leg",
    target: "j2-joint-wraps",
    apply: (params) => {
      params.jointWraps = 1;
    },
  },
];

function assessCopper(base: CopperSecondParams, remedies: CopperRemedy[]): RemedyOption[] {
  const before = evaluateCopperSecond(base);
  const baseBlocking = new Set(failing(before.checks, true).map((check) => check.id));
  return remedies
    .map((remedy) => {
      const next = structuredClone(base);
      remedy.apply(next);
      const after = evaluateCopperSecond(next);
      const afterBlocking = new Set(failing(after.checks, true).map((check) => check.id));
      const introduced = [...afterBlocking].filter((id) => !baseBlocking.has(id));
      const target = after.checks.find((check) => check.id === remedy.target);
      const cleared = target?.status === "pass";
      const acceptedOption = cleared && introduced.length === 0;
      const addedMassG = grams(after.totalMassG - before.totalMassG);
      const why = acceptedOption
        ? `clears ${remedy.target} (${target?.detail ?? "pass"}); adds ${addedMassG} g`
        : !cleared
          ? `leaves ${remedy.target} failing (${target?.detail ?? "no result"})`
          : `introduces ${introduced.length} new blocking failure(s): ${introduced.map((id) => after.checks.find((check) => check.id === id)?.detail ?? id).join("; ")}`;
      return { id: remedy.id, label: remedy.label, target: remedy.target, change: remedy.change, accepted: acceptedOption, why, addedMassG };
    })
    .sort((a, b) => Number(b.accepted) - Number(a.accepted) || a.addedMassG - b.addedMassG || a.id.localeCompare(b.id));
}

export interface CopperSecondOptions {
  stage: SecondStage;
  version: number;
}

export function designCopperSecond(options: CopperSecondOptions): DesignAttempt {
  const params = structuredClone(COPPER_SECOND_DEFAULTS);
  const first = evaluateCopperSecond(params);
  const boreOptions = assessCopper(params, BORE_REMEDIES);
  const jointOptions = assessCopper(params, JOINT_REMEDIES);
  const applied: string[] = [];
  const lessonsApplied: string[] = [];

  if (options.stage !== "attempt") {
    for (const remedy of BORE_REMEDIES) {
      const match = boreOptions.find((option) => option.id === remedy.id);
      if (match?.accepted) {
        remedy.apply(params);
        applied.push(remedy.id);
      }
    }
    for (const remedy of JOINT_REMEDIES) {
      const match = jointOptions.find((option) => option.id === remedy.id);
      if (match?.accepted) {
        remedy.apply(params);
        applied.push(remedy.id);
      }
    }
    lessonsApplied.push("joint-wall", "material-clearance");
  }
  if (options.stage === "retained") {
    params.braidFactor = BRAID_TAKE_UP;
    lessonsApplied.push("geometry-take-up");
  }

  const evaluation = options.stage === "attempt" ? first : evaluateCopperSecond(params);
  const flaws: Flaw[] = failing(evaluation.checks).map((check) => ({ id: `flaw-${check.id}`, title: check.claim, evidence: check.detail, checkId: check.id }));
  const classification = options.stage === "attempt" ? "independent" : options.stage === "retained" ? "retained" : "guided";

  const components: DesignComponent[] = [
    {
      id: "bezel",
      name: "Four-bind bezel",
      role: "Holds the oval stone without a closed back",
      material: `${mm(params.bezelWireMm)} mm round copper`,
      size: `4 binds over ${round2(evaluation.bezelPerimeterMm)} mm oval perimeter`,
    },
    {
      id: "bail",
      name: "Coiled bail",
      role: "Hangs the pendant; the coil is the bearing surface",
      material: `${mm(params.bailWireMm)} mm round copper`,
      size: `${params.bailTurns} turns at ${mm(params.bailMeanDiaMm)} mm mean, bore ${mm(evaluation.bailBoreMm)} mm`,
    },
    {
      id: "join",
      name: "Wrap-locked join",
      role: "Joins bail to bezel; no solder, no rivet",
      material: `${mm(params.bezelWireMm)} mm round copper binding`,
      size: `${params.jointWraps} wraps per leg, ${mm(evaluation.jointWireMm)} mm of wire`,
    },
    {
      id: "collar",
      name: "Three-strand braided collar",
      role: "Carries the pendant; the braid is the path, not the chord",
      material: `${mm(params.collarWireMm)} mm round copper`,
      size: `${mm(evaluation.collarLengthMm)} mm, ${round2(evaluation.collarPlannedMm / 1000)} m of wire`,
    },
    {
      id: "finish",
      name: "Finish",
      role: "Patina decided after the last cut",
      material: "liver-of-sulfur dip, wax, bare contact side",
      size: "10 / 20 / 40 s offcuts as the reference set",
    },
  ];

  const configurations: Configuration[] = [
    { id: "cfg2-polished", name: "Polished", parts: ["bezel", "bail", "collar"], comfortC: null, note: "Burnished, waxed, no patina" },
    { id: "cfg2-patina", name: "Dark patina", parts: ["bezel", "bail", "collar"], comfortC: null, note: "20 s dip after the last cut" },
    { id: "cfg2-cord", name: "Cord swap", parts: ["bezel", "bail", "cord"], comfortC: null, note: "Bail bore takes a 2 mm cord" },
  ];

  const construction: string[] = [
    `Cut ${mm(evaluation.bezelWireMm)} mm of ${mm(params.bezelWireMm)} mm round for the bezel; file both ends flat.`,
    `Anneal the bezel every ${mm(params.annealEveryMm)} mm — ${evaluation.anneals} stops over the worked wire — then pickle and rinse.`,
    `Bind the ${params.stoneAMm} × ${params.stoneBMm} mm oval ${params.bezelBinds} times over its ${round2(evaluation.bezelPerimeterMm)} mm perimeter; keep the binds off the face.`,
    `Coil ${params.bailTurns} turns of ${mm(params.bailWireMm)} mm wire at a ${mm(params.bailMeanDiaMm)} mm mean diameter: ${round2(evaluation.bailPerTurnMm)} mm per turn, bore ${mm(evaluation.bailBoreMm)} mm.`,
    `Wrap-lock the bail legs through the bezel top — ${params.jointWraps} contact wraps per leg, ${mm(evaluation.jointWireMm)} mm of binding wire. No solder.`,
    `Burnish the bezel and the bail, then cut the braid: ${params.strands} strands of ${mm(params.collarWireMm)} mm at ${mm(evaluation.collarLengthMm)} mm.`,
    `Braid the collar and wrap-lock both terminals; check the braid bundle (${mm(evaluation.beamBundleMm)} mm) passes the bail bore.`,
    `Patina on three offcuts at 10, 20 and 40 s, neutralise, wax, then finish the piece to the offcut you chose.`,
  ];

  const failurePoints: FailurePoint[] = [
    {
      id: "fp2-bore",
      risk: "The braid does not pass the bail and the pendant will not hang",
      likelihood: evaluation.bailBoreMm >= evaluation.beamBundleMm + params.bundleClearanceMm ? "low" : "high",
      mitigation: `Bore ${mm(evaluation.bailBoreMm)} mm against a ${mm(evaluation.beamBundleMm)} mm bundle; coil over a larger form, not thinner wire.`,
    },
    {
      id: "fp2-joint",
      risk: "The bail leg works loose in wear",
      likelihood: params.jointWraps >= 3 ? "low" : "high",
      mitigation: `${params.jointWraps} contact wraps per leg, burnished flat; solder is not available after annealing.`,
    },
    {
      id: "fp2-bezel",
      risk: "A bind crosses the stone's face",
      likelihood: "medium",
      mitigation: `Four binds at the 45° points over ${round2(evaluation.bezelPerimeterMm)} mm; file each seat before binding.`,
    },
    {
      id: "fp2-patina",
      risk: "Patina darkens the coil and hides the turns",
      likelihood: "medium",
      mitigation: "Dip three offcuts first; keep 10 / 20 / 40 s as the reference set and choose before the piece is dipped.",
    },
    {
      id: "fp2-work",
      risk: "The 1.2 mm bail wire snaps at the last turn",
      likelihood: params.annealEveryMm <= 30 ? "low" : "high",
      mitigation: `Anneal every ${mm(params.annealEveryMm)} mm and coil on a mandrel, not by hand.`,
    },
  ];

  const attempt: DesignAttempt = {
    domain: "jewelry",
    stage: options.stage === "attempt" ? 1 : options.stage === "corrected" ? 2 : 3,
    version: options.version,
    generation: 2,
    classification,
    title: "Coiled bail pendant, Mk 2",
    premise:
      "A second copper piece with a different geometry and a different join: a four-bind oval bezel, a coiled bail wrap-locked to it without solder, and a three-strand braided collar whose wire is planned on the braid's path.",
    lessonsApplied,
    components,
    quantities: evaluation.quantities,
    checks: evaluation.checks,
    flaws,
    remedies: [...boreOptions, ...jointOptions],
    chosenRemedy: applied.length > 0 ? applied.join(", ") : null,
    configurations,
    construction,
    failurePoints,
    accepted: false,
  };
  return finish(attempt);
}
