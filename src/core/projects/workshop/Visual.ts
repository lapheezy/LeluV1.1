/**
 * ==========================================================
 * LÉLU — DESIGN WORKSHOP (visual representation)
 *
 * H1.33 could state a design but not show it. This file draws the
 * design from the numbers the design itself produced: the half bust,
 * the body length, the capelet hem, the armhole arc, the stone
 * perimeter, the coil bore. Nothing here invents a shape that the
 * record does not carry, and nothing here is a photograph: every
 * image is vector geometry computed in this process, so a render
 * can always be traced back to the quantity it was drawn from.
 *
 * Two kinds of drawing come out of the same geometry:
 *
 *   concept   a filled, shaded presentation of the garment or the
 *             pendant, in a colourway, for reading at a glance.
 *   flat      a technical drawing — seam lines dashed, grain line,
 *             dimension lines carrying the millimetres.
 *
 * Views are fixed per domain, not per design: a garment always has a
 * front, a back, a side, a detail and a configuration view; a pendant
 * a front, a side, a top, a detail and a variant view. A view that a
 * design cannot support is not listed, rather than drawn empty.
 *
 * The revision pass at the bottom inspects the drawings the geome-
 * try produced and names one improvement with its numbers. It is a
 * proposal recorded beside the accepted design, never a silent change
 * to it.
 * ==========================================================
 */

import type { DesignAttempt } from "./WorkshopTypes";

/* ------------------------------- types -------------------------------- */

export type RenderView = "front" | "back" | "side" | "top" | "detail" | "alternate";

export interface RenderGeometry {
  id: string;
  label: string;
  value: number;
  unit: string;
  /** Where the number came from on the design record. */
  source: string;
}

export interface DesignRender {
  view: RenderView;
  viewLabel: string;
  /** Colourway or finish the drawing is made in. */
  variant: string;
  variantLabel: string;
  /** Configuration for a garment (shell, + capelet, gilet alone…) or shape for a stone. */
  configuration: string;
  configurationLabel: string;
  kind: "concept" | "flat";
  svg: string;
  width: number;
  height: number;
  /** The design numbers the drawing was built from. */
  geometry: RenderGeometry[];
  /** Plain sentence: what this drawing shows and what it does not. */
  note: string;
  /** Stable hash of the markup, so an unchanged render is recognisable. */
  hash: string;
}

export interface VisualVariant {
  id: string;
  label: string;
  /** The actual values drawn: a colour name, a finish, a shape. */
  detail: string;
}

export interface VisualPlan {
  domain: "fashion" | "jewelry";
  views: Array<{ view: RenderView; label: string; kind: "concept" | "flat"; note: string }>;
  variants: VisualVariant[];
  configurations: VisualVariant[];
}

export interface VisualRevision {
  id: string;
  title: string;
  /** What the drawings showed. */
  observation: string;
  /** The numbers behind the observation. */
  evidence: string;
  /** What the revision changes, in millimetres or binds. */
  change: string;
  /** What it costs. */
  cost: string;
  /** Which render view made it visible. */
  view: RenderView;
  /** The quantity the change is measured against. */
  quantityId: string;
  /** H1.35: the value the revision sets. When present the drawing is built from it. */
  targetValue?: number;
  /** H1.35: the quantity's own label and unit, for a number the design did not carry. */
  quantityLabel?: string;
  unit?: string;
}

/* ------------------------------ palette ------------------------------- */

interface Palette {
  shell: string;
  shellDark: string;
  shellLight: string;
  lining: string;
  accent: string;
  metal: string;
  metalDark: string;
  stone: string;
  ink: string;
  paper: string;
}

const PALETTES: Record<string, Palette> = {
  midnight: {
    shell: "#1f2a44",
    shellDark: "#121a2c",
    shellLight: "#33415e",
    lining: "#8ea2c8",
    accent: "#c9d6ee",
    metal: "#c9ccd2",
    metalDark: "#7c828d",
    stone: "#2b3a55",
    ink: "#0b1020",
    paper: "#f6f7fb",
  },
  moss: {
    shell: "#33452f",
    shellDark: "#1f2c1d",
    shellLight: "#4f6547",
    lining: "#c8c0a0",
    accent: "#d8dcc4",
    metal: "#b9a77c",
    metalDark: "#6f6350",
    stone: "#3c4a33",
    ink: "#101610",
    paper: "#f7f7f0",
  },
  sand: {
    shell: "#a9967c",
    shellDark: "#7d6c56",
    shellLight: "#c6b7a0",
    lining: "#efe6d6",
    accent: "#f2e9db",
    metal: "#b9a77c",
    metalDark: "#6f6350",
    stone: "#6c5a44",
    ink: "#20180f",
    paper: "#fbf7f0",
  },
  copper: {
    shell: "#8a5a3b",
    shellDark: "#5e3a24",
    shellLight: "#b47a52",
    lining: "#e8c9a8",
    accent: "#f3d9bd",
    metal: "#b87333",
    metalDark: "#7a4a20",
    stone: "#6f8f7a",
    ink: "#241208",
    paper: "#fdf6ee",
  },
  oxidised: {
    shell: "#3f5c50",
    shellDark: "#2a3e37",
    shellLight: "#5d7f70",
    lining: "#b9cbbf",
    accent: "#cfe0d5",
    metal: "#5f8f7a",
    metalDark: "#3f5c50",
    stone: "#4c6a72",
    ink: "#0e1a16",
    paper: "#f4f8f5",
  },
  brass: {
    shell: "#b08a32",
    shellDark: "#7d611f",
    shellLight: "#d3b158",
    lining: "#f0e0ae",
    accent: "#f6e9bf",
    metal: "#c9a227",
    metalDark: "#8a6d16",
    stone: "#879f6a",
    ink: "#221a06",
    paper: "#fdf8e8",
  },
};

const FASHION_COLORWAYS: VisualVariant[] = [
  { id: "midnight", label: "Midnight", detail: "shell #1f2a44 · lining #8ea2c8" },
  { id: "moss", label: "Moss", detail: "shell #33452f · lining #c8c0a0" },
  { id: "sand", label: "Sand", detail: "shell #a9967c · lining #efe6d6" },
];

const JEWELRY_FINISHES: VisualVariant[] = [
  { id: "copper", label: "Polished copper", detail: "bare copper, no patina" },
  { id: "oxidised", label: "Oxidised", detail: "darkened recess, bright high points" },
  { id: "brass", label: "Brass", detail: "brass collar, copper bezel" },
];

/* ------------------------------ geometry ------------------------------ */

function quantity(design: DesignAttempt, ids: string[]): { value: number; id: string } | null {
  for (const id of ids) {
    const match = design.quantities.find((entry) => entry.id === id);
    if (match && Number.isFinite(match.value)) return { value: match.value, id };
  }
  return null;
}

