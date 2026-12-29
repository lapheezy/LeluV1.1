/**
 * ==========================================================
 * LÉLU — FLAGSHIP SPECIFICATIONS (H1.36)
 *
 * Two products, each a set of numbers rather than a description:
 * the EEG pendant and the slime vest. Every quantity here is
 * computed from the parameters, and every parameter carries the
 * basis it rests on — `assumed` when the workshop chose it,
 * `derived` when it follows from other numbers.
 *
 * The checks are claims with numbers in them: a bail bore narrower
 * than twice the chain wire, a sensor field wider than the shell it
 * must sit in, an energy budget shorter than a working day. A failed
 * check is recorded, never rounded away.
 *
 * A specification is versioned. A change writes a new version and
 * leaves the earlier one on the project, so an original can always
 * be shown beside the design that followed it.
 * ==========================================================
 */

import type { DesignCheck, DesignComponent, Quantity } from "../workshop/WorkshopTypes";

export type FlagshipId = "eeg-pendant" | "slime-vest";

export type FlagshipParams = Record<string, number>;

export interface FlagshipSpec {
  id: FlagshipId;
  /** Version of this specification on the project: 1 is the reference-derived pass. */
  version: number;
  title: string;
  /** What the reference showed, in words, and where those words came from. */
  reference: string;
  /** The request or model answer that produced this version. */
  reason: string;
  /** `model` when a provider's accepted intent set the parameters, `reading` otherwise. */
  interpretedBy: "model" | "reading" | "reference";
  params: FlagshipParams;
  quantities: Quantity[];
  checks: DesignCheck[];
  components: DesignComponent[];
  /** What the specification does not establish. */
  limitations: string[];
  createdAt: number;
  /** Hash of the numbers, so two versions are named by their own content. */
  hash: string;
}

/* ------------------------------- utilities -------------------------------- */

const r1 = (value: number): number => Math.round(value * 10) / 10;
const r2 = (value: number): number => Math.round(value * 100) / 100;

