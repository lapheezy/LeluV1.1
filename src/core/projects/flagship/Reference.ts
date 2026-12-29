/**
 * ==========================================================
 * LÉLU — REFERENCE READING (H1.37)
 *
 * H1.36 was told "match the reference" and had no reference, which meant
 * every claim of fidelity rested on a written description. This file is
 * the correction: the inputs are named one by one, each is given a kind
 * (photograph, generated picture, screenshot, written description or
 * absent), and every observation says which input it came from and what
 * kind of knowledge it is — specified, estimated, unverified.
 *
 * The rule that makes this useful is that an observation cannot exist
 * without an input. If the original photograph is missing, the geometry
 * observations are still written down, but they are marked `unverified`
 * and the fidelity comparison against the original is reported as not
 * possible rather than quietly passed.
 *
 * Component counts get their own ledger. A count is only `specified` when
 * an input states it; otherwise it is `assumed`, and the drawings that
 * carry it say so.
 * ==========================================================
 */

import type { FlagshipId } from "./Spec";

/* --------------------------------- inputs --------------------------------- */

export type InputKind = "original-photo" | "generated-image" | "screenshot" | "written-description" | "absent";

export interface ReferenceInput {
  id: string;
  name: string;
  kind: InputKind;
  /** Where it can be found. `null` when the input never arrived. */
  path: string | null;
  /** What was actually received, in plain words. */
  received: string;
  /** True only for an original the design may be compared against pixel for pixel. */
  usableForFidelity: boolean;
  note: string;
}

/**
 * What reached this workspace, in order.
 *
 * H1.37 opened with one document named `lelu_design_references.pdf`: two lines
 * of text, 55 bytes, no image. Three attempts to send a picture arrived as
 * the same text stub (55, 54 and 54 bytes). On 2026-12-11 the owner put both
 * pictures into the conversation directly and they were seen.
 *
 * The pictures were delivered in the chat, not as files in this workspace.
 * The reading below is therefore visual: a person, and this engine, can look
 * at them, but nothing can measure their pixels. Every number taken from a
 * picture is marked `estimated`, never `measured`, and the notes say so.
 */
export const REFERENCE_INPUTS: Record<FlagshipId, ReferenceInput[]> = {
  "eeg-pendant": [
    {
      id: "in-pendant-photo",
      name: "EEG Sensor Pendant photograph, delivered in the chat 2026-12-11",
      kind: "original-photo",
      path: null,
      received:
        "One front photograph. A copper teardrop, point down, with a black glossy inset and an illuminated blue-to-violet emblem of a triangle, a circle and a bar. A flat bail on a small jumper ring. Large oval copper chain links. A raised pad engraved 'EEG SENSOR' on the left wall; a separate module on the right wall marked 'MICRO-CONTROLLER'.",
      usableForFidelity: true,
      note:
        "Seen in the conversation, not stored as a file here. The reading is visual: no pixel measurement and no automated diff were possible, so every number taken from it is estimated.",
    },
    {
      id: "in-pendant-label",
      name: "lelu_design_references.pdf",
      kind: "written-description",
      path: null,
      received: "Two lines of text naming the product; no image content.",
      usableForFidelity: false,
      note: "A label, not a reference: it names the pendant but shows nothing of it.",
    },
    {
      id: "in-pendant-brief",
      name: "Mission brief, written traits (H1.36 / H1.37)",
      kind: "written-description",
      path: "docs/missions/h1-36/evidence/eeg-pendant/spec.json",
      received: "Copper teardrop, dark glossy display, blue illuminated mark, dry EEG contacts, side-mounted sensor elements, bail and copper chain.",
      usableForFidelity: false,
      note: "The words were right about the copper, the display and the side elements, and silent about the emblem, the module and the chain gauge.",
    },
  ],
  "slime-vest": [
    {
      id: "in-vest-photo",
      name: "LÉLU Slime Vest product sheet, delivered in the chat 2026-12-11",
      kind: "original-photo",
      path: null,
      received:
        "One composite sheet: front view worn on a model, back view, four detail crops, six state colour swatches and an icon row. Lime translucent gel web with irregular openings, dark round nodes on chest and back, a black core module at the sternum, and black side buckles.",
      usableForFidelity: true,
      note:
        "A marketing sheet, not a single studio photograph: the front view is lit for style, so colour and gloss are read from it, not measured. The file is not in this workspace.",
    },
    {
      id: "in-vest-label",
      name: "lelu_design_references.pdf",
      kind: "written-description",
      path: null,
      received: "Two lines of text naming the product; no image content.",
      usableForFidelity: false,
      note: "A label, not a reference.",
    },
    {
      id: "in-vest-brief",
      name: "Mission brief, written traits (H1.36 / H1.37)",
      kind: "written-description",
      path: "docs/missions/h1-36/evidence/slime-vest/spec.json",
      received: "Translucent green gel, web of strands around flowing openings, biofeedback nodes, removable central core node, two adjustable closures per side, LED state indicators.",
      usableForFidelity: false,
      note: "Right about the material, the web and the closures, and silent about the hem line, the node count and the opening rhythm.",
    },
  ],
};

