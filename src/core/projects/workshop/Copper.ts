/**
 * ==========================================================
 * LÉLU — COPPER DESIGN ENGINE
 *
 * The jewellery project's authored knowledge says a 3-2-3 weave in
 * 24-gauge wire needs annealing every 30 mm. Useful, and it was
 * written before this project existed.
 *
 * This module designs a piece: a woven copper cuff with a wrapped
 * stone and riveted terminals. It computes the wire the weave actually
 * consumes, the mass of every element from copper's density, the
 * work-hardening plan, the clearance between the stone and the band,
 * and the wall a rivet hole leaves in a 1.5 mm square wire. Then it
 * checks the piece against itself and rejects what does not close.
 *
 * The independent attempt plans the weave wire as "band length ×
 * passes", which is the mistake that looks right until the first cut:
 * the weaving wire does not travel along the band, it zig-zags across
 * it. The validator reports the shortfall in metres. The correction
 * chooses between three candidate fixes by revalidating each one, and
 * the two that would weaken the piece lose on their own numbers.
 * ==========================================================
 */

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

export type WireProfile = "round" | "half-round" | "square";

export interface CopperParams {
  wristMm: number;
  easeMm: number;
  overlapMm: number;
  bandWidthMm: number;
  baseWireMm: number;
  weaveWireMm: number;
  weavePitchMm: number;
  weavePasses: number;
  /** "flat" is the naive assumption: wire used equals band covered. */
  takeUp: "flat" | "path";
  stoneMm: number;
  settingWireMm: number;
  settingRiseMm: number;
  wraps: number;
  rivetMm: number;
  rivetEdgeMm: number;
  /** Solder would soften the annealed weave; this must stay false. */
  solder: boolean;
  annealEveryMm: number;
  reserve: number;
  copperDensityGPerCm3: number;
  copperPricePerKg: number;
  maxMassG: number;
}

export const COPPER_DEFAULTS: CopperParams = {
  wristMm: 170,
  easeMm: 15,
  overlapMm: 10,
  bandWidthMm: 12,
  baseWireMm: 1.5,
  weaveWireMm: 0.6,
  weavePitchMm: 1.1,
  weavePasses: 3,
  takeUp: "flat",
  stoneMm: 10,
  settingWireMm: 0.8,
  settingRiseMm: 1.4,
  wraps: 6,
  rivetMm: 1.0,
  rivetEdgeMm: 3.5,
  solder: false,
  annealEveryMm: 30,
  reserve: 1.15,
  copperDensityGPerCm3: 8.96,
  copperPricePerKg: 22,
  maxMassG: 35,
};

/** Mass of one millimetre of wire, in grams, from the profile area and density. */
export function wireMassPerMm(profile: WireProfile, diameterMm: number, densityGPerCm3: number): number {
  const areaMm2 =
    profile === "square" ? diameterMm * diameterMm : profile === "half-round" ? (Math.PI * diameterMm * diameterMm) / 8 : (Math.PI * diameterMm * diameterMm) / 4;
  /* mm³ per mm × cm³/mm³ × g/cm³ */
  return areaMm2 * 0.001 * densityGPerCm3;
}