/** FNV-1a over the parameter values, in a fixed order. */
export function specHash(id: FlagshipId, params: FlagshipParams): string {
  const text = `${id}|${Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join(";")}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/* ------------------------------ the pendant ------------------------------- */

/**
 * The reference piece: a copper teardrop holding a dark display with the
 * blue LÉLU mark, dry EEG contacts on the back, a bail and a fine chain.
 * These values are read from the reference description, not invented.
 */
export const PENDANT_PARAMS: FlagshipParams = {
  teardropHeightMm: 34,
  teardropWidthMm: 22,
  shellDepthMm: 9.2,
  wallMm: 1.1,
  displayDiaMm: 17,
  sensorCount: 4,
  sensorPadDiaMm: 3,
  sensorSpacingMm: 7.5,
  bailBoreMm: 2.6,
  chainLengthMm: 550,
  chainWireMm: 1.2,
  batteryMah: 90,
  ledCount: 6,
};

/** Watertight bounds for a value a conversation may set. */
export const PENDANT_RANGES: Record<string, [number, number]> = {
  teardropHeightMm: [26, 46],
  teardropWidthMm: [16, 32],
  shellDepthMm: [6, 16],
  wallMm: [0.8, 2],
  displayDiaMm: [12, 26],
  sensorCount: [3, 8],
  sensorPadDiaMm: [2, 4.5],
  sensorSpacingMm: [5, 12],
  bailBoreMm: [1.6, 5],
  chainLengthMm: [400, 800],
  chainWireMm: [0.8, 2.4],
  batteryMah: [40, 400],
  ledCount: [3, 12],
};

const COPPER_DENSITY = 8.96; // g/cm³
const DISPLAY_GLASS_DENSITY = 2.5;

/** Knud Thomsen's spheroid surface area, with a teardrop factor on top. */
function spheroidAreaMm2(a: number, b: number, c: number): number {
  const p = 1.6075;
  const mean = (Math.pow(a * b, p) + Math.pow(a * c, p) + Math.pow(b * c, p)) / 3;
  return 4 * Math.PI * Math.pow(mean, 1 / p);
}

function pendantChecks(params: FlagshipParams, derived: Record<string, number>): DesignCheck[] {
  const checks: DesignCheck[] = [];
  const width = params.teardropWidthMm ?? 22;
  const wall = params.wallMm ?? 1.1;
  const bore = params.bailBoreMm ?? 2.6;
  const wire = params.chainWireMm ?? 1.2;
  const span = derived.sensorSpanMm ?? 0;
  const innerWidth = width - 2 * wall - 2;
  checks.push({
    id: "ch-wall-land",
    claim: "The recess leaves a wall that can hold a thread and a gasket land",
    status: wall >= 0.9 ? "pass" : "fail",
    detail: `Wall ${r1(wall)} mm; a recessed back plate needs at least 0.9 mm of copper for the gasket land.`,
    blocks: true,
  });
  checks.push({
    id: "ch-bail-bore",
    claim: "The bail bore passes the chain without trapping it",
    status: bore >= wire * 2 ? "pass" : "fail",
    detail: `Bore ${r1(bore)} mm against a ${r1(wire)} mm chain wire: ${r1(bore / wire)} × the wire, and 2 × is the minimum for free movement.`,
    blocks: true,
  });
  checks.push({
    id: "ch-sensor-field",
    claim: "The sensor field fits the inner face",
    status: span <= innerWidth ? "pass" : "fail",
    detail: `Field ${r1(span)} mm across ${params.sensorCount} pads at ${r1(params.sensorSpacingMm)} mm pitch; the inner face is ${r1(innerWidth)} mm wide.`,
    blocks: true,
  });
  checks.push({
    id: "ch-display-fit",
    claim: "The display fits with a bezel on each side",
    status: params.displayDiaMm + 2 * wall + 3 <= width ? "pass" : "fail",
    detail: `Display ${r1(params.displayDiaMm)} mm + 2 × wall ${r1(wall)} + 3 mm bezel = ${r1(params.displayDiaMm + 2 * wall + 3)} mm against ${r1(width)} mm width.`,
    blocks: true,
  });
  checks.push({
    id: "ch-cavity",
    claim: "The cavity holds the board, the cell and the display stack",
    status: (derived.cavityVolumeCm3 ?? 0) >= (derived.packedVolumeCm3 ?? 0) ? "pass" : "fail",
    detail: `Cavity ${r2(derived.cavityVolumeCm3 ?? 0)} cm³ against a packed stack of ${r2(derived.packedVolumeCm3 ?? 0)} cm³.`,
    blocks: true,
  });
  checks.push({
    id: "ch-runtime",
    claim: "The cell runs the display, the radio and the sensor for a working day",
    status: (derived.runtimeH ?? 0) >= 6 ? "pass" : "fail",
    detail: `Runtime ${r1(derived.runtimeH ?? 0)} h at ${r1(derived.loadMw ?? 0)} mW average load from ${r1(derived.energyMwh ?? 0)} mWh.`,
    blocks: false,
  });
  checks.push({
    id: "ch-mass",
    claim: "The pendant stays wearable on a fine chain",
    status: (derived.totalMassG ?? 0) <= 25 ? "pass" : "fail",
    detail: `Total mass ${r1(derived.totalMassG ?? 0)} g; above 25 g a 1.2 mm chain digs into the neck over a day.`,
    blocks: false,
  });
  return checks;
}

export function pendantQuantities(params: FlagshipParams): { quantities: Quantity[]; checks: DesignCheck[]; derived: Record<string, number> } {
  const h = params.teardropHeightMm;
  const w = params.teardropWidthMm;
  const d = params.shellDepthMm;
  const wall = params.wallMm;

  const outerArea = spheroidAreaMm2(h / 2, w / 2, d / 2) * 0.78;
  const shellVolumeMm3 = outerArea * wall;
  const shellMassG = (shellVolumeMm3 / 1000) * COPPER_DENSITY;

  const displayArea = Math.PI * Math.pow(params.displayDiaMm / 2, 2);
  const displayMassG = ((displayArea * 1.4) / 1000) * DISPLAY_GLASS_DENSITY;

  const sensorSpanMm = (params.sensorCount - 1) * params.sensorSpacingMm + params.sensorPadDiaMm;
  const contactAreaCm2 = (params.sensorCount * Math.PI * Math.pow(params.sensorPadDiaMm / 2, 2)) / 100;

  const chainMassG = ((Math.PI * Math.pow(params.chainWireMm / 2, 2) * params.chainLengthMm) / 1000) * COPPER_DENSITY;

  const energyMwh = params.batteryMah * 3.7;
  const loadMw =
    8 /* MCU + BLE */ +
    6 /* EEG front end */ +
    12 /* display, 40% average */ +
    params.ledCount * 0.9 +
    2; /* charging and housekeeping */
  const runtimeH = energyMwh / loadMw;

  const batteryMassG = params.batteryMah * 0.02;
  const boardMassG = 1.9;
  const sensorMassG = params.sensorCount * 0.22;
  const totalMassG = shellMassG + displayMassG + chainMassG + batteryMassG + boardMassG + sensorMassG;

  const cavityVolumeCm3 = ((w - 2 * wall) * (h - 2 * wall) * (d - 2 * wall) * 0.55) / 1000;
  const packedVolumeCm3 =
    ((params.displayDiaMm + 2) * (params.displayDiaMm + 2) * 1.6) / 1000 +
    ((w - 4) * (h - 6) * 3.2) / 1000 +
    (params.batteryMah * 14.8) / 1000; /* a 3.7 V pouch at about 250 Wh/L */

  const derived: Record<string, number> = {
    outerAreaMm2: outerArea,
    shellMassG,
    displayMassG,
    displayAreaMm2: displayArea,
    sensorSpanMm,
    contactAreaCm2,
    chainMassG,
    energyMwh,
    loadMw,
    runtimeH,
    batteryMassG,
    boardMassG,
    sensorMassG,
    totalMassG,
    cavityVolumeCm3,
    packedVolumeCm3,
    bezelMm: (w - params.displayDiaMm) / 2,
    massBudgetPct: (totalMassG / 25) * 100,
  };

  const quantities: Quantity[] = [
    { id: "q-teardrop", label: "Teardrop envelope", value: r1(h), unit: "mm", basis: "assumed", formula: `height ${h} × width ${w} × depth ${d}`, note: "read from the reference silhouette" },
    { id: "q-shell-area", label: "Copper shell area", value: r1(outerArea), unit: "mm²", basis: "derived", formula: "Knud Thomsen spheroid area × 0.78 teardrop factor" },
    { id: "q-shell-mass", label: "Copper shell mass", value: r1(shellMassG), unit: "g", basis: "derived", formula: `${r1(outerArea)} mm² × ${r1(wall)} mm × 8.96 g/cm³` },
    { id: "q-display", label: "Display diameter", value: r1(params.displayDiaMm), unit: "mm", basis: "assumed", formula: "round OLED behind a dark cover glass" },
    { id: "q-bezel", label: "Bezel around the display", value: r1(derived.bezelMm), unit: "mm", basis: "derived", formula: `(width ${w} − display ${params.displayDiaMm}) / 2` },
    { id: "q-sensor-span", label: "Sensor field across", value: r1(sensorSpanMm), unit: "mm", basis: "derived", formula: `(${params.sensorCount} − 1) × ${r1(params.sensorSpacingMm)} + ${r1(params.sensorPadDiaMm)}` },
    { id: "q-contact-area", label: "Skin contact area", value: r2(contactAreaCm2), unit: "cm²", basis: "derived", formula: `${params.sensorCount} × π(${r1(params.sensorPadDiaMm)}/2)²` },
    { id: "q-chain", label: "Chain length", value: r1(params.chainLengthMm), unit: "mm", basis: "assumed", formula: "chosen so the piece sits at the sternum" },
    { id: "q-chain-mass", label: "Chain mass", value: r1(chainMassG), unit: "g", basis: "derived", formula: `π(${r1(params.chainWireMm)}/2)² × ${params.chainLengthMm} mm × 8.96 g/cm³` },
    { id: "q-bail-bore", label: "Bail bore", value: r1(params.bailBoreMm), unit: "mm", basis: "assumed", formula: "coil inner diameter" },
    { id: "q-battery", label: "Cell capacity", value: r1(params.batteryMah), unit: "mAh", basis: "assumed", formula: "3.7 V pouch behind the display" },
    { id: "q-load", label: "Average load", value: r1(loadMw), unit: "mW", basis: "derived", formula: "MCU 8 + front end 6 + display 12 + LEDs + housekeeping 2" },
    { id: "q-runtime", label: "Runtime", value: r1(runtimeH), unit: "h", basis: "derived", formula: `${r1(energyMwh)} mWh / ${r1(loadMw)} mW` },
    { id: "q-cavity", label: "Cavity volume", value: r2(cavityVolumeCm3), unit: "cm³", basis: "derived", formula: "(width − 2 wall) × (height − 2 wall) × (depth − 2 wall) × 0.55" },
    { id: "q-packed", label: "Packed electronics volume", value: r2(packedVolumeCm3), unit: "cm³", basis: "derived", formula: "display stack + board + cell, each with its own clearance" },
    { id: "q-mass", label: "Total mass", value: r1(totalMassG), unit: "g", basis: "derived", formula: "shell + display + chain + cell + board + pads" },
    { id: "q-wall", label: "Enclosure wall", value: r1(wall), unit: "mm", basis: "assumed", formula: "drawn copper wall either side of the cavity" },
  ];

  return { quantities, checks: pendantChecks(params, derived), derived };
}

/* -------------------------------- the vest -------------------------------- */

/**
 * The reference board: a translucent green gel vest, a web of strands with
 * flowing openings, biofeedback nodes, a removable core node at the centre,
 * side closures. Sensing and emotional reading are proposals, not medicine.
 */
export const VEST_PARAMS: FlagshipParams = {
  vestLengthMm: 520,
  torsoCircumferenceMm: 980,
  nodeCount: 9,
  nodeDiaMm: 34,
  coreNodeDiaMm: 72,
  webPitchMm: 58,
  strandWidthMm: 17,
  gelThicknessMm: 5,
  closureCount: 4,
  ledZones: 6,
  hapticCount: 4,
  batteryMah: 1200,
};

export const VEST_RANGES: Record<string, [number, number]> = {
  vestLengthMm: [380, 700],
  torsoCircumferenceMm: [780, 1250],
  nodeCount: [5, 15],
  nodeDiaMm: [24, 46],
  coreNodeDiaMm: [50, 110],
  webPitchMm: [38, 90],
  strandWidthMm: [8, 30],
  gelThicknessMm: [3, 12],
  closureCount: [2, 6],
  ledZones: [3, 8],
  hapticCount: [2, 8],
  batteryMah: [500, 4000],
};

const GEL_DENSITY = 1.05; // g/cm³, elastomer gel

function vestChecks(params: FlagshipParams, derived: Record<string, number>): DesignCheck[] {
  const checks: DesignCheck[] = [];
  const openArea = derived.openAreaPct ?? 0;
  const mass = derived.totalMassG ?? 0;
  const closures = params.closureCount;
  checks.push({
    id: "ch-open-area",
    claim: "The web leaves enough open area to vent a moving body",
    status: openArea >= 30 ? "pass" : "fail",
    detail: `Open area ${r1(openArea)} % from ${r1(params.webPitchMm)} mm pitch and ${r1(params.strandWidthMm)} mm strands; below 30 % the gel holds heat against the skin.`,
    blocks: true,
  });
  checks.push({
    id: "ch-mass",
    claim: "The vest stays light enough to wear for an evening",
    status: mass <= 1500 ? "pass" : "fail",
    detail: `Total mass ${r1(mass)} g; the load path is two shoulders, and above 1 500 g it needs a harness, not a vest.`,
    blocks: true,
  });
  checks.push({
    id: "ch-closures",
    claim: "Two independent closures per side hold the vest under load",
    status: closures >= 4 ? "pass" : "fail",
    detail: `${closures} closure(s): a single buckle on each side releases the whole front when one fails.`,
    blocks: true,
  });
  checks.push({
    id: "ch-node-pitch",
    claim: "Nodes do not overlap the core dock",
    status: (params.coreNodeDiaMm / 2 + params.nodeDiaMm) <= (params.torsoCircumferenceMm / 2) * 0.75 ? "pass" : "fail",
    detail: `Core radius ${r1(params.coreNodeDiaMm / 2)} mm + node diameter ${r1(params.nodeDiaMm)} mm against half the front panel.`,
    blocks: false,
  });
  checks.push({
    id: "ch-runtime",
    claim: "The cell runs the LEDs and haptics for an evening",
    status: (derived.runtimeH ?? 0) >= 3 ? "pass" : "fail",
    detail: `Runtime ${r1(derived.runtimeH ?? 0)} h from ${r1(derived.energyMwh ?? 0)} mWh at ${r1(derived.loadMw ?? 0)} mW.`,
    blocks: false,
  });
  checks.push({
    id: "ch-stretch",
    claim: "The gel can stretch over the shoulders without tearing",
    status: (derived.requiredStrainPct ?? 0) <= (derived.gelStrainPct ?? 0) ? "pass" : "fail",
    detail: `Shoulder entry needs ${r1(derived.requiredStrainPct ?? 0)} % strain; the gel's working strain is ${r1(derived.gelStrainPct ?? 0)} %.`,
    blocks: true,
  });
  checks.push({
    id: "ch-haptic",
    claim: "Every haptic actuator sits on a node that can carry it",
    status: params.hapticCount <= params.nodeCount ? "pass" : "fail",
    detail: `${params.hapticCount} actuators across ${params.nodeCount} nodes.`,
    blocks: true,
  });
  return checks;
}