/* ------------------------------- observation ------------------------------ */

export type FacetId =
  | "geometry"
  | "proportion"
  | "material"
  | "colour"
  | "texture"
  | "construction"
  | "placement"
  | "function";

export const FACETS: Array<{ id: FacetId; label: string }> = [
  { id: "geometry", label: "Geometry" },
  { id: "proportion", label: "Proportions" },
  { id: "material", label: "Materials" },
  { id: "colour", label: "Colours" },
  { id: "texture", label: "Textures" },
  { id: "construction", label: "Construction" },
  { id: "placement", label: "Component placement" },
  { id: "function", label: "Functional relationships" },
];

export type ViewId = "front" | "rear" | "left" | "right" | "profile" | "top" | "bottom" | "detail";

export const VIEWS: Array<{ id: ViewId; label: string }> = [
  { id: "front", label: "Front" },
  { id: "rear", label: "Rear" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "profile", label: "Side profile" },
  { id: "top", label: "Top" },
  { id: "bottom", label: "Bottom" },
  { id: "detail", label: "Detail" },
];

/** What kind of knowledge an observation is. `assumed` means the workshop chose it. */
export type EvidenceBasis = "specified" | "measured" | "estimated" | "unverified" | "assumed";

export interface Observation {
  id: string;
  facet: FacetId;
  view: ViewId;
  /** One sentence: what the reference shows, in this facet and view. */
  statement: string;
  value?: number;
  unit?: string;
  basis: EvidenceBasis;
  /** Which input this came from. Never empty. */
  source: string;
  confidence: "high" | "medium" | "low";
}

/* ------------------------------ count ledger ------------------------------ */

export interface CountRecord {
  id: string;
  name: string;
  /** The number the design uses. */
  count: number;
  basis: EvidenceBasis;
  source: string;
  /** What the reference would have to show to confirm it. */
  confirms: string;
  /** Where the count is visible on the product, when the design places it. */
  placement: string;
}

/**
 * The pendant counts. Only the mark's three bars and the single bail are
 * stated by the written description; the pad count, the chain link count
 * and the LED count are the workshop's choice and are marked as such.
 */
