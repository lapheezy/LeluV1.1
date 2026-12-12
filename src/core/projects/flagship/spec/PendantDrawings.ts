/**
 * H1.40 — the pendant drawing package, as data.
 *
 * A sheet declares what it draws: which dimension rows from section 2, and which
 * part callouts from section 3. The renderer draws from this model and prints its
 * table from the same arrays, so the sheet and its table cannot disagree. The
 * checkers in ../DrawingChecks.ts compare this model with the package.
 *
 * Ten sheets: three elevations, two sections, two details, an exploded view, the
 * wiring diagram and the assembly sheet. The vest package is the next piece; its
 * three existing sheets are declared here so the checkers can run on it now.
 */

import type { ProductSpecification } from "../Specification";
import type { DrawingSheet, SheetCallout } from "../DrawingChecks";
import { PENDANT_SPECIFICATION } from "./PendantSpecification";
import { VEST_SPECIFICATION } from "./VestSpecification";

/** A callout with the words the sheet's table prints beside the part number. */
const callout = (ref: string, note: string): SheetCallout => ({ ref, note });

/** Callouts for every block on the wiring diagram, in block order. */
function wiringCallouts(spec: ProductSpecification): SheetCallout[] {
  const seen = new Set<string>();
  const out: SheetCallout[] = [];
  for (const block of spec.electrical.blocks) {
    if (seen.has(block.part)) continue;
    seen.add(block.part);
    const part = spec.components.find((entry) => entry.ref === block.part);
    out.push(callout(block.part, part ? `${part.name} — ${block.rail} rail, ${block.currentMa} mA` : `${block.rail} rail, ${block.currentMa} mA`));
  }
  return out;
}

/** Callouts for every bill line, in bill order: the exploded view is the bill, drawn. */
function billCallouts(spec: ProductSpecification): SheetCallout[] {
  return spec.bom.map((entry) => callout(entry.ref, `${entry.name} × ${entry.qty}`));
}

export const PENDANT_CRITICAL_DIMENSIONS = [
  "dim-proposed-height",
  "dim-proposed-width",
  "dim-proposed-depth",
  "dim-proposed-wall",
  "dim-proposed-bezel",
  "dim-proposed-glass",
  "dim-window-height",
  "dim-window-width",
  "dim-point-radius",
  "dim-pad-length",
  "dim-pad-width",
  "dim-pad-proud-proposed",
  "dim-module-height",
  "dim-contact-dia",
  "dim-bail-bore",
  "dim-bail-width",
  "dim-jumper-od",
  "dim-gasket",
  "dim-cavity-depth",
  "dim-battery",
];