export function vestQuantities(params: FlagshipParams): { quantities: Quantity[]; checks: DesignCheck[]; derived: Record<string, number> } {
  const lengthCm = params.vestLengthMm / 10;
  const circumferenceCm = params.torsoCircumferenceMm / 10;
  /* The vest covers the torso except the armholes and the neck: 0.86 of the band. */
  const areaCm2 = lengthCm * circumferenceCm * 0.86;
  const coverage = Math.min(0.95, params.strandWidthMm / params.webPitchMm + 0.18);
  const openAreaPct = (1 - coverage) * 100;

  const gelMassG = areaCm2 * (params.gelThicknessMm / 10) * GEL_DENSITY * coverage;
  const nodeMassG = params.nodeCount * (5 + 6 + 4);
  const coreMassG = 58;
  const batteryMassG = params.batteryMah * 0.02;
  const harnessMassG = (areaCm2 / 100) * 4; /* laminated ribbon, 40 g/m² over the panel */
  const totalMassG = gelMassG + nodeMassG + coreMassG + batteryMassG + harnessMassG;

  const energyMwh = params.batteryMah * 3.7;
  const loadMw =
    12 /* MCU + BLE */ +
    params.ledZones * 4 * 18 * 0.35 +
    params.hapticCount * 90 * 0.08 +
    params.nodeCount * 1.6 +
    3;
  const runtimeH = energyMwh / loadMw;

  const gelStrainPct = 180;
  const requiredStrainPct = r1(((circumferenceCm * 10 - params.torsoCircumferenceMm * 0.92) / params.torsoCircumferenceMm) * 100 + 60);

  const derived: Record<string, number> = {
    areaCm2,
    coverage,
    openAreaPct,
    gelMassG,
    nodeMassG,
    coreMassG,
    batteryMassG,
    harnessMassG,
    totalMassG,
    energyMwh,
    loadMw,
    runtimeH,
    gelStrainPct,
    requiredStrainPct,
    cells: Math.round((areaCm2 * 100) / (Math.pow(params.webPitchMm, 2) * 0.866)),
    ledPerZone: 4,
    skinContactPct: 100 - openAreaPct,
  };

  const quantities: Quantity[] = [
    { id: "q-vest-area", label: "Vest surface area", value: r1(areaCm2), unit: "cm²", basis: "derived", formula: `${lengthCm} cm × ${circumferenceCm} cm × 0.86 (armholes and neck removed)` },
    { id: "q-open-area", label: "Open area", value: r1(openAreaPct), unit: "%", basis: "derived", formula: `1 − (strand ${params.strandWidthMm} / pitch ${params.webPitchMm} + 0.18)` },
    { id: "q-cells", label: "Web cells", value: derived.cells ?? 0, unit: "cells", basis: "derived", formula: `area / (pitch² × 0.866)` },
    { id: "q-gel-mass", label: "Gel mass", value: r1(gelMassG), unit: "g", basis: "derived", formula: `${r1(areaCm2)} cm² × ${r1(params.gelThicknessMm / 10)} cm × 1.05 g/cm³ × ${r2(coverage)}` },
    { id: "q-harness-mass", label: "Harness and conductor mass", value: r1(harnessMassG), unit: "g", basis: "derived", formula: "4 g per 100 cm² of laminated conductor ribbon" },
    { id: "q-node-mass", label: "Node mass", value: r1(nodeMassG + coreMassG), unit: "g", basis: "derived", formula: `${params.nodeCount} × 15 g + core node 58 g` },
    { id: "q-battery", label: "Cell capacity", value: params.batteryMah, unit: "mAh", basis: "assumed", formula: "pouch cell in the lumbar pocket" },
    { id: "q-load", label: "Average load", value: r1(loadMw), unit: "mW", basis: "derived", formula: "MCU 12 + LEDs + haptics + node front ends" },
    { id: "q-runtime", label: "Runtime", value: r1(runtimeH), unit: "h", basis: "derived", formula: `${r1(energyMwh)} mWh / ${r1(loadMw)} mW` },
    { id: "q-total-mass", label: "Total mass", value: r1(totalMassG), unit: "g", basis: "derived", formula: "gel + harness + nodes + core + cell" },
    { id: "q-core-node", label: "Core node diameter", value: params.coreNodeDiaMm, unit: "mm", basis: "assumed", formula: "removable dock at the sternum" },
    { id: "q-strain", label: "Strain to enter the vest", value: r1(requiredStrainPct), unit: "%", basis: "derived", formula: "(shoulder entry − resting circumference) / circumference + 60 % handling" },
    { id: "q-states", label: "State presentations", value: params.ledZones, unit: "states", basis: "assumed", formula: "one LED zone per proposed emotional state" },
  ];

  return { quantities, checks: vestChecks(params, derived), derived };
}

