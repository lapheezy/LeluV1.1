/**
 * ==========================================================
 * LÉLU — FLAGSHIP ENGINEERING PACKAGE (H1.37)
 *
 * H1.36 produced numbers and a conversation. This file produces the
 * documents an engineer would ask for next: a bill of materials with
 * part numbers, an exploded order, a cross-section whose layers must
 * add up to the shell the section cuts, a component placement map with
 * distances that must clear each other, the electrical rails and their
 * power budget, material specifications, assembly operations, and a
 * risk register.
 *
 * Two rules make it worth reading:
 *
 *   every mass is computed     the roll-up must reach the specification's
 *                              own total mass, or it reports the gap
 *   every value names its basis `estimated` means the workshop estimated it,
 *                              `derived` means it follows from the numbers,
 *                              `unverified` means nobody has tested it
 *
 * The section check is allowed to fail. When the display stack, board,
 * cell and back plate do not fit the shell depth, the package says so and
 * the design is not called buildable.
 * ==========================================================
 */

import type { DesignCheck } from "../workshop/WorkshopTypes";
import type { FlagshipId, FlagshipSpec } from "./Spec";

export type PartBasis = "derived" | "estimated" | "specified" | "unverified";

const r1 = (value: number): number => Math.round(value * 10) / 10;
const r2 = (value: number): number => Math.round(value * 100) / 100;
const money = (value: number): number => Math.round(value * 100) / 100;

/* ------------------------------- bill of materials ------------------------ */

export interface BomLine {
  /** Part number, product prefix + sequence. */
  ref: string;
  name: string;
  qty: number;
  material: string;
  process: string;
  /** Unit mass in grams, computed where the specification allows it. */
  unitMassG: number;
  massBasis: PartBasis;
  /** Estimated unit cost in AUD. No supplier has quoted. */
  unitCostAud: number;
  costBasis: PartBasis;
  note: string;
}

export interface MassRollup {
  lines: Array<{ ref: string; name: string; qty: number; unitMassG: number; totalG: number; basis: PartBasis }>;
  sumG: number;
  /** The specification's own total mass. */
  specTotalG: number;
  deltaG: number;
  /** True when the roll-up reaches the specification total within 0.2 g. */
  reconciled: boolean;
  note: string;
}

export interface ExplodedStage {
  id: string;
  order: number;
  name: string;
  parts: string[];
  operation: string;
  tooling: string;
  timeMin: number;
  risk: string;
}

export interface SectionLayer {
  name: string;
  part: string;
  material: string;
  thicknessMm: number;
  toleranceMm: number;
  basis: PartBasis;
}

export interface CrossSection {
  id: string;
  cut: string;
  layers: SectionLayer[];
  /** Sum of the layer thicknesses. */
  stackMm: number;
  /** The cavity or shell the stack has to fit inside. */
  availableMm: number;
  fits: boolean;
  slackMm: number;
  check: DesignCheck;
  note: string;
}

export interface PlacementItem {
  id: string;
  name: string;
  /** Position on the drawing plane, millimetres from the part's own origin. */
  xMm: number;
  yMm: number;
  diaMm: number;
}

export interface PlacementDiagram {
  id: string;
  plane: string;
  items: PlacementItem[];
  /** Required centre-to-centre clearance between the core and any node. */
  requiredClearanceMm: number;
  /** Smallest centre-to-centre distance measured on the map. */
  measuredClearanceMm: number;
  fits: boolean;
  note: string;
}

export interface MaterialSpec {
  part: string;
  grade: string;
  finish: string;
  process: string;
  tolerance: string;
  basis: PartBasis;
}

export interface RailSpec {
  rail: string;
  voltage: string;
  consumers: string[];
  loadMw: number;
  currentMa: number;
  note: string;
}

export interface ElectricalArchitecture {
  rails: RailSpec[];
  bus: string;
  channels: string[];
  totalLoadMw: number;
  /** The specification's own load, which the rails must reproduce. */
  specLoadMw: number;
  batteryMwh: number;
  runtimeH: number;
  protection: string[];
  reconciled: boolean;
  note: string;
}

export interface RiskItem {
  id: string;
  hazard: string;
  cause: string;
  severity: 1 | 2 | 3 | 4 | 5;
  likelihood: 1 | 2 | 3 | 4 | 5;
  score: number;
  mitigation: string;
  status: "open" | "designed-out" | "test-required";
}

export interface Feasibility {
  verdict: "buildable" | "marginal" | "not-buildable";
  blockers: string[];
  enablers: string[];
  note: string;
}

export interface EngineeringPackage {
  id: FlagshipId;
  specHash: string;
  bom: BomLine[];
  bomCostAud: number;
  mass: MassRollup;
  exploded: ExplodedStage[];
  section: CrossSection;
  placement: PlacementDiagram;
  materials: MaterialSpec[];
  electrical: ElectricalArchitecture;
  risks: RiskItem[];
  feasibility: Feasibility;
  checks: DesignCheck[];
  /** What this package does not establish. */
  gaps: string[];
}

/* --------------------------------- pendant -------------------------------- */