export const PENDANT_COUNTS: CountRecord[] = [
  {
    id: "n-side-sensor",
    name: "Side sensor pads",
    count: 1,
    basis: "specified",
    source: "in-pendant-photo",
    confirms: "Visible in the photograph and named by its own engraving, 'EEG SENSOR'.",
    placement: "Left wall, raised pad, mid-height, engraved vertically",
  },
  {
    id: "n-mcu",
    name: "Micro-controller modules",
    count: 1,
    basis: "specified",
    source: "in-pendant-photo",
    confirms: "Visible in the photograph on the right wall, marked 'MICRO-CONTROLLER'.",
    placement: "Right wall, rounded module below mid-height, two fasteners",
  },
  {
    id: "n-pads",
    name: "Dry EEG contact pads on the back",
    count: 4,
    basis: "assumed",
    source: "in-pendant-brief",
    confirms: "A rear photograph with the pads countable at one pad pitch. The front photograph does not show the back face.",
    placement: "Inner face, one row across the lower third",
  },
  {
    id: "n-bail",
    name: "Bail",
    count: 1,
    basis: "specified",
    source: "in-pendant-brief",
    confirms: "Any view of the top of the shell.",
    placement: "Top centre, above the teardrop",
  },
  {
    id: "n-bars",
    name: "Elements in the illuminated emblem",
    count: 3,
    basis: "estimated",
    source: "in-pendant-photo",
    confirms: "Read from the photograph: a triangle, a circle across it and a horizontal bar, on a shared vertical axis.",
    placement: "Centred in the display",
  },
  {
    id: "n-led",
    name: "Light-guide LEDs behind the mark",
    count: 6,
    basis: "assumed",
    source: "in-pendant-brief",
    confirms: "None: the LEDs sit behind the cover glass and are not visible in a product photograph.",
    placement: "Two per bar, inside the display stack",
  },
  {
    id: "n-chain-links",
    name: "Chain links",
    count: 220,
    basis: "estimated",
    source: "in-pendant-brief",
    confirms: "A macro of the chain with a known length beside it. The photograph shows large oval links, about 4 mm long, not a 1.2 mm cable chain.",
    placement: "550 mm of cable chain; gauge still the workshop's choice",
  },
  {
    id: "n-shell-parts",
    name: "Parts visible from the front",
    count: 5,
    basis: "estimated",
    source: "in-pendant-photo",
    confirms: "Counted in the photograph: frame, black inset, side sensor pad, micro-controller module, bail assembly.",
    placement: "Frame with a seated inset, two side parts and the bail",
  },
];

/**
 * The vest counts. The brief states two closures per side, so four in
 * total is `specified`. Everything else is the workshop's choice.
 */
export const VEST_COUNTS: CountRecord[] = [
  {
    id: "n-nodes",
    name: "Biofeedback nodes",
    count: 12,
    basis: "estimated",
    source: "in-vest-photo",
    confirms: "Six are clearly visible on the front and six on the back view; the sheet does not show the sides, so a higher count is possible.",
    placement: "Chest and back, on the strand crossings",
  },
  {
    id: "n-states",
    name: "LED state colours",
    count: 6,
    basis: "specified",
    source: "in-vest-photo",
    confirms: "The sheet labels six states: calm, focused, happy, stressed, fatigued, recovering.",
    placement: "Through the gel, stated as an aura",
  },
  {
    id: "n-core",
    name: "Removable core node",
    count: 1,
    basis: "specified",
    source: "in-vest-brief",
    confirms: "A front photograph.",
    placement: "Sternum, at the centre of the front panel",
  },
  {
    id: "n-closures",
    name: "Side closures",
    count: 4,
    basis: "specified",
    source: "in-vest-brief",
    confirms: "A side photograph showing both closures on one side.",
    placement: "Two per side, on the vertical seam",
  },
  {
    id: "n-zones",
    name: "LED state zones",
    count: 6,
    basis: "assumed",
    source: "in-vest-brief",
    confirms: "A rear photograph of the vest lit in one state.",
    placement: "Along the strands, four LEDs per zone",
  },
  {
    id: "n-haptic",
    name: "Haptic actuators",
    count: 4,
    basis: "assumed",
    source: "in-vest-brief",
    confirms: "None: the actuators sit under the gel and are not visible.",
    placement: "One in each of four upper nodes",
  },
  {
    id: "n-cells",
    name: "Web cells (openings)",
    count: 152,
    basis: "assumed",
    source: "in-vest-brief",
    confirms: "A flat photograph of the vest with the web countable. The sheet's openings are organic and unequal, so the drawing's even count is a construction choice.",
    placement: "Computed from area and pitch, not counted on an image",
  },
];

export function countsFor(id: FlagshipId): CountRecord[] {
  return id === "eeg-pendant" ? PENDANT_COUNTS : VEST_COUNTS;
}

/* ----------------------------- observations ------------------------------- */