/* ------------------------------ components -------------------------------- */

const PENDANT_COMPONENTS: DesignComponent[] = [
  { id: "c-shell", name: "Copper teardrop shell", role: "Enclosure, front face and display bezel", material: "C110 copper, 1.1 mm, planished then lacquered", size: "34 × 22 × 9.2 mm" },
  { id: "c-display", name: "Dark display stack", role: "Shows the illuminated LÉLU mark and state", material: "1.4 mm cover glass over a 17 mm round OLED", size: "Ø 17 mm" },
  { id: "c-mark", name: "Illuminated mark", role: "Blue edge-lit LÉLU symbol in the cover glass", material: "Laser-etched light guide, 4 LEDs", size: "12 mm glyph" },
  { id: "c-afe", name: "EEG front end", role: "Four dry-contact channels, filtered and digitised", material: "ADS1299-class AFE on a 16 × 22 mm board", size: "16 × 22 × 3.2 mm" },
  { id: "c-mcu", name: "Microcontroller and radio", role: "Sampling, BLE link, display and LED control", material: "nRF52-class SoC", size: "6 × 6 mm" },
  { id: "c-pads", name: "Dry sensor pads", role: "Skin contact through the back plate", material: "Gold-plated copper, spring-loaded", size: "Ø 3 mm × 4" },
  { id: "c-battery", name: "Pouch cell", role: "Power", material: "3.7 V LiPo, 90 mAh", size: "24 × 18 × 3.2 mm" },
  { id: "c-bail", name: "Precision bail", role: "Pendant attachment", material: "Copper coil, 1.1 mm wire", size: "Ø 2.6 mm bore" },
  { id: "c-chain", name: "Cable chain", role: "Wearing", material: "Copper, 1.2 mm cable links", size: "550 mm" },
  { id: "c-gasket", name: "Gasket and back plate", role: "Seals the cavity, carries the pads", material: "Silicone gasket, 0.6 mm; copper back plate", size: "0.6 mm land" },
];