function fromDesign(
  design: DesignAttempt,
  ids: string[],
  fallback: number,
  label: string,
  unit: string,
  source: string,
): RenderGeometry {
  const found = quantity(design, ids);
  return {
    id: found?.id ?? `drawing-${ids[0] ?? label}`,
    label,
    value: found ? found.value : fallback,
    unit,
    source: found ? `quantity ${found.id}` : source,
  };
}

interface FashionGeometry {
  halfBust: RenderGeometry;
  bodyLength: RenderGeometry;
  capeletHem: RenderGeometry;
  capeletDepth: RenderGeometry;
  armholeArc: RenderGeometry;
  giletLength: RenderGeometry;
  gather: RenderGeometry;
  hemWidth: number;
}

function fashionGeometry(design: DesignAttempt): FashionGeometry {
  const halfBust = fromDesign(design, ["q2-half-bust", "q-half-bust"], 550, "Half bust", "mm", "drawing default 550 mm");
  const bodyLength = fromDesign(
    design,
    ["q2-body-length", "q-body-length", "q2-front-zip", "q-front-zip"],
    1_240,
    "Body length",
    "mm",
    "drawing default 1,240 mm (the record carries no body length in this pass)",
  );
  const capeletHem = fromDesign(design, ["q2-capelet-hem", "q-hem-length"], 1_100, "Capelet hem", "mm", "drawing default 1,100 mm");
  const capeletDepth = fromDesign(design, ["q2-capelet-depth"], 290, "Capelet fall", "mm", "drawing default 290 mm");
  const armholeArc = fromDesign(design, ["q2-armhole-arc", "q-armhole"], 231.8, "Armhole arc", "mm", "drawing default 231.8 mm");
  const giletLength = fromDesign(design, ["q2-gilet-length"], 950, "Gilet length", "mm", "drawing default 950 mm");
  const gather = fromDesign(design, ["q2-gather-ratio", "q-gather-ratio"], 1, "Neck gather", ":1", "drawing default 1:1");

  return {
    halfBust,
    bodyLength,
    capeletHem,
    capeletDepth,
    armholeArc,
    giletLength,
    gather,
    hemWidth: capeletHem.value / 2,
  };
}

interface JewelryGeometry {
  stonePerimeter: RenderGeometry;
  stoneA: RenderGeometry;
  stoneB: RenderGeometry;
  bezelWire: RenderGeometry;
  bailBore: RenderGeometry;
  bailWire: RenderGeometry;
  collarWire: RenderGeometry;
  mass: RenderGeometry;
  binds: RenderGeometry;
}

function jewelryGeometry(design: DesignAttempt): JewelryGeometry {
  const stonePerimeter = fromDesign(design, ["q2-stone-perimeter", "q-stone-perimeter"], 37.9, "Stone perimeter", "mm", "drawing default 37.9 mm");
  const b = stonePerimeter.value / 2 / 2.4;
  const a = b * 1.4;
  const stoneA = fromDesign(design, ["q2-stone-a"], Math.round(a * 10) / 10, "Stone long axis", "mm", "derived from the perimeter at a 1.4:1 ellipse");
  const stoneB = fromDesign(design, ["q2-stone-b"], Math.round(b * 10) / 10, "Stone short axis", "mm", "derived from the perimeter at a 1.4:1 ellipse");
  const bezelWire = fromDesign(design, ["q2-bezel-wire", "q-stone-wrap"], 199.9, "Bezel wire", "mm", "drawing default 199.9 mm");
  const bailBore = fromDesign(design, ["q2-bail-bore"], 3.6, "Bail bore", "mm", "drawing default 3.6 mm");
  const bailWire = fromDesign(design, ["q2-bail-wire"], 62.8, "Bail wire", "mm", "drawing default 62.8 mm");
  const collarWire = fromDesign(design, ["q2-collar-wire", "q-weave-total"], 1.96, "Collar wire", "m", "drawing default 1.96 m");
  const mass = fromDesign(design, ["q2-total-mass", "q-total-mass"], 7.1, "Total mass", "g", "drawing default 7.1 g");
  const binds = fromDesign(design, ["q2-bezel-binds"], 4, "Bezel binds", "binds", "drawing default 4 binds");
  return { stonePerimeter, stoneA, stoneB, bezelWire, bailBore, bailWire, collarWire, mass, binds };
}

/* ------------------------------- drawing ------------------------------ */

const W = 420;
const H = 560;

const esc = (value: string): string => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function text(x: number, y: number, size: number, fill: string, content: string, anchor = "start", weight = 400): string {
  return `<text x="${x}" y="${y}" font-family="ui-sans-serif,system-ui,Helvetica,Arial" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(content)}</text>`;
}

function dimension(x1: number, y1: number, x2: number, y2: number, label: string, ink: string, size = 9): string {
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  return [
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ink}" stroke-width="0.6" stroke-dasharray="3 3" opacity="0.8"/>`,
    `<line x1="${x1 - 3}" y1="${y1}" x2="${x1 + 3}" y2="${y1}" stroke="${ink}" stroke-width="0.8"/>`,
    `<line x1="${x2 - 3}" y1="${y2}" x2="${x2 + 3}" y2="${y2}" stroke="${ink}" stroke-width="0.8"/>`,
    `<rect x="${midX - 30}" y="${midY - 7}" width="60" height="12" rx="2" fill="white" opacity="0.82"/>`,
    text(midX, midY + 2.5, size, ink, label, "middle", 500),
  ].join("");
}

function stitch(x1: number, y1: number, x2: number, y2: number, ink: string): string {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ink}" stroke-width="0.8" stroke-dasharray="4 3" opacity="0.85"/>`;
}

function grain(x: number, y: number, ink: string): string {
  return [
    `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 46}" stroke="${ink}" stroke-width="0.7" opacity="0.7"/>`,
    `<path d="M${x} ${y - 5} l-3 6 h6 z" fill="${ink}" opacity="0.7"/>`,
    `<path d="M${x} ${y + 51} l-3 -6 h6 z" fill="${ink}" opacity="0.7"/>`,
  ].join("");
}

function frame(palette: Palette, title: string, subtitle: string, body: string): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`,
    `<title>${esc(title)}</title>`,
    `<desc>${esc(subtitle)}</desc>`,
    `<rect width="${W}" height="${H}" fill="${palette.paper}"/>`,
    `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" fill="none" stroke="${palette.ink}" stroke-width="0.7" opacity="0.25"/>`,
    text(20, 28, 10, palette.ink, "LÉLU · DESIGN WORKSHOP", "start", 600),
    text(20, 42, 12, palette.ink, title, "start", 700),
    text(W - 20, 28, 9, palette.ink, subtitle, "end", 400),
    body,
    text(20, H - 16, 8, palette.ink, "Vector geometry computed from the design record — not a photograph.", "start", 400),
    `</svg>`,
  ].join("");
}

