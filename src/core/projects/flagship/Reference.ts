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
 * What reached this workspace for H1.37.
 *
 * The owner attached one document named `lelu_design_references.pdf`. Its
 * extracted text is two lines — "LÉLU Slime Vest Reference" and "EEG Sensor
 * Pendant Reference" — and 55 bytes in total. No raster image, no photograph
 * and no drawing came with it, and no file named in the mission exists in
 * the workspace.
 */
export const REFERENCE_INPUTS: Record<FlagshipId, ReferenceInput[]> = {
  "eeg-pendant": [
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
      note: "Words about a photograph that has not been seen. Proportions, texture and pad count are not in the words.",
    },
    {
      id: "in-pendant-original",
      name: "Original pendant photograph",
      kind: "absent",
      path: null,
      received: "Not received.",
      usableForFidelity: false,
      note: "Without it, no pixel comparison and no count verification can be made.",
    },
  ],
  "slime-vest": [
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
      note: "Gives the closure count and the material; gives no node count, no strand count, no silhouette.",
    },
    {
      id: "in-vest-original",
      name: "Original vest photograph",
      kind: "absent",
      path: null,
      received: "Not received.",
      usableForFidelity: false,
      note: "Without it, no pixel comparison and no node-count verification can be made.",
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
    id: "n-pads",
    name: "Dry EEG contact pads",
    count: 4,
    basis: "assumed",
    source: "in-pendant-brief",
    confirms: "A rear or side photograph with the pads countable at one pad pitch.",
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
    name: "Bars in the LÉLU mark",
    count: 3,
    basis: "specified",
    source: "in-pendant-brief",
    confirms: "A front photograph sharp enough to count the bars.",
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
    confirms: "A macro of the chain with a known length beside it.",
    placement: "550 mm of 1.2 mm cable chain",
  },
  {
    id: "n-shell-parts",
    name: "Shell parts",
    count: 2,
    basis: "assumed",
    source: "in-pendant-brief",
    confirms: "A rear photograph showing a seam.",
    placement: "Front shell and gasketed back plate",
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
    count: 9,
    basis: "assumed",
    source: "in-vest-brief",
    confirms: "A front and rear photograph with every node visible.",
    placement: "Chest and back panels, on the strand crossings",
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
    basis: "estimated",
    source: "in-vest-brief",
    confirms: "A flat photograph of the vest with the web countable.",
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
    statement: "A teardrop silhouette, wider at the shoulder than at the point, with a rounded top and a drawn-out lower tip.",
    basis: "specified",
    source: "in-pendant-brief",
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
    statement: "The display takes most of the upper two thirds of the face; the tip carries no feature.",
    value: 0.62,
    unit: "display/height",
    basis: "unverified",
    source: "in-pendant-brief",
    confidence: "low",
  },
  {
    id: "o-p-mat-1",
    facet: "material",
    view: "front",
    statement: "Copper, polished on the bezel and hand-planished on the body, with the planishing marks reading as fine directional grain.",
    basis: "specified",
    source: "in-pendant-brief",
    confidence: "medium",
  },
  {
    id: "o-p-col-1",
    facet: "colour",
    view: "front",
    statement: "Warm copper against a near-black display; the only other colour is the blue of the mark.",
    basis: "specified",
    source: "in-pendant-brief",
    confidence: "high",
  },
  {
    id: "o-p-tex-1",
    facet: "texture",
    view: "detail",
    statement: "Planished copper, a glossy black cover glass, and matte gold pads on the skin face.",
    basis: "specified",
    source: "in-pendant-brief",
    confidence: "medium",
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
    statement: "The bail is a single coil of wire, not a cast loop, and it is brazed to the top of the shell.",
    basis: "unverified",
    source: "in-pendant-brief",
    confidence: "low",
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
    statement: "There are sensor elements on the side of the shell as well as the back.",
    basis: "specified",
    source: "in-pendant-brief",
    confidence: "medium",
  },
  {
    id: "o-p-fun-1",
    facet: "function",
    view: "front",
    statement: "The mark is lit from behind: the display shows an illuminated sign, which means a light guide and LEDs inside.",
    basis: "estimated",
    source: "in-pendant-brief",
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
    statement: "A sleeveless vest shape with a deep armhole and a hem below the waist; the outline follows the body, not a box.",
    basis: "specified",
    source: "in-vest-brief",
    confidence: "medium",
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
    statement: "The core node is roughly twice the diameter of a biofeedback node and sits at the centre of the chest.",
    value: 2,
    unit: "ratio",
    basis: "unverified",
    source: "in-vest-brief",
    confidence: "low",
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
    statement: "Green, from a pale mint at the thin edges to a deep jade where the gel is thick or doubled.",
    basis: "specified",
    source: "in-vest-brief",
    confidence: "medium",
  },
  {
    id: "o-v-tex-1",
    facet: "texture",
    view: "detail",
    statement: "A smooth, slightly tacky surface with moulded seams and small trapped bubbles; no fabric weave anywhere.",
    basis: "estimated",
    source: "in-vest-brief",
    confidence: "low",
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
    statement: "The back carries nodes as well as the front, on the same strand grid.",
    basis: "unverified",
    source: "in-vest-brief",
    confidence: "low",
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
  /** What the reference does not settle, as questions the design must answer itself. */
  unresolved: string[];
  /** True only when an original photograph is present. */
  fidelityPossible: boolean;
  note: string;
}