const PENDANT_OBSERVATIONS: Observation[] = [
  {
    id: "o-p-geo-1",
    facet: "geometry",
    view: "front",
    statement: "The body is a teardrop with the point down: full at the shoulders and narrowing to a drawn-out tip, held in a stepped copper bezel.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-geo-3",
    facet: "geometry",
    view: "front",
    statement: "The black inset repeats the teardrop shape and sits proud inside the copper frame, with a visible lip between the metal and the glass.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-prop-2",
    facet: "proportion",
    view: "front",
    statement: "The body is about 0.63 as wide as it is tall, and the black inset takes about 0.58 of the body height.",
    value: 0.63,
    unit: "width/height",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "medium",
  },
  {
    id: "o-p-geo-2",
    facet: "geometry",
    view: "profile",
    statement: "The shell is a shallow dome over a flat back, not a solid drop: the display face is convex, the skin face is flat.",
    basis: "unverified",
    source: "in-pendant-brief",
    confidence: "low",
  },
  {
    id: "o-p-prop-1",
    facet: "proportion",
    view: "front",
    statement: "The display covers about 0.58 of the body height, so the tip below it is a solid copper band, not a small margin.",
    value: 0.58,
    unit: "display/height",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "medium",
  },
  {
    id: "o-p-mat-1",
    facet: "material",
    view: "front",
    statement: "Copper that reads brushed and slightly dulled, with dark patina in the recess around the inset and bright polished edges on the bezel.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-col-1",
    facet: "colour",
    view: "front",
    statement: "Warm copper, a near-black inset, and an emblem that runs from cyan at the top of the triangle to violet at its base.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-tex-1",
    facet: "texture",
    view: "detail",
    statement: "Brushed copper with a soft sheen, a high-gloss black inset, and a matte engraved face on the side pad; no gold is visible anywhere.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-con-1",
    facet: "construction",
    view: "rear",
    statement: "The back plate is separate from the shell and carries the contacts; a gasket land separates them.",
    basis: "unverified",
    source: "in-pendant-brief",
    confidence: "low",
  },
  {
    id: "o-p-con-2",
    facet: "construction",
    view: "front",
    statement: "The bail is a flat strap loop, not a wire coil, and it hangs from a small round jumper ring on an eyelet brazed to the top of the frame.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-con-3",
    facet: "construction",
    view: "front",
    statement: "The chain is made of large oval links, about 4 mm long, roughly three times the wire gauge the H1.37 specification chose.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "medium",
  },
  {
    id: "o-p-plc-1",
    facet: "placement",
    view: "rear",
    statement: "The contacts sit on the skin face, below the display's centre line, so the piece can rest on the sternum.",
    basis: "unverified",
    source: "in-pendant-brief",
    confidence: "low",
  },
  {
    id: "o-p-plc-2",
    facet: "placement",
    view: "left",
    statement: "The left wall carries one raised pad engraved 'EEG SENSOR'; the right wall carries one module marked 'MICRO-CONTROLLER', set slightly lower.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-plc-3",
    facet: "placement",
    view: "front",
    statement: "The two side parts are not symmetrical: the sensor pad is long and thin and reaches higher up the wall than the module opposite it.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "high",
  },
  {
    id: "o-p-fun-1",
    facet: "function",
    view: "front",
    statement: "The emblem is brightest along its own lines and fades between them, so it is edge-lit by a light guide behind the glass, not printed on it.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "medium",
  },
  {
    id: "o-p-fun-3",
    facet: "function",
    view: "left",
    statement: "The sensor pad sits on the side wall, so the skin contact happens at the edge of the piece as it hangs, not on a flat back plate.",
    basis: "estimated",
    source: "in-pendant-photo",
    confidence: "medium",
  },
  {
    id: "o-p-fun-2",
    facet: "function",
    view: "detail",
    statement: "Dry contacts mean no gel and no adhesive: the piece must press on the skin under its own weight and the chain's drop.",
    basis: "estimated",
    source: "in-pendant-brief",
    confidence: "low",
  },
];