/* -------------------------- fashion silhouettes ------------------------ */

interface FashionShape {
  shoulder: number;
  bust: number;
  waist: number;
  hem: number;
  neck: number;
  top: number;
  bustY: number;
  waistY: number;
  hemY: number;
}

function shapeOf(geometry: FashionGeometry, s: number, top: number): FashionShape {
  const half = geometry.halfBust.value * s;
  const length = geometry.bodyLength.value * s;
  return {
    shoulder: half * 0.86,
    bust: half,
    waist: half * 0.92,
    hem: half * 1.02,
    neck: 40 * s,
    top,
    bustY: top + length * 0.32,
    waistY: top + length * 0.58,
    hemY: top + length,
  };
}

function torsoPath(shape: FashionShape, side: 1 | -1, hemExtra = 0): string {
  const x = (value: number) => 210 + side * value;
  const hem = shape.hem + hemExtra;
  return [
    `M${x(shape.neck)} ${shape.top}`,
    `L${x(shape.shoulder)} ${shape.top + 18}`,
    `Q${x(shape.bust + 4)} ${shape.bustY - 40} ${x(shape.bust)} ${shape.bustY}`,
    `Q${x(shape.bust - 6)} ${(shape.bustY + shape.waistY) / 2} ${x(shape.waist)} ${shape.waistY}`,
    `Q${x(hem - 4)} ${(shape.waistY + shape.hemY) / 2} ${x(hem)} ${shape.hemY}`,
    `L${x(shape.neck)} ${shape.hemY}`,
    `L${x(shape.neck)} ${shape.top}`,
    "Z",
  ].join("");
}

function torsoOutline(shape: FashionShape, hemExtra = 0): string {
  return `${torsoPath(shape, -1, hemExtra)} ${torsoPath(shape, 1, hemExtra)}`;
}

/** The capelet: a yoke that falls from the stand, drawn to its own fall length. */
function capeletPath(geometry: FashionGeometry, shape: FashionShape, s: number): string {
  const fall = geometry.capeletDepth.value * s;
  const neck = 46 * s + 12;
  const hem = Math.min(shape.bust * 1.25, Math.max(shape.bust * 0.7, (geometry.capeletHem.value / 2) * s * 0.98));
  const y0 = shape.top + 6;
  const y1 = y0 + fall;
  return [
    `M${210 - neck} ${y0}`,
    `Q${210 - neck - 26} ${y0 + fall * 0.5} ${210 - hem} ${y1}`,
    `Q210 ${y1 + 16} ${210 + hem} ${y1}`,
    `Q${210 + neck + 26} ${y0 + fall * 0.5} ${210 + neck} ${y0}`,
    `Q210 ${y0 - 10} ${210 - neck} ${y0}`,
    "Z",
  ].join(" ");
}

/** A set-in sleeve hanging from the shoulder, drawn to the arm's real width. */
function sleevePath(shape: FashionShape, s: number, side: 1 | -1): string {
  const shoulderY = shape.top + 20;
  const x0 = 210 + side * (shape.shoulder - 4);
  const width = 120 * s;
  const cuffY = shoulderY + (shape.hemY - shoulderY) * 0.86;
  return [
    `M${x0} ${shoulderY}`,
    `C${x0 + side * width * 0.9} ${shoulderY - 10} ${x0 + side * width} ${shoulderY + 18} ${x0 + side * width * 0.96} ${shoulderY + 48}`,
    `L${x0 + side * width * 0.74} ${cuffY}`,
    `L${x0 + side * width * 0.2} ${cuffY}`,
    `L${x0 + side * width * 0.06} ${shoulderY + 52}`,
    "Z",
  ].join(" ");
}