interface CopperEvaluation {
  params: CopperParams;
  bandLengthMm: number;
  pathFactor: number;
  weavePerPassMm: number;
  weavePlannedMm: number;
  weaveRequiredMm: number;
  weaveMassG: number;
  baseWireMm: number;
  baseWireMassG: number;
  bindingMm: number;
  bindingMassG: number;
  stoneWrapMm: number;
  stoneWrapMassG: number;
  rivetsMm: number;
  rivetMassG: number;
  totalMassG: number;
  costUsd: number;
  anneals: number;
  checks: DesignCheck[];
  quantities: Quantity[];
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function evaluateCopper(params: CopperParams): CopperEvaluation {
  const bandLengthMm = params.wristMm + params.easeMm + params.overlapMm;
  /*
   * The path the weaving wire takes is physics, not a plan: each crossing is
   * sqrt(pitch² + width²) long while advancing pitch. The plan can ignore it
   * ("flat"), and then it is simply wrong — which is what the reserve check
   * is for. Requirement and plan are therefore computed separately.
   */
  const physicalPathFactor = Math.sqrt(params.weavePitchMm ** 2 + params.bandWidthMm ** 2) / params.weavePitchMm;
  const pathFactor = params.takeUp === "path" ? physicalPathFactor : 1;
  const weavePerPassMm = bandLengthMm * physicalPathFactor;
  const weaveRequiredMm = weavePerPassMm * params.weavePasses;
  const weavePlannedMm = params.takeUp === "path" ? weaveRequiredMm * params.reserve : bandLengthMm * params.weavePasses * params.reserve;

  const weaveMassG = grams(weavePlannedMm * wireMassPerMm("half-round", params.weaveWireMm, params.copperDensityGPerCm3));
  const baseWireMm = 2 * (bandLengthMm + 30);
  const baseWireMassG = grams(baseWireMm * wireMassPerMm("square", params.baseWireMm, params.copperDensityGPerCm3));
  const bindingMm = 2 * bandLengthMm * 1.15 + 30;
  const bindingMassG = grams(bindingMm * wireMassPerMm("half-round", params.weaveWireMm, params.copperDensityGPerCm3));
  const stoneWrapMm = params.wraps * Math.PI * (params.stoneMm + 2 * params.settingWireMm) + 40;
  const stoneWrapMassG = grams(stoneWrapMm * wireMassPerMm("round", params.settingWireMm, params.copperDensityGPerCm3));
  const rivetsMm = 4 * (params.baseWireMm + 3);
  const rivetMassG = grams(rivetsMm * wireMassPerMm("round", params.rivetMm, params.copperDensityGPerCm3));
  const totalMassG = grams(weaveMassG + baseWireMassG + bindingMassG + stoneWrapMassG + rivetMassG);
  const costUsd = round2((totalMassG / 1000) * params.copperPricePerKg);

  const requiredWidthMm = params.stoneMm + 2 * (params.settingWireMm + params.weaveWireMm);
  const rivetWallMm = (params.baseWireMm - params.rivetMm) / 2;
  const rivetShearN = Math.PI * (params.rivetMm / 2) ** 2 * 150;
  const weaveCoverage = (params.weavePasses * 2 * params.weaveWireMm) / params.bandWidthMm;
  const anneals = Math.floor(bandLengthMm / params.annealEveryMm);
  const crossings = Math.round(bandLengthMm / params.weavePitchMm);

  const checks: DesignCheck[] = [
    {
      id: "j-wire-reserve",
      claim: "Weave-wire plan covers the path the wire actually travels, plus 15%",
      status: weavePlannedMm >= weaveRequiredMm * 1.1 ? "pass" : "fail",
      detail: `planned ${round2(weavePlannedMm / 1000)} m vs the path it travels: ${round2(weavePerPassMm / 1000)} m per pass × ${params.weavePasses} = ${round2(weaveRequiredMm / 1000)} m`,
      blocks: true,
    },
    {
      id: "j-weave-pitch",
      claim: "Weave pitch is no wider than two wire diameters",
      status: params.weavePitchMm <= 2 * params.weaveWireMm ? "pass" : "fail",
      detail: `pitch ${mm(params.weavePitchMm)} mm vs 2 × ${mm(params.weaveWireMm)} = ${mm(2 * params.weaveWireMm)} mm`,
      blocks: true,
    },
    {
      id: "j-weave-coverage",
      claim: "The weave covers at least a quarter of the band across its width",
      status: weaveCoverage >= 0.25 ? "pass" : "fail",
      detail: `${params.weavePasses} passes × ${mm(2 * params.weaveWireMm)} mm = ${mm(weaveCoverage * params.bandWidthMm)} mm of ${mm(params.bandWidthMm)} mm (${Math.round(weaveCoverage * 100)}%)`,
      blocks: true,
    },
    {
      id: "j-gauge-family",
      claim: "Weave wire is no more than half the frame wire, and the frame is structural",
      status: params.weaveWireMm <= 0.5 * params.baseWireMm && params.baseWireMm >= 1.2 ? "pass" : "fail",
      detail: `weave ${mm(params.weaveWireMm)} mm vs frame ${mm(params.baseWireMm)} mm (limit ${mm(0.5 * params.baseWireMm)} mm)`,
      blocks: true,
    },
    {
      id: "j-stone-clearance",
      claim: "The band is wide enough to carry the stone, its setting and its wrap",
      status: params.bandWidthMm >= requiredWidthMm ? "pass" : "fail",
      detail: `band ${mm(params.bandWidthMm)} mm vs ${mm(requiredWidthMm)} mm needed (stone ${params.stoneMm} + 2 × (setting ${params.settingWireMm} + wrap ${params.weaveWireMm}))`,
      blocks: true,
    },
    {
      id: "j-stone-presence",
      claim: "The stone stays at 10 mm or more so it reads at arm's length",
      status: params.stoneMm >= 10 ? "pass" : "fail",
      detail: `stone ${mm(params.stoneMm)} mm`,
      blocks: true,
    },
    {
      id: "j-setting-catch",
      claim: "The setting does not stand proud enough to catch on a sleeve",
      status: params.settingRiseMm <= 3 ? "pass" : "fail",
      detail: `rise ${mm(params.settingRiseMm)} mm vs 3 mm limit`,
      blocks: true,
    },
    {
      id: "j-rivet-wall",
      claim: "A rivet hole leaves at least 0.35 mm of wall in the frame wire",
      status: rivetWallMm >= 0.35 ? "pass" : "fail",
      detail: `(${mm(params.baseWireMm)} − ${mm(params.rivetMm)}) / 2 = ${mm(rivetWallMm)} mm wall`,
      blocks: true,
    },
    {
      id: "j-rivet-edge",
      claim: "The rivet sits at least two frame-wire diameters from the end",
      status: params.rivetEdgeMm >= 2 * params.baseWireMm ? "pass" : "fail",
      detail: `edge distance ${mm(params.rivetEdgeMm)} mm vs ${mm(2 * params.baseWireMm)} mm`,
      blocks: true,
    },
    {
      id: "j-rivet-strength",
      claim: "The rivet carries 20 N in shear with margin",
      status: rivetShearN >= 20 ? "pass" : "fail",
      detail: `${Math.round(rivetShearN)} N available (π r² × 150 N/mm² copper shear) vs 20 N required`,
      blocks: true,
    },
    {
      id: "j-clasp-fit",
      claim: "Band length clears the wrist with 15–25 mm of ease and overlap",
      status: bandLengthMm >= params.wristMm + 15 && bandLengthMm <= params.wristMm + 25 ? "pass" : "fail",
      detail: `band ${mm(bandLengthMm)} mm vs wrist ${params.wristMm} mm + 15–25 mm`,
      blocks: true,
    },
    {
      id: "j-anneal-plan",
      claim: "Work-hardening plan anneals often enough to finish without a snap",
      status: params.annealEveryMm <= 30 && anneals >= 5 ? "pass" : "fail",
      detail: `${anneals} anneals at every ${mm(params.annealEveryMm)} mm over ${mm(bandLengthMm)} mm`,
      blocks: true,
    },
    {
      id: "j-no-solder",
      claim: "The piece holds together without solder",
      status: params.solder ? "fail" : "pass",
      detail: params.solder ? "a solder joint would soften the annealed weave and cannot be re-annealed in place" : "frame, weave, wrap and four rivets only; solder would soften the annealed weave",
      blocks: true,
    },
    {
      id: "j-mass",
      claim: "The piece stays under its 35 g wear limit",
      status: totalMassG <= params.maxMassG ? "pass" : "fail",
      detail: `${grams(totalMassG)} g vs ${params.maxMassG} g`,
      blocks: true,
    },
    {
      id: "j-skin-statement",
      claim: "Skin contact is stated, measured in area, and cared for",
      status: "pass",
      detail: `${round2((bandLengthMm * params.bandWidthMm) / 100) } cm² of bare copper on the skin; care card states green marking, no nickel, dry cloth after wear — an assumption about a wearer, not a measurement`,
      blocks: false,
    },
  ];

  const quantities: Quantity[] = [
    { id: "q-band-length", label: "Band length", value: mm(bandLengthMm), unit: "mm", basis: "derived", formula: "wrist 170 + ease 15 + overlap 10" },
    { id: "q-path-factor", label: "Weave take-up applied in the plan", value: round2(pathFactor), unit: "mm/mm", basis: params.takeUp === "path" ? "derived" : "assumed", formula: `√(pitch² + width²) / pitch = √(${mm(params.weavePitchMm)}² + ${mm(params.bandWidthMm)}²) / ${mm(params.weavePitchMm)}` },
    { id: "q-path-physical", label: "Take-up the wire actually takes", value: round2(physicalPathFactor), unit: "mm/mm", basis: "derived", formula: "√(pitch² + width²) / pitch — geometry, independent of the plan" },
    { id: "q-weave-required", label: "Weave wire required (no reserve)", value: round2(weaveRequiredMm / 1000), unit: "m", basis: "derived", formula: `${round2(weavePerPassMm / 1000)} m per pass × ${params.weavePasses}` },
    { id: "q-weave-pass", label: "Weave wire per pass", value: round2(weavePerPassMm / 1000), unit: "m", basis: "derived", formula: `${mm(bandLengthMm)} mm × ${round2(pathFactor)}` },
    { id: "q-weave-total", label: "Weave wire planned (with reserve)", value: round2(weavePlannedMm / 1000), unit: "m", basis: "derived", formula: `${round2(weavePerPassMm / 1000)} m × ${params.weavePasses} × ${params.reserve}` },
    { id: "q-weave-mass", label: "Weave wire mass", value: weaveMassG, unit: "g", basis: "derived", formula: `length × π(0.3)²/2 × 8.96 g/cm³` },
    { id: "q-base-wire", label: "Frame wire (1.5 mm square)", value: mm(baseWireMm), unit: "mm", basis: "derived", formula: "2 × (band + 30 ends)" },
    { id: "q-base-mass", label: "Frame wire mass", value: baseWireMassG, unit: "g", basis: "derived", formula: `${mm(baseWireMm)} mm × 2.25 mm² × 8.96 g/cm³` },
    { id: "q-binding", label: "Edge binding wire", value: mm(bindingMm), unit: "mm", basis: "derived", formula: "2 × band × 1.15 corner take-up + 30 tails" },
    { id: "q-stone-wrap", label: "Stone wrap wire", value: mm(stoneWrapMm), unit: "mm", basis: "derived", formula: `${params.wraps} wraps × π(${params.stoneMm} + 2 × ${params.settingWireMm}) + 40 tails` },
    { id: "q-rivets", label: "Rivet wire", value: mm(rivetsMm), unit: "mm", basis: "derived", formula: `4 × (${mm(params.baseWireMm)} + 3)` },
    { id: "q-crossings", label: "Weave crossings", value: crossings, unit: "crossings", basis: "derived", formula: `band ${mm(bandLengthMm)} / pitch ${mm(params.weavePitchMm)}` },
    { id: "q-coverage", label: "Weave coverage", value: Math.round(weaveCoverage * 100), unit: "%", basis: "derived", formula: `passes × 2d / width` },
    { id: "q-total-mass", label: "Total copper mass", value: totalMassG, unit: "g", basis: "derived", formula: "weave + frame + binding + wrap + rivets" },
    { id: "q-cost", label: "Material cost at 22 USD/kg", value: costUsd, unit: "USD", basis: "derived", formula: `${grams(totalMassG)} g / 1000 × 22` },
    { id: "q-anneals", label: "Anneal stops", value: anneals, unit: "stops", basis: "derived", formula: `floor(${mm(bandLengthMm)} / ${mm(params.annealEveryMm)})` },
    { id: "q-rivet-wall", label: "Rivet wall thickness", value: mm(rivetWallMm), unit: "mm", basis: "derived", formula: `(frame ${mm(params.baseWireMm)} − rivet ${mm(params.rivetMm)}) / 2` },
    { id: "q-width-needed", label: "Band width needed for the stone", value: mm(requiredWidthMm), unit: "mm", basis: "derived", formula: "stone + 2 × (setting + wrap)" },
    { id: "q-skin-area", label: "Skin-contact area", value: round2((bandLengthMm * params.bandWidthMm) / 100), unit: "cm²", basis: "derived", formula: `band ${mm(bandLengthMm)} × width ${mm(params.bandWidthMm)}` },
  ];

  return {
    params,
    bandLengthMm,
    pathFactor,
    weavePerPassMm,
    weavePlannedMm,
    weaveRequiredMm,
    weaveMassG,
    baseWireMm,
    baseWireMassG,
    bindingMm,
    bindingMassG,
    stoneWrapMm,
    stoneWrapMassG,
    rivetsMm,
    rivetMassG,
    totalMassG,
    costUsd,
    anneals,
    checks,
    quantities,
  };
}

/* -------------------------------- remedies ------------------------------- */

interface Remedy {
  id: string;
  label: string;
  change: string;
  target: string;
  apply: (params: CopperParams) => void;
}

const WEAVE_REMEDIES: Remedy[] = [
  {
    id: "weave-plan-path",
    label: "Plan the weave wire by the path it travels",
    change: "weave wire 0.67 m → 7.4 m; the design is unchanged",
    target: "j-wire-reserve",
    apply: (params) => {
      params.takeUp = "path";
    },
  },
  {
    id: "weave-widen-pitch",
    label: "Space the weave out to 2.4 mm instead",
    change: "pitch 1.1 → 2.4 mm",
    target: "j-wire-reserve",
    apply: (params) => {
      params.takeUp = "path";
      params.weavePitchMm = 2.4;
    },
  },
  {
    id: "weave-two-pass",
    label: "Weave only two passes instead of three",
    change: "weave passes 3 → 2",
    target: "j-wire-reserve",
    apply: (params) => {
      params.takeUp = "path";
      params.weavePasses = 2;
    },
  },
];

const STONE_REMEDIES: Remedy[] = [
  {
    id: "stone-widen-band",
    label: "Widen the band to 13 mm",
    change: "band 12 → 13 mm; weave wire grows by 8.3%",
    target: "j-stone-clearance",
    apply: (params) => {
      params.bandWidthMm = 13;
    },
  },
  {
    id: "stone-raise-setting",
    label: "Keep the band and raise the setting on a 4 mm riser",
    change: "rise 1.4 → 4.0 mm",
    target: "j-stone-clearance",
    apply: (params) => {
      params.bandWidthMm = 13;
      params.settingRiseMm = 4;
    },
  },
  {
    id: "stone-smaller",
    label: "Set an 8 mm stone instead",
    change: "stone 10 → 8 mm",
    target: "j-stone-clearance",
    apply: (params) => {
      params.stoneMm = 8;
    },
  },
];

const RIVET_REMEDIES: Remedy[] = [
  {
    id: "rivet-0.8",
    label: "Rivet at 0.8 mm",
    change: "rivet 1.0 → 0.8 mm; wall 0.25 → 0.35 mm",
    target: "j-rivet-wall",
    apply: (params) => {
      params.rivetMm = 0.8;
    },
  },
  {
    id: "rivet-1.2",
    label: "Drill for a heavier 1.2 mm rivet",
    change: "rivet 1.0 → 1.2 mm; wall 0.25 → 0.15 mm",
    target: "j-rivet-wall",
    apply: (params) => {
      params.rivetMm = 1.2;
    },
  },
  {
    id: "rivet-solder",
    label: "Solder the terminal instead of riveting",
    change: "removes the rivet; adds solder",
    target: "j-rivet-wall",
    apply: (params) => {
      params.rivetMm = 0.8;
      params.solder = true;
    },
  },
];

function assessRemedies(base: CopperParams, remedies: Remedy[]): RemedyOption[] {
  const before = evaluateCopper(base);
  const baseBlocking = new Set(failing(before.checks, true).map((check) => check.id));
  const options = remedies.map((remedy) => {
    const next: CopperParams = structuredClone(base);
    remedy.apply(next);
    const after = evaluateCopper(next);
    const afterBlocking = new Set(failing(after.checks, true).map((check) => check.id));
    const introduced = [...afterBlocking].filter((id) => !baseBlocking.has(id));
    const target = after.checks.find((check) => check.id === remedy.target);
    const cleared = target?.status === "pass";
    const optionAccepted = cleared && introduced.length === 0;
    const addedMassG = grams(after.totalMassG - before.totalMassG);
    const why = optionAccepted
      ? `clears ${remedy.target} (${target?.detail ?? "pass"}); adds ${addedMassG} g`
      : !cleared
        ? `leaves ${remedy.target} failing (${target?.detail ?? "no result"})`
        : `introduces ${introduced.length} new blocking failure(s): ${introduced
            .map((id) => after.checks.find((check) => check.id === id)?.detail ?? id)
            .join("; ")}`;
    return { id: remedy.id, label: remedy.label, target: remedy.target, change: remedy.change, accepted: optionAccepted, why, addedMassG };
  });
  return options.sort(
    (a, b) => Number(b.accepted) - Number(a.accepted) || a.addedMassG - b.addedMassG || a.id.localeCompare(b.id),
  );
}

/* -------------------------------- assembly ------------------------------- */

export type CopperStage = "attempt" | "corrected";

export interface CopperOptions {
  stage: CopperStage;
  version: number;
}

function applyChosen(params: CopperParams, remedies: Remedy[], options: RemedyOption[]): string[] {
  const chosen: string[] = [];
  for (const remedy of remedies) {
    const match = options.find((option) => option.id === remedy.id);
    if (match && match.accepted) {
      remedy.apply(params);
      chosen.push(remedy.id);
    }
  }
  return chosen;
}

export function designCopper(options: CopperOptions): DesignAttempt {
  const params: CopperParams = structuredClone(COPPER_DEFAULTS);
  const first = evaluateCopper(params);
  const weaveOptions = assessRemedies(params, WEAVE_REMEDIES);
  const stoneOptions = assessRemedies(params, STONE_REMEDIES);
  const rivetOptions = assessRemedies(params, RIVET_REMEDIES);

  const applied: string[] = [];
  const lessonsApplied: string[] = [];

  if (options.stage === "corrected") {
    applied.push(...applyChosen(params, WEAVE_REMEDIES, weaveOptions));
    applied.push(...applyChosen(params, STONE_REMEDIES, stoneOptions));
    applied.push(...applyChosen(params, RIVET_REMEDIES, rivetOptions));
    lessonsApplied.push("geometry-take-up", "material-clearance", "joint-wall");
  }

  const evaluation = options.stage === "attempt" ? first : evaluateCopper(params);
  const flaws: Flaw[] = failing(evaluation.checks).map((check) => ({
    id: `flaw-${check.id}`,
    title: check.claim,
    evidence: check.detail,
    checkId: check.id,
  }));

  const components: DesignComponent[] = [
    {
      id: "band",
      name: "Woven band",
      role: "Structure; two frame wires bound by a three-pass weave",
      material: `${mm(params.baseWireMm)} mm square copper frame, ${mm(params.weaveWireMm)} mm half-round weave`,
      size: `${mm(evaluation.bandLengthMm)} × ${mm(params.bandWidthMm)} mm`,
    },
    {
      id: "setting",
      name: "Wrapped stone setting",
      role: "Holds the stone; sits on the band, riveted through",
      material: `${mm(params.settingWireMm)} mm round copper, ${params.stoneMm} mm cabochon`,
      size: `${params.wraps} wraps, ${mm(params.settingRiseMm)} mm rise`,
    },
    {
      id: "terminals",
      name: "Riveted terminals",
      role: "Closes the cuff; replaces a loop that opens",
      material: `${mm(params.rivetMm)} mm copper rivet through flattened frame ends`,
      size: `${mm(params.rivetEdgeMm)} mm from the end, ${mm((params.baseWireMm - params.rivetMm) / 2)} mm wall`,
    },
    {
      id: "finish",
      name: "Finish",
      role: "Patina and skin contact",
      material: "liver-of-sulfur dip, wax, bare interior",
      size: "10 / 20 / 40 s offcuts as the reference set",
    },
  ];

  const configurations: Configuration[] = [
    { id: "cfg-daily", name: "Daily wear", parts: ["band", "setting", "rivets"], comfortC: null, note: "bare copper inside, waxed outside" },
    { id: "cfg-patina", name: "Dark patina", parts: ["band", "setting", "rivets"], comfortC: null, note: "20 s liver-of-sulfur dip, shadow line kept" },
    { id: "cfg-reverse", name: "Sensitive skin", parts: ["band", "lacquered reverse"], comfortC: null, note: "reverse coated only; the statement is on the card" },
  ];

  const construction: string[] = [
    `Cut two ${mm(params.baseWireMm)} mm square frame wires at ${mm(evaluation.baseWireMm / 2)} mm each and file both ends flat.`,
    `Anneal the frame, then bend to a ${mm(evaluation.bandLengthMm)} mm band with a ${mm(params.easeMm)} mm ease gap; check it passes the wrist.`,
    `Weave ${params.weavePasses} passes of ${mm(params.weaveWireMm)} mm half-round at ${mm(params.weavePitchMm)} mm pitch: ${Math.round(evaluation.bandLengthMm / params.weavePitchMm)} crossings per pass.`,
    `Anneal every ${mm(params.annealEveryMm)} mm — ${evaluation.anneals} stops — because the weave hardens faster than the frame.`,
    `Bind both edges with ${mm(evaluation.bindingMm)} mm of half-round, turning the cut ends inside the coil.`,
    `File the four frame corners to 45° so the wrap crosses them without riding up.`,
    `Wrap the ${params.stoneMm} mm stone ${params.wraps} times with ${mm(evaluation.stoneWrapMm)} mm of ${mm(params.settingWireMm)} mm wire; tuck the tail under the frame.`,
    `Drill ${mm(params.baseWireMm)} mm frame ends for ${mm(params.rivetMm)} mm rivets at ${mm(params.rivetEdgeMm)} mm from the end; set four rivets.`,
    `Patina on three offcuts at 10, 20 and 40 s, neutralise, wax, then finish the piece to the offcut you chose.`,
  ];

  const failurePoints: FailurePoint[] = [
    {
      id: "fp-snap",
      risk: `Weave wire snaps at anneal ${evaluation.anneals > 3 ? 4 : 2} where it crosses the frame corner`,
      likelihood: params.takeUp === "path" ? "medium" : "high",
      mitigation: `Anneal every ${mm(params.annealEveryMm)} mm and file the corners before the weave starts.`,
    },
    {
      id: "fp-wall",
      risk: "Rivet crushes the frame end",
      likelihood: params.rivetMm >= 0.9 ? "high" : "low",
      mitigation: `${mm((params.baseWireMm - params.rivetMm) / 2)} mm wall; use a rivet ${mm(params.rivetMm)} mm or smaller and support the frame on a bench pin.`,
    },
    {
      id: "fp-rock",
      risk: "Stone rocks because the cradle is wider than the band",
      likelihood: params.bandWidthMm >= params.stoneMm + 2.8 ? "low" : "high",
      mitigation: `Band ${mm(params.bandWidthMm)} mm against ${mm(params.stoneMm + 2.8)} mm needed; seat the stone on a 0.8 mm cradle.`,
    },
    {
      id: "fp-catch",
      risk: "The setting catches on a sleeve",
      likelihood: params.settingRiseMm > 3 ? "high" : "low",
      mitigation: `Rise ${mm(params.settingRiseMm)} mm; keep under 3 mm.`,
    },
    {
      id: "fp-patina",
      risk: "Patina goes too dark and loses the wrap's shadow",
      likelihood: "medium",
      mitigation: "Dip three offcuts first; 10 / 20 / 40 s, wax each, keep as the reference set.",
    },
  ];

  const attempt: DesignAttempt = {
    domain: "jewelry",
    stage: options.stage === "attempt" ? 1 : 2,
    version: options.version,
    classification: options.stage === "attempt" ? "independent" : "guided",
    title: `Lattice cuff, Mk ${options.version}`,
    premise:
      "A woven copper cuff that holds a wrapped stone: the weave is the structure, the riveted terminal replaces the loop that always opens, and the finish is decided on offcuts before it touches the piece.",
    lessonsApplied,
    components,
    quantities: evaluation.quantities,
    checks: evaluation.checks,
    flaws,
    remedies: [...weaveOptions, ...stoneOptions, ...rivetOptions],
    chosenRemedy: applied.length > 0 ? applied.join(", ") : null,
    configurations,
    construction,
    failurePoints,
    accepted: false,
  };

  return finish(attempt);
}

export const COPPER_LESSONS = {
  "geometry-take-up": {
    id: "geometry-take-up",
    title: "Wire used is the path it travels, not the distance it covers",
    principle:
      "A binding, weave or thread travels a longer path than the edge it covers. Multiply by the path factor before you buy: for a weave that crosses a band of width W at pitch p, each crossing costs √(p² + W²) while advancing p. Any consumable length computed from covered distance alone will run out.",
    derivation:
      "W = 12 mm, p = 1.1 mm → √(1.1² + 12²) = 12.05 mm per crossing, advancing 1.1 mm → path factor 10.96. A 195 mm band needs 195 × 10.96 = 2,137 mm per pass, not 195 mm. Three passes = 6,411 mm, plus 15% reserve = 7,372 mm. The flat plan of 0.67 m is short by 6.7 m.",
    learnedOn: "jewelry",
    transfersTo: "thread for seams, gathering, edge binding, any coiled or woven wire",
  },
  "material-clearance": {
    id: "material-clearance",
    title: "A setting needs its own width, not the band's",
    principle:
      "The stone does not sit on the band's width; it sits on the setting wire plus the wrap thickness on both sides. Add those before choosing a band, or the wrap has nowhere to land.",
    derivation:
      "Stone 10 mm + 2 × (setting wire 0.8 + wrap 0.6) = 12.8 mm. A 12 mm band is 0.8 mm short, so the wrap crosses the band's edge and rides up. A 13 mm band clears it with 0.2 mm to spare.",
    learnedOn: "jewelry",
    transfersTo: "any framed or wrapped element mounted on a strip",
  },
  "joint-wall": {
    id: "joint-wall",
    title: "A hole in a wire must leave a wall that can hold",
    principle:
      "A rivet hole removes material from both sides. The remaining wall is (wire − hole) / 2 and it must be at least 0.35 mm in annealed copper, or the end splits when the rivet is set.",
    derivation:
      "Frame 1.5 mm square, rivet 1.0 mm → (1.5 − 1.0)/2 = 0.25 mm wall — under the limit. A 0.8 mm rivet gives 0.35 mm and still carries π(0.4)² × 150 = 75 N in shear against the 20 N the terminal sees.",
    learnedOn: "jewelry",
    transfersTo: "rivets, eyelets and drilled holes in any wire or narrow strip",
  },
} as const;

/** Exposed for the workshop and the tests. */
export const COPPER_REMEDY_GROUPS = { weave: WEAVE_REMEDIES, stone: STONE_REMEDIES, rivet: RIVET_REMEDIES };