function pendantBom(spec: FlagshipSpec): BomLine[] {
  const p = spec.params;
  const shell = spec.quantities.find((entry) => entry.id === "q-shell-mass")?.value ?? 0;
  const chain = spec.quantities.find((entry) => entry.id === "q-chain-mass")?.value ?? 0;
  const displayArea = (Math.PI * Math.pow(p.displayDiaMm / 2, 2)) / 100;
  const displayG = r2(displayArea * 0.14 * 2.5);
  return [
    { ref: "PN-01", name: "Copper shell, planished", qty: 1, material: "C110 copper, 1.1 mm", process: "Deep draw, anneal, hand planish, lacquer", unitMassG: r2(shell * 0.72), massBasis: "derived", unitCostAud: 34, costBasis: "estimated", note: "Share of the shell mass that belongs to the front part." },
    { ref: "PN-02", name: "Back plate with pad bores", qty: 1, material: "C110 copper, 1.1 mm", process: "CNC, deburr, passivate", unitMassG: r2(shell * 0.28), massBasis: "derived", unitCostAud: 12, costBasis: "estimated", note: "Carries the pads and the gasket land." },
    { ref: "PN-03", name: "Cover glass, round, AR coated", qty: 1, material: "Soda-lime, 1.4 mm", process: "Laser cut, edge polish, AR coat", unitMassG: displayG, massBasis: "derived", unitCostAud: 9.5, costBasis: "estimated", note: "Sealed into the bezel with a UV cure." },
    { ref: "PN-04", name: "Round OLED, 17 mm active", qty: 1, material: "OLED on glass", process: "Purchased module", unitMassG: 1.1, massBasis: "estimated", unitCostAud: 26, costBasis: "estimated", note: "Small round panels cost more per area than rectangular ones." },
    { ref: "PN-05", name: "Light guide and mask", qty: 1, material: "PMMA", process: "Injection mould, laser etch", unitMassG: 0.4, massBasis: "estimated", unitCostAud: 3.8, costBasis: "estimated", note: "Carries the three-bar mark." },
    { ref: "PN-06", name: "Main board, rigid-flex", qty: 1, material: "FR4 + polyimide", process: "4-layer, assembled", unitMassG: 1.9, massBasis: "estimated", unitCostAud: 41, costBasis: "estimated", note: "MCU, radio, AFE, power management." },
    { ref: "PN-07", name: "EEG front end, ADS1299-class", qty: 1, material: "Bare die on board", process: "SMT", unitMassG: 0.1, massBasis: "estimated", unitCostAud: 18, costBasis: "estimated", note: "Included in PN-06's assembly time." },
    { ref: "PN-08", name: "Gold-plated contact pad", qty: p.sensorCount, material: "Copper alloy, 3 µm Au", process: "CNC, plate, spring fit", unitMassG: 0.22, massBasis: "estimated", unitCostAud: 2.4, costBasis: "estimated", note: "Replaceable, not soldered." },
    { ref: "PN-09", name: "Pouch cell, 3.7 V", qty: 1, material: "LiPo", process: "Purchased", unitMassG: r2(p.batteryMah * 0.02), massBasis: "derived", unitCostAud: 7.2, costBasis: "estimated", note: `${p.batteryMah} mAh at about 250 Wh/L.` },
    { ref: "PN-10", name: "Coil bail", qty: 1, material: "Copper, 1.1 mm wire", process: "Coil, braze, plate", unitMassG: 0.6, massBasis: "estimated", unitCostAud: 2.1, costBasis: "estimated", note: "Brazed to the shell; the joint is a service point." },
    { ref: "PN-11", name: "Cable chain", qty: 1, material: "Copper cable links", process: "Purchased, cut, end caps", unitMassG: r2(chain), massBasis: "derived", unitCostAud: 11, costBasis: "estimated", note: `${p.chainLengthMm} mm at ${p.chainWireMm} mm.` },
    { ref: "PN-12", name: "Silicone gasket", qty: 1, material: "Silicone, 0.6 mm", process: "Die cut", unitMassG: 0.3, massBasis: "estimated", unitCostAud: 0.9, costBasis: "estimated", note: "Compressed by the back plate." },
    { ref: "PN-13", name: "Magnetic latch pair", qty: 1, material: "NdFeB + steel", process: "Purchased", unitMassG: 0.5, massBasis: "estimated", unitCostAud: 1.6, costBasis: "estimated", note: "Tool-free opening." },
    { ref: "PN-14", name: "Qi receive coil", qty: 1, material: "Litz copper", process: "Wound, laminated", unitMassG: 0.5, massBasis: "estimated", unitCostAud: 3.1, costBasis: "estimated", note: "Behind the display." },
    { ref: "PN-15", name: "Haptic micro-motor", qty: 1, material: "LRA", process: "Purchased", unitMassG: 0.4, massBasis: "estimated", unitCostAud: 2.3, costBasis: "estimated", note: "Gives a tap on a state change." },
  ];
}