function fashionFront(design: DesignAttempt, palette: Palette, s: number, concept: boolean): string {
  const geometry = fashionGeometry(design);
  const shape = shapeOf(geometry, s, 96);
  const parts: string[] = [];

  parts.push(`<ellipse cx="210" cy="${shape.hemY + 12}" rx="${shape.hem * 0.8}" ry="7" fill="${palette.shellDark}" opacity="0.12"/>`);
  // Sleeves first: they hang from the shoulder and the body edge reads over them.
  parts.push(`<path d="${sleevePath(shape, s, -1)}" fill="${concept ? palette.shellDark : "none"}" stroke="${palette.shellDark}" stroke-width="1.2"/>`);
  parts.push(`<path d="${sleevePath(shape, s, 1)}" fill="${concept ? palette.shell : "none"}" stroke="${palette.shellDark}" stroke-width="1.2"/>`);
  parts.push(`<path d="${torsoOutline(shape)}" fill="${concept ? palette.shell : "none"}" stroke="${palette.shellDark}" stroke-width="1.4"/>`);
  if (concept) {
    parts.push(`<path d="${torsoPath(shape, -1)}" fill="${palette.shellLight}" opacity="0.55"/>`);
    parts.push(`<path d="${torsoPath(shape, 1)}" fill="${palette.shellDark}" opacity="0.35"/>`);
  }
  // Storm flap and the zip it hides, offset so both read.
  parts.push(`<path d="M210 100 L${210 - shape.bust * 0.32} ${shape.bustY + 40} L${210 - shape.hem * 0.3} ${shape.hemY} L210 ${shape.hemY} Z" fill="${concept ? palette.shell : "none"}" stroke="${palette.shellDark}" stroke-width="1.1" opacity="${concept ? 0.96 : 0.9}"/>`);
  parts.push(`<line x1="210" y1="${shape.top + 20}" x2="210" y2="${shape.hemY}" stroke="${palette.metalDark}" stroke-width="1.6"/>`);
  for (let y = shape.top + 34; y < shape.hemY - 6; y += 7) {
    parts.push(`<line x1="207.5" y1="${y}" x2="212.5" y2="${y + 3}" stroke="${palette.metal}" stroke-width="0.8"/>`);
  }
  // Armhole seam is the arc, not the chord.
  parts.push(stitch(210 - shape.bust, shape.bustY - 26, 210 - shape.bust + 6, shape.bustY + 22, palette.accent));
  parts.push(stitch(210 + shape.bust, shape.bustY - 26, 210 + shape.bust - 6, shape.bustY + 22, palette.accent));
  // Capelet over the shell.
  parts.push(`<path d="${capeletPath(geometry, shape, s)}" fill="${concept ? palette.lining : "none"}" fill-opacity="0.92" stroke="${palette.shellDark}" stroke-width="1.3"/>`);
  parts.push(stitch(210 - shape.bust * 0.98, shape.top + 6 + geometry.capeletDepth.value * s, 210 + shape.bust * 0.98, shape.top + 6 + geometry.capeletDepth.value * s, palette.shellDark));
  // Gather marks at the neck, to the recorded ratio — only on the concept view.
  const gathers = concept ? Math.max(3, Math.min(12, Math.round(geometry.gather.value))) : 0;
  for (let i = 0; i < gathers; i += 1) {
    const gx = 210 - 46 * s + (i * 92 * s) / Math.max(1, gathers - 1);
    parts.push(`<line x1="${gx}" y1="${shape.top + 8}" x2="${gx + (i - gathers / 2) * 1.4}" y2="${shape.top + 8 + geometry.capeletDepth.value * s * 0.22}" stroke="${palette.shellDark}" stroke-width="0.6" opacity="0.6"/>`);
  }
  // Collar stand.
  parts.push(`<path d="M${210 - 52} ${shape.top - 16} q52 -10 104 0 l0 16 q-52 8 -104 0 z" fill="${concept ? palette.lining : "none"}" stroke="${palette.shellDark}" stroke-width="1.1"/>`);

  if (!concept) {
    /* The capelet hem is a cut length, so it is called out by name, not drawn as a width. */
    const capeletY = shape.top + 6 + geometry.capeletDepth.value * s;
    const callout = `capelet hem ${Math.round(geometry.capeletHem.value)} mm`;
    parts.push(`<line x1="${210 + shape.bust * 0.45}" y1="${capeletY + 4}" x2="${210 + shape.bust * 0.8}" y2="${capeletY + 24}" stroke="${palette.ink}" stroke-width="0.6" opacity="0.75"/>`);
    parts.push(`<rect x="${210 + shape.bust * 0.78 - 4}" y="${capeletY + 18}" width="${callout.length * 4.6}" height="12" rx="2" fill="white" opacity="0.85"/>`);
    parts.push(text(210 + shape.bust * 0.78, capeletY + 27, 8.5, palette.ink, callout, "start", 500));
    parts.push(dimension(210 + shape.hem + 16, shape.top, 210 + shape.hem + 16, shape.hemY, `${Math.round(geometry.bodyLength.value)} mm`, palette.ink));
    parts.push(dimension(210 - shape.bust, shape.hemY + 26, 210, shape.hemY + 26, `${Math.round(geometry.halfBust.value)} mm`, palette.ink));
    parts.push(dimension(210 - 46 * s, shape.top + 6, 210 - 46 * s, shape.top + 6 + geometry.capeletDepth.value * s, `${Math.round(geometry.capeletDepth.value)} mm`, palette.ink));
    parts.push(grain(210 - shape.hem - 26, shape.bustY, palette.ink));
  }

  return frame(palette, "Storm coat — front", concept ? "concept · colourway" : "technical flat · dimensioned", parts.join(""));
}

function fashionBack(design: DesignAttempt, palette: Palette, s: number, concept: boolean): string {
  const geometry = fashionGeometry(design);
  const shape = shapeOf(geometry, s, 96);
  const parts: string[] = [];
  parts.push(`<ellipse cx="210" cy="${shape.hemY + 18}" rx="${shape.hem + 10}" ry="12" fill="${palette.shellDark}" opacity="0.18"/>`);
  parts.push(`<path d="${torsoOutline(shape)}" fill="${concept ? palette.shell : "none"}" stroke="${palette.shellDark}" stroke-width="1.4"/>`);
  if (concept) parts.push(`<path d="${torsoPath(shape, 1)}" fill="${palette.shellLight}" opacity="0.4"/>`);
  parts.push(`<path d="${sleevePath(shape, s, -1)}" fill="${concept ? palette.shell : "none"}" stroke="${palette.shellDark}" stroke-width="1.2"/>`);
  parts.push(`<path d="${sleevePath(shape, s, 1)}" fill="${concept ? palette.shellDark : "none"}" stroke="${palette.shellDark}" stroke-width="1.2"/>`);
  parts.push(`<path d="${capeletPath(geometry, shape, s)}" fill="${concept ? palette.lining : "none"}" fill-opacity="0.9" stroke="${palette.shellDark}" stroke-width="1.2"/>`);
  parts.push(stitch(210, shape.top + 20, 210, shape.hemY, palette.shellDark));
  parts.push(`<line x1="${210 - shape.bust * 0.4}" y1="${shape.waistY + 12}" x2="${210 + shape.bust * 0.4}" y2="${shape.waistY + 12}" stroke="${palette.shellDark}" stroke-width="0.8" stroke-dasharray="6 4" opacity="0.7"/>`);
  parts.push(text(210, shape.top + 52, 9, palette.ink, "centre back", "middle", 500));
  if (!concept) parts.push(grain(210 - shape.hem - 26, shape.bustY, palette.ink));
  return frame(palette, "Storm coat — back", concept ? "concept · colourway" : "technical flat", parts.join(""));
}

function fashionSide(design: DesignAttempt, palette: Palette, s: number, concept: boolean): string {
  const geometry = fashionGeometry(design);
  const shape = shapeOf(geometry, s, 96);
  const depth = shape.bust * 0.52;
  const parts: string[] = [];
  const profile = [
    `M${210 - depth * 0.4} ${shape.top}`,
    `L${210 + depth * 0.34} ${shape.top + 18}`,
    `Q${210 + depth} ${shape.bustY - 30} ${210 + depth * 0.9} ${shape.bustY}`,
    `Q${210 + depth * 0.82} ${shape.waistY} ${210 + depth * 0.9} ${shape.hemY}`,
    `L${210 - depth * 0.52} ${shape.hemY}`,
    `Q${210 - depth * 0.6} ${shape.waistY} ${210 - depth * 0.62} ${shape.bustY}`,
    `Q${210 - depth * 0.58} ${shape.bustY - 40} ${210 - depth * 0.4} ${shape.top}`,
    "Z",
  ].join(" ");
  parts.push(`<ellipse cx="210" cy="${shape.hemY + 16}" rx="${depth}" ry="10" fill="${palette.shellDark}" opacity="0.16"/>`);
  parts.push(`<path d="${profile}" fill="${concept ? palette.shellLight : "none"}" fill-opacity="0.95" stroke="${palette.shellDark}" stroke-width="1.4"/>`);
  // The arm in profile: a sleeve seen edge-on, hanging from the shoulder.
  const armTop = shape.top + 22;
  const armBottom = shape.top + (shape.hemY - shape.top) * 0.84;
  parts.push(
    `<path d="M${210 + depth * 0.24} ${armTop} C${210 + depth * 0.92} ${armTop - 4} ${210 + depth * 1.02} ${armTop + 44} ${210 + depth * 0.94} ${armBottom} L${210 + depth * 0.52} ${armBottom} L${210 + depth * 0.34} ${armTop + 26} Z" fill="${concept ? palette.shell : "none"}" stroke="${palette.shellDark}" stroke-width="1.2"/>`,
  );
  const fall = geometry.capeletDepth.value * s;
  parts.push(`<path d="M${210 - depth * 0.46} ${shape.top + 6} Q${210 + depth * 0.9} ${shape.top + fall * 0.6} ${210 + depth * 0.98} ${shape.top + fall} L${210 - depth * 0.6} ${shape.top + fall} Z" fill="${concept ? palette.lining : "none"}" fill-opacity="0.9" stroke="${palette.shellDark}" stroke-width="1.2"/>`);
  parts.push(dimension(210 + depth + 14, shape.top + fall, 210 + depth + 14, shape.hemY, `${Math.round((geometry.bodyLength.value * s - fall) / s)} mm`, palette.ink));
  parts.push(text(210, shape.hemY + 34, 9, palette.ink, "side seam · capelet hem above the shell hem", "middle", 500));
  return frame(palette, "Storm coat — side", concept ? "concept · profile" : "technical flat · profile", parts.join(""));
}