const VEST_COMPONENTS: DesignComponent[] = [
  { id: "v-gel", name: "Gel web shell", role: "Structure and skin interface", material: "Platinum-cured silicone gel, 6 mm, translucent green", size: "520 mm drop" },
  { id: "v-web", name: "Flow channels", role: "Openings that let the vest move and vent", material: "Moulded voids between strands", size: "17 mm strands, 58 mm pitch" },
  { id: "v-core", name: "Core node", role: "Removable controller and hub", material: "Polycarbonate shell over a sealed board", size: "Ø 72 mm" },
  { id: "v-nodes", name: "Biofeedback nodes", role: "Proposed pulse, motion and skin-conductance sensing", material: "Silicone housing, gold contacts", size: "Ø 34 mm × 9" },
  { id: "v-haptic", name: "Haptic actuators", role: "Pulse feedback at four nodes", material: "Linear resonant actuators", size: "Ø 10 mm × 4" },
  { id: "v-led", name: "LED state zones", role: "Six proposed state presentations", material: "Diffused light guides in the strands", size: "6 zones × 4 LEDs" },
  { id: "v-closure", name: "Side closures", role: "Adjustable fit, two per side", material: "Anodised aluminium hooks and magnetic guides", size: "4 closures" },
  { id: "v-harness", name: "Conductor ribbon", role: "Power and data around the web", material: "Laminated copper ribbon in the gel", size: "22 g per 100 cm²" },
  { id: "v-battery", name: "Lumbar cell", role: "Power", material: "3.7 V LiPo, 1 200 mAh", size: "70 × 40 × 6 mm" },
  { id: "v-pogo", name: "Dock contacts", role: "Core node charging and data", material: "Gold pogo pins, magnetic alignment", size: "6 pins" },
];