const VEST_OBSERVATIONS: Observation[] = [
  {
    id: "o-v-geo-1",
    facet: "geometry",
    view: "front",
    statement: "A sleeveless vest with a deep armhole and a hem that stops above the navel: it is cropped, not a full-length garment.",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-geo-3",
    facet: "geometry",
    view: "front",
    statement: "The openings are large and unequal, flowing vertically, roughly 30 to 90 mm tall; the web is not a regular lattice.",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-geo-4",
    facet: "geometry",
    view: "rear",
    statement: "The back is cut the same way as the front: a web panel over the shoulder blades with the hem at the same line.",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-geo-2",
    facet: "geometry",
    view: "profile",
    statement: "The gel is a skin, a few millimetres thick, that follows the torso instead of standing off it.",
    value: 5,
    unit: "mm",
    basis: "unverified",
    source: "in-vest-brief",
    confidence: "low",
  },
  {
    id: "o-v-prop-1",
    facet: "proportion",
    view: "front",
    statement: "A node is about 34 mm across on a chest of roughly 480 mm, and the core is a vertical rectangle of about 45 by 25 mm, not a larger round node.",
    value: 34,
    unit: "mm node/480 mm chest",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "medium",
  },
  {
    id: "o-v-prop-2",
    facet: "proportion",
    view: "detail",
    statement: "The strands are not one width: they read from about 10 mm at the thin points to about 25 mm where two strands meet.",
    value: 15,
    unit: "mm",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "medium",
  },
  {
    id: "o-v-mat-1",
    facet: "material",
    view: "front",
    statement: "A translucent green elastomer gel, wet-looking, with light passing through the strands and gathering at their edges.",
    basis: "specified",
    source: "in-vest-brief",
    confidence: "high",
  },
  {
    id: "o-v-col-1",
    facet: "colour",
    view: "front",
    statement: "The gel is lime green: bright yellow-green where it is thin, deeper jade where strands double, over bare skin at every opening.",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-col-2",
    facet: "colour",
    view: "detail",
    statement: "The sheet names six state colours with swatches: calm green, focused teal, happy yellow-green, stressed orange, fatigued purple, recovering blue-green.",
    basis: "specified",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-tex-1",
    facet: "texture",
    view: "detail",
    statement: "A high-gloss, wet-looking surface with drips frozen at the hem edge and a soft unevenness across the strands; no fabric weave anywhere.",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-con-1",
    facet: "construction",
    view: "front",
    statement: "The vest is a web: strands around flowing openings, not a solid panel with holes cut in it.",
    basis: "specified",
    source: "in-vest-brief",
    confidence: "high",
  },
  {
    id: "o-v-con-2",
    facet: "construction",
    view: "left",
    statement: "Each side closes with two independent fastenings.",
    basis: "specified",
    source: "in-vest-brief",
    confidence: "medium",
  },
  {
    id: "o-v-plc-1",
    facet: "placement",
    view: "front",
    statement: "The core node is removable and sits at the sternum; the nodes spread across the chest and the back.",
    basis: "specified",
    source: "in-vest-brief",
    confidence: "medium",
  },
  {
    id: "o-v-plc-2",
    facet: "placement",
    view: "rear",
    statement: "The back view shows six further nodes on the same web, so the vest senses front and back; the sides are not shown.",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "medium",
  },
  {
    id: "o-v-plc-3",
    facet: "placement",
    view: "detail",
    statement: "The black core module hangs at the sternum on a short strap and seats into a recess in the gel, so it can be taken out.",
    basis: "estimated",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-plc-4",
    facet: "placement",
    view: "detail",
    statement: "Two black buckles with webbing straps close the vest at the waist sides, under the arm.",
    basis: "specified",
    source: "in-vest-photo",
    confidence: "high",
  },
  {
    id: "o-v-fun-1",
    facet: "function",
    view: "front",
    statement: "The nodes are biofeedback points: they must touch skin, so the web has to hold them against the body while the openings vent.",
    basis: "estimated",
    source: "in-vest-brief",
    confidence: "medium",
  },
  {
    id: "o-v-fun-2",
    facet: "function",
    view: "front",
    statement: "The LED state colours are a proposal for showing an internal state; nothing in the reference shows a measured one.",
    basis: "assumed",
    source: "in-vest-brief",
    confidence: "high",
  },
];

export function observationsFor(id: FlagshipId): Observation[] {
  return id === "eeg-pendant" ? PENDANT_OBSERVATIONS : VEST_OBSERVATIONS;
}

/* ---------------------------- the reference spec -------------------------- */

export interface FacetCoverage {
  facet: FacetId;
  label: string;
  /** Observations written for this facet. */
  written: number;
  /** How many of those rest on an input that can be checked. */
  verified: number;
  status: "covered" | "partial" | "unverified";
  note: string;
}