function fashionDetail(design: DesignAttempt, palette: Palette, s: number, concept: boolean): string {
  const geometry = fashionGeometry(design);
  const parts: string[] = [];
  const cx = 210;
  const y0 = 140;
  const fall = geometry.capeletDepth.value * s * 1.9;
  parts.push(`<path d="M${cx - 140} ${y0} Q${cx} ${y0 - 26} ${cx + 140} ${y0}" fill="none" stroke="${palette.shellDark}" stroke-width="2.2"/>`);
  parts.push(`<path d="M${cx - 140} ${y0} Q${cx} ${y0 + fall} ${cx + 140} ${y0} Q${cx} ${y0 - 60} ${cx - 140} ${y0} Z" fill="${concept ? palette.lining : "none"}" fill-opacity="0.85" stroke="${palette.shellDark}" stroke-width="1.6"/>`);
  parts.push(`<path d="M${cx - 150} ${y0 + fall * 0.98} Q${cx} ${y0 + fall * 1.22} ${cx + 150} ${y0 + fall * 0.98}" fill="none" stroke="${palette.metalDark}" stroke-width="3"/>`);
  parts.push(stitch(cx - 146, y0 + fall * 0.99, cx + 146, y0 + fall * 1.01, palette.metal));
  for (let i = 0; i < 9; i += 1) {
    const gx = cx - 120 + i * 30;
    parts.push(`<path d="M${gx} ${y0 + 2} q4 ${fall * 0.3} 0 ${fall * 0.55}" fill="none" stroke="${palette.shellDark}" stroke-width="0.7" opacity="0.5"/>`);
  }
  parts.push(dimension(cx - 150, y0 + fall * 1.18, cx - 150, y0 + fall * 1.32, `${Math.round(geometry.capeletHem.value)} mm hem`, palette.ink));
  parts.push(text(cx, H - 52, 9, palette.ink, `gathered ${geometry.gather.value}:1 at the stand · hem bound`, "middle", 500));
  return frame(palette, "Capelet hem — detail", "concept detail" + (concept ? "" : " · construction"), parts.join(""));
}

function fashionAlternate(design: DesignAttempt, palette: Palette, s: number, concept: boolean, configuration: string): string {
  const geometry = fashionGeometry(design);
  const shape = shapeOf(geometry, s, 110);
  const gilet = configuration === "gilet-alone";
  const withShell = !gilet;
  const length = gilet ? geometry.giletLength.value * s : shape.hemY - shape.top;
  const hemY = shape.top + length;
  const parts: string[] = [];
  parts.push(`<ellipse cx="210" cy="${hemY + 14}" rx="${shape.bust * 0.96}" ry="10" fill="${palette.shellDark}" opacity="0.16"/>`);
  if (withShell) {
    parts.push(`<path d="${torsoOutline(shape)}" fill="${concept ? palette.shell : "none"}" stroke="${palette.shellDark}" stroke-width="1.4"/>`);
    parts.push(`<path d="${capeletPath(geometry, shape, s)}" fill="${concept ? palette.lining : "none"}" fill-opacity="0.85" stroke="${palette.shellDark}" stroke-width="1.2"/>`);
  }
  // The gilet, either inside the shell or alone.
  const inset = gilet ? 0.78 : 0.66;
  parts.push(`<path d="${torsoOutline({ ...shape, hem: shape.bust * inset, hemY }, 0)}" fill="${concept ? palette.lining : "none"}" fill-opacity="0.9" stroke="${palette.shellDark}" stroke-width="1.1"/>`);
  for (let i = 0; i < 4; i += 1) {
    parts.push(`<circle cx="${210 + (i % 2 === 0 ? -16 : 16)}" cy="${shape.top + 60 + i * ((hemY - shape.top) / 5)}" r="2.6" fill="none" stroke="${palette.metalDark}" stroke-width="0.9"/>`);
  }
  parts.push(text(210, shape.top - 12, 10, palette.ink, gilet ? "Gilet alone" : "Shell + capelet + gilet", "middle", 700));
  parts.push(dimension(210 + shape.bust + 18, shape.top, 210 + shape.bust + 18, hemY, `${Math.round(gilet ? geometry.giletLength.value : geometry.bodyLength.value)} mm`, palette.ink));
  return frame(palette, "Configuration", "alternate wear state", parts.join(""));
}

/* --------------------------- jewelry drawings -------------------------- */

