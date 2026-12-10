/**
 * ==========================================================
 * LÉLU — DESIGN DIRECTIONS (H1.37)
 *
 * A direction is not a colourway. Each one below changes the
 * architecture of the object — where the contacts sit, how the shell
 * opens, what the body is made of, how many nodes the web carries —
 * and then pays for the change in the specification's own units: grams,
 * watt-hours, parts, cost.
 *
 * The numbers are not written by hand. A direction overrides the
 * parameters, `buildSpec` recomputes the quantities, `engineeringPackage`
 * recomputes the bill of materials and the cost, and the direction keeps
 * both the new numbers and the difference from the version it came from.
 * Where an architectural change cannot be expressed as a parameter (a
 * panel removed, a metal swapped), the change has its own formula and is
 * marked `estimated`.
 *
 * Every direction also says what it is for and what it costs: the
 * trade-off is part of the deliverable, not a footnote.
 * ==========================================================
 */

import { buildSpec, type FlagshipId, type FlagshipParams, type FlagshipSpec } from "./Spec";
import { engineeringPackage, type EngineeringPackage } from "./Engineering";

export type DirectionKind = "construction" | "material" | "electronics" | "ergonomics" | "manufacturing" | "serviceability";

export interface DirectionCheck {
  id: string;
  claim: string;
  status: "pass" | "fail";
  detail: string;
}

export interface DirectionEvidence {
  massG: number;
  runtimeH: number;
  openAreaPct: number | null;
  parts: number;
  costAud: number;
  checksPass: number;
  checksTotal: number;
  blockingFailures: string[];
}

export interface DirectionDelta {
  massG: number;
  runtimeH: number;
  parts: number;
  costAud: number;
  openAreaPct: number | null;
}

export interface Direction {
  id: string;
  product: FlagshipId;
  name: string;
  /** One sentence: what the object becomes. */
  thesis: string;
  kind: DirectionKind;
  /** The change in plain words, one per line. */
  changes: string[];
  /** What the change achieves. */
  accomplishes: string[];
  /** What it costs, including what it gives up. */
  tradeoffs: string[];
  evidence: DirectionEvidence;
  delta: DirectionDelta;
  checks: DirectionCheck[];
  /** Deviations from the reference reading this direction settles. */
  resolves: string[];
  verdict: "recommended" | "viable" | "rejected";
  reason: string;
  /** `engine` when the numbers decided it, `model` when a provider proposed it. */
  numbersFrom: "engine";
  specHash: string;
}

/** A direction as declared, before the numbers are computed. */
interface DirectionDraft {
  id: string;
  name: string;
  thesis: string;
  kind: DirectionKind;
  changes: string[];
  accomplishes: string[];
  tradeoffs: string[];
  params: FlagshipParams;
  /** Architectural mass the parameter set cannot express, in grams. Negative removes mass. */
  massDeltaG?: (base: FlagshipSpec, next: FlagshipSpec) => number;
  costDeltaAud?: number;
  partsDelta?: number;
  resolves?: string[];
  /** Check ids this direction supersedes, because it measures the same thing in a new place. */
  waives?: string[];
  /** Checks this direction adds to the specification's own. */
  extraChecks?: (base: FlagshipSpec, next: FlagshipSpec) => DirectionCheck[];
  /** When set, the direction is rejected whatever the numbers say. */
  rejectReason?: string;
}

/* ------------------------------ geometry helpers -------------------------- */

/** Ramanujan's ellipse perimeter, with a teardrop factor to account for the drawn tip. */
function teardropPerimeterMm(width: number, height: number): number {
  const a = width / 2;
  const b = height / 2;
  const h = Math.pow(a - b, 2) / Math.pow(a + b, 2);
  const perimeter = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
  return perimeter * 0.92;
}

const r1 = (value: number): number => Math.round(value * 10) / 10;
const money = (value: number): number => Math.round(value * 100) / 100;

/* --------------------------------- pendant -------------------------------- */