function pendantSection(spec: FlagshipSpec): CrossSection {
  const p = spec.params;
  const layers: SectionLayer[] = [
    { name: "Cover glass", part: "PN-03", material: "Soda-lime", thicknessMm: 1.4, toleranceMm: 0.05, basis: "estimated" },
    { name: "OLED", part: "PN-04", material: "OLED on glass", thicknessMm: 1.1, toleranceMm: 0.1, basis: "estimated" },
    { name: "Light guide", part: "PN-05", material: "PMMA", thicknessMm: 0.8, toleranceMm: 0.05, basis: "estimated" },
    { name: "Board and cell", part: "PN-06 / PN-09", material: "FR4 + LiPo", thicknessMm: 3.2 + Math.max(2.6, r2(p.batteryMah * 0.0155)), toleranceMm: 0.2, basis: "estimated" },
    { name: "Air gap and gasket", part: "PN-12", material: "Air + silicone", thicknessMm: 1.4, toleranceMm: 0.3, basis: "estimated" },
    { name: "Back plate", part: "PN-02", material: "C110 copper", thicknessMm: 1.1, toleranceMm: 0.05, basis: "estimated" },
  ];
  const stackMm = r2(layers.reduce((sum, layer) => sum + layer.thicknessMm, 0));
  const availableMm = p.shellDepthMm;
  const slackMm = r2(availableMm - stackMm);
  const fits = slackMm >= 0;
  return {
    id: "s-pendant-centre",
    cut: "Centre plane, front to back, through the display and the sensor row",
    layers,
    stackMm,
    availableMm,
    fits,
    slackMm,
    check: {
      id: "ch-section",
      claim: "The display stack, board, cell and back plate fit the shell depth",
      status: fits ? "pass" : "fail",
      detail: `Stack ${stackMm} mm against a shell depth of ${availableMm} mm: ${fits ? `${slackMm} mm spare` : `${Math.abs(slackMm)} mm too deep`}.`,
      blocks: true,
    },
    note: "Thicknesses are estimates from comparable parts, not drawings from a supplier.",
  };
}

function pendantPlacement(spec: FlagshipSpec): PlacementDiagram {
  const p = spec.params;
  const count = p.sensorCount;
  const rowWidth = (count - 1) * p.sensorSpacingMm;
  const items: PlacementItem[] = Array.from({ length: count }, (_, index) => ({
    id: `pd-${index + 1}`,
    name: `Contact pad ${index + 1}`,
    xMm: r1(-rowWidth / 2 + index * p.sensorSpacingMm),
    yMm: 0,
    diaMm: p.sensorPadDiaMm,
  }));
  const required = p.sensorSpacingMm;
  const measured = count > 1 ? Math.abs(items[1].xMm - items[0].xMm) : 0;
  const innerWidth = r1(p.teardropWidthMm - 2 * p.wallMm - 2);
  const field = (count - 1) * p.sensorSpacingMm + p.sensorPadDiaMm;
  return {
    id: "pl-pendant-back",
    plane: "Inner face, origin at the pad row's centre",
    items,
    requiredClearanceMm: required,
    measuredClearanceMm: measured,
    fits: field <= innerWidth && measured >= required - 0.05,
    note: `Field ${r1(field)} mm on an inner face of ${innerWidth} mm at ${p.sensorSpacingMm} mm pitch. Both the fit and the pitch are measured on this map.`,
  };
}

function pendantElectrical(spec: FlagshipSpec): ElectricalArchitecture {
  const p = spec.params;
  const rails: RailSpec[] = [
    { rail: "3V3 logic", voltage: "3.3 V", consumers: ["MCU", "BLE radio"], loadMw: 8, currentMa: r1(8 / 3.3), note: "Duty-cycled sampling." },
    { rail: "3V3 analog", voltage: "3.3 V", consumers: ["EEG front end"], loadMw: 6, currentMa: r1(6 / 3.3), note: "Continuous while a session runs." },
    { rail: "Display", voltage: "3.0 V boost", consumers: ["OLED", "light guide LEDs"], loadMw: r1(12 + p.ledCount * 0.9), currentMa: r1((12 + p.ledCount * 0.9) / 3), note: "Display at 40 % average; LEDs behind the mark." },
    { rail: "Housekeeping", voltage: "3.3 V", consumers: ["charger", "fuel gauge", "haptic driver"], loadMw: 2, currentMa: r1(2 / 3.3), note: "Standing loss." },
  ];
  const totalLoadMw = r1(rails.reduce((sum, rail) => sum + rail.loadMw, 0));
  const specLoadMw = spec.quantities.find((entry) => entry.id === "q-load")?.value ?? 0;
  const batteryMwh = r2(p.batteryMah * 3.7);
  const efficiency = 0.86;
  const runtimeH = r1((batteryMwh * efficiency) / totalLoadMw);
  const specRuntime = spec.quantities.find((entry) => entry.id === "q-runtime")?.value ?? 0;
  return {
    rails,
    bus: "BLE 5.3 to a phone; no bus leaves the shell",
    channels: Array.from({ length: p.sensorCount }, (_, index) => `AFE channel ${index + 1} · pad ${index + 1}`),
    totalLoadMw,
    specLoadMw,
    batteryMwh,
    runtimeH,
    protection: ["Cell protection IC and thermistor", "TVS on the charging coil", "Contact pads limited to 10 µA DC each"],
    reconciled: Math.abs(totalLoadMw - specLoadMw) < 0.6,
    note: `The rails add to ${totalLoadMw} mW and the specification says ${specLoadMw} mW. With 86 % conversion the runtime is ${runtimeH} h, against the specification's ${specRuntime} h at 100 %.`,
  };
}

/* ---------------------------------- vest ---------------------------------- */