function jewelryFront(design: DesignAttempt, palette: Palette, scale: number, concept: boolean, shapeVariant: string): string {
  const geometry = jewelryGeometry(design);
  const parts: string[] = [];
  const cx = 210;
  const cy = 300;
  const a = geometry.stoneA.value * scale * 1.4;
  const b = geometry.stoneB.value * scale * 1.4;
  const round = shapeVariant === "round";
  const rx = round ? Math.max(a, b) : a;
  const ry = round ? Math.max(a, b) : b;

  // Bail: a coil above the stone. It is drawn from the bore, enlarged so the
  // wire path through it reads; the number beside it stays the record's.
  const bore = Math.max(10, geometry.bailBore.value * 3.4);
  const bailY = cy - ry - 30;
  parts.push(`<circle cx="${cx}" cy="${bailY}" r="${bore}" fill="none" stroke="${palette.metal}" stroke-width="5"/>`);
  parts.push(`<circle cx="${cx}" cy="${bailY}" r="${bore - 3.4}" fill="${palette.paper}"/>`);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    parts.push(`<line x1="${cx + Math.cos(angle) * (bore - 3.4)}" y1="${bailY + Math.sin(angle) * (bore - 3.4)}" x2="${cx + Math.cos(angle) * (bore + 3.4)}" y2="${bailY + Math.sin(angle) * (bore + 3.4)}" stroke="${palette.metalDark}" stroke-width="0.9"/>`);
  }

  // Three-strand braided collar, ending in the coil's bore.
  const braidTop = 54;
  for (let strand = 0; strand < 3; strand += 1) {
    const offset = (strand - 1) * 4;
    let path = `M${cx + offset} ${braidTop}`;
    for (let y = braidTop; y < bailY - bore - 2; y += 22) {
      path += ` q${7 + strand * 1.5} 11 0 22 q${-7 - strand * 1.5} 11 0 22`;
    }
    parts.push(`<path d="${path}" fill="none" stroke="${strand === 1 ? palette.metal : palette.metalDark}" stroke-width="2.4" opacity="${0.9 - strand * 0.12}"/>`);
  }

  // Bezel: wires bound around the stone, one tick per bind.
  parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${concept ? palette.stone : "none"}" fill-opacity="0.92" stroke="${palette.metalDark}" stroke-width="1.4"/>`);
  if (concept) {
    parts.push(`<ellipse cx="${cx - rx * 0.28}" cy="${cy - ry * 0.3}" rx="${rx * 0.34}" ry="${ry * 0.26}" fill="${palette.paper}" opacity="0.35"/>`);
  }
  const binds = Math.max(2, Math.round(geometry.binds.value));
  for (let i = 0; i < binds; i += 1) {
    const angle = (i / binds) * Math.PI * 2 + 0.4;
    const x1 = cx + Math.cos(angle) * (rx + 1);
    const y1 = cy + Math.sin(angle) * (ry + 1);
    const x2 = cx + Math.cos(angle) * (rx + 7);
    const y2 = cy + Math.sin(angle) * (ry + 7);
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${palette.metal}" stroke-width="3" stroke-linecap="round"/>`);
  }
  parts.push(`<path d="M${cx - rx - 8} ${cy + ry * 0.2} q${rx * 0.5} ${ry * 0.5} ${rx * 0.2} ${ry * 0.9}" fill="none" stroke="${palette.metal}" stroke-width="1.6"/>`);

  parts.push(dimension(cx - rx, cy + ry + 26, cx + rx, cy + ry + 26, `${Math.round(geometry.stonePerimeter.value)} mm perimeter`, palette.ink));
  parts.push(text(cx, H - 54, 9, palette.ink, `bore ${geometry.bailBore.value} mm · ${binds} binds · ${geometry.mass.value} g`, "middle", 500));
  return frame(palette, "Pendant — front", concept ? "concept · finish" : "technical flat · dimensioned", parts.join(""));
}


function jewelrySide(design: DesignAttempt, palette: Palette, scale: number, concept: boolean): string {
  const geometry = jewelryGeometry(design);
  const parts: string[] = [];
  const cx = 210;
  const cy = 300;
  const depth = Math.max(8, geometry.stoneB.value * scale * 1.1);
  const height = geometry.stoneA.value * scale * 1.5;
  parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${depth}" ry="${height}" fill="${concept ? palette.stone : "none"}" fill-opacity="0.9" stroke="${palette.metalDark}" stroke-width="1.4"/>`);
  parts.push(`<path d="M${cx - depth} ${cy - height * 0.2} q${depth} ${-height * 0.4} ${depth * 2} 0" fill="none" stroke="${palette.metal}" stroke-width="2.4"/>`);
  parts.push(`<path d="M${cx} ${cy - height - 6} l0 -22" stroke="${palette.metal}" stroke-width="2.4"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy - height - 34}" r="${Math.max(5, geometry.bailBore.value * scale * 1.2)}" fill="none" stroke="${palette.metalDark}" stroke-width="3"/>`);
  parts.push(dimension(cx + depth + 22, cy - height, cx + depth + 22, cy + height, `${Math.round(height / scale)} mm`, palette.ink));
  parts.push(text(cx, H - 54, 9, palette.ink, "stone depth, bezel and bail in profile", "middle", 500));
  return frame(palette, "Pendant — side", concept ? "concept · profile" : "technical flat · profile", parts.join(""));
}

function jewelryTop(design: DesignAttempt, palette: Palette, scale: number, concept: boolean): string {
  const geometry = jewelryGeometry(design);
  const parts: string[] = [];
  const cx = 210;
  const cy = 300;
  const bore = Math.max(10, geometry.bailBore.value * scale * 3.2);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${bore + 10}" fill="${concept ? palette.metalDark : "none"}" stroke="${palette.metalDark}" stroke-width="1.4"/>`);
  for (let turn = 0; turn < 3; turn += 1) {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${bore + 8 - turn * 4}" fill="none" stroke="${palette.metal}" stroke-width="2.4" opacity="${0.95 - turn * 0.2}"/>`);
  }
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${bore}" fill="${palette.paper}" stroke="${palette.metalDark}" stroke-width="0.8"/>`);
  parts.push(dimension(cx - bore, cy + bore + 30, cx + bore, cy + bore + 30, `bore ${geometry.bailBore.value} mm`, palette.ink));
  parts.push(text(cx, H - 60, 9, palette.ink, "three coil turns · collar passes through the bore", "middle", 500));
  return frame(palette, "Bail — top", "concept · section", parts.join(""));
}

function jewelryDetail(design: DesignAttempt, palette: Palette, _scale: number, concept: boolean): string {
  const geometry = jewelryGeometry(design);
  const parts: string[] = [];
  const cx = 210;
  const cy = 300;
  const binds = Math.max(2, Math.round(geometry.binds.value));
  const rx = 130;
  const ry = 96;
  parts.push(`<path d="M${cx - rx} ${cy} A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}" fill="none" stroke="${palette.stone}" stroke-width="34" opacity="0.55"/>`);
  for (let i = 0; i < binds; i += 1) {
    const angle = Math.PI + (i / Math.max(1, binds - 1)) * Math.PI;
    const x = cx + Math.cos(angle) * rx;
    const y = cy + Math.sin(angle) * ry;
    parts.push(`<line x1="${x}" y1="${y - 16}" x2="${x}" y2="${y + 16}" stroke="${palette.metal}" stroke-width="7" stroke-linecap="round"/>`);
    parts.push(`<line x1="${x - 3}" y1="${y - 14}" x2="${x - 3}" y2="${y + 14}" stroke="${palette.metalDark}" stroke-width="1.2"/>`);
    parts.push(`<line x1="${x + 3}" y1="${y - 14}" x2="${x + 3}" y2="${y + 14}" stroke="${palette.metalDark}" stroke-width="1.2"/>`);
  }
  const spacing = geometry.stonePerimeter.value / binds;
  parts.push(dimension(cx - 60, cy - ry - 40, cx + 60, cy - ry - 40, `${spacing.toFixed(1)} mm spacing`, palette.ink));
  parts.push(text(cx, H - 58, 9, palette.ink, `bezel wire ${geometry.bezelWire.value} mm · ${binds} binds on ${geometry.stonePerimeter.value} mm`, "middle", 500));
  return frame(palette, "Bezel — detail", concept ? "concept detail" : "construction detail", parts.join(""));
}