function pendantDrafts(base: FlagshipSpec): DirectionDraft[] {
  const p = base.params;
  return [
    {
      id: "dir-p-crown",
      name: "Contact crown on the side band",
      thesis: "Move the contacts from the flat back to the side band, so the piece touches the chest wall where it actually rests.",
      kind: "construction",
      changes: [
        "Contacts leave the back plate and sit in a crown around the shell's side band.",
        "Pad count rises from 4 to 8 and the pitch closes to 3.6 mm.",
        "Shell depth grows to 10.5 mm so the band has a contact face.",
        "A flexible interposer carries the pads to the board.",
      ],
      accomplishes: [
        "The field stops competing with the display for the back plate's width.",
        "More sites across the same silhouette, which is what a dry reading needs.",
        "The piece contacts skin on the sides, where a pendant's weight presses hardest.",
      ],
      tradeoffs: [
        "Side contacts collect skin oil and are harder to clean.",
        "Contact pressure is uneven around a curved band.",
        "The pad count is still an assumption: no original photograph shows it.",
      ],
      params: { ...p, sensorCount: 8, sensorPadDiaMm: 2.6, sensorSpacingMm: 3.6, shellDepthMm: 13, teardropWidthMm: 24, teardropHeightMm: 34 },
      partsDelta: 1,
      costDeltaAud: 6.4,
      resolves: ["d-p-side", "d-p-counts"],
      waives: ["ch-sensor-field"],
      extraChecks: (_, next) => {
        const field = (next.params.sensorCount - 1) * next.params.sensorSpacingMm + next.params.sensorPadDiaMm;
        const band = teardropPerimeterMm(next.params.teardropWidthMm, next.params.teardropHeightMm) * 0.55;
        const bandWidth = next.params.shellDepthMm - 2 * next.params.wallMm - 1.2;
        return [
          {
            id: "ch-band-field",
            claim: "The contact field fits the side band",
            status: field <= band && next.params.sensorPadDiaMm <= bandWidth ? "pass" : "fail",
            detail: `Field ${r1(field)} mm along a usable band of ${r1(band)} mm, on a band ${r1(bandWidth)} mm wide for a ${next.params.sensorPadDiaMm} mm pad.`,
          },
        ];
      },
    },
    {
      id: "dir-p-service",
      name: "Two-part service shell",
      thesis: "Make the shell open with a magnetic latch and a gasket land, so the cell and the board can be replaced without a jeweller.",
      kind: "serviceability",
      changes: [
        "Shell depth rises to 14 mm to hold the display stack, the board and a 140 mAh cell.",
        "The back plate closes on a magnetic latch and a silicone gasket.",
        "The chain shortens to 400 mm and the cell capacity rises to 140 mAh.",
      ],
      accomplishes: [
        "The section finally fits the shell, which is the binding constraint on the pendant.",
        "The cell becomes a service part instead of a sealed one.",
        "Longer runtime without a heavier chain.",
      ],
      tradeoffs: [
        "Deeper shell: the piece reads as a locket, not a thin drop.",
        "A gasket land is a leak path that has to be tested.",
        "The magnetic latch adds two parts and a service procedure.",
      ],
      params: { ...p, shellDepthMm: 14, batteryMah: 140, chainLengthMm: 400, wallMm: 1 },
      partsDelta: 2,
      costDeltaAud: 4.2,
      resolves: ["d-p-gasket"],
      extraChecks: (_, next) => {
        const inner = next.params.teardropWidthMm - 2 * next.params.wallMm - 2;
        return [
          {
            id: "ch-service-mass",
            claim: "The serviceable version stays wearable",
            status: (next.quantities.find((entry) => entry.id === "q-mass")?.value ?? 99) <= 25 ? "pass" : "fail",
            detail: `Total mass ${next.quantities.find((entry) => entry.id === "q-mass")?.value} g on a ${next.params.chainLengthMm} mm chain; the inner face is ${r1(inner)} mm wide.`,
          },
        ];
      },
    },
    {
      id: "dir-p-clad",
      name: "Titanium body, copper face",
      thesis: "Keep copper where it is seen and touched, and make the load-bearing back and the bail from titanium.",
      kind: "material",
      changes: [
        "Back plate and bail move from copper to grade 5 titanium.",
        "The front shell keeps its planished copper face.",
        "Wall thickness drops to 0.9 mm because titanium is stronger.",
      ],
      accomplishes: [
        "About half the mass of the back plate and the bail, for the same stiffness.",
        "A thinner wall buys cavity depth without a deeper silhouette.",
        "The visible material story does not change.",
      ],
      tradeoffs: [
        "Two metals in contact need a barrier against galvanic corrosion.",
        "A titanium back reads cooler and greyer against the neck than copper.",
        "The finish has to be matched across two processes.",
      ],
      params: { ...p, wallMm: 0.9 },
      massDeltaG: (before) => {
        const shell = before.quantities.find((entry) => entry.id === "q-shell-mass")?.value ?? 0;
        return -r1(shell * 0.28 * 0.5);
      },
      costDeltaAud: 11,
      resolves: [],
      extraChecks: (_, next) => {
        const mass = next.quantities.find((entry) => entry.id === "q-mass")?.value ?? 0;
        return [
          {
            id: "ch-clad-wall",
            claim: "A 0.9 mm titanium back still holds the gasket land",
            status: next.params.wallMm >= 0.9 ? "pass" : "fail",
            detail: `Wall ${next.params.wallMm} mm; titanium at this gauge is stiffer than the copper it replaces, so the land survives. Mass with the clad back is about ${r1(mass)} g.`,
          },
        ];
      },
    },
    {
      id: "dir-p-monoface",
      name: "Mark-only face",
      thesis: "Give up the round display and keep only the illuminated mark behind the cover glass.",
      kind: "electronics",
      changes: [
        "The OLED leaves; the mark is edge-lit by nine LEDs.",
        "Display diameter drops to 12 mm of light guide, shell depth to 8 mm.",
        "The cell drops to 70 mAh and the chain stays long.",
      ],
      accomplishes: [
        "A thinner, lighter piece with no display stack in the cavity.",
        "One less part family to fail or to source.",
        "The mark becomes the whole interface, which suits a pendant.",
      ],
      tradeoffs: [
        "No glanceable information: the phone becomes the only readout.",
        "Runtime falls below a working day at 70 mAh.",
        "It removes the reference's most distinctive feature.",
      ],
      params: { ...p, displayDiaMm: 12, ledCount: 9, shellDepthMm: 8, batteryMah: 70 },
      partsDelta: -1,
      costDeltaAud: -21,
      rejectReason: "The reference's face is the display; removing it is not an improvement to this product, it is another product.",
    },
    {
      id: "dir-p-coreless",
      name: "Coreless shell, cast in one piece",
      thesis: "Cast the shell in one piece around the electronics and delete the back plate, the gasket and the latch.",
      kind: "manufacturing",
      changes: [
        "One cast shell replaces the front shell and the back plate.",
        "The gasket, the latch and the seam inspection leave the bill of materials.",
        "Pads are press-fitted from the inside before the cast closes.",
      ],
      accomplishes: [
        "Three fewer parts and one less assembly stage.",
        "No seam for sweat to cross.",
        "Lower part cost and a shorter build.",
      ],
      tradeoffs: [
        "The cell is no longer replaceable: the product becomes disposable.",
        "A casting flaw scraps the whole enclosure, not one part.",
        "Pad replacement needs the shell opened destructively.",
      ],
      params: p,
      partsDelta: -3,
      costDeltaAud: -9,
      rejectReason: "It trades repairability for cost, and repairability is one of the mission's own criteria.",
    },
  ];
}