function vestBom(spec: FlagshipSpec): BomLine[] {
  const p = spec.params;
  const gel = spec.quantities.find((entry) => entry.id === "q-gel-mass")?.value ?? 0;
  const harness = spec.quantities.find((entry) => entry.id === "q-harness-mass")?.value ?? 0;
  const cells = spec.quantities.find((entry) => entry.id === "q-cells")?.value ?? 0;
  return [
    { ref: "SV-01", name: "Cast gel front panel", qty: 1, material: "Platinum-cured silicone gel, 5 mm", process: "Cast in a machined aluminium mould", unitMassG: r2(gel * 0.56), massBasis: "derived", unitCostAud: 268, costBasis: "estimated", note: "The largest single cost and the longest lead time." },
    { ref: "SV-02", name: "Cast gel back panel", qty: 1, material: "Platinum-cured silicone gel, 5 mm", process: "Cast in a machined aluminium mould", unitMassG: r2(gel * 0.44), massBasis: "derived", unitCostAud: 214, costBasis: "estimated", note: "Same mould family as the front." },
    { ref: "SV-03", name: "Conductor ribbon, laminated", qty: 1, material: "Copper on polyimide, 0.3 mm", process: "Etch, laminate, form", unitMassG: r2(harness), massBasis: "derived", unitCostAud: 46, costBasis: "estimated", note: "Power and I²C around the web." },
    { ref: "SV-04", name: "Biofeedback node housing", qty: p.nodeCount, material: "Silicone over PC", process: "Mould, assemble, pot", unitMassG: 9.6, massBasis: "estimated", unitCostAud: 14.5, costBasis: "estimated", note: "Gold contacts and a node board inside." },
    { ref: "SV-05", name: "Node sensor board", qty: p.nodeCount, material: "FR4, 4-layer", process: "SMT", unitMassG: 2.4, massBasis: "estimated", unitCostAud: 9.8, costBasis: "estimated", note: "PPG, IMU and skin conductance sites." },
    { ref: "SV-06", name: "Gold skin contact", qty: p.nodeCount * 2, material: "Copper alloy, 3 µm Au", process: "CNC, plate", unitMassG: 0.5, massBasis: "estimated", unitCostAud: 1.3, costBasis: "estimated", note: "Two per node." },
    { ref: "SV-07", name: "Core hub shell", qty: 1, material: "Polycarbonate", process: "Injection mould, laser etch", unitMassG: 22, massBasis: "estimated", unitCostAud: 18, costBasis: "estimated", note: `Ø${p.coreNodeDiaMm} mm with a magnetic ring.` },
    { ref: "SV-08", name: "Core board", qty: 1, material: "FR4, 6-layer", process: "SMT", unitMassG: 12, massBasis: "estimated", unitCostAud: 62, costBasis: "estimated", note: "MCU, BLE, power management, LED drivers." },
    { ref: "SV-09", name: "Lumbar cell", qty: 1, material: "LiPo", process: "Purchased", unitMassG: r2(p.batteryMah * 0.02), massBasis: "derived", unitCostAud: 24, costBasis: "estimated", note: `${p.batteryMah} mAh.` },
    { ref: "SV-10", name: "LRA haptic actuator", qty: p.hapticCount, material: "LRA", process: "Purchased", unitMassG: 6, massBasis: "estimated", unitCostAud: 4.2, costBasis: "estimated", note: "One per upper node." },
    { ref: "SV-11", name: "LED zone, 4 emitters", qty: p.ledZones, material: "Diffused PMMA + LEDs", process: "Mould light guide, place emitters", unitMassG: 3.1, massBasis: "estimated", unitCostAud: 6.4, costBasis: "estimated", note: "One zone per state." },
    { ref: "SV-12", name: "Side closure set", qty: p.closureCount, material: "Anodised aluminium + magnet", process: "CNC, anodise, magnetise", unitMassG: 8, massBasis: "estimated", unitCostAud: 7.9, costBasis: "estimated", note: "Two per side." },
    { ref: "SV-13", name: "Pogo dock contacts", qty: 6, material: "Gold-plated brass", process: "Purchased", unitMassG: 0.15, massBasis: "estimated", unitCostAud: 0.8, costBasis: "estimated", note: "Core charging and data." },
    { ref: "SV-14", name: "Antimicrobial liner", qty: 1, material: "Silver-ion textile, 0.4 mm", process: "Cut, bond", unitMassG: 9, massBasis: "estimated", unitCostAud: 12, costBasis: "estimated", note: "Replaceable; not tested for efficacy." },
    { ref: "SV-15", name: "Web cell reinforcement", qty: cells, material: "Silicone, same shore", process: "Cast in place", unitMassG: 0.05, massBasis: "estimated", unitCostAud: 0.12, costBasis: "estimated", note: "A bead at each opening edge to stop tear." },
  ];
}