export interface ReferenceSpec {
  id: FlagshipId;
  title: string;
  inputs: ReferenceInput[];
  observations: Observation[];
  counts: CountRecord[];
  facets: FacetCoverage[];
  /** Facets with at least one observation. */
  coveredFacets: number;
  /** Observations that rest on a checkable input. */
  verifiedObservations: number;
  /** Observations read from an original photograph of this product. */
  fromPhotograph: number;
  /** What the reference does not settle, as questions the design must answer itself. */
  unresolved: string[];
  /** True only when an original photograph is present. */
  fidelityPossible: boolean;
  note: string;
}

const PENDANT_UNRESOLVED = [
  "Only the front is shown. The back face, which the base specification gives four contact pads, is not visible in the photograph.",
  "The photograph is a single front view with no scale, so every length taken from it is a ratio, not a millimetre measurement.",
  "Wall thickness, cavity depth and the light-guide stack are inside the shell and stay the workshop's estimate.",
  "The chain's true gauge is not measurable from the picture; about 4 mm is read against the pendant's height.",
  "The image file is not in this workspace, so no pixel diff and no automatic outline trace could be run.",
];

const VEST_UNRESOLVED = [
  "The sheet shows the front and the back, not the sides, so the closure count per side is taken from its words, not its picture.",
  "The openings are organic and unequal: the drawing's even 152-cell count is a construction choice, not a count from the sheet.",
  "The front view is styled and lit for advertising, so the gel colour and gloss are read, not measured.",
  "How the core module attaches is shown as a recess; the magnet and pin detail inside it is invisible.",
  "Nothing on the sheet shows how the vest is cleaned, stored or repaired.",
];

export function referenceSpec(id: FlagshipId): ReferenceSpec {
  const inputs = REFERENCE_INPUTS[id];
  const observations = observationsFor(id);
  const counts = countsFor(id);
  const fidelityPossible = inputs.some((input) => input.kind === "original-photo" && input.usableForFidelity);
  const verifiedObservations = observations.filter((entry) => entry.basis === "specified" || entry.basis === "measured").length;
  const photographSources = new Set(inputs.filter((input) => input.kind === "original-photo").map((input) => input.id));
  const fromPhotograph = observations.filter((entry) => photographSources.has(entry.source)).length;
  const facets: FacetCoverage[] = FACETS.map((facet) => {
    const written = observations.filter((entry) => entry.facet === facet.id);
    const verified = written.filter((entry) => entry.basis === "specified" || entry.basis === "measured").length;
    const status: FacetCoverage["status"] = written.length === 0 ? "unverified" : verified === written.length ? "covered" : verified === 0 ? "unverified" : "partial";
    return {
      facet: facet.id,
      label: facet.label,
      written: written.length,
      verified,
      status,
      note:
        status === "covered"
          ? "Every observation here is stated by an input."
          : status === "partial"
            ? "Some observations are stated by an input; the rest are read from the photograph and marked estimated."
            : "Nothing here is stated in words or measured: these observations are read from the photograph.",
    };
  });
  return {
    id,
    title: id === "eeg-pendant" ? "LÉLU EEG Sensor Pendant" : "LÉLU Slime Vest",
    inputs,
    observations,
    counts,
    facets,
    coveredFacets: facets.filter((facet) => facet.status !== "unverified").length,
    verifiedObservations,
    fromPhotograph,
    unresolved: id === "eeg-pendant" ? PENDANT_UNRESOLVED : VEST_UNRESOLVED,
    fidelityPossible,
    note: fidelityPossible
      ? "An original photograph is present and the reconstruction is compared against it visually. Nothing on it was measured: the image file is not in this workspace, so every figure taken from it is marked estimated."
      : "No original photograph is present. The reconstruction is compared against the written description and against itself, and no claim of matching the original is made.",
  };
}

/* ------------------------------- comparison ------------------------------- */

export interface Deviation {
  id: string;
  product: FlagshipId;
  view: ViewId | "all";
  trait: string;
  reference: string;
  reconstruction: string;
  /** `blocking` when the design cannot be called a reconstruction while it stands. */
  severity: "blocking" | "major" | "minor";
  basis: EvidenceBasis;
  resolved: boolean;
  /** What would settle it. */
  check: string;
}