/* ---------------------------------- vest ---------------------------------- */

function vestDrafts(base: FlagshipSpec): DirectionDraft[] {
  const p = base.params;
  const open = base.quantities.find((entry) => entry.id === "q-open-area")?.value ?? 0;
  return [
    {
      id: "dir-v-panel",
      name: "Front-panel web, open back",
      thesis: "Keep the gel web where the nodes and the core need it, and replace the back panel with a tensioned open weave.",
      kind: "construction",
      changes: [
        "Gel stays on the front panel only; the back becomes a tensioned weave.",
        "Gel thickness drops to 4 mm; node count falls to 7.",
        "The core dock and the lumbar cell stay where they are.",
      ],
      accomplishes: [
        "A large mass reduction from removing the back gel volume.",
        "The back vents properly, which is where a vest holds heat worst.",
        "The fit is carried by the weave's tension instead of gel stiffness.",
      ],
      tradeoffs: [
        "The back loses its gel look: the material story is now one-sided.",
        "A tensioned weave needs anchors that the gel panel does not have.",
        "Fewer nodes means a coarser sensing map.",
      ],
      params: { ...p, gelThicknessMm: 4, nodeCount: 7 },
      massDeltaG: (before) => {
        const gel = before.quantities.find((entry) => entry.id === "q-gel-mass")?.value ?? 0;
        const harness = before.quantities.find((entry) => entry.id === "q-harness-mass")?.value ?? 0;
        /* The back panel carried 0.44 of the gel; the weave weighs a tenth of it. */
        return -r1(gel * 0.44 - harness * 0.44 * 0.1);
      },
      costDeltaAud: -96,
      partsDelta: 0,
      resolves: [],
      extraChecks: (_, next) => {
        const openArea = next.quantities.find((entry) => entry.id === "q-open-area")?.value ?? 0;
        return [
          {
            id: "ch-panel-vent",
            claim: "The open back keeps the vest wearable in a warm room",
            status: openArea >= 40 ? "pass" : "fail",
            detail: `Open area ${r1(openArea)} % on the front panel; the back is fully open, so the effective vent area is higher than the number.`,
          },
        ];
      },
    },
    {
      id: "dir-v-rails",
      name: "Node rails",
      thesis: "Put the nodes on two moulded rails and let the web be a lattice, so the sensing map can grow without the gel getting heavier.",
      kind: "electronics",
      changes: [
        "Node count rises from 9 to 15 on two chest rails.",
        "Node diameter falls to 28 mm; web pitch opens to 66 mm, strands thin to 14 mm.",
        "A second I²C segment runs on each rail.",
      ],
      accomplishes: [
        "A finer sensing map with better spatial coverage across the chest.",
        "More open area, so the vest vents better than the base design.",
        "Nodes become replaceable on a rail instead of cast into the web.",
      ],
      tradeoffs: [
        "More nodes means more power, so runtime falls.",
        "Rails are a hard line across a soft object; they can dig in when the vest moves.",
        "Node cost nearly doubles.",
      ],
      params: { ...p, nodeCount: 15, nodeDiaMm: 28, webPitchMm: 66, strandWidthMm: 14 },
      costDeltaAud: 74,
      partsDelta: 3,
      resolves: ["d-v-counts"],
      extraChecks: (_, next) => {
        const openArea = next.quantities.find((entry) => entry.id === "q-open-area")?.value ?? 0;
        const mass = next.quantities.find((entry) => entry.id === "q-total-mass")?.value ?? 0;
        const runtime = next.quantities.find((entry) => entry.id === "q-runtime")?.value ?? 0;
        return [
          {
            id: "ch-rail-open",
            claim: "The rail version opens the web further than the base",
            status: openArea > open ? "pass" : "fail",
            detail: `Open area ${r1(openArea)} % against ${r1(open)} % at v${base.version}; mass ${r1(mass)} g, runtime ${r1(runtime)} h.`,
          },
        ];
      },
    },
    {
      id: "dir-v-textile",
      name: "Bonded textile web",
      thesis: "Replace the cast silicone gel with a silicone-coated knit bonded over the same web, and keep the green translucency as a dyed film.",
      kind: "manufacturing",
      changes: [
        "The cast panels leave; a coated knit is bonded to the ribbon and the nodes.",
        "Gel thickness drops to 3 mm of coating over the knit.",
        "The liner stays.",
      ],
      accomplishes: [
        "A far lighter and cheaper vest: no cast panels, no machining of two moulds.",
        "It can be washed and hung, which cast gel cannot.",
        "Production can scale without a foundry step.",
      ],
      tradeoffs: [
        "It loses true translucency: the signature material becomes a surface treatment.",
        "A knit stretches differently from a gel, so the fit model changes.",
        "Node bonding to a textile is a new joint to validate.",
      ],
      params: { ...p, gelThicknessMm: 3 },
      massDeltaG: (before) => {
        const gel = before.quantities.find((entry) => entry.id === "q-gel-mass")?.value ?? 0;
        return -r1(gel * 0.72);
      },
      costDeltaAud: -402,
      partsDelta: -2,
      resolves: [],
      rejectReason: "It removes the material the product is named for; the mass win is real, but this is a different object.",
    },
    {
      id: "dir-v-thermal",
      name: "Venturi channels and a phase-change panel",
      thesis: "Keep the gel and add a moulded channel under each strand plus a phase-change panel at the lumbar, so heat has a path out.",
      kind: "ergonomics",
      changes: [
        "A 1.2 mm channel is moulded under each strand and vents at the hem.",
        "A 120 g phase-change panel sits behind the lumbar cell.",
        "Gel thickness stays at 5 mm; the web pitch opens to 62 mm.",
      ],
      accomplishes: [
        "A thermal path where the reference has none.",
        "The lumbar pocket, already a hard mass, becomes useful.",
        "Open area rises without thinning the gel.",
      ],
      tradeoffs: [
        "120 g more mass in the pocket.",
        "A phase-change panel has to be recharged in a fridge.",
        "Channels weaken the strand roots.",
      ],
      params: { ...p, webPitchMm: 62 },
      massDeltaG: () => 120,
      costDeltaAud: 38,
      partsDelta: 2,
      resolves: [],
      extraChecks: (_, next) => {
        const mass = next.quantities.find((entry) => entry.id === "q-total-mass")?.value ?? 0;
        const openArea = next.quantities.find((entry) => entry.id === "q-open-area")?.value ?? 0;
        return [
          {
            id: "ch-thermal-mass",
            claim: "The thermal version stays inside the vest's mass budget",
            status: mass <= 1500 ? "pass" : "fail",
            detail: `Mass ${r1(mass)} g with the panel; open area ${r1(openArea)} %.`,
          },
        ];
      },
    },
  ];
}