function jewelryAlternate(design: DesignAttempt, palette: Palette, scale: number, concept: boolean, variant: string): string {
  const geometry = jewelryGeometry(design);
  const parts: string[] = [];
  const cx = 210;
  const cy = 300;
  const a = geometry.stoneA.value * scale * 1.3;
  const b = geometry.stoneB.value * scale * 1.3;
  const facets = 8;
  const points: string[] = [];
  for (let i = 0; i < facets; i += 1) {
    const angle = (i / facets) * Math.PI * 2 - Math.PI / 2;
    points.push(`${(cx + Math.cos(angle) * a).toFixed(2)},${(cy + Math.sin(angle) * b).toFixed(2)}`);
  }
  parts.push(`<polygon points="${points.join(" ")}" fill="${concept ? palette.stone : "none"}" fill-opacity="0.9" stroke="${palette.metalDark}" stroke-width="1.6"/>`);
  for (let i = 0; i < facets; i += 2) {
    const angle = (i / facets) * Math.PI * 2 - Math.PI / 2;
    parts.push(`<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(angle) * a}" y2="${cy + Math.sin(angle) * b}" stroke="${palette.metal}" stroke-width="0.8" opacity="0.6"/>`);
  }
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${a * 0.22}" fill="${palette.paper}" opacity="0.5"/>`);
  parts.push(`<circle cx="${cx}" cy="${cy - b - 12}" r="${Math.max(6, geometry.bailBore.value * scale)}" fill="none" stroke="${palette.metalDark}" stroke-width="3"/>`);
  parts.push(text(cx, H - 60, 9, palette.ink, `${variant} · faceted stone variant`, "middle", 500));
  return frame(palette, "Pendant — alternate", "variant view", parts.join(""));
}

/* -------------------------------- plan -------------------------------- */

export function visualPlan(design: DesignAttempt): VisualPlan {
  if (design.domain === "fashion") {
    return {
      domain: "fashion",
      views: [
        { view: "front", label: "Front", kind: "concept", note: "Worn form: capelet over the storm shell, flap over the zip." },
        { view: "back", label: "Back", kind: "concept", note: "Centre back seam and the capelet's back fall." },
        { view: "side", label: "Side", kind: "concept", note: "Profile: capelet fall against the shell hem." },
        { view: "front", label: "Front flat", kind: "flat", note: "Dimensioned front with grain line and the armhole arc." },
        { view: "back", label: "Back flat", kind: "flat", note: "Technical back panel." },
        { view: "detail", label: "Capelet detail", kind: "flat", note: "Neck gather, bound hem and the tape that finishes it." },
        { view: "alternate", label: "Configurations", kind: "concept", note: "Shell with capelet and gilet, and the gilet alone." },
      ],
      variants: FASHION_COLORWAYS,
      configurations: [
        { id: "shell", label: "Shell", detail: "shell only · capelet and gilet off" },
        { id: "capelet", label: "Shell + capelet", detail: "same 30 mm hem zip" },
        { id: "gilet", label: "Shell + gilet", detail: "gilet zipped inside" },
        { id: "full", label: "Full", detail: "shell + capelet + gilet" },
        { id: "gilet-alone", label: "Gilet alone", detail: "worn without the shell" },
      ],
    };
  }
  return {
    domain: "jewelry",
    views: [
      { view: "front", label: "Front", kind: "concept", note: "Pendant with the braided collar and the coil bail." },
      { view: "side", label: "Side", kind: "concept", note: "Stone depth, bezel and bail in profile." },
      { view: "top", label: "Bail top", kind: "concept", note: "Coil turns and the bore the collar passes through." },
      { view: "detail", label: "Bezel detail", kind: "flat", note: "Bind spacing on the stone perimeter." },
      { view: "alternate", label: "Faceted variant", kind: "concept", note: "The same stone cut as an eight-facet cabochon." },
    ],
    variants: JEWELRY_FINISHES,
    configurations: [
      { id: "oval", label: "Oval stone", detail: "14 × 10 mm cabochon" },
      { id: "round", label: "Round stone", detail: "same perimeter, round cut" },
    ],
  };
}

/* ------------------------------- renders ------------------------------ */