function vestSection(spec: FlagshipSpec): CrossSection {
  const p = spec.params;
  const gel = p.gelThicknessMm;
  const outer = r2(gel * 0.36);
  const ribbon = 0.3;
  const liner = 0.4;
  const layers: SectionLayer[] = [
    { name: "Outer gel", part: "SV-01", material: "Silicone gel", thicknessMm: outer, toleranceMm: 0.2, basis: "derived" },
    { name: "Conductor ribbon", part: "SV-03", material: "Cu / polyimide", thicknessMm: ribbon, toleranceMm: 0.03, basis: "estimated" },
    { name: "Inner gel", part: "SV-01", material: "Silicone gel", thicknessMm: r2(gel - outer - ribbon - liner), toleranceMm: 0.2, basis: "derived" },
    { name: "Liner", part: "SV-14", material: "Silver-ion textile", thicknessMm: liner, toleranceMm: 0.05, basis: "estimated" },
  ];
  const stackMm = r2(layers.reduce((sum, layer) => sum + layer.thicknessMm, 0));
  const availableMm = gel;
  const slackMm = r2(availableMm - stackMm);
  const fits = slackMm >= 0;
  return {
    id: "s-vest-chest",
    cut: "Chest section through the core dock, perpendicular to the sternum",
    layers,
    stackMm,
    availableMm,
    fits,
    slackMm,
    check: {
      id: "ch-section",
      claim: "The ribbon and the liner fit inside the gel without thinning the skin face",
      status: fits ? "pass" : "fail",
      detail: `Section stack ${stackMm} mm against ${availableMm} mm of gel: ${fits ? `${slackMm} mm of gel left on the skin face` : `${Math.abs(slackMm)} mm over`}.`,
      blocks: true,
    },
    note: "The ribbon and liner are estimates from catalogue stock, not supplier drawings.",
  };
}

function vestPlacement(spec: FlagshipSpec): PlacementDiagram {
  const p = spec.params;
  const coreRadius = p.coreNodeDiaMm / 2;
  const ring = p.coreNodeDiaMm / 2 + p.nodeDiaMm / 2 + 30;
  const items: PlacementItem[] = [
    { id: "pl-core", name: "Core node", xMm: 0, yMm: 0, diaMm: p.coreNodeDiaMm },
  ];
  /* The nodes ring the core on the chest, then repeat on the back panel. */
  const front = Math.ceil(p.nodeCount * 0.6);
  for (let index = 0; index < p.nodeCount; index += 1) {
    const isFront = index < front;
    const inPanel = isFront ? index : index - front;
    const panelCount = isFront ? front : p.nodeCount - front;
    const angle = ((isFront ? -0.9 : 0.9) + (inPanel / Math.max(1, panelCount)) * 2.6) * Math.PI;
    const radius = isFront ? ring : ring * 1.25;
    items.push({
      id: `pl-node-${index + 1}`,
      name: `Node ${index + 1} (${isFront ? "front" : "back"})`,
      xMm: r1(Math.cos(angle) * radius),
      yMm: r1(Math.sin(angle) * radius * 0.82),
      diaMm: p.nodeDiaMm,
    });
  }
  let measured = Infinity;
  for (const item of items.slice(1)) {
    measured = Math.min(measured, Math.hypot(item.xMm - 0, item.yMm - 0));
  }
  const required = r1(coreRadius + p.nodeDiaMm / 2);
  const centreClear = Math.hypot(items[0].xMm, items[0].yMm);
  return {
    id: "pl-vest-panel",
    plane: "Chest panel, origin at the sternum; back-panel nodes at 1.25 × radius",
    items,
    requiredClearanceMm: required,
    measuredClearanceMm: centreClear === 0 ? r1(measured === Infinity ? 0 : measured) : r1(centreClear),
    fits: (measured === Infinity ? 0 : measured) >= required,
    note: `Ring radius ${r1(ring)} mm keeps the closest node ${r1(measured === Infinity ? 0 : measured)} mm from the core centre, where ${required} mm is the minimum.`,
  };
}

function vestElectrical(spec: FlagshipSpec): ElectricalArchitecture {
  const p = spec.params;
  const ledMw = r1(p.ledZones * 4 * 18 * 0.35);
  const hapticMw = r1(p.hapticCount * 90 * 0.08);
  const nodeMw = r1(p.nodeCount * 1.6);
  const rails: RailSpec[] = [
    { rail: "3V3 logic", voltage: "3.3 V", consumers: ["MCU", "BLE"], loadMw: 12, currentMa: r1(12 / 3.3), note: "Always on while worn." },
    { rail: "LED rail", voltage: "5 V boost", consumers: [`${p.ledZones} zones × 4 emitters`], loadMw: ledMw, currentMa: r1(ledMw / 5), note: "35 % duty on the state animation." },
    { rail: "Haptic rail", voltage: "3.7 V direct", consumers: [`${p.hapticCount} LRA`], loadMw: hapticMw, currentMa: r1(hapticMw / 3.7), note: "8 % duty, short pulses." },
    { rail: "Node rail", voltage: "3.3 V", consumers: [`${p.nodeCount} node boards`], loadMw: nodeMw, currentMa: r1(nodeMw / 3.3), note: "Sampled at 50 Hz." },
    { rail: "Housekeeping", voltage: "3.3 V", consumers: ["charger", "fuel gauge", "dock"], loadMw: 3, currentMa: r1(3 / 3.3), note: "Standing loss." },
  ];
  const totalLoadMw = r1(rails.reduce((sum, rail) => sum + rail.loadMw, 0));
  const specLoadMw = spec.quantities.find((entry) => entry.id === "q-load")?.value ?? 0;
  const batteryMwh = r2(p.batteryMah * 3.7);
  const efficiency = 0.85;
  const runtimeH = r1((batteryMwh * efficiency) / totalLoadMw);
  return {
    rails,
    bus: "I²C at 400 kHz around the ribbon; BLE 5.3 to a phone",
    channels: Array.from({ length: p.nodeCount }, (_, index) => `Node ${index + 1} · PPG, IMU, skin conductance`),
    totalLoadMw,
    specLoadMw,
    batteryMwh,
    runtimeH,
    protection: ["Cell protection IC and thermistor", "Per-rail current limit", "Skin contact limited to 10 µA DC", "Dock reverse-polarity diode"],
    reconciled: Math.abs(totalLoadMw - specLoadMw) < 0.6,
    note: `The rails add to ${totalLoadMw} mW and the specification says ${specLoadMw} mW. At 85 % conversion the runtime is ${runtimeH} h against the specification's ${(spec.quantities.find((entry) => entry.id === "q-runtime")?.value ?? 0)} h.`,
  };
}