/* --------------------------------- states --------------------------------- */

export interface StatePresentation {
  id: string;
  name: string;
  colour: string;
  hex: string;
  pattern: string;
  basis: string;
}

/** Proposed presentations, computed from the LED zones the vest carries. */
export const VEST_STATES: StatePresentation[] = [
  { id: "s-calm", name: "Calm", colour: "sea glass", hex: "#3fd6b0", pattern: "slow single wave, 0.08 Hz, from the core outward", basis: "proposed" },
  { id: "s-focus", name: "Focus", colour: "deep indigo", hex: "#3b5bff", pattern: "steady core with a narrow travelling edge", basis: "proposed" },
  { id: "s-joy", name: "Joy", colour: "lime", hex: "#a8f04a", pattern: "paired pulses outward at 0.4 Hz", basis: "proposed" },
  { id: "s-strain", name: "Strain", colour: "amber", hex: "#ffb03a", pattern: "short double flash, held dim", basis: "proposed" },
  { id: "s-fatigue", name: "Fatigue", colour: "violet", hex: "#a06bff", pattern: "long fade down the spine then rest", basis: "proposed" },
  { id: "s-link", name: "Connection", colour: "rose", hex: "#ff6f9c", pattern: "breathing ring on the core only", basis: "proposed" },
];