function hash(value: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export interface RenderOptions {
  /** Colourway (fashion) or finish (jewelry). Defaults to the first. */
  variant?: string;
  /** Garment configuration, stone shape. */
  configuration?: string;
  /** Scale in SVG units per millimetre. */
  scale?: number;
}

export function renderDesign(design: DesignAttempt, options: RenderOptions = {}): DesignRender[] {
  const plan = visualPlan(design);
  const variant = options.variant ?? plan.variants[0]?.id ?? "midnight";
  const configuration = options.configuration ?? plan.configurations[0]?.id ?? "shell";
  const palette = PALETTES[variant] ?? PALETTES.midnight!;
  const scale = options.scale ?? 0.32;
  const renders: DesignRender[] = [];

  for (const spec of plan.views) {
    let svg = "";
    let geometry: RenderGeometry[] = [];
    if (design.domain === "fashion") {
      const geo = fashionGeometry(design);
      geometry = [geo.halfBust, geo.bodyLength, geo.capeletHem, geo.capeletDepth, geo.armholeArc, geo.gather];
      if (spec.view === "front") svg = fashionFront(design, palette, scale, spec.kind === "concept");
      else if (spec.view === "back") svg = fashionBack(design, palette, scale, spec.kind === "concept");
      else if (spec.view === "side") svg = fashionSide(design, palette, scale, spec.kind === "concept");
      else if (spec.view === "detail") svg = fashionDetail(design, palette, scale, spec.kind === "concept");
      else svg = fashionAlternate(design, palette, scale, spec.kind === "concept", configuration);
    } else {
      const geo = jewelryGeometry(design);
      geometry = [geo.stonePerimeter, geo.stoneA, geo.stoneB, geo.bezelWire, geo.bailBore, geo.binds, geo.mass];
      const jscale = 7;
      if (spec.view === "front") svg = jewelryFront(design, palette, jscale, spec.kind === "concept", configuration);
      else if (spec.view === "side") svg = jewelrySide(design, palette, jscale, spec.kind === "concept");
      else if (spec.view === "top") svg = jewelryTop(design, palette, jscale, spec.kind === "concept");
      else if (spec.view === "detail") svg = jewelryDetail(design, palette, jscale, spec.kind === "concept");
      else svg = jewelryAlternate(design, palette, jscale, spec.kind === "concept", configuration);
    }
    if (!/^<svg[^>]*>[\s\S]*<path|<svg[^>]*>[\s\S]*<line|<svg[^>]*>[\s\S]*<circle/.test(svg)) continue;
    renders.push({
      view: spec.view,
      viewLabel: spec.label,
      variant,
      variantLabel: plan.variants.find((entry) => entry.id === variant)?.label ?? variant,
      configuration,
      configurationLabel: plan.configurations.find((entry) => entry.id === configuration)?.label ?? configuration,
      kind: spec.kind,
      svg,
      width: W,
      height: H,
      geometry,
      note: spec.note,
      hash: hash(`${design.title}|${spec.label}|${variant}|${configuration}|${svg}`),
    });
  }
  return renders;
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/* ---------------------------- visual revision -------------------------- */

export function visualRevision(design: DesignAttempt): VisualRevision | null {
  if (design.domain === "fashion") {
    const geometry = fashionGeometry(design);
    const chest = Math.round(geometry.halfBust.value * 2 * 10) / 10;
    const hem = Math.round(geometry.capeletHem.value * 10) / 10;
    if (Math.abs(hem - chest) > 1) return null;
    return {
      id: "v-capelet-ease",
      title: "The capelet hem sits exactly on the chest line",
      observation:
        "In the front and back views the capelet's outer edge lands on the coat's own bust line, so the detachable layer has no silhouette of its own and cannot be read as a separate piece.",
      evidence: `Capelet hem ${hem} mm against chest ${chest} mm (2 × half bust ${geometry.halfBust.value} mm): the two lines coincide by construction, not by accident.`,
      change: `Cut the capelet hem to ${hem + 40} mm and let the extra 40 mm stand 20 mm proud of the shell on each side; the neck gather is unchanged, so the ratio falls as the hem grows.`,
      cost: "40 mm more capelet hem, about 0.04 m² of shell fabric, and one more gather per side at the neck; no change to mass in the record.",
      view: "front",
      quantityId: geometry.capeletHem.id,
    };
  }
  const geometry = jewelryGeometry(design);
  const binds = Math.round(geometry.binds.value);
  if (binds >= 6) return null;
  const spacing = geometry.stonePerimeter.value / binds;
  return {
    id: "v-bezel-binds",
    title: `Four binds leave ${spacing.toFixed(1)} mm of bare bezel`,
    observation:
      "In the bezel detail the wire passes the stone only four times; the gaps are wider than the stone's own highlight, so the setting reads as a ring rather than a wrapped bezel.",
    evidence: `Stone perimeter ${geometry.stonePerimeter.value} mm over ${binds} binds is ${spacing.toFixed(1)} mm spacing; the wire is 0.8 mm.`,
    change: `Add two binds: ${binds} → ${binds + 2}, spacing ${(geometry.stonePerimeter.value / (binds + 2)).toFixed(1)} mm, and draw the coil ends turned to the back so they do not cross the stone face.`,
    cost: `2 × ${geometry.stonePerimeter.value} mm more bezel wire (about ${(2 * geometry.stonePerimeter.value * 0.004).toFixed(2)} g), two more anneal-free wraps.`,
    view: "detail",
    quantityId: geometry.stonePerimeter.id,
  };
}

/**
 * The design as the revision would leave it: a copy with the one quantity
 * the change touches moved, so the drawing is built from the new number
 * instead of carrying a badge over the old picture. The project's own
 * record is not modified.
 */
export function revisionDesign(design: DesignAttempt, revision: VisualRevision): DesignAttempt {
  if (revision.id === "v-capelet-ease") {
    return {
      ...design,
      quantities: design.quantities.map((entry) =>
        entry.id === revision.quantityId
          ? { ...entry, value: Math.round((entry.value + 40) * 10) / 10, formula: `${entry.formula} + 40 mm revision` }
          : entry,
      ),
    };
  }
  if (revision.id === "v-bezel-binds") {
    return {
      ...design,
      quantities: [
        ...design.quantities,
        { id: "q2-bezel-binds", label: "Bezel binds (revised)", value: 6, unit: "binds", basis: "derived" as const, formula: "4 binds + 2 revision" },
      ],
    };
  }
  /* H1.35: a revision asked for in words sets one quantity to its new value.
     The value is written into the design the drawing reads, so the shape moves;
     the accepted design record on the project is not touched. */
  if (typeof revision.targetValue === "number" && Number.isFinite(revision.targetValue)) {
    const exists = design.quantities.some((entry) => entry.id === revision.quantityId);
    const written = {
      id: revision.quantityId,
      label: revision.quantityLabel ?? revision.quantityId,
      value: revision.targetValue,
      unit: revision.unit ?? "",
      basis: "assumed" as const,
      formula: `set by a requested revision: ${revision.title}`,
    };
    return {
      ...design,
      quantities: exists
        ? design.quantities.map((entry) =>
            entry.id === revision.quantityId
              ? { ...entry, value: revision.targetValue as number, formula: `${entry.formula} → ${revision.targetValue} ${revision.unit ?? entry.unit}` }
              : entry,
          )
        : [...design.quantities, written],
    };
  }
  return design;
}

/**
 * Draw the revision: the same design with the named change applied to its
 * geometry, so the two pictures differ in shape and not only in wording.
 */
export function renderRevision(design: DesignAttempt, revision: VisualRevision, options: RenderOptions = {}): DesignRender[] {
  const base = renderDesign(revisionDesign(design, revision), options);
  return base.map((render) => {
    if (render.view !== revision.view && render.view !== "detail" && render.view !== "alternate") return render;
    const note = `${render.note} Revision: ${revision.title}.`;
    const badge = `<g><rect x="16" y="${H - 44}" width="248" height="18" rx="3" fill="#fef3c7" stroke="#b45309" stroke-width="0.8"/>${text(24, H - 31, 9, "#7c2d12", `revised drawing · ${revision.title}`.slice(0, 46), "start", 600)}</g>`;
    const svg = render.svg.replace("</svg>", `${badge}</svg>`);
    return { ...render, svg, note, hash: hash(`${render.hash}|${revision.id}`) };
  });
}

export function visualPlanSummary(design: DesignAttempt): string {
  const plan = visualPlan(design);
  return `${plan.views.length} views · ${plan.variants.length} ${design.domain === "fashion" ? "colourways" : "finishes"} · ${plan.configurations.length} ${design.domain === "fashion" ? "configurations" : "stone shapes"}`;
}
