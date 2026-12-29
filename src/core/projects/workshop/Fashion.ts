/**
 * ==========================================================
 * LÉLU — FASHION DESIGN ENGINE
 *
 * The H1.29 atelier holds authored construction knowledge: a 30 mm
 * interface, a raglan shell, a reversible liner. Open the project and
 * the same eight stages are read back. That is not design.
 *
 * This module DESIGNS. Given body measurements, a cold-weather target
 * and the interface standard, it builds a modular garment system:
 * panels with real widths, a packed fabric consumption on a 1450 mm
 * bolt, mass from area and gsm, seam and thread lengths, zip lengths,
 * and comfort estimates from a stated clo model. Then it CHECKS the
 * design against itself: the hood's neckline against the collar
 * stand, the liner against the shell, the hem module against the
 * shell's hem, the rivet hole against the wire, the thread plan
 * against the seam length.
 *
 * The first pass is deliberately built on the honest naive
 * assumption an engineer makes before the first contradiction —
 * edges that meet are the same length, a liner cut like its shell
 * fits, thread used equals seam sewn. The checks reject that pass
 * with numbers instead of accepting it because it reads well.
 *
 * The corrections are not stored as answers. Each flaw carries
 * candidate remedies; the engine applies each one to a copy of the
 * design, revalidates the WHOLE design, and chooses the cheapest
 * remedy that fixes the flaw and introduces no new blocking failure.
 * That is why "lengthen the collar stand" loses: it would gap the
 * collar by 260 mm.
 * ==========================================================
 */