export const PENDANT_SHEETS: DrawingSheet[] = [
  {
    id: "pendant-elevation-front",
    view: "front",
    file: "pendant-dimensioned-front.svg",
    title: "Dimensioned front elevation",
    subtitle: "Teardrop path from section 2: dome, tangent sides, radiused point. Every dimension ends on that path.",
    scale: "1:1 at 10 px/mm",
    dimensionIds: [
      "dim-proposed-height",
      "dim-proposed-width",
      "dim-point-radius",
      "dim-window-height",
      "dim-window-width",
      "dim-window-width-low",
      "dim-pad-length",
      "dim-module-height",
      "dim-bail-width",
    ],
    callouts: [
      callout("PN-01", "Frame, milled teardrop"),
      callout("PN-02", "Inset glass, printed"),
      callout("PN-18", "Module carrier on the right wall"),
      callout("PN-20", "Bail at the shoulder"),
      callout("PN-21", "Jumper ring"),
      callout("PN-22", "Eyelet, brazed"),
      callout("PN-24", "Sensor pad on the left wall"),
    ],
    readCard: true,
  },
  {
    id: "pendant-elevation-side",
    view: "side",
    file: "pendant-elevation-side.svg",
    title: "Dimensioned side elevation",
    subtitle: "Depth, wall, bezel and the two proud features, drawn from the same rows as the front elevation.",
    scale: "4:1 at 40 px/mm",
    dimensionIds: [
      "dim-proposed-depth",
      "dim-proposed-wall",
      "dim-pad-proud-proposed",
      "dim-module-proud-proposed",
      "dim-proposed-bezel",
    ],
    callouts: [
      callout("PN-01", "Frame wall"),
      callout("PN-02", "Inset glass at the front face"),
      callout("PN-17", "Back plate"),
      callout("PN-18", "Module carrier, proud of the wall"),
      callout("PN-24", "Sensor pad, proud of the wall"),
      callout("PN-16", "Gasket at the back plate land"),
    ],
    readCard: true,
  },
  {
    id: "pendant-elevation-rear",
    view: "rear",
    file: "pendant-elevation-rear.svg",
    title: "Rear elevation",
    subtitle: "Back plate, four screws in a cross pattern, four skin contacts and the gasket land.",
    scale: "1:1 at 10 px/mm",
    dimensionIds: ["dim-pad-length", "dim-pad-width", "dim-fastener-size"],
    callouts: [
      callout("PN-17", "Back plate, C110 copper"),
      callout("PN-27", "Frame screws, A2 stainless"),
      callout("PN-28", "Brass thread inserts"),
      callout("PN-15", "Skin contact pads"),
      callout("PN-16", "Gasket"),
      callout("PN-22", "Eyelet, seen from behind"),
    ],
    readCard: true,
  },
  {
    id: "pendant-section-band",
    view: "section",
    file: "pendant-section-band.svg",
    title: "Section through the band line",
    subtitle: "Horizontal cut at the pad line: wall, cavity, window and the two wall features in section.",
    scale: "4:1 at 40 px/mm",
    dimensionIds: ["dim-window-width", "dim-proposed-wall", "dim-proposed-bezel", "dim-pad-width"],
    callouts: [
      callout("PN-01", "Frame, cut through both walls"),
      callout("PN-02", "Inset glass, cut"),
      callout("PN-03", "Light guide behind the glass"),
      callout("PN-24", "Sensor pad, cut"),
      callout("PN-15", "Contact pad at the pad face"),
      callout("PN-25", "Structural adhesive at the pad land"),
    ],
    readCard: true,
  },
  {
    id: "pendant-section-cavity",
    view: "section",
    file: "pendant-section-cavity.svg",
    title: "Section through the cavity",
    subtitle: "Vertical cut on the centre line: pane, cavity, cell, board, stand-offs and back plate. The cavity depth is computed at 7.25 ±0.25 mm from the frame geometry.",
    scale: "4:1 at 40 px/mm",
    dimensionIds: ["dim-cavity-depth", "dim-proposed-glass", "dim-gasket", "dim-battery", "dim-proposed-depth"],
    callouts: [
      callout("PN-02", "Inset glass, 0.7 mm"),
      callout("PN-11", "Pouch cell, 4 mm stack"),
      callout("PN-29", "Thermal and cushion pad"),
      callout("PN-05", "Main PCB on two stand-offs"),
      callout("PN-17", "Back plate"),
      callout("PN-16", "Gasket, 0.6 mm compressed 25 %"),
      callout("PN-31", "Battery protection board"),
      callout("PN-14", "USB-C receptacle in the port pocket"),
    ],
    readCard: true,
  },
  {
    id: "pendant-detail-point",
    view: "detail",
    file: "pendant-detail-point.svg",
    title: "Detail: the R8 point and the pad rings",
    subtitle: "The point radius and the pad stack at 4:1, with the contact discs that touch the skin.",
    scale: "4:1 at 40 px/mm",
    dimensionIds: ["dim-point-radius", "dim-pad-length", "dim-pad-width", "dim-contact-dia"],
    callouts: [
      callout("PN-01", "Frame point, R8"),
      callout("PN-24", "Sensor pad"),
      callout("PN-15", "Contact disc, 3 mm"),
      callout("PN-25", "Adhesive fillet at the pad edge"),
      callout("PN-26", "Conformal coating over the joint"),
    ],
    readCard: true,
  },
  {
    id: "pendant-detail-bail",
    view: "detail",
    file: "pendant-detail-bail.svg",
    title: "Detail: bail, bore and jumper ring",
    subtitle: "The suspension at 8:1. The bore grew to 1.8 mm because this fit failed its worst case at 1.6 mm.",
    scale: "8:1 at 80 px/mm",
    dimensionIds: ["dim-bail-bore", "dim-bail-width", "dim-jumper-od", "dim-eyelet-od", "dim-link-length"],
    callouts: [
      callout("PN-20", "Bail, C110 strip"),
      callout("PN-21", "Jumper ring, brazed seam"),
      callout("PN-22", "Eyelet, brazed to the shoulder"),
      callout("PN-23", "Chain, first link"),
    ],
    readCard: true,
  },
  {
    id: "pendant-detail-button",
    view: "detail",
    file: "pendant-detail-button.svg",
    title: "Detail: the module button and its seal",
    subtitle: "Section through the right module at 8:1: the cap, the pocket, the boot that seals it and the travel it needs.",
    scale: "8:1 at 32 px/mm",
    dimensionIds: ["dim-button-dia", "dim-button-travel", "dim-button-pocket", "dim-button-seal", "dim-module-width"],
    callouts: [
      callout("PN-34", "Module button, sealed with a boot"),
      callout("PN-18", "Micro-controller module, cut through the pocket"),
      callout("PN-14", "USB-C receptacle, beside the button"),
    ],
    readCard: true,
  },
  {
    id: "pendant-exploded",
    view: "exploded",
    file: "pendant-exploded.svg",
    title: "Exploded view with bill callouts",
    subtitle: "Every bill line, in assembly order, with its quantity and its mass. The table is the bill.",
    scale: "not to scale",
    dimensionIds: [],
    callouts: billCallouts(PENDANT_SPECIFICATION),
    readCard: true,
  },
  {
    id: "pendant-wiring",
    view: "wiring",
    file: "pendant-wiring.svg",
    title: "Wiring diagram",
    subtitle: "Every block on its rail, every net drawn from the electrical section.",
    scale: "not to scale",
    dimensionIds: ["dim-battery", "dim-runtime"],
    callouts: wiringCallouts(PENDANT_SPECIFICATION),
    readCard: true,
  },
  {
    id: "pendant-assembly",
    view: "assembly",
    file: "pendant-assembly.svg",
    title: "Assembly sequence",
    subtitle: "Every operation in order, with the parts it installs and the check that closes it.",
    scale: "not to scale",
    dimensionIds: [],
    callouts: PENDANT_SPECIFICATION.components.map((component) => callout(component.ref, component.name)),
    readCard: true,
  },
];