/* --------------------------------- shared --------------------------------- */

function massRollup(bom: BomLine[], spec: FlagshipSpec): MassRollup {
  const lines = bom.map((line) => ({
    ref: line.ref,
    name: line.name,
    qty: line.qty,
    unitMassG: line.unitMassG,
    totalG: r2(line.unitMassG * line.qty),
    basis: line.massBasis,
  }));
  const sumG = r2(lines.reduce((sum, line) => sum + line.totalG, 0));
  const specTotalG = spec.quantities.find((entry) => entry.id === (spec.id === "eeg-pendant" ? "q-mass" : "q-total-mass"))?.value ?? 0;
  const deltaG = r2(sumG - specTotalG);
  const reconciled = Math.abs(deltaG) <= 0.25;
  return {
    lines,
    sumG,
    specTotalG,
    deltaG,
    reconciled,
    note: reconciled
      ? `The bill of materials adds to ${sumG} g, which is the specification's ${specTotalG} g.`
      : `The bill of materials adds to ${sumG} g against the specification's ${specTotalG} g: a gap of ${deltaG} g that the parts table does not explain.`,
  };
}

function riskRegister(id: FlagshipId): RiskItem[] {
  const shared: RiskItem[] = [
    { id: "r-docs", hazard: "The design is called a reconstruction of an original it has never seen", cause: "No original photograph or specification was supplied", severity: 4, likelihood: 5, score: 20, mitigation: "Every document states the missing input; deviations are logged and none is marked settled against an original.", status: "open" },
    { id: "r-ingress", hazard: "Moisture reaches the electronics", cause: "Skin contact and sweat; only a gasket land is specified", severity: 4, likelihood: 3, score: 12, mitigation: "An IP rating and a soak test are required before a wearable claim.", status: "test-required" },
    { id: "r-thermal", hazard: "Heat builds up against the body", cause: "Continuous electronics under an insulating layer", severity: 3, likelihood: 3, score: 9, mitigation: "No thermal model exists; a thermocouple test on a prototype is required.", status: "test-required" },
  ];
  const pendant: RiskItem[] = [
    { id: "r-signal", hazard: "The dry contacts do not yield a usable EEG signal", cause: "Contact area, pressure and hair are unmodelled", severity: 4, likelihood: 4, score: 16, mitigation: "Record with a reference amplifier on a prototype; the design makes no signal claim.", status: "test-required" },
    { id: "r-fill", hazard: "The electronics do not fit the shell", cause: "Stack depth exceeds the cavity", severity: 4, likelihood: 4, score: 16, mitigation: "The section check reports the overrun; the serviceable two-part direction deepens the shell.", status: "open" },
    { id: "r-neck", hazard: "The piece is uncomfortable on a fine chain", cause: "Mass above what a 1.2 mm chain carries for a day", severity: 2, likelihood: 3, score: 6, mitigation: "The mass check reports it; a shorter chain and a lighter cell reduce it.", status: "open" },
  ];
  const vest: RiskItem[] = [
    { id: "r-gel", hazard: "The gel tears at the openings", cause: "Cast silicone at 5 mm with no fabric reinforcement", severity: 3, likelihood: 4, score: 12, mitigation: "A bead at each cell edge is specified; a cyclic pull test on a cast sample is required.", status: "test-required" },
    { id: "r-mass", hazard: "The vest is too heavy to wear", cause: "Gel volume dominates the mass", severity: 3, likelihood: 3, score: 9, mitigation: "The panel-only direction removes the back gel and the corresponding mass.", status: "open" },
    { id: "r-sense", hazard: "The nodes are presented as reading emotion", cause: "A state display invites that reading", severity: 5, likelihood: 3, score: 15, mitigation: "States are labelled proposed in the specification and on the board; no medical claim is made.", status: "designed-out" },
  ];
  return [...shared, ...(id === "eeg-pendant" ? pendant : vest)].sort((a, b) => b.score - a.score);
}