const PENDANT_UNRESOLVED = [
  "The original photograph is missing, so the silhouette, the planishing pattern and the display proportion are described, not matched.",
  "The number of contact pads is not stated anywhere; the design assumes four and draws them as four.",
  "The side sensor elements are mentioned but not positioned; the design puts one pad on each side wall.",
  "Wall thickness, cavity depth and cell size are invisible from outside; every one of them is the workshop's estimate.",
  "The chain gauge and overall drop are not stated; 1.2 mm and 550 mm are choices.",
];

const VEST_UNRESOLVED = [
  "The original photograph is missing, so the silhouette, the web rhythm and the gel colour are described, not matched.",
  "The node count is not stated: nine is the workshop's choice, and it changes the mass and the sensing map.",
  "The strand width and web pitch are not stated; 17 mm and 58 mm are estimates from the phrase 'flowing openings'.",
  "How the core node attaches is not shown: magnetic docking is a proposal.",
  "Nothing in the reference shows how the vest is cleaned, stored or repaired.",
];

export function referenceSpec(id: FlagshipId): ReferenceSpec {
  const inputs = REFERENCE_INPUTS[id];
  const observations = observationsFor(id);
  const counts = countsFor(id);
  const fidelityPossible = inputs.some((input) => input.kind === "original-photo" && input.usableForFidelity);
  const verifiedObservations = observations.filter((entry) => entry.basis === "specified" || entry.basis === "measured").length;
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
            ? "Some observations rest on the written description; the rest are the workshop's estimate."
            : "Nothing here is stated by an input: these observations were inferred from the product type.",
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
    unresolved: id === "eeg-pendant" ? PENDANT_UNRESOLVED : VEST_UNRESOLVED,
    fidelityPossible,
    note: fidelityPossible
      ? "An original photograph is present; the reconstruction can be compared against it."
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
 * Deviations between the reference reading and the reconstruction, as the
 * design's own records show them. These are not image diffs: no original
 * exists to diff against, so each entry names the input it rests on.
 */
const PENDANT_DEVIATIONS: Deviation[] = [
  {
    id: "d-p-counts",
    product: "eeg-pendant",
    view: "rear",
    trait: "Contact pad count",
    reference: "Not stated; the brief mentions 'side-mounted sensor elements'.",
    reconstruction: "Four pads in one row on the back plate, drawn to the specification's 4 × Ø3 mm at 7.5 mm pitch.",
    severity: "major",
    basis: "assumed",
    resolved: false,
    check: "A rear photograph with the pads countable.",
  },
  {
    id: "d-p-side",
    product: "eeg-pendant",
    view: "left",
    trait: "Side sensor elements",
    reference: "Sensor elements on the side of the shell.",
    reconstruction: "The base specification draws the field only on the back plate; side pads appear only in the side-band direction.",
    severity: "blocking",
    basis: "specified",
    resolved: false,
    check: "Side-band contact-field drawing and a check that the field fits the band.",
  },
  {
    id: "d-p-proportion",
    product: "eeg-pendant",
    view: "front",
    trait: "Display proportion",
    reference: "The display takes most of the upper face.",
    reconstruction: "Ø17 mm on a 22 mm face leaves a 2.5 mm bezel, and at 34 mm high the display covers 45 % of the height, not 62 %.",
    severity: "minor",
    basis: "unverified",
    resolved: false,
    check: "Measure the display against the shell height on the original.",
  },
  {
    id: "d-p-bail",
    product: "eeg-pendant",
    view: "detail",
    trait: "Bail construction",
    reference: "A single coil bail, brazed.",
    reconstruction: "Drawn as a coil around a 2.6 mm bore, with the brazed joint shown as a hidden line.",
    severity: "minor",
    basis: "estimated",
    resolved: true,
    check: "Macro photograph of the bail.",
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
    reference: "Nodes across the chest and back; the count is not stated.",
    reconstruction: "Nine nodes at Ø34 mm on a 58 mm strand grid, placed by an explicit map.",
    severity: "major",
    basis: "assumed",
    resolved: false,
    check: "Front and rear photographs with every node visible.",
  },
  {
    id: "d-v-silhouette",
    product: "slime-vest",
    view: "profile",
    trait: "Silhouette",
    reference: "A web vest that follows the body.",
    reconstruction: "Drawn from a 520 mm drop and a 980 mm circumference with a 0.86 panel factor; the armhole and neckline are simplified to one cut.",
    severity: "major",
    basis: "unverified",
    resolved: false,
    check: "Trace the outline from the original at a known scale.",
  },
  {
    id: "d-v-colour",
    product: "slime-vest",
    view: "front",
    trait: "Gel colour depth",
    reference: "Green, pale at thin edges, deep jade where thick.",
    reconstruction: "One green ramp in the drawings; the renders use two, and the drawings cannot show translucency.",
    severity: "minor",
    basis: "estimated",
    resolved: true,
    check: "Colour-pick the original and compare.",
  },
  {
    id: "d-v-closures",
    product: "slime-vest",
    view: "left",
    trait: "Closures",
    reference: "Two independent fastenings per side.",
    reconstruction: "Four closures drawn on the vertical seam, two per side.",
    severity: "minor",
    basis: "specified",
    resolved: true,
    check: "Side photograph.",
  },
  {
    id: "d-v-core",
    product: "slime-vest",
    view: "detail",
    trait: "Core dock",
    reference: "A removable core node at the centre.",
    reconstruction: "Ø72 mm dock with six pogo pins and a magnetic ring: the attachment is a proposal.",
    severity: "major",
    basis: "assumed",
    resolved: false,
    check: "Detail photograph of the dock.",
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
      ? `${resolved} of ${deviations.length} deviations settled against the original; ${open} open.`
      : `No original is present, so this is a comparison against the written reading: ${resolved} of ${deviations.length} settled, ${open} open, ${blocking} of them blocking a claim of faithful reconstruction.`,
  };
}

/** Facets this product has no observation for at all, by view. */
export function unreadViews(id: FlagshipId): ViewId[] {
  const written = new Set(observationsFor(id).map((entry) => entry.view));
  return VIEWS.filter((view) => !written.has(view.id)).map((view) => view.id);
}