/* ------------------------------ the vest package -------------------------- */

/** The vest sheets, declared the same way as the pendant's. */
export const VEST_SHEETS: DrawingSheet[] = [
  {
    id: "vest-dimensioned-front",
    view: "front",
    file: "vest-dimensioned-front.svg",
    title: "Dimensioned front elevation",
    subtitle: "Torso outline, six front nodes and the core module, with the electrode positions and the four segment joints dimensioned.",
    scale: "1:1 at 1.1 px/mm",
    dimensionIds: ["d-v-101", "d-v-102", "d-v-104", "d-v-106", "d-v-107", "d-v-111", "d-v-113", "d-v-123", "d-v-138", "d-v-139", "d-v-140", "d-v-144"],
    callouts: [
      callout("V-01", "Front gel web panel"),
      callout("V-04", "Biofeedback node puck"),
      callout("V-05", "Electrode dome pair"),
      callout("V-08", "Conductive knit bus"),
      callout("V-16", "LED zone strip"),
      callout("V-29", "Logo plate"),
    ],
    readCard: true,
  },
  {
    id: "vest-elevation-rear",
    view: "rear",
    file: "vest-elevation-rear.svg",
    title: "Dimensioned rear elevation",
    subtitle: "Six back nodes and the side closure, with the armhole, the side seam and the four segment joints dimensioned.",
    scale: "1:1 at 1.1 px/mm",
    dimensionIds: ["d-v-101", "d-v-103", "d-v-105", "d-v-111", "d-v-113", "d-v-seam-width", "d-v-138", "d-v-139", "d-v-140", "d-v-144"],
    callouts: [
      callout("V-02", "Back gel web panel"),
      callout("V-04", "Biofeedback node puck"),
      callout("V-09", "Core module housing"),
      callout("V-12", "Core strap"),
      callout("V-17", "Side buckle"),
      callout("V-18", "Closure webbing"),
    ],
    readCard: true,
  },
  {
    id: "vest-elevation-side",
    view: "side",
    file: "vest-elevation-side.svg",
    title: "Side elevation, with the drape left open",
    subtitle: "Panel thickness, core depth and electrode protrusion. The drape and sag are not known and are drawn open.",
    scale: "2:1 at 2.2 px/mm",
    dimensionIds: ["d-v-102", "d-v-103", "d-v-109", "d-v-110", "d-v-116", "d-v-124", "d-v-202"],
    callouts: [
      callout("V-01", "Front gel web panel"),
      callout("V-02", "Back gel web panel"),
      callout("V-09", "Core module housing"),
      callout("V-23", "Knit carrier panel"),
      callout("V-24", "Silicone overmould"),
    ],
    readCard: true,
  },
  {
    id: "vest-section-gel",
    view: "section",
    file: "vest-section-gel.svg",
    title: "Section through the gel web and skin pad",
    subtitle: "A–A across one strand: skin pad, gel, doubled crossing, electrode dome and the node behind it.",
    scale: "4:1 at 4.4 px/mm",
    dimensionIds: ["d-v-107", "d-v-108", "d-v-109", "d-v-110", "d-v-120", "d-v-124"],
    callouts: [
      callout("V-01", "Front gel web panel"),
      callout("V-23", "Knit carrier panel"),
      callout("V-24", "Silicone overmould"),
      callout("V-05", "Electrode dome pair"),
      callout("V-22", "Skin-contact liner patch"),
      callout("V-31", "Medical silicone adhesive"),
    ],
    readCard: true,
  },
  {
    id: "vest-detail-electrode",
    view: "detail",
    file: "vest-detail-electrode.svg",
    title: "Detail: one electrode and its contact",
    subtitle: "The node puck, the dome that touches skin, and the stack height nobody has measured.",
    scale: "6:1 at 6.6 px/mm",
    dimensionIds: ["d-v-111", "d-v-112", "d-v-123", "d-v-124", "d-v-204"],
    callouts: [
      callout("V-04", "Biofeedback node puck"),
      callout("V-05", "Electrode dome pair"),
      callout("V-06", "Node PCB"),
      callout("V-07", "Node flex tail"),
      callout("V-22", "Skin-contact liner patch"),
    ],
    readCard: true,
  },
  {
    id: "vest-detail-connector",
    view: "detail",
    file: "vest-detail-connector.svg",
    title: "Detail: the connector and its strain relief",
    subtitle: "Core module, dock recess, pogo block, cable channel and the buckle that takes the load.",
    scale: "4:1 at 4.4 px/mm",
    dimensionIds: ["d-v-114", "d-v-115", "d-v-116", "d-v-118", "d-v-119", "d-v-205"],
    callouts: [
      callout("V-09", "Core module housing"),
      callout("V-13", "Dock recess insert"),
      callout("V-14", "Pogo pin block"),
      callout("V-25", "Cable channel tube"),
      callout("V-26", "Charge port plug"),
      callout("V-17", "Side buckle"),
    ],
    readCard: true,
  },
  {
    id: "vest-exploded",
    view: "exploded",
    file: "vest-exploded.svg",
    title: "Exploded view with bill callouts",
    subtitle: "Every bill line, in assembly order, with its quantity and its mass. The table is the bill.",
    scale: "not to scale",
    dimensionIds: [],
    callouts: billCallouts(VEST_SPECIFICATION),
    readCard: true,
  },
  {
    id: "vest-wiring",
    view: "wiring",
    file: "vest-wiring.svg",
    title: "Wiring diagram",
    subtitle: "Every block on its rail, every net drawn from the electrical section.",
    scale: "not to scale",
    dimensionIds: [],
    callouts: wiringCallouts(VEST_SPECIFICATION),
    readCard: true,
  },
  {
    id: "vest-assembly",
    view: "assembly",
    file: "vest-assembly.svg",
    title: "Assembly sequence",
    subtitle: "Every operation in order, with the parts it installs and the check that closes it.",
    scale: "not to scale",
    dimensionIds: [],
    callouts: VEST_SPECIFICATION.components.map((component) => callout(component.ref, component.name)),
    readCard: true,
  },
  {
    id: "vest-detail-joint",
    view: "detail",
    file: "vest-detail-joint.svg",
    title: "Segment joint detail",
    subtitle: "One panel in four segments, the 12 mm lap, the bond line.",
    scale: "1:2 on A4",
    dimensionIds: ["d-v-138", "d-v-139", "d-v-140", "d-v-141", "d-v-142", "d-v-144"],
    callouts: [callout("V-01", "Front gel web panel")],
    canvasWidth: 800,
    keyTextPx: 21,
  },
];

export const VEST_CRITICAL_DIMENSIONS = [
  "d-v-101",
  "d-v-102",
  "d-v-103",
  "d-v-104",
  "d-v-105",
  "d-v-106",
  "d-v-107",
  "d-v-109",
  "d-v-110",
  "d-v-111",
  "d-v-112",
  "d-v-113",
  "d-v-114",
  "d-v-115",
  "d-v-116",
  "d-v-118",
  "d-v-119",
  "d-v-123",
  "d-v-124",
  "d-v-204",
  "d-v-205",
];