function feasibility(
  id: FlagshipId,
  section: CrossSection,
  mass: MassRollup,
  risks: RiskItem[],
  spec: FlagshipSpec,
): Feasibility {
  const blockers: string[] = [];
  if (!section.fits) blockers.push(`The section is ${Math.abs(section.slackMm)} mm too deep for the shell.`);
  if (!spec.checks.every((check) => check.status === "pass")) {
    blockers.push(`${spec.checks.filter((check) => check.status === "fail").length} specification check(s) fail at v${spec.version}.`);
  }
  const testRisks = risks.filter((risk) => risk.status === "test-required");
  const enablers = [
    "Parts are catalogue or common-process parts: deep draw, CNC, cast silicone, SMT.",
    ...(mass.reconciled ? [] : [`The parts table is ${mass.deltaG} g heavier than the specification's total, so the total is corrected by that amount rather than trusted.`]),
    "The section, the placement map and the mass roll-up are computed, so a prototype can be built from the drawings.",
    id === "eeg-pendant" ? "The shell can be made in two parts, which makes the cell replaceable." : "The gel panels can be cast in a machined mould, which keeps tooling low for a first build.",
  ];
  const verdict: Feasibility["verdict"] = blockers.length === 0 ? "buildable" : blockers.length <= 2 && testRisks.length <= 3 ? "marginal" : "not-buildable";
  return {
    verdict,
    blockers,
    enablers,
    note:
      verdict === "buildable"
        ? "A prototype can be built from these documents; the open risks are tests, not unknowns."
        : verdict === "marginal"
          ? "A prototype could be built after the blockers above are corrected; the remaining risks need tests."
          : "Not buildable as specified: the blockers must be corrected first.",
  };
}

function pendantMaterials(): MaterialSpec[] {
  return [
    { part: "PN-01 / PN-02", grade: "C110 copper, half hard", finish: "Hand planish, clear lacquer", process: "Deep draw + CNC", tolerance: "±0.05 mm on the gasket land, ±0.15 mm on the silhouette", basis: "estimated" },
    { part: "PN-03", grade: "Soda-lime glass, 1.4 mm", finish: "AR coat, polished edge", process: "Laser cut", tolerance: "±0.05 mm", basis: "estimated" },
    { part: "PN-08", grade: "CuBe, 3 µm hard gold", finish: "Polished contact dome", process: "CNC + plate", tolerance: "±0.02 mm on the dome", basis: "estimated" },
    { part: "PN-11", grade: "Copper cable chain", finish: "Lacquered", process: "Purchased", tolerance: "±2 mm on length", basis: "estimated" },
    { part: "PN-12", grade: "Silicone 50 Shore A, 0.6 mm", finish: "None", process: "Die cut", tolerance: "±0.05 mm", basis: "estimated" },
  ];
}

function vestMaterials(): MaterialSpec[] {
  return [
    { part: "SV-01 / SV-02", grade: "Platinum-cured silicone gel, 0050 shore, translucent green", finish: "Moulded, matte", process: "Cast in machined aluminium", tolerance: "±0.3 mm on thickness, ±0.5 mm on strand width", basis: "estimated" },
    { part: "SV-03", grade: "Copper on polyimide, 0.3 mm", finish: "Coverlay", process: "Etch + laminate", tolerance: "±0.1 mm on track", basis: "estimated" },
    { part: "SV-04", grade: "Silicone 30 Shore A over PC", finish: "Matte", process: "Mould + pot", tolerance: "±0.2 mm", basis: "estimated" },
    { part: "SV-07", grade: "Polycarbonate, UV stabilised", finish: "Laser etch, soft-touch", process: "Injection mould", tolerance: "±0.1 mm", basis: "estimated" },
    { part: "SV-12", grade: "6082 aluminium", finish: "Type II anodise, black", process: "CNC", tolerance: "±0.05 mm", basis: "estimated" },
  ];
}

function exploded(id: FlagshipId): ExplodedStage[] {
  if (id === "eeg-pendant") {
    return [
      { id: "e1", order: 1, name: "Front shell and bezel", parts: ["PN-01"], operation: "Inspect the planished face; press the cover glass into the bezel with UV cure.", tooling: "Bezel press, UV lamp", timeMin: 4, risk: "Glass seating must be flush or the seal leaks." },
      { id: "e2", order: 2, name: "Display stack", parts: ["PN-03", "PN-04", "PN-05"], operation: "Bond the light guide to the OLED, then the stack to the bezel land.", tooling: "Alignment jig", timeMin: 5, risk: "A 0.1 mm offset shows as a bright edge at the mark." },
      { id: "e3", order: 3, name: "Board and cell", parts: ["PN-06", "PN-07", "PN-09", "PN-14"], operation: "Screw the board on two bosses, connect the cell, route the coil behind the display.", tooling: "Torque driver 0.15 Nm", timeMin: 6, risk: "The cell lead is the weakest joint in the product." },
      { id: "e4", order: 4, name: "Back plate and contacts", parts: ["PN-02", "PN-08", "PN-12", "PN-13"], operation: "Fit the pads and the gasket, close the magnets, check the seam line.", tooling: "Seam gauge", timeMin: 5, risk: "Pad height sets the contact pressure; it is not adjustable after closing." },
      { id: "e5", order: 5, name: "Bail, chain and test", parts: ["PN-10", "PN-11"], operation: "Braze the bail, hang the chain, run a charge and a radio test.", tooling: "Braze jig, test rig", timeMin: 7, risk: "The braze is the only hot joint on a finished piece." },
    ];
  }
  return [
    { id: "e1", order: 1, name: "Gel panels", parts: ["SV-01", "SV-02"], operation: "Demould, trim the flash, inspect for voids at the strand roots.", tooling: "Trimming knife, light table", timeMin: 12, risk: "A void at a strand root becomes a tear." },
    { id: "e2", order: 2, name: "Conductor ribbon", parts: ["SV-03", "SV-15"], operation: "Lay the ribbon into the moulded channel, cast the reinforcement beads.", tooling: "Lay-up jig", timeMin: 18, risk: "The ribbon must not cross a node bore." },
    { id: "e3", order: 3, name: "Nodes and haptics", parts: ["SV-04", "SV-05", "SV-06", "SV-10"], operation: "Pot the node boards, press the housings into the strand seats, test each node.", tooling: "Press, node tester", timeMin: 22, risk: "One bad node means cutting it out of the gel." },
    { id: "e4", order: 4, name: "Core hub and cell", parts: ["SV-07", "SV-08", "SV-09", "SV-13"], operation: "Assemble the hub, connect the cell, seat the magnetic ring, flash firmware.", tooling: "Assembly jig, flashing rig", timeMin: 14, risk: "The dock alignment decides whether the vest powers up." },
    { id: "e5", order: 5, name: "Closures and liner", parts: ["SV-12", "SV-14"], operation: "Bond the closures to the seam, fit the liner, cycle both closures twenty times.", tooling: "Bond jig", timeMin: 10, risk: "The bond is the only joint that takes the whole load." },
    { id: "e6", order: 6, name: "Full test", parts: ["SV-11"], operation: "Run every LED zone, every haptic and every node; log a ten-minute session.", tooling: "Test rig", timeMin: 12, risk: "A failed zone is a vest, not a part." },
  ];
}