/**
 * Deviations between the reference reading and the reconstruction.
 *
 * Before 2026-12-11 these were comparisons against words. Now each one names
 * what the photograph shows on one side and what the design draws on the
 * other. They are still not image diffs: the picture was seen, not measured.
 */
const PENDANT_DEVIATIONS: Deviation[] = [
  {
    id: "d-p-counts",
    product: "eeg-pendant",
    view: "rear",
    trait: "Contact pad count",
    reference: "The back face is not shown. The only visible contact is one pad on the side, engraved 'EEG SENSOR'.",
    reconstruction: "Four pads in one row on the back plate, drawn to the specification's 4 × Ø3 mm at 7.5 mm pitch.",
    severity: "major",
    basis: "unverified",
    resolved: false,
    check: "A back or three-quarter photograph with the pads countable.",
  },
  {
    id: "d-p-side",
    product: "eeg-pendant",
    view: "left",
    trait: "Side sensor pad",
    reference: "One raised pad on the left wall at mid-height, engraved 'EEG SENSOR' down its face.",
    reconstruction: "The base specification draws the contact field only on the back plate; side pads appear only in the side-band direction, and no engraving is drawn.",
    severity: "blocking",
    basis: "estimated",
    resolved: false,
    check: "Move the sensor field to the left wall and draw the engraved legend on the pad.",
  },
  {
    id: "d-p-mcu",
    product: "eeg-pendant",
    view: "right",
    trait: "Side micro-controller module",
    reference: "A separate rounded module on the right wall, set lower than the sensor pad, marked 'MICRO-CONTROLLER' and fixed with two fasteners.",
    reconstruction: "No side module at all: the board sits inside the shell and the outside carries only the sensor band.",
    severity: "blocking",
    basis: "estimated",
    resolved: false,
    check: "Model the right-wall module, its two fasteners and the cable path into the shell.",
  },
  {
    id: "d-p-emblem",
    product: "eeg-pendant",
    view: "front",
    trait: "Illuminated emblem",
    reference: "A triangle with a circle across it and a horizontal bar, lit cyan at the apex and violet at the base.",
    reconstruction: "Three parallel bars in blue, carried over from H1.36, which the photograph does not show.",
    severity: "blocking",
    basis: "estimated",
    resolved: false,
    check: "Redraw the emblem as triangle, circle and bar, with a two-colour gradient light guide behind it.",
  },
  {
    id: "d-p-bail",
    product: "eeg-pendant",
    view: "detail",
    trait: "Bail construction",
    reference: "A flat strap bail hanging from a small jumper ring on an eyelet brazed to the frame.",
    reconstruction: "A coil bail around a 2.6 mm bore with a brazed joint shown as a hidden line.",
    severity: "major",
    basis: "estimated",
    resolved: false,
    check: "Draw the flat bail, the jumper ring and the eyelet as three parts.",
  },
  {
    id: "d-p-chain",
    product: "eeg-pendant",
    view: "detail",
    trait: "Chain gauge",
    reference: "Large oval links, about 4 mm long, roughly three times the pendant's bezel thickness.",
    reconstruction: "A 1.2 mm cable chain, 550 mm long: the specification's choice, contradicted by the photograph.",
    severity: "major",
    basis: "estimated",
    resolved: false,
    check: "Choose a link size and a wire gauge from the photograph's ratio, then recompute the chain mass.",
  },
  {
    id: "d-p-proportion",
    product: "eeg-pendant",
    view: "front",
    trait: "Display proportion",
    reference: "The inset takes about 0.58 of the body height and the body is about 0.63 as wide as it is tall.",
    reconstruction: "Ø17 mm on a 22 mm face covers 0.45 of the 34 mm height.",
    severity: "major",
    basis: "estimated",
    resolved: false,
    check: "Raise the bezel opening to 0.58 of the height and re-check the section and the bezel width.",
  },
  {
    id: "d-p-gasket",
    product: "eeg-pendant",
    view: "rear",
    trait: "Back-plate seam",
    reference: "Not shown.",
    reconstruction: "A 0.6 mm gasket land between shell and back plate: a design decision, not an observation.",
    severity: "minor",
    basis: "assumed",
    resolved: false,
    check: "Rear photograph showing whether the back is one part.",
  },
];