/* ------------------------------- the builder ------------------------------ */

export function buildSpec(
  id: FlagshipId,
  params: FlagshipParams,
  meta: { version?: number; reason?: string; interpretedBy?: FlagshipSpec["interpretedBy"]; createdAt?: number } = {},
): FlagshipSpec {
  const base = id === "eeg-pendant" ? PENDANT_PARAMS : VEST_PARAMS;
  const merged: FlagshipParams = { ...base, ...params };
  const computed = id === "eeg-pendant" ? pendantQuantities(merged) : vestQuantities(merged);
  const reference =
    id === "eeg-pendant"
      ? "Copper teardrop pendant with a dark glossy display, a blue illuminated LÉLU mark, dry EEG pads on the inner face, a coil bail and a fine chain. The reference image itself was not present in the workspace: these traits are read from the mission's written description."
      : "Translucent green gel vest built as a web of strands around flowing openings, biofeedback nodes, a removable core node at the centre, adjustable side closures and LED state indicators. The reference board itself was not present in the workspace: these traits are read from the mission's written description.";
  const limitations =
    id === "eeg-pendant"
      ? [
          "A dry-contact EEG reading at the sternum is not established; the contact area and spacing are computed, the signal quality is not.",
          "The thermal path from the display and cell to the skin is not modelled.",
          "Water resistance is claimed by a gasket land only; no ingress test has been done.",
        ]
      : [
          "Sensing a physiological state is proposed, not validated: no sensor is shown to read emotion.",
          "Gel durability, tackiness and cleaning cycles are not measured.",
          "Heat build-up under the gel at an open area of this size is not modelled.",
        ];
  return {
    id,
    version: meta.version ?? 1,
    title: id === "eeg-pendant" ? "LÉLU EEG Sensor Pendant" : "LÉLU Slime Vest",
    reference,
    reason: meta.reason ?? "reference",
    interpretedBy: meta.interpretedBy ?? "reference",
    params: merged,
    quantities: computed.quantities,
    checks: computed.checks,
    components: id === "eeg-pendant" ? PENDANT_COMPONENTS : VEST_COMPONENTS,
    limitations,
    createdAt: meta.createdAt ?? Date.now(),
    hash: specHash(id, merged),
  };
}

/** Which values a conversation may move, and by how much one request moves them. */
export interface FlagshipTarget {
  id: string;
  key: string;
  label: string;
  unit: string;
  step: number;
  /** Why this one number matters. */
  effect: string;
}