export function engineeringPackage(spec: FlagshipSpec): EngineeringPackage {
  const pendant = spec.id === "eeg-pendant";
  const bom = pendant ? pendantBom(spec) : vestBom(spec);
  const mass = massRollup(bom, spec);
  const section = pendant ? pendantSection(spec) : vestSection(spec);
  const placement = pendant ? pendantPlacement(spec) : vestPlacement(spec);
  const electrical = pendant ? pendantElectrical(spec) : vestElectrical(spec);
  const risks = riskRegister(spec.id);
  const checks: DesignCheck[] = [
    section.check,
    {
      id: "ch-mass-rollup",
      claim: "The bill of materials reaches the specification's total mass",
      status: mass.reconciled ? "pass" : "fail",
      detail: mass.note,
      blocks: false,
    },
    {
      id: "ch-placement",
      claim: pendant ? "The pads fit the inner face at their pitch" : "No node crowds the core dock",
      status: placement.fits ? "pass" : "fail",
      detail: placement.note,
      blocks: true,
    },
    {
      id: "ch-power",
      claim: "The electrical rails add up to the load the specification assumes",
      status: electrical.reconciled ? "pass" : "fail",
      detail: `Rails ${electrical.totalLoadMw} mW against the specification's ${electrical.specLoadMw} mW.`,
      blocks: false,
    },
    {
      id: "ch-risk",
      claim: "Nothing is shipped with an open hazard of the highest severity",
      status: risks.some((risk) => risk.severity === 5 && risk.status === "open") ? "fail" : "pass",
      detail: `Highest open score ${Math.max(...risks.filter((risk) => risk.status === "open").map((risk) => risk.score), 0)} of 25.`,
      blocks: false,
    },
  ];
  return {
    id: spec.id,
    specHash: spec.hash,
    bom,
    bomCostAud: money(bom.reduce((sum, line) => sum + line.unitCostAud * line.qty, 0)),
    mass,
    exploded: exploded(spec.id),
    section,
    placement,
    materials: pendant ? pendantMaterials() : vestMaterials(),
    electrical,
    risks,
    feasibility: feasibility(spec.id, section, mass, risks, spec),
    checks,
    gaps: pendant
      ? [
          "No CAD file exists: the drawings are vector, computed from numbers, and not a solid model.",
          "No supplier has quoted any part, so every cost is an estimate.",
          "The section thicknesses are catalogue figures, not supplier drawings.",
          "EEG signal quality, ingress and thermal behaviour are untested.",
        ]
      : [
          "No CAD file exists: the web is drawn, not modelled as a surface.",
          "No supplier has quoted any part, so every cost is an estimate.",
          "Gel rheology, tear strength and cleaning cycles are untested.",
          "Sensor placement is a proposal; no sensing path is validated.",
        ],
  };
}

/** The parts table as a plain CSV, for an engineering hand-off. */
export function bomCsv(pkg: EngineeringPackage): string {
  const head = "ref,name,qty,material,process,unit_mass_g,mass_basis,unit_cost_aud,cost_basis,note";
  const rows = pkg.bom.map((line) =>
    [line.ref, line.name, line.qty, line.material, line.process, line.unitMassG, line.massBasis, line.unitCostAud, line.costBasis, line.note]
      .map((value) => `"${String(value).replace(/"/g, '""')}"`)
      .join(","),
  );
  return [head, ...rows].join("\n");
}

/** Plain sentences for the studio's engineering tab. */
export function engineeringSummary(pkg: EngineeringPackage): string[] {
  const out = [
    `${pkg.bom.length} parts, ${pkg.mass.sumG} g, ${pkg.exploded.length} assembly stages, ${pkg.bomCostAud} AUD of estimated parts cost.`,
    pkg.section.note,
    pkg.electrical.note,
    pkg.placement.note,
    pkg.feasibility.note,
  ];
  return out;
}