import {
  celsius,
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

/* ------------------------------ assumptions ------------------------------ */

export interface FashionBody {
  bustMm: number;
  waistMm: number;
  hipMm: number;
  neckMm: number;
  headMm: number;
  armLengthMm: number;
  bicepMm: number;
  wristMm: number;
  heightMm: number;
}

export interface FashionParams {
  temperatureC: number;
  bodyLength: number;
  hemModule: number;
  jacketLength: number;
  interfaceMm: number;
  seamAllowance: number;
  standHeight: number;
  standLength: number;
  hoodHalfWidth: number;
  hoodDepth: number;
  hoodPleats: number;
  hoodPleatDepth: number;
  linerClearance: number;
  linerPleatBulkG: number;
  skirtFlare: number;
  threadTakeUp: number;
  bustEase: number;
  body: FashionBody;
  fabricWidth: number;
  shellGsm: number;
  linerFaceGsm: number;
  linerBackGsm: number;
  waddingGsm: number;
  hardwareGrams: number;
  maxWeightG: number;
}

/**
 * The stated starting point. Every value here is an assumption unless
 * a check says otherwise: a size-M body, a 5 °C working target, a
 * 1450 mm bolt. None of them is a measurement of a real person.
 */
export const FASHION_DEFAULTS: FashionParams = {
  temperatureC: 5,
  bodyLength: 1050,
  hemModule: 250,
  jacketLength: 800,
  interfaceMm: 30,
  seamAllowance: 12,
  standHeight: 40,
  standLength: 400,
  hoodHalfWidth: 330,
  hoodDepth: 420,
  hoodPleats: 0,
  hoodPleatDepth: 0,
  linerClearance: 0,
  linerPleatBulkG: 0,
  skirtFlare: 0,
  /** 1 = "thread used equals seam sewn", the naive assumption. */
  threadTakeUp: 1,
  bustEase: 160,
  body: {
    bustMm: 960,
    waistMm: 820,
    hipMm: 1000,
    neckMm: 380,
    headMm: 560,
    armLengthMm: 600,
    bicepMm: 320,
    wristMm: 170,
    heightMm: 1700,
  },
  fabricWidth: 1450,
  shellGsm: 320,
  linerFaceGsm: 180,
  linerBackGsm: 40,
  waddingGsm: 80,
  hardwareGrams: 26,
  maxWeightG: 1800,
};

/** The cold-weather target picks the body length. Stated, not measured. */
export function bodyLengthFor(temperatureC: number): number {
  if (temperatureC <= 0) return 1150;
  if (temperatureC <= 8) return 1050;
  return 950;
}

/** Comfort estimate from a stated clo model: T = 24 − 9·clo at light activity. */
export function comfortFor(clo: number): number {
  return celsius(24 - 9 * clo);
}

/* -------------------------------- panels -------------------------------- */

export interface Panel {
  id: string;
  name: string;
  width: number;
  length: number;
}

function shellPanels(params: FashionParams): Panel[] {
  const halfBust = (params.body.bustMm + params.bustEase) / 2;
  const sleeveWidth = (params.body.bicepMm + 80) / 2;
  const sleeveLength = params.body.armLengthMm + 40;
  const skirtWidth = halfBust + params.skirtFlare;
  return [
    { id: "back", name: "Shell back", width: halfBust, length: params.bodyLength },
    { id: "front-left", name: "Shell front left (overlap)", width: halfBust / 2 + 20, length: params.bodyLength },
    { id: "front-right", name: "Shell front right", width: halfBust / 2 - 20, length: params.bodyLength },
    { id: "sleeve-left", name: "Raglan sleeve left", width: sleeveWidth, length: sleeveLength },
    { id: "sleeve-right", name: "Raglan sleeve right", width: sleeveWidth, length: sleeveLength },
    { id: "hood-left", name: "Hood half left", width: params.hoodHalfWidth, length: params.hoodDepth },
    { id: "hood-right", name: "Hood half right", width: params.hoodHalfWidth, length: params.hoodDepth },
    { id: "skirt-left", name: "Hem module left", width: skirtWidth, length: params.hemModule },
    { id: "skirt-right", name: "Hem module right", width: skirtWidth, length: params.hemModule },
  ];
}

function linerPanels(params: FashionParams): Panel[] {
  const halfBust = (params.body.bustMm + params.bustEase - params.linerClearance) / 2;
  const sleeveWidth = (params.body.bicepMm + 80) / 2 - params.linerClearance / 4;
  const sleeveLength = params.body.armLengthMm + 40 - 15;
  return [
    { id: "liner-back", name: "Liner back", width: halfBust, length: params.bodyLength - 20 },
    { id: "liner-front-left", name: "Liner front left", width: halfBust / 2 + 10, length: params.bodyLength - 20 },
    { id: "liner-front-right", name: "Liner front right", width: halfBust / 2 - 10, length: params.bodyLength - 20 },
    { id: "liner-sleeve-left", name: "Liner sleeve left", width: sleeveWidth, length: sleeveLength },
    { id: "liner-sleeve-right", name: "Liner sleeve right", width: sleeveWidth, length: sleeveLength },
  ];
}

/**
 * First-fit strip packing on a bolt, no rotation, sorted longest first.
 * The result is the honest consumption of this panel set: what does not
 * fit in a strip starts a new one.
 */
export function packPanels(panels: Panel[], boltWidth: number): { metres: number; strips: number; utilisation: number } {
  const usable = boltWidth - 20; // 10 mm selvedge each side
  const sorted = [...panels].sort((a, b) => b.length - a.length || b.width - a.width);
  const strips: Array<{ length: number; remaining: number }> = [];
  for (const panel of sorted) {
    const strip = strips.find((candidate) => candidate.remaining >= panel.width);
    if (strip) {
      strip.remaining -= panel.width;
      strip.length = Math.max(strip.length, panel.length);
    } else {
      strips.push({ length: panel.length, remaining: usable - panel.width });
    }
  }
  const panelArea = panels.reduce((total, panel) => total + panel.width * panel.length, 0);
  const lengthMm = strips.reduce((total, strip) => total + strip.length, 0) + 100; // end allowance
  const metres = Math.ceil((lengthMm / 1000) / 0.05) * 0.05;
  const utilisation = panelArea / (usable * metres * 1000);
  return { metres, strips: strips.length, utilisation };
}

/** Seam allowance area: perimeter × allowance, less 25% for edges on a fold. */
export function allowanceArea(panels: Panel[], seamAllowance: number): number {
  const perimeter = panels.reduce((total, panel) => total + 2 * (panel.width + panel.length), 0);
  return perimeter * seamAllowance * 0.75;
}

/* ------------------------------ evaluation ------------------------------ */

interface Seam {
  id: string;
  name: string;
  length: number;
}

interface FashionEvaluation {
  params: FashionParams;
  panels: Panel[];
  shellAreaM2: number;
  shellFabricM: number;
  linerFabricM: number;
  waddingM2: number;
  shellWeightG: number;
  linerWeightG: number;
  hardwareWeightG: number;
  totalWeightG: number;
  seams: Seam[];
  seamTotalMm: number;
  threadPlanM: number;
  hoodNeckline: number;
  zips: { front: number; hem: number; hood: number };
  checks: DesignCheck[];
  quantities: Quantity[];
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function evaluateFashion(params: FashionParams): FashionEvaluation {
  const panels = shellPanels(params);
  const liners = linerPanels(params);
  const shellPacked = packPanels(panels, params.fabricWidth);
  const linerPacked = packPanels(liners, params.fabricWidth);
  const shellAreaMm2 = panels.reduce((total, panel) => total + panel.width * panel.length, 0) + allowanceArea(panels, params.seamAllowance);
  const linerAreaMm2 = liners.reduce((total, panel) => total + panel.width * panel.length, 0) + allowanceArea(liners, params.seamAllowance);
  const shellAreaM2 = shellAreaMm2 / 1_000_000;
  const linerAreaM2 = linerAreaMm2 / 1_000_000;
  const waddingM2 = (linerAreaM2 * 0.98) + (params.linerPleatBulkG > 0 ? 0.01 : 0);

  const halfBust = (params.body.bustMm + params.bustEase) / 2;
  const shellHem = halfBust * 2;
  const skirtCircumference = (halfBust + params.skirtFlare) * 2;
  const hoodNeckline = 2 * params.hoodHalfWidth - params.hoodPleats * 2 * params.hoodPleatDepth;
  const zips = {
    front: params.bodyLength - params.standHeight + 20,
    hem: skirtCircumference + 20,
    hood: params.standLength + 20,
  };

  const seams: Seam[] = [
    { id: "raglan", name: "Raglan sleeve seam", length: 2 * 480 },
    { id: "side", name: "Body side seam", length: 2 * params.bodyLength },
    { id: "underarm", name: "Sleeve underarm seam", length: 2 * (params.body.armLengthMm + 40) },
    { id: "hem", name: "Shell hem", length: shellHem },
    { id: "hood", name: "Hood centre seams", length: 2 * params.hoodDepth },
    { id: "hood-neck", name: "Hood neckline join", length: hoodNeckline },
    { id: "skirt", name: "Hem module seams", length: 4 * params.hemModule },
    { id: "skirt-hem", name: "Hem module hem", length: skirtCircumference },
  ];
  const seamTotalMm = seams.reduce((total, seam) => total + seam.length, 0);
  const threadPlanM = (seamTotalMm * params.threadTakeUp) / 1000;

  const shellWeightG = grams(shellAreaM2 * params.shellGsm);
  const linerWeightG = grams(linerAreaM2 * (params.linerFaceGsm + params.linerBackGsm) + waddingM2 * params.waddingGsm);
  const zipWeight = ((zips.front + zips.hem + zips.hood) / 1000) * 55;
  const hardwareWeightG = grams(zipWeight + params.hardwareGrams + params.linerPleatBulkG);
  const totalWeightG = grams(shellWeightG + linerWeightG + hardwareWeightG);

  const checks: DesignCheck[] = [
    {
      id: "f-seam-standard",
      claim: "Seam allowance is inside the 10–20 mm band the flat-felled seams need",
      status: params.seamAllowance >= 10 && params.seamAllowance <= 20 ? "pass" : "fail",
      detail: `${mm(params.seamAllowance)} mm allowance; flat-felled seam needs 10–20 mm`,
      blocks: true,
    },
    {
      id: "f-front-closure",
      claim: "Front zip covers the front opening plus 20 mm of ends",
      status: zips.front >= params.bodyLength - params.standHeight + 20 ? "pass" : "fail",
      detail: `zip ${mm(zips.front)} mm vs opening ${mm(params.bodyLength - params.standHeight)} mm + 20 mm ends`,
      blocks: true,
    },
    {
      id: "f-hood-neckline",
      claim: "Hood neckline and collar stand are the same length within 10 mm",
      status: Math.abs(hoodNeckline - params.standLength) <= 10 ? "pass" : "fail",
      detail: `hood neckline ${mm(hoodNeckline)} mm vs stand ${mm(params.standLength)} mm — difference ${mm(hoodNeckline - params.standLength)} mm`,
      blocks: true,
    },
    {
      id: "f-hood-face",
      claim: "The hood's face opening clears the head plus 20 mm",
      status: 2 * params.hoodDepth >= params.body.headMm + 20 ? "pass" : "fail",
      detail: `face opening ${mm(2 * params.hoodDepth)} mm vs head ${mm(params.body.headMm)} + 20 mm`,
      blocks: true,
    },
    {
      id: "f-hood-width",
      claim: "The hood's two halves cover the head across its width",
      status: 2 * params.hoodHalfWidth >= params.body.headMm + 20 ? "pass" : "fail",
      detail: `2 × ${mm(params.hoodHalfWidth)} = ${mm(2 * params.hoodHalfWidth)} mm vs head ${mm(params.body.headMm)} + 20 mm`,
      blocks: true,
    },
    {
      id: "f-collar-fit",
      claim: "Collar stand is not longer than the neck plus 20 mm of ease",
      status: params.standLength <= params.body.neckMm + 20 ? "pass" : "fail",
      detail: `stand ${mm(params.standLength)} mm vs neck ${mm(params.body.neckMm)} + 20 mm — a longer stand gaps away from the neck`,
      blocks: true,
    },
    {
      id: "f-fit-ease",
      claim: "Bust ease stays between 120 and 200 mm for a coat that layers",
      status: params.bustEase >= 120 && params.bustEase <= 200 ? "pass" : "fail",
      detail: `ease ${mm(params.bustEase)} mm`,
      blocks: true,
    },
    {
      id: "f-length-plan",
      claim: "Body length is the one the cold-weather target asked for",
      status: params.bodyLength === bodyLengthFor(params.temperatureC) ? "pass" : "fail",
      detail: `length ${mm(params.bodyLength)} mm at ${mm(params.temperatureC)} °C`,
      blocks: true,
    },
    {
      id: "f-liner-clearance",
      claim: "The liner is 20–60 mm smaller in circumference than the shell",
      status: params.linerClearance >= 20 && params.linerClearance <= 60 ? "pass" : "fail",
      detail: `liner ${mm(params.linerClearance)} mm smaller than the shell's ${mm(halfBust * 2)} mm circumference`,
      blocks: true,
    },
    {
      id: "f-skirt-layering",
      claim: "The hem module closes over the shell's hem with 20 mm to spare",
      status: skirtCircumference - shellHem >= 20 ? "pass" : "fail",
      detail: `module ${mm(skirtCircumference)} mm vs shell hem ${mm(shellHem)} mm — spare ${mm(skirtCircumference - shellHem)} mm`,
      blocks: true,
    },
    {
      id: "f-interface-standard",
      claim: "Every join uses the one interface, and the hood zip matches the stand",
      status: params.interfaceMm === 30 && zips.hood === params.standLength + 20 ? "pass" : "fail",
      detail: `interface ${mm(params.interfaceMm)} mm; hood zip ${mm(zips.hood)} mm; joins: front, hood, hem`,
      blocks: true,
    },
    {
      id: "f-fabric-width",
      claim: "No panel is wider than the usable bolt",
      status: Math.max(...panels.map((panel) => panel.width)) <= params.fabricWidth - 20 ? "pass" : "fail",
      detail: `widest panel ${mm(Math.max(...panels.map((panel) => panel.width)))} mm vs usable ${mm(params.fabricWidth - 20)} mm`,
      blocks: true,
    },
    {
      id: "f-weight",
      claim: "The whole system stays under its 1800 g carry limit",
      status: totalWeightG <= params.maxWeightG ? "pass" : "fail",
      detail: `${grams(totalWeightG)} g vs ${params.maxWeightG} g`,
      blocks: true,
    },
    {
      id: "f-thread-reserve",
      claim: "Thread plan covers two threads, stitch take-up and 15% waste",
      status: threadPlanM >= (seamTotalMm * 2 * 1.08 * 1.15) / 1000 ? "pass" : "fail",
      detail: `plan ${round2(threadPlanM)} m vs required ${round2((seamTotalMm * 2 * 1.08 * 1.15) / 1000)} m for ${mm(seamTotalMm)} mm of seam`,
      blocks: false,
    },
  ];

  const quantities: Quantity[] = [
    { id: "q-bust-ease", label: "Bust ease", value: mm(params.bustEase), unit: "mm", basis: "assumed", formula: "chosen for a layered coat" },
    { id: "q-body-length", label: "Shell body length", value: mm(params.bodyLength), unit: "mm", basis: "derived", formula: "bodyLengthFor(temperature)" },
    { id: "q-half-bust", label: "Half bust (shell panel)", value: mm(halfBust), unit: "mm", basis: "derived", formula: "(bust 960 + ease 160) / 2" },
    { id: "q-shell-area", label: "Shell fabric area with allowances", value: round2(shellAreaM2), unit: "m²", basis: "derived", formula: "Σ panel areas + Σ perimeter × 12 mm × 0.75" },
    { id: "q-shell-fabric", label: "Shell fabric on a 1450 mm bolt", value: round2(shellPacked.metres), unit: "m", basis: "derived", formula: `first-fit packing, ${shellPacked.strips} strip(s), ${Math.round(shellPacked.utilisation * 100)}% used` },
    { id: "q-liner-fabric", label: "Liner face + back fabric", value: round2(linerPacked.metres), unit: "m", basis: "derived", formula: `first-fit packing of ${liners.length} panels, ${Math.round(linerPacked.utilisation * 100)}% used` },
    { id: "q-wadding", label: "Wadding area", value: round2(waddingM2), unit: "m²", basis: "derived", formula: "liner area × 0.98" },
    { id: "q-shell-weight", label: "Shell mass", value: shellWeightG, unit: "g", basis: "derived", formula: `${round2(shellAreaM2)} m² × ${params.shellGsm} gsm` },
    { id: "q-liner-weight", label: "Liner mass", value: linerWeightG, unit: "g", basis: "derived", formula: `${round2(linerAreaM2)} m² × (180 + 40 gsm) + ${round2(waddingM2)} m² × 80 gsm` },
    { id: "q-hardware", label: "Hardware and zips", value: hardwareWeightG, unit: "g", basis: "derived", formula: `${round2((zips.front + zips.hem + zips.hood) / 1000)} m zip × 55 g/m + ${params.hardwareGrams} g pulls` },
    { id: "q-total-weight", label: "Total system mass", value: totalWeightG, unit: "g", basis: "derived", formula: "shell + liner + hardware" },
    { id: "q-seam-total", label: "Total seam length", value: mm(seamTotalMm), unit: "mm", basis: "derived", formula: `${seams.length} seam groups` },
    {
      id: "q-thread",
      label: "Thread plan",
      value: round2(threadPlanM),
      unit: "m",
      basis: params.threadTakeUp > 1 ? "derived" : "assumed",
      formula: `seam ${mm(seamTotalMm)} mm × ${params.threadTakeUp > 1 ? `2 threads × 1.08 take-up × 1.15 waste = ${round2(params.threadTakeUp)}` : "take-up 1 (thread used equals seam sewn)"}`,
    },
    { id: "q-front-zip", label: "Front zip", value: mm(zips.front), unit: "mm", basis: "derived", formula: "length − stand 40 + 20 ends" },
    { id: "q-hem-zip", label: "Hem module zip", value: mm(zips.hem), unit: "mm", basis: "derived", formula: "module circumference + 20 ends" },
    { id: "q-hood-zip", label: "Hood zip", value: mm(zips.hood), unit: "mm", basis: "derived", formula: "stand length + 20 ends" },
  ];

  return {
    params,
    panels,
    shellAreaM2,
    shellFabricM: shellPacked.metres,
    linerFabricM: linerPacked.metres,
    waddingM2,
    shellWeightG,
    linerWeightG,
    hardwareWeightG,
    totalWeightG,
    seams,
    seamTotalMm,
    threadPlanM,
    hoodNeckline,
    zips,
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
  apply: (params: FashionParams) => void;
}

const HOOD_REMEDIES: Remedy[] = [
  {
    id: "hood-pleat",
    label: "Three 45 mm pleats along the hood neckline",
    change: "absorbs 270 mm of hood edge before the zip",
    target: "f-hood-neckline",
    apply: (params) => {
      params.hoodPleats = 3;
      params.hoodPleatDepth = 45;
    },
  },
  {
    id: "hood-extend-stand",
    label: "Lengthen the collar stand to reach the hood",
    change: "stand 400 → 660 mm",
    target: "f-hood-neckline",
    apply: (params) => {
      params.standLength = 660;
    },
  },
  {
    id: "hood-recut",
    label: "Recut the hood halves to 200 mm each",
    change: "neckline 660 → 400 mm, hood 260 mm narrower across",
    target: "f-hood-neckline",
    apply: (params) => {
      params.hoodHalfWidth = 200;
    },
  },
];

const LINER_REMEDIES: Remedy[] = [
  {
    id: "liner-reduce",
    label: "Cut the liner 20 mm smaller in circumference",
    change: "liner panels 10 mm narrower each side",
    target: "f-liner-clearance",
    apply: (params) => {
      params.linerClearance = 20;
    },
  },
  {
    id: "liner-pleat",
    label: "Keep the liner's cut and pleat its centre back",
    change: "adds 35 g of pleated fabric at the spine",
    target: "f-liner-clearance",
    apply: (params) => {
      params.linerClearance = 20;
      params.linerPleatBulkG = 35;
    },
  },
  {
    id: "liner-shell-ease",
    label: "Add 60 mm to the shell's bust ease instead",
    change: "ease 160 → 220 mm",
    target: "f-liner-clearance",
    apply: (params) => {
      params.bustEase = 220;
      params.linerClearance = 20;
    },
  },
];

const SKIRT_REMEDIES: Remedy[] = [
  {
    id: "skirt-flare",
    label: "Flare each hem-module panel by 30 mm",
    change: "module 1120 → 1180 mm circumference",
    target: "f-skirt-layering",
    apply: (params) => {
      params.skirtFlare = 30;
    },
  },
  {
    id: "skirt-shorten-shell",
    label: "Take 40 mm off the shell body instead",
    change: "length 1050 → 1010 mm",
    target: "f-skirt-layering",
    apply: (params) => {
      params.bodyLength -= 40;
    },
  },
  {
    id: "skirt-facing",
    label: "Add a hem facing and leave the circumference alone",
    change: "adds 20 g, changes no length",
    target: "f-skirt-layering",
    apply: (params) => {
      params.linerPleatBulkG += 20;
      params.skirtFlare = 0;
    },
  },
];

/**
 * Apply each candidate to a copy, revalidate the WHOLE design, and keep
 * the cheapest candidate that clears its own check without introducing a
 * new blocking failure. The cost is the grams the change adds.
 */
function assessRemedies(base: FashionParams, remedies: Remedy[]): RemedyOption[] {
  const before = evaluateFashion(base);
  const baseBlocking = new Set(failing(before.checks, true).map((check) => check.id));
  const options = remedies.map((remedy) => {
    const next: FashionParams = structuredClone(base);
    remedy.apply(next);
    const after = evaluateFashion(next);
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
        : `introduces ${introduced.length} new blocking failure(s): ${introduced
            .map((id) => after.checks.find((check) => check.id === id)?.detail ?? id)
            .join("; ")}`;
    return { id: remedy.id, label: remedy.label, target: remedy.target, change: remedy.change, accepted: optionAccepted, why, addedMassG };
  });
  /* Cheapest viable first, then the rejected ones in the same order. */
  return options.sort(
    (a, b) => Number(b.accepted) - Number(a.accepted) || a.addedMassG - b.addedMassG || a.id.localeCompare(b.id),
  );
}

/* -------------------------------- assembly ------------------------------- */

export type FashionStage = "attempt" | "corrected" | "retained";

export interface FashionOptions {
  stage: FashionStage;
  version: number;
  temperatureC?: number;
  interfaceMm?: number;
}

function applyChosen(params: FashionParams, remedies: Remedy[], options: RemedyOption[]): string[] {
  const chosenIds: string[] = [];
  for (const remedy of remedies) {
    const match = options.find((option) => option.id === remedy.id);
    if (match && match.accepted) {
      remedy.apply(params);
      chosenIds.push(remedy.id);
    }
  }
  return chosenIds;
}

export function designFashion(options: FashionOptions): DesignAttempt {
  const temperatureC = options.temperatureC ?? FASHION_DEFAULTS.temperatureC;
  const params: FashionParams = structuredClone(FASHION_DEFAULTS);
  params.temperatureC = temperatureC;
  params.bodyLength = bodyLengthFor(temperatureC);
  params.interfaceMm = options.interfaceMm ?? FASHION_DEFAULTS.interfaceMm;

  /* The independent attempt is evaluated as written: no correction applied. */
  const first = evaluateFashion(params);
  const hoodOptions = assessRemedies(params, HOOD_REMEDIES);
  const linerOptions = assessRemedies(params, LINER_REMEDIES);
  const skirtOptions = assessRemedies(params, SKIRT_REMEDIES);

  let remedies = [...hoodOptions, ...linerOptions, ...skirtOptions];
  const lessonsApplied: string[] = [];
  const applied: string[] = [];

  if (options.stage !== "attempt") {
    applied.push(...applyChosen(params, HOOD_REMEDIES, hoodOptions));
    applied.push(...applyChosen(params, LINER_REMEDIES, linerOptions));
    applied.push(...applyChosen(params, SKIRT_REMEDIES, skirtOptions));
    lessonsApplied.push("edge-length-matching", "layer-clearance");
    remedies = [...hoodOptions, ...linerOptions, ...skirtOptions];
  }

  if (options.stage === "retained") {
    /* The take-up principle, learned on the copper weave, applied here to thread. */
    params.threadTakeUp = 2 * 1.08 * 1.15;
    lessonsApplied.push("geometry-take-up");
  }

  const final = evaluateFashion(params);
  const evaluation = options.stage === "attempt" ? first : final;
  const flaws: Flaw[] = failing(evaluation.checks).map((check) => ({
    id: `flaw-${check.id}`,
    title: check.claim,
    evidence: check.detail,
    checkId: check.id,
  }));

  const classification = options.stage === "attempt" ? "independent" : options.stage === "retained" ? "retained" : "guided";

  const halfBust = mm((params.body.bustMm + params.bustEase) / 2);
  const components: DesignComponent[] = [
    {
      id: "shell",
      name: "Shell",
      role: "Outer layer; carries the interface at collar and hem",
      material: `${params.shellGsm} gsm cotton-nylon ripstop`,
      size: `${halfBust} × ${params.bodyLength} mm back, raglan sleeve ${mm((params.body.bicepMm + 80) / 2)} × ${params.body.armLengthMm + 40} mm`,
    },
    {
      id: "hood",
      name: "Detachable hood",
      role: "Cold-weather module on the same 30 mm zip as everything else",
      material: `${params.shellGsm} gsm ripstop, flat-felled seam`,
      size: `2 × ${params.hoodHalfWidth} × ${params.hoodDepth} mm${params.hoodPleats > 0 ? `, ${params.hoodPleats} × ${params.hoodPleatDepth} mm pleats` : ""}`,
    },
    {
      id: "liner",
      name: "Reversible liner",
      role: "Thermal module, buttons inside and wears face-out alone",
      material: `${params.linerFaceGsm} gsm merino / ${params.linerBackGsm} gsm ripstop / ${params.waddingGsm} gsm wadding`,
      size: `${mm((params.body.bustMm + params.bustEase - params.linerClearance) / 2)} mm half bust, ${mm(params.linerClearance)} mm clearance`,
    },
    {
      id: "hem",
      name: "Zip-off hem module",
      role: "Turns the coat into a jacket without a second purchase",
      material: `${params.shellGsm} gsm ripstop, 30 mm zip above the hem`,
      size: `${mm((params.body.bustMm + params.bustEase) / 2 + params.skirtFlare)} × ${params.hemModule} mm, two panels`,
    },
  ];

  const configurations: Configuration[] = [
    {
      id: "cfg-jacket",
      name: "Jacket",
      parts: ["shell", `${params.jacketLength} mm body`],
      comfortC: comfortFor(0.35),
      note: "Hem module removed",
    },
    {
      id: "cfg-coat",
      name: "Coat",
      parts: ["shell", "hem module"],
      comfortC: comfortFor(0.45),
      note: "Hem zip closed; liner out",
    },
    {
      id: "cfg-jacket-liner",
      name: "Jacket + liner",
      parts: ["shell", "liner"],
      comfortC: comfortFor(1.1),
      note: "Liner buttoned at four points",
    },
    {
      id: "cfg-coat-liner-hood",
      name: "Coat + liner + hood",
      parts: ["shell", "hem module", "liner", "hood"],
      comfortC: comfortFor(1.3),
      note: "Coldest configuration built from the same parts",
    },
    {
      id: "cfg-liner-alone",
      name: "Liner, reversed",
      parts: ["liner"],
      comfortC: comfortFor(0.75),
      note: "Ripstop face out; the liner is a jacket on its own",
    },
  ];

  const construction: string[] = [
    `Cut the shell: back ${halfBust} × ${params.bodyLength} mm, front halves ${mm(halfBust / 2 + 20)} and ${mm(halfBust / 2 - 20)} mm, each with ${mm(params.seamAllowance)} mm allowance.`,
    `Cut two raglan sleeves ${mm((params.body.bicepMm + 80) / 2)} × ${params.body.armLengthMm + 40} mm; mark the front raglan notch 60 mm from the neck point.`,
    `Set the hood zip: ${mm(params.standHeight)} mm stand, zip start 40 mm off centre back, ${mm(evaluation.zips.hood)} mm zip.`,
    params.hoodPleats > 0
      ? `Pleat the hood neckline ${params.hoodPleats} × ${mm(params.hoodPleatDepth)} mm so ${mm(evaluation.hoodNeckline)} mm of edge meets the ${mm(params.standLength)} mm stand.`
      : `Join the hood neckline (${mm(evaluation.hoodNeckline)} mm) to the ${mm(params.standLength)} mm stand.`,
    `Attach the hem module on a ${mm(params.interfaceMm)} mm zip: ${mm(evaluation.zips.hem)} mm of zip around a ${mm((params.body.bustMm + params.bustEase) / 2 * 2 + params.skirtFlare * 2)} mm hem.`,
    `Cut the liner ${mm(params.linerClearance)} mm smaller at the bust and ${mm(params.linerClearance / 2)} mm shorter at the hem; quilt at 100 mm.`,
    `Install four liner buttons inside the front placket, the top one ${mm(params.bodyLength / 4)} mm below the neck.`,
    `Order thread for ${round2(evaluation.threadPlanM)} m of seam at the stated take-up, plus 15% spare.`,
  ];

  const failurePoints: FailurePoint[] = [
    {
      id: "fp-pleat",
      risk: params.hoodPleats > 0 ? "Pleats pucker where the hood meets the stand" : "Hood neckline gathers where it meets the stand",
      likelihood: params.hoodPleats > 0 ? "medium" : "high",
      mitigation: params.hoodPleats > 0 ? "Baste each pleat and press before the zip; check the join cannot pucker." : "Pleat or lengthen the stand before sewing the zip.",
    },
    {
      id: "fp-hem-load",
      risk: "Hem module pulls on its three anchors under its own mass",
      likelihood: "medium",
      mitigation: `Three anchors over ${mm(evaluation.zips.hem)} mm of zip; reinforce the load tab with a ${mm(12)} mm bar tack.`,
    },
    {
      id: "fp-liner",
      risk: "Liner bunches at the raglan when the arm lifts",
      likelihood: params.linerClearance >= 20 ? "low" : "high",
      mitigation: `Keep the liner ${mm(params.linerClearance)} mm smaller and free at the raglan seam.`,
    },
    {
      id: "fp-chin",
      risk: "Hood zip ends under the chin",
      likelihood: "low",
      mitigation: "Start the hood zip 40 mm off centre back, as drawn.",
    },
    {
      id: "fp-shoulder",
      risk: "Shell mass on the shoulder line",
      likelihood: totalMassFlag(evaluation.totalWeightG) ? "medium" : "low",
      mitigation: `Total ${grams(evaluation.totalWeightG)} g; move the hanging loop to the collar stand, not the hood.`,
    },
  ];

  const attempt: DesignAttempt = {
    domain: "fashion",
    stage: options.stage === "attempt" ? 1 : options.stage === "corrected" ? 2 : 3,
    version: options.version,
    classification,
    title: `Modular winter coat, Mk ${options.version}`,
    premise:
      "One shell, one hem module, one reversible liner and one hood on a single 30 mm interface: the coat becomes a jacket, and the liner becomes a jacket of its own.",
    lessonsApplied,
    components,
    quantities: evaluation.quantities,
    checks: evaluation.checks,
    flaws,
    remedies,
    chosenRemedy: applied.length > 0 ? applied.join(", ") : null,
    configurations,
    construction,
    failurePoints,
    accepted: false,
  };

  return finish(attempt);
}

function totalMassFlag(totalWeightG: number): boolean {
  return totalWeightG > FASHION_DEFAULTS.maxWeightG * 0.9;
}

/** The lesson the hood flaw teaches, in general terms. */
export const FASHION_LESSONS = {
  "edge-length-matching": {
    id: "edge-length-matching",
    title: "Two edges that are joined must be the same length",
    principle:
      "A seam joins equal lengths. If a curved edge is longer than the straight edge it meets, the excess must be absorbed by pleats, darts or gathering — or the shorter edge must grow. Difference of more than about 10 mm on a neckline reads as a pucker.",
    derivation:
      "Hood neckline = 2 × 330 mm = 660 mm. Collar stand top edge = neck 380 mm + 20 mm ease = 400 mm. Difference = 260 mm. A pleat of depth d removes 2d from the joined edge, so three 45 mm pleats remove 3 × 2 × 45 = 270 mm, leaving 660 − 270 = 390 mm against 400 mm — 10 mm, inside tolerance.",
    learnedOn: "fashion",
    transfersTo: "any join between a curved module edge and a straight frame or stand",
  },
  "layer-clearance": {
    id: "layer-clearance",
    title: "A layer worn inside another must be smaller, and a layer worn over must be larger",
    principle:
      "Clearance is a dimension, not a feeling. An inner layer needs 20–60 mm less circumference than the shell; an outer module needs at least 20 mm more than the edge it closes over. Cut equal and the inner layer bunches, the outer one strains.",
    derivation:
      "Shell bust circumference = 960 + 160 = 1120 mm. Liner cut at the same 1120 mm has zero clearance → bunching at the raglan. Cut at 1100 mm it has 20 mm. Hem module at 1120 mm against a 1120 mm hem has 0 mm of overlap → the zip cannot close over the shell; flaring each panel 30 mm gives 1180 mm, a 60 mm spare.",
    learnedOn: "fashion",
    transfersTo: "any nested layer: linings, covers, sleeves inside sleeves",
  },
} as const;

/** Exposed for the workshop and the tests. */
export const FASHION_REMEDY_GROUPS = { hood: HOOD_REMEDIES, liner: LINER_REMEDIES, skirt: SKIRT_REMEDIES };