export const PENDANT_TARGETS: FlagshipTarget[] = [
  { id: "f-pendant-height", key: "teardropHeightMm", label: "Teardrop height", unit: "mm", step: 4, effect: "the silhouette lengthens or shortens around the same display" },
  { id: "f-pendant-width", key: "teardropWidthMm", label: "Teardrop width", unit: "mm", step: 3, effect: "the shell widens, so the bezel and the sensor field re-fit" },
  { id: "f-pendant-wall", key: "wallMm", label: "Wall thickness", unit: "mm", step: 0.2, effect: "the wall either holds the gasket land or the cavity gains room" },
  { id: "f-pendant-display", key: "displayDiaMm", label: "Display diameter", unit: "mm", step: 2, effect: "the mark gets more room and the bezel narrows" },
  { id: "f-pendant-sensors", key: "sensorCount", label: "EEG sensor count", unit: "pads", step: 1, effect: "more contact sites across the same inner face" },
  { id: "f-pendant-depth", key: "shellDepthMm", label: "Shell depth", unit: "mm", step: 1.5, effect: "the cavity gains room for the display stack, the board and the cell" },
  { id: "f-pendant-spacing", key: "sensorSpacingMm", label: "Sensor pitch", unit: "mm", step: 1.5, effect: "the field spreads or closes" },
  { id: "f-pendant-bore", key: "bailBoreMm", label: "Bail bore", unit: "mm", step: 0.6, effect: "the chain passes more freely, but the bail grows" },
  { id: "f-pendant-chain", key: "chainLengthMm", label: "Chain length", unit: "mm", step: 60, effect: "the drop changes where the piece sits" },
  { id: "f-pendant-cells", key: "batteryMah", label: "Cell capacity", unit: "mAh", step: 40, effect: "runtime against mass and cavity room" },
];

export const VEST_TARGETS: FlagshipTarget[] = [
  { id: "f-vest-length", key: "vestLengthMm", label: "Vest drop", unit: "mm", step: 40, effect: "the hem sits lower and the gel area grows" },
  { id: "f-vest-nodes", key: "nodeCount", label: "Node count", unit: "nodes", step: 2, effect: "more sensing sites and more gel to carry them" },
  { id: "f-vest-node-size", key: "nodeDiaMm", label: "Node diameter", unit: "mm", step: 4, effect: "each node reads more skin but covers more web" },
  { id: "f-vest-core", key: "coreNodeDiaMm", label: "Core node diameter", unit: "mm", step: 6, effect: "the dock grows; the strands must route around it" },
  { id: "f-vest-pitch", key: "webPitchMm", label: "Web pitch", unit: "mm", step: 6, effect: "wider cells open the vest and thin the strand crossings" },
  { id: "f-vest-strand", key: "strandWidthMm", label: "Strand width", unit: "mm", step: 3, effect: "thicker strands carry more conductor and close the openings" },
  { id: "f-vest-gel", key: "gelThicknessMm", label: "Gel thickness", unit: "mm", step: 1, effect: "more gel is more mass and more cushioning" },
  { id: "f-vest-closures", key: "closureCount", label: "Side closures", unit: "closures", step: 1, effect: "fit holds with more independent fastenings" },
  { id: "f-vest-zones", key: "ledZones", label: "LED state zones", unit: "zones", step: 1, effect: "more states shown, more power drawn" },
  { id: "f-vest-cells", key: "batteryMah", label: "Cell capacity", unit: "mAh", step: 400, effect: "runtime against mass in the lumbar pocket" },
];

export function targetsFor(id: FlagshipId): FlagshipTarget[] {
  return id === "eeg-pendant" ? PENDANT_TARGETS : VEST_TARGETS;
}

export function rangesFor(id: FlagshipId): Record<string, [number, number]> {
  return id === "eeg-pendant" ? PENDANT_RANGES : VEST_RANGES;
}

/** Failing checks, blocking first. */
export function specFailures(spec: FlagshipSpec): DesignCheck[] {
  return spec.checks
    .filter((check) => check.status === "fail")
    .sort((a, b) => Number(b.blocks) - Number(a.blocks));
}

export function specAccepted(spec: FlagshipSpec): boolean {
  return specFailures(spec).length === 0;
}

/** One plain sentence per failing check, for a reply. */
export function failureText(spec: FlagshipSpec): string {
  const failures = specFailures(spec);
  if (failures.length === 0) return "No check fails on this version.";
  return failures
    .map((failure) => `${failure.blocks ? "Blocking" : "Open"}: ${failure.claim}. ${failure.detail}`)
    .join("\n");
}