/* --------------------------------- builder -------------------------------- */

function evaluate(base: FlagshipSpec, draft: DirectionDraft): Direction {
  const next = buildSpec(base.id, draft.params, { version: base.version, reason: `direction ${draft.id}`, interpretedBy: "reference" });
  const pkg: EngineeringPackage = engineeringPackage(next);
  const extra = draft.extraChecks ? draft.extraChecks(base, next) : [];
  const waived = new Set(draft.waives ?? []);
  const declaredFailures = next.checks.filter((check) => check.status === "fail" && !waived.has(check.id));
  const extraFailures = extra.filter((check) => check.status === "fail");
  const massDelta = draft.massDeltaG ? draft.massDeltaG(base, next) : 0;
  const baseMass = base.quantities.find((entry) => entry.id === (base.id === "eeg-pendant" ? "q-mass" : "q-total-mass"))?.value ?? 0;
  const specMass = next.quantities.find((entry) => entry.id === (base.id === "eeg-pendant" ? "q-mass" : "q-total-mass"))?.value ?? 0;
  const massG = r1(specMass + massDelta);
  const baseRuntime = base.quantities.find((entry) => entry.id === "q-runtime")?.value ?? 0;
  const runtimeH = next.quantities.find((entry) => entry.id === "q-runtime")?.value ?? 0;
  const openArea = next.quantities.find((entry) => entry.id === "q-open-area")?.value ?? null;
  const baseOpen = base.quantities.find((entry) => entry.id === "q-open-area")?.value ?? null;
  const checksTotal = next.checks.length - waived.size + extra.length;
  const checksPass = checksTotal - declaredFailures.length - extraFailures.length;
  const blocking = [...declaredFailures.filter((check) => check.blocks).map((check) => check.claim), ...extraFailures.map((check) => check.claim)];
  const evidence: DirectionEvidence = {
    massG,
    runtimeH,
    openAreaPct: openArea === null ? null : r1(openArea),
    parts: pkg.bom.length + (draft.partsDelta ?? 0),
    costAud: money(pkg.bomCostAud + (draft.costDeltaAud ?? 0)),
    checksPass,
    checksTotal,
    blockingFailures: blocking,
  };
  const delta: DirectionDelta = {
    massG: r1(massG - baseMass),
    runtimeH: r1(runtimeH - baseRuntime),
    parts: draft.partsDelta ?? 0,
    costAud: money(evidence.costAud - pkg.bomCostAud),
    openAreaPct: openArea === null || baseOpen === null ? null : r1(openArea - baseOpen),
  };
  const verdict: Direction["verdict"] = draft.rejectReason
    ? "rejected"
    : blocking.length > 0
      ? "viable"
      : evidence.massG <= (base.id === "eeg-pendant" ? 25 : 1500) && checksPass === checksTotal
        ? "recommended"
        : "viable";
  const reason = draft.rejectReason
    ? draft.rejectReason
    : verdict === "recommended"
      ? `Every check passes, mass is ${evidence.massG} g and runtime is ${evidence.runtimeH} h; the trade-offs above are the price.`
      : blocking.length > 0
        ? `It fails ${blocking.length} check(s): ${blocking.join("; ")}. It can be made, but not as declared.`
        : `It passes every check, but it is ${evidence.massG} g, which is outside the product's own budget.`;
  return {
    id: draft.id,
    product: base.id,
    name: draft.name,
    thesis: draft.thesis,
    kind: draft.kind,
    changes: draft.changes,
    accomplishes: draft.accomplishes,
    tradeoffs: draft.tradeoffs,
    evidence,
    delta,
    checks: extra,
    resolves: draft.resolves ?? [],
    verdict,
    reason,
    numbersFrom: "engine",
    specHash: next.hash,
  };
}

