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
  },
  {
    id: "pendant-section-cavity",
    view: "section",
    file: "pendant-section-cavity.svg",
    title: "Section through the cavity",
    subtitle: "Vertical cut on the centre line: pane, cavity, cell, board, stand-offs and back plate. The cavity depth is unknown and is drawn open.",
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
  },
  {
    id: "pendant-detail-bail",
    view: "detail",
    file: "pendant-detail-bail.svg",
    title: "Detail: bail, bore and jumper ring",
    subtitle: "The suspension at 8:1. The bore grew to 1.8 mm because this fit failed its worst case at 1.6 mm.",
    scale: "8:1 at 80 px/mm",
    dimensionIds: ["dim-bail-bore", "dim-bail-width", "dim-jumper-od", "dim-eyelet-od"],
    callouts: [
      callout("PN-20", "Bail, C110 strip"),
      callout("PN-21", "Jumper ring, brazed seam"),
      callout("PN-22", "Eyelet, brazed to the shoulder"),
      callout("PN-23", "Chain, first link"),
    ],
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
  },
];

/* ------------------------------- the vest, for now ------------------------ */

/** The vest keeps the three sheets it had. Declaring them lets the checkers run. */
export const VEST_SHEETS: DrawingSheet[] = [
  {
    id: "vest-dimensioned-front",
    view: "front",
    file: "vest-dimensioned-front.svg",
    title: "Dimensioned elevation",
    subtitle: "Schematic envelope with the package's own dimensions. Labels state the basis of each value.",
    scale: "not to scale",
    dimensionIds: VEST_SPECIFICATION.dimensions
      .filter((entry) => entry.value !== null)
      .slice(0, 6)
      .map((entry) => entry.id),
    callouts: VEST_SPECIFICATION.components.slice(0, 6).map((component) => callout(component.ref, component.name)),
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
  },
];

export const VEST_CRITICAL_DIMENSIONS: string[] = [];