const VEST_DEVIATIONS: Deviation[] = [
  {
    id: "d-v-counts",
    product: "slime-vest",
    view: "front",
    trait: "Node count and spread",
    reference: "Six nodes are visible on the front and six on the back, so the count is at least twelve.",
    reconstruction: "Nine nodes at Ø34 mm on a 58 mm strand grid, placed by an explicit map.",
    severity: "blocking",
    basis: "estimated",
    resolved: false,
    check: "Add the missing nodes to the placement map and recompute mass and channels.",
  },
  {
    id: "d-v-silhouette",
    product: "slime-vest",
    view: "front",
    trait: "Web rhythm and hem",
    reference: "Irregular openings 30 to 90 mm tall between strands 10 to 25 mm wide, with the hem above the navel.",
    reconstruction: "Even 58 mm cells with 17 mm strands and a 520 mm drop that ends below the waist.",
    severity: "blocking",
    basis: "estimated",
    resolved: false,
    check: "Redraw the cells as unequal and shorten the drop to a cropped hem.",
  },
  {
    id: "d-v-core",
    product: "slime-vest",
    view: "detail",
    trait: "Core module",
    reference: "A black module about 45 × 25 mm at the sternum, on a short strap, seated in a recess in the gel.",
    reconstruction: "A Ø72 mm round dock with six pogo pins and a magnetic ring.",
    severity: "major",
    basis: "estimated",
    resolved: false,
    check: "Replace the round dock with the rectangular module and its recess.",
  },
  {
    id: "d-v-back",
    product: "slime-vest",
    view: "rear",
    trait: "Back nodes",
    reference: "The back view shows the same web and six nodes.",
    reconstruction: "Nodes are drawn on the back as well as the front, on the same map.",
    severity: "minor",
    basis: "estimated",
    resolved: true,
    check: "Rear view of the drawing sheet.",
  },
  {
    id: "d-v-colour",
    product: "slime-vest",
    view: "front",
    trait: "Gel colour depth",
    reference: "Lime green, yellow-green where thin, jade where thick, with six named state colours.",
    reconstruction: "One green ramp in the drawings; the renders use two, and the drawings cannot show translucency.",
    severity: "minor",
    basis: "estimated",
    resolved: true,
    check: "Hold the lime against the render at the same light.",
  },
  {
    id: "d-v-closures",
    product: "slime-vest",
    view: "left",
    trait: "Closures",
    reference: "Black buckles with webbing at the waist sides; the sheet states two fastenings per side.",
    reconstruction: "Four closures drawn on the vertical seam, two per side.",
    severity: "minor",
    basis: "specified",
    resolved: true,
    check: "Side photograph.",
  },
];

export function deviationsFor(id: FlagshipId): Deviation[] {
  return id === "eeg-pendant" ? PENDANT_DEVIATIONS : VEST_DEVIATIONS;
}

export interface Comparison {
  id: FlagshipId;
  /** `against-original` only when an original exists. */
  against: "against-original" | "against-written-reading";
  deviations: Deviation[];
  open: number;
  blocking: number;
  resolved: number;
  /** Plain sentence for the record. */
  verdict: string;
}

export function comparisonFor(id: FlagshipId): Comparison {
  const reference = referenceSpec(id);
  const deviations = deviationsFor(id);
  const open = deviations.filter((entry) => !entry.resolved).length;
  const blocking = deviations.filter((entry) => entry.severity === "blocking" && !entry.resolved).length;
  const resolved = deviations.filter((entry) => entry.resolved).length;
  return {
    id,
    against: reference.fidelityPossible ? "against-original" : "against-written-reading",
    deviations,
    open,
    blocking,
    resolved,
    verdict: reference.fidelityPossible
      ? `${resolved} of ${deviations.length} deviations settled against the photograph; ${open} open, ${blocking} of them blocking a claim of faithful reconstruction.`
      : `No original is present, so this is a comparison against the written reading: ${resolved} of ${deviations.length} settled, ${open} open, ${blocking} of them blocking a claim of faithful reconstruction.`,
  };
}

/** Facets this product has no observation for at all, by view. */
export function unreadViews(id: FlagshipId): ViewId[] {
  const written = new Set(observationsFor(id).map((entry) => entry.view));
  return VIEWS.filter((view) => !written.has(view.id)).map((view) => view.id);
}