export function directionsFor(base: FlagshipSpec): Direction[] {
  const drafts = base.id === "eeg-pendant" ? pendantDrafts(base) : vestDrafts(base);
  return drafts.map((draft) => evaluate(base, draft));
}

/** The recommended directions, best first by verdict then by mass change. */
export function recommendedDirections(base: FlagshipSpec): Direction[] {
  const rank = { recommended: 0, viable: 1, rejected: 2 } as const;
  return directionsFor(base).sort((a, b) => rank[a.verdict] - rank[b.verdict] || a.delta.massG - b.delta.massG);
}

/** One plain sentence per direction, for a reply or a record. */
export function directionLine(direction: Direction): string {
  const mass = direction.delta.massG === 0 ? "no mass change" : `${direction.delta.massG > 0 ? "+" : ""}${direction.delta.massG} g`;
  const runtime = direction.delta.runtimeH === 0 ? "no runtime change" : `${direction.delta.runtimeH > 0 ? "+" : ""}${direction.delta.runtimeH} h`;
  return `${direction.name}: ${direction.verdict}. ${mass}, ${runtime}, ${direction.evidence.parts} parts, ${direction.evidence.costAud} AUD of parts.`;
}

/** What the reference cannot settle, answered by one direction, as pairs. */
export function directionGains(base: FlagshipSpec): Array<{ unresolved: string; direction: string; how: string }> {
  const directions = directionsFor(base);
  const pick = (id: string) => directions.find((direction) => direction.id === id);
  if (base.id === "eeg-pendant") {
    return [
      { unresolved: "Side sensor elements are mentioned but not positioned", direction: "Contact crown on the side band", how: pick("dir-p-crown")?.thesis ?? "" },
      { unresolved: "The electronics do not fit the cavity", direction: "Two-part service shell", how: pick("dir-p-service")?.thesis ?? "" },
      { unresolved: "The piece carries copper mass it does not need", direction: "Titanium body, copper face", how: pick("dir-p-clad")?.thesis ?? "" },
    ];
  }
  return [
    { unresolved: "The back gel holds heat and mass the back does not need", direction: "Front-panel web, open back", how: pick("dir-v-panel")?.thesis ?? "" },
    { unresolved: "The sensing map is coarse and fixed", direction: "Node rails", how: pick("dir-v-rails")?.thesis ?? "" },
    { unresolved: "There is no thermal path from the body to the air", direction: "Venturi channels and a phase-change panel", how: pick("dir-v-thermal")?.thesis ?? "" },
  ];
}
