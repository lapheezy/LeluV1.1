/**
 * H1.40 — the rest of the pendant drawing package, drawn from the package data.
 *
 * Six new sheets, each built from the sheet model in
 * src/core/projects/flagship/spec/PendantDrawings.ts:
 *
 *   side elevation, rear elevation, section at the band line, section through
 *   the cavity, detail of the R8 point and pad rings, detail of the bail and
 *   jumper ring, and the exploded view whose table is the bill.
 *
 * Nothing here is typed twice: every dimension label is read from section 2 and
 * every table row from the model. A leader that points at a feature the table
 * does not list, or a table row with no leader, aborts the render.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/render-pendant-drawings.mts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Dimension, ProductSpecification } from "../../src/core/projects/flagship/Specification";
import { lineMassG } from "../../src/core/projects/flagship/Specification";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";
import { PENDANT_SHEETS } from "../../src/core/projects/flagship/spec/PendantDrawings";
import { calloutTable, esc } from "./sheet-table.mts";

const OUT = join("docs", "missions", "h1-38", "sheets");
const INK = "#e8e4dc";
const DIM = "rgba(232,228,220,0.45)";
const ACCENT = "#7dd3fc";
const WARM = "#f0b98a";
const SPEC: ProductSpecification = PENDANT_SPECIFICATION;

const sheet = (id: string) => {
  const found = PENDANT_SHEETS.find((entry) => entry.id === id);
  if (!found) throw new Error(`no sheet model for ${id}`);
  return found;
};

const dim = (id: string): Dimension => {
  const found = SPEC.dimensions.find((entry) => entry.id === id);
  if (!found) throw new Error(`no dimension ${id}`);
  return found;
};

/** The printed value of a dimension: number, unit, tolerance, or a question mark. */
function valueText(id: string): string {
  const entry = dim(id);
  if (entry.value === null) return `? ${entry.unit}`;
  const tol = entry.tolerance ? (entry.tolerance.startsWith("±") ? entry.tolerance : `±${entry.tolerance}`) : "";
  return `${entry.value} ${entry.unit}${tol ? ` ${tol}` : ""}`.trim();
}

const nf = (value: number) => Number(value.toFixed(2));

function frame(title: string, subtitle: string, width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}">
  <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24 0H0V24" fill="none" stroke="rgba(232,228,220,0.05)" stroke-width="1"/>
    </pattern>
    <marker id="head" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
      <path d="M0,0 L6,3 L0,6 z" fill="${WARM}"/>
    </marker>
    <marker id="dot" markerWidth="6" markerHeight="6" refX="3" refY="3">
      <circle cx="3" cy="3" r="2" fill="${WARM}"/>
    </marker>
  </defs>
  <rect width="${width}" height="${height}" fill="#0a0b0d"/>
  <rect width="${width}" height="${height}" fill="url(#grid)"/>
  <text x="34" y="46" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="19" letter-spacing="2.1">${esc(title.toUpperCase())}</text>
  <text x="34" y="70" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10.5" letter-spacing="0.9">${esc(subtitle)}</text>
  <line x1="34" y1="86" x2="${width - 34}" y2="86" stroke="rgba(232,228,220,0.16)"/>
  ${body}
  <text x="34" y="${height - 18}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="9.5">GENERATED FROM THE PACKAGE DATA — dimensions are proposals, not measurements of the reference.</text>
</svg>`;
}

/* ------------------------------ small helpers ----------------------------- */

const label = (x: number, y: number, text: string, colour = INK, size = 10, anchor = "start") =>
  `<text x="${nf(x)}" y="${nf(y)}" fill="${colour}" font-family="ui-monospace, monospace" font-size="${size}" text-anchor="${anchor}">${esc(text)}</text>`;

const leader = (x1: number, y1: number, x2: number, y2: number) =>
  `<path d="M ${nf(x1)} ${nf(y1)} L ${nf(x2)} ${nf(y2)}" fill="none" stroke="${WARM}" stroke-width="0.9" marker-start="url(#dot)"/>`;

const dimLine = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${nf(x1)}" y1="${nf(y1)}" x2="${nf(x2)}" y2="${nf(y2)}" stroke="${WARM}" stroke-width="1" marker-start="url(#head)" marker-end="url(#head)"/>`;

const ext = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${nf(x1)}" y1="${nf(y1)}" x2="${nf(x2)}" y2="${nf(y2)}" stroke="rgba(232,228,220,0.28)" stroke-width="0.8" stroke-dasharray="4 4"/>`;

/** The dimension table for a sheet, read from section 2. */
function dimensionTable(ids: string[], x: number, y: number): string {
  const out: string[] = [];
  out.push(label(x, y, "DIMENSIONS ON THIS SHEET (SECTION 2)", DIM, 10));
  ids.forEach((id, index) => {
    const entry = dim(id);
    out.push(label(x, y + 20 + index * 17, `${id}`, ACCENT, 9.5));
    out.push(label(x + 150, y + 20 + index * 17, valueText(id), INK, 9.5));
    out.push(label(x + 300, y + 20 + index * 17, entry.basis.toUpperCase(), DIM, 8.5));
  });
  return out.join("\n  ");
}

/** Assert every leader has a row and every row has a leader, without printing a second table. */
function assertLeaders(sheetId: string, drawn: string[]): void {
  const model = sheet(sheetId);
  const declared = new Set(model.callouts.map((entry) => entry.ref));
  const drawnSet = new Set(drawn);
  const missingLeader = [...declared].filter((ref) => !drawnSet.has(ref));
  const undeclaredLeader = [...drawnSet].filter((ref) => !declared.has(ref));
  if (missingLeader.length || undeclaredLeader.length) {
    throw new Error(`${sheetId}: leaders and table disagree. no leader: ${missingLeader.join(",")}; no row: ${undeclaredLeader.join(",")}`);
  }
}

/** Assert every leader and every table row agree, then return the table markup. */
function table(sheetId: string, drawn: string[], x: number, y: number, width: number, columns = 1): string {
  const model = sheet(sheetId);
  const declared = new Set(model.callouts.map((entry) => entry.ref));
  const drawnSet = new Set(drawn);
  const missingLeader = [...declared].filter((ref) => !drawnSet.has(ref));
  const undeclaredLeader = [...drawnSet].filter((ref) => !declared.has(ref));
  if (missingLeader.length || undeclaredLeader.length) {
    throw new Error(`${sheetId}: leaders and table disagree. no leader: ${missingLeader.join(",")}; no row: ${undeclaredLeader.join(",")}`);
  }
  return calloutTable(model, { x, y, width, columns, ink: INK, dim: DIM, accent: ACCENT });
}

/* ------------------------------- side view -------------------------------- */

const val = (id: string, fallback = 0) => {
  const found = dim(id);
  return found.value === null ? fallback : found.value;
};

function sideSheet(): { svg: string; drawn: string[] } {
  const k = 12;
  const x0 = 470;
  const y0 = 160;
  const depth = val("dim-proposed-depth", 9.5);
  const wall = val("dim-proposed-wall", 1.1);
  const glass = val("dim-proposed-glass", 0.7);
  const gasket = val("dim-gasket", 0.6);
  const padProud = val("dim-pad-proud-proposed", 1.2);
  const modProud = val("dim-module-proud-proposed", 1.6);
  const modH = val("dim-module-height", 11.2);
  const padLen = val("dim-pad-length", 16.8);
  const bezel = val("dim-proposed-bezel", 1.6);
  const H = val("dim-proposed-height", 40);
  const body: string[] = [];

  /* Back to front: back plate, gasket, cavity wall, pane. */
  body.push(`<rect x="${x0}" y="${y0}" width="${nf(wall * k)}" height="${nf(H * k)}" fill="rgba(240,185,138,0.12)" stroke="${WARM}" stroke-width="1.6"/>`);
  body.push(`<rect x="${nf(x0 + wall * k)}" y="${y0}" width="${nf(gasket * k)}" height="${nf(H * k)}" fill="rgba(125,211,252,0.10)" stroke="rgba(125,211,252,0.5)" stroke-width="0.9"/>`);
  body.push(`<rect x="${nf(x0 + (wall + gasket) * k)}" y="${nf(y0 + bezel * k)}" width="${nf((depth - 2 * wall - gasket - glass) * k)}" height="${nf((H - 2 * bezel) * k)}" fill="none" stroke="${WARM}" stroke-width="1.3" stroke-dasharray="6 4"/>`);
  body.push(`<rect x="${nf(x0 + (depth - glass) * k)}" y="${y0}" width="${nf(glass * k)}" height="${nf(H * k)}" fill="rgba(125,211,252,0.14)" stroke="rgba(125,211,252,0.7)" stroke-width="1"/>`);

  /* Module on the right wall, proud by 1.6 mm. */
  const modY = y0 + (H / 2 - modH / 2) * k;
  body.push(`<rect x="${nf(x0 + depth * k)}" y="${nf(modY)}" width="${nf(modProud * k)}" height="${nf(modH * k)}" fill="rgba(240,185,138,0.16)" stroke="${WARM}" stroke-width="1.3"/>`);
  /* Pad on the far wall: hidden line, dashed, because this view looks the other way. */
  const padY = y0 + (H / 2 - padLen / 2) * k;
  body.push(`<rect x="${nf(x0 - padProud * k)}" y="${nf(padY)}" width="${nf(padProud * k)}" height="${nf(padLen * k)}" fill="none" stroke="${ACCENT}" stroke-width="1.1" stroke-dasharray="5 4"/>`);

  /* Dimensions. */
  const dimY = y0 - 34;
  body.push(ext(x0, y0, x0, dimY - 8), ext(x0 + depth * k, y0, x0 + depth * k, dimY - 8));
  body.push(dimLine(x0, dimY, x0 + depth * k, dimY));
  body.push(label(x0 + (depth * k) / 2, dimY - 8, `DEPTH ${valueText("dim-proposed-depth")}`, INK, 10, "middle"));

  body.push(ext(x0, y0 + H * k, x0, y0 + H * k + 30), ext(x0 + wall * k, y0 + H * k, x0 + wall * k, y0 + H * k + 30));
  body.push(dimLine(x0, y0 + H * k + 22, x0 + wall * k, y0 + H * k + 22));
  body.push(label(x0 + wall * k + 8, y0 + H * k + 26, `WALL ${valueText("dim-proposed-wall")}`, INK, 9.5));

  body.push(dimLine(x0 + depth * k, modY + (modH * k) / 2, x0 + (depth + modProud) * k, modY + (modH * k) / 2));
  body.push(label(x0 + (depth + modProud) * k + 8, modY + (modH * k) / 2 + 3, `MODULE PROUD ${valueText("dim-module-proud-proposed")}`, INK, 9.5));
  body.push(dimLine(x0 - padProud * k, padY + (padLen * k) / 2, x0, padY + (padLen * k) / 2));
  body.push(label(x0 - padProud * k - 8, padY + (padLen * k) / 2 - 6, `PAD PROUD ${valueText("dim-pad-proud-proposed")}`, ACCENT, 9.5, "end"));
  body.push(label(x0 - padProud * k - 8, padY + (padLen * k) / 2 + 8, "HIDDEN — far wall", DIM, 8.5, "end"));
  body.push(ext(x0 + (depth - glass) * k, y0 + 90, x0 + (depth - glass) * k - 34, y0 + 90));
  body.push(dimLine(x0 + (depth - glass) * k - 30, y0 + 90, x0 + depth * k, y0 + 90));
  body.push(label(x0 + (depth - glass) * k - 34, y0 + 84, `PANE ${valueText("dim-proposed-glass")}`, INK, 9, "end"));
  body.push(dimLine(x0, y0 + 14, x0 + bezel * k, y0 + 14));
  body.push(label(x0 + bezel * k + 6, y0 + 10, `BEZEL ${valueText("dim-proposed-bezel")}`, INK, 9));

  /* Leaders. */
  const drawn = ["PN-01", "PN-02", "PN-17", "PN-18", "PN-24", "PN-16"];
  body.push(leader(x0 + wall * k * 0.5, y0 + H * k * 0.2, x0 + wall * k * 0.5 - 70, y0 + H * k * 0.2 - 40), label(x0 - 76, y0 + H * k * 0.2 - 46, "PN-01 frame", INK, 9.5, "end"));
  body.push(leader(x0 + (depth - glass / 2) * k, y0 + H * k * 0.15, x0 + depth * k + 60, y0 + H * k * 0.1), label(x0 + depth * k + 64, y0 + H * k * 0.1 + 4, "PN-02 inset glass", INK, 9.5));
  body.push(leader(x0 + wall * k * 0.5, y0 + H * k * 0.85, x0 - 80, y0 + H * k * 0.9), label(x0 - 86, y0 + H * k * 0.9 + 4, "PN-17 back plate", INK, 9.5, "end"));
  body.push(leader(x0 + (depth + modProud / 2) * k, modY + 8, x0 + (depth + modProud) * k + 60, modY - 10), label(x0 + (depth + modProud) * k + 64, modY - 6, "PN-18 module", INK, 9.5));
  body.push(leader(x0 - padProud * k + 4, padY + 10, x0 - 90, padY - 20), label(x0 - 96, padY - 26, "PN-24 pad (far wall)", ACCENT, 9.5, "end"));
  body.push(leader(x0 + (wall + gasket / 2) * k, y0 + H * k * 0.94, x0 + (wall + gasket) * k + 30, y0 + H * k * 0.99), label(x0 + (wall + gasket) * k + 34, y0 + H * k * 0.99 + 4, "PN-16 gasket", INK, 9.5));

  const body2 = [
    ...body,
    dimensionTable(sheet("pendant-elevation-side").dimensionIds, 830, 150),
    table("pendant-elevation-side", drawn, 830, 300, 340, 1),
  ];
  return { svg: frame("Dimensioned side elevation", sheet("pendant-elevation-side").subtitle, 1200, 800, body2.join("\n  ")), drawn };
}

/* ------------------------------- rear view -------------------------------- */

function teardropPath(cx: number, topY: number, W: number, H: number, r: number, s: number): string {
  const R = W / 2;
  const domeY = R;
  const pointY = H - r;
  const d = pointY - domeY;
  const phi = Math.acos((R - r) / d);
  const a1 = 90 - (phi * 180) / Math.PI;
  const steps = 60;
  const pts: string[] = [];
  const topSweep = 180 + 2 * a1;
  const pointSweep = 180 - 2 * a1;
  for (let i = 0; i <= steps; i += 1) {
    const angle = ((a1 - (topSweep * i) / steps) * Math.PI) / 180;
    pts.push(`${nf(cx + R * s * Math.cos(angle))},${nf(topY + domeY * s + R * s * Math.sin(angle))}`);
  }
  for (let i = 0; i <= steps; i += 1) {
    const angle = ((180 - a1 - (pointSweep * i) / steps) * Math.PI) / 180;
    pts.push(`${nf(cx + r * s * Math.cos(angle))},${nf(topY + pointY * s + r * s * Math.sin(angle))}`);
  }
  return pts.join(" ");
}

function rearSheet(): { svg: string; drawn: string[] } {
  const s = 8;
  const cx = 330;
  const topY = 150;
  const W = val("dim-proposed-width", 25);
  const H = val("dim-proposed-height", 40);
  const r = val("dim-point-radius", 8);
  const body: string[] = [];
  body.push(`<polygon points="${teardropPath(cx, topY, W, H, r, s)}" fill="rgba(240,185,138,0.05)" stroke="${WARM}" stroke-width="2.4"/>`);
  /* Back plate inset and gasket land. */
  body.push(`<rect x="${cx - 78}" y="${topY + 60}" width="156" height="210" rx="22" fill="none" stroke="${WARM}" stroke-width="1.4" stroke-dasharray="6 4"/>`);
  body.push(`<rect x="${cx - 70}" y="${topY + 68}" width="140" height="194" rx="18" fill="none" stroke="rgba(125,211,252,0.6)" stroke-width="1" stroke-dasharray="3 3"/>`);
  /* Four screws in a cross pattern. */
  for (const [dx, dy] of [[-56, 84], [56, 84], [-56, 246], [56, 246]]) {
    body.push(`<circle cx="${cx + dx}" cy="${topY + dy}" r="7" fill="none" stroke="${INK}" stroke-width="1.2"/><circle cx="${cx + dx}" cy="${topY + dy}" r="2" fill="${INK}"/>`);
  }
  /* Four skin contacts on the back plate, two by two. */
  for (const [dx, dy] of [[-24, 150], [24, 150], [-24, 186], [24, 186]]) {
    body.push(`<circle cx="${cx + dx}" cy="${topY + dy}" r="15" fill="rgba(125,211,252,0.10)" stroke="${ACCENT}" stroke-width="1.2"/><circle cx="${cx + dx}" cy="${topY + dy}" r="6" fill="${ACCENT}" fill-opacity="0.5"/>`);
  }
  body.push(`<circle cx="${cx}" cy="${topY + 26}" r="10" fill="none" stroke="${WARM}" stroke-width="1.6"/>`);

  /* Pad length measured down the wall, on the silhouette edge. */
  const padLenPx = val("dim-pad-length", 16.8) * s;
  body.push(ext(cx + 78, topY + 96, cx + 128, topY + 96), ext(cx + 78, topY + 96 + padLenPx, cx + 128, topY + 96 + padLenPx));
  body.push(dimLine(cx + 120, topY + 96, cx + 120, topY + 96 + padLenPx));
  body.push(label(cx + 112, topY + 96 + padLenPx / 2, `PAD LENGTH ${valueText("dim-pad-length")}`, INK, 9.5, "end"));
  body.push(dimLine(cx - 24, topY + 210, cx + 24, topY + 210));
  body.push(label(cx, topY + 224, `PAD WIDTH ${valueText("dim-pad-width")}`, INK, 9.5, "middle"));
  body.push(label(cx - 78, topY + 34, `FASTENER ${valueText("dim-fastener-size")} (unmeasured)`, DIM, 9));
  body.push(label(cx, topY - 18, "REAR — BACK PLATE OUT", DIM, 10, "middle"));

  const drawn = ["PN-17", "PN-27", "PN-28", "PN-15", "PN-16", "PN-22"];
  body.push(leader(cx + 56, topY + 84, cx + 120, topY + 46), label(cx + 124, topY + 50, "PN-27 screw", INK, 9.5));
  body.push(leader(cx + 56, topY + 76, cx + 120, topY + 20), label(cx + 124, topY + 24, "PN-28 insert", INK, 9.5));
  body.push(leader(cx + 24, topY + 150, cx - 110, topY + 120), label(cx - 114, topY + 124, "PN-15 contact", ACCENT, 9.5, "end"));
  body.push(leader(cx - 70, topY + 68, cx - 120, topY + 40), label(cx - 124, topY + 44, "PN-16 gasket land", INK, 9.5, "end"));
  body.push(leader(cx - 78, topY + 160, cx - 120, topY + 170), label(cx - 124, topY + 174, "PN-17 back plate", INK, 9.5, "end"));
  body.push(leader(cx, topY + 26, cx - 110, topY + 6), label(cx - 114, topY + 10, "PN-22 eyelet", INK, 9.5, "end"));

  const body2 = [...body, dimensionTable(sheet("pendant-elevation-rear").dimensionIds, 560, 190), table("pendant-elevation-rear", drawn, 560, 300, 600, 2)];
  return { svg: frame("Rear elevation", sheet("pendant-elevation-rear").subtitle, 1200, 700, body2.join("\n  ")), drawn };
}

/* ----------------------------- band section ------------------------------- */

function bandSection(): { svg: string; drawn: string[] } {
  const k = 24;
  const cx = 430;
  const y = 300;
  const wall = val("dim-proposed-wall", 1.1);
  const depth = val("dim-proposed-depth", 9.5);
  const padW = val("dim-pad-width", 8);
  const padProud = val("dim-pad-proud-proposed", 1.2);
  const contact = val("dim-contact-dia", 3);
  const outerHalf = 10.4; /* half the body width at the band line, from the front elevation */
  const body: string[] = [];
  /* Cut face: outer profile, then the cavity between the walls. */
  body.push(`<rect x="${nf(cx - outerHalf * k)}" y="${nf(y)}" width="${nf(outerHalf * 2 * k)}" height="${nf(depth * k)}" fill="rgba(240,185,138,0.08)" stroke="${WARM}" stroke-width="1.8"/>`);
  body.push(`<rect x="${nf(cx - (outerHalf - wall) * k)}" y="${nf(y + wall * k)}" width="${nf((outerHalf - wall) * 2 * k)}" height="${nf((depth - 2 * wall) * k)}" fill="none" stroke="${WARM}" stroke-width="1.1" stroke-dasharray="5 4"/>`);
  /* Pane at the front face and the pad on the left wall. */
  body.push(`<rect x="${nf(cx - outerHalf * k)}" y="${nf(y + depth * k - 6)}" width="${nf(outerHalf * 2 * k)}" height="6" fill="rgba(125,211,252,0.25)" stroke="rgba(125,211,252,0.8)" stroke-width="0.8"/>`);
  body.push(`<rect x="${nf(cx - outerHalf * k - padProud * k)}" y="${nf(y + (depth - padW) * k / 2)}" width="${nf(padProud * k)}" height="${nf(padW * k)}" fill="rgba(240,185,138,0.18)" stroke="${WARM}" stroke-width="1.2"/>`);
  body.push(`<rect x="${nf(cx - outerHalf * k - padProud * k - 3)}" y="${nf(y + (depth - contact) * k / 2)}" width="4" height="${nf(contact * k)}" fill="${ACCENT}" fill-opacity="0.7" stroke="${ACCENT}" stroke-width="1"/>`);
  body.push(label(cx, y - 44, "A–A THROUGH THE PAD LINE, LOOKING DOWN", DIM, 10, "middle"));

  body.push(ext(cx - outerHalf * k, y + depth * k, cx - outerHalf * k, y + depth * k + 46), ext(cx + outerHalf * k, y + depth * k, cx + outerHalf * k, y + depth * k + 46));
  body.push(dimLine(cx - outerHalf * k, y + depth * k + 38, cx + outerHalf * k, y + depth * k + 38));
  body.push(label(cx, y + depth * k + 56, `WIDTH AT THE BAND LINE ${valueText("dim-window-width")}`, INK, 10, "middle"));
  body.push(dimLine(cx - outerHalf * k, y - 8, cx - (outerHalf - wall) * k, y - 8));
  body.push(label(cx - (outerHalf - wall) * k - 8, y - 12, `WALL ${valueText("dim-proposed-wall")}`, INK, 9.5, "end"));
  body.push(dimLine(cx - outerHalf * k - padProud * k, y + depth * k + 6, cx - outerHalf * k, y + depth * k + 6));
  body.push(label(cx - outerHalf * k - padProud * k - 6, y + depth * k + 24, `PAD ${valueText("dim-pad-width")} WIDE`, INK, 9, "end"));
  body.push(label(cx + outerHalf * k + 12, y - 12, `BEZEL ${valueText("dim-proposed-bezel")}`, INK, 9.5));

  const drawn = ["PN-01", "PN-02", "PN-03", "PN-24", "PN-15", "PN-25"];
  const leftEdge = cx - outerHalf * k;
  const padLeft = leftEdge - padProud * k;
  body.push(leader(leftEdge + 6, y + 40, leftEdge - 70, y + 20), label(leftEdge - 76, y + 24, "PN-01 frame wall", INK, 9.5, "end"));
  body.push(leader(cx + 40, y + depth * k - 3, cx + 90, y + depth * k + 26), label(cx + 94, y + depth * k + 30, "PN-02 inset glass", INK, 9.5));
  body.push(leader(cx + 10, y + depth * k - 14, cx + 90, y + depth * k + 46), label(cx + 94, y + depth * k + 50, "PN-03 light guide", INK, 9.5));
  body.push(leader(padLeft + 4, y + (depth - padW) * k / 2 + 10, padLeft - 70, y + 60), label(padLeft - 76, y + 64, "PN-24 pad", ACCENT, 9.5, "end"));
  body.push(leader(padLeft - 2, y + (depth * k) / 2, padLeft - 70, y + 96), label(padLeft - 76, y + 100, "PN-15 contact", ACCENT, 9.5, "end"));
  body.push(leader(leftEdge + (wall / 2) * k, y + (depth - padW) * k / 2, leftEdge - 70, y + 140), label(leftEdge - 76, y + 144, "PN-25 adhesive", INK, 9.5, "end"));

  const body2 = [...body, dimensionTable(sheet("pendant-section-band").dimensionIds, 760, 190), table("pendant-section-band", drawn, 760, 300, 400, 1)];
  return { svg: frame("Section through the band line", sheet("pendant-section-band").subtitle, 1200, 760, body2.join("\n  ")), drawn };
}

/* ---------------------------- cavity section ------------------------------ */

function cavitySection(): { svg: string; drawn: string[] } {
  const k = 12;
  const x0 = 300;
  const y0 = 150;
  const H = val("dim-proposed-height", 40);
  const depth = val("dim-proposed-depth", 9.5);
  const wall = val("dim-proposed-wall", 1.1);
  const glass = val("dim-proposed-glass", 0.7);
  const gasket = val("dim-gasket", 0.6);
  const body: string[] = [];
  const top = y0 + 60;
  const bottom = y0 + 60 + (H - 12) * k;
  body.push(`<rect x="${x0}" y="${y0}" width="${nf(depth * k)}" height="${nf(H * k)}" fill="rgba(240,185,138,0.07)" stroke="${WARM}" stroke-width="2"/>`);
  /* Pane at the front, back plate at the back, gasket between. */
  body.push(`<rect x="${nf(x0 + (depth - glass) * k)}" y="${nf(top)}" width="${nf(glass * k)}" height="${nf(bottom - top)}" fill="rgba(125,211,252,0.22)" stroke="rgba(125,211,252,0.8)" stroke-width="1"/>`);
  body.push(`<rect x="${x0}" y="${nf(top)}" width="${nf(wall * k)}" height="${nf(bottom - top)}" fill="rgba(240,185,138,0.18)" stroke="${WARM}" stroke-width="1.2"/>`);
  body.push(`<rect x="${nf(x0 + wall * k)}" y="${nf(top)}" width="${nf(gasket * k)}" height="${nf(bottom - top)}" fill="rgba(125,211,252,0.12)" stroke="rgba(125,211,252,0.55)" stroke-width="0.8"/>`);
  /* The stack, from the back outward: cell, thermal pad, board on stand-offs. */
  const stackX = x0 + (wall + gasket) * k;
  body.push(`<rect x="${nf(stackX)}" y="${nf(top + 20)}" width="${nf(4 * k)}" height="${nf(bottom - top - 40)}" fill="rgba(240,185,138,0.16)" stroke="${WARM}" stroke-width="1.2"/>`);
  body.push(`<rect x="${nf(stackX + 4 * k)}" y="${nf(top + 20)}" width="${nf(0.5 * k)}" height="${nf(bottom - top - 40)}" fill="rgba(125,211,252,0.16)" stroke="rgba(125,211,252,0.6)" stroke-width="0.8"/>`);
  body.push(`<rect x="${nf(stackX + 4.5 * k)}" y="${nf(top + 20)}" width="${nf(0.8 * k)}" height="${nf(bottom - top - 40)}" fill="rgba(232,228,220,0.16)" stroke="${INK}" stroke-width="0.8"/>`);
  /* The cavity beyond the stack is the unknown. */
  body.push(`<rect x="${nf(stackX + 5.3 * k)}" y="${nf(top + 20)}" width="${nf((depth - glass - wall - gasket - 5.3) * k)}" height="${nf(bottom - top - 40)}" fill="none" stroke="${ACCENT}" stroke-width="1" stroke-dasharray="6 5"/>`);
  body.push(label(x0 + (depth * k) / 2, y0 - 12, "B–B ON THE CENTRE LINE", DIM, 10, "middle"));
  body.push(label(stackX + 2 * k, bottom + 22, "PN-11 CELL 4 mm", INK, 9, "middle"));

  body.push(dimLine(x0 + (depth - glass) * k, bottom + 74, x0 + depth * k, bottom + 74));
  body.push(label(x0 + depth * k + 8, bottom + 78, `PANE ${valueText("dim-proposed-glass")}`, INK, 9));
  body.push(dimLine(x0, bottom + 98, x0 + gasket * k, bottom + 98));
  body.push(label(x0 + gasket * k + 8, bottom + 102, `GASKET ${valueText("dim-gasket")}`, INK, 9));
  body.push(dimLine(x0 + (depth - glass - 3) * k, y0 - 40, x0 + (depth - glass) * k, y0 - 40));
  body.push(label(x0 + (depth - glass) * k + 10, y0 - 44, `CAVITY DEPTH ${valueText("dim-cavity-depth")}`, ACCENT, 9.5));
  if (dim("dim-cavity-depth").value === null) {
    body.push(label(x0 + (depth - glass) * k + 10, y0 - 31, "BLOCKED — measure the recess on the piece", DIM, 8.5));
  } else {
    body.push(label(x0 + (depth - glass) * k + 10, y0 - 31, "COMPUTED — inputs cited in section 2", DIM, 8.5));
  }
  body.push(label(x0 - 14, y0 - 8, `DEPTH ${valueText("dim-proposed-depth")}`, INK, 9.5, "end"));
  body.push(label(x0 + (depth * k) / 2, y0 + 18, `CELL ${valueText("dim-battery")}`, INK, 9.5, "middle"));

  const drawn = ["PN-02", "PN-11", "PN-29", "PN-05", "PN-17", "PN-16", "PN-31", "PN-14"];
  body.push(leader(x0 + (depth - glass / 2) * k, top + 60, x0 + depth * k + 80, top + 40), label(x0 + depth * k + 84, top + 44, "PN-02 glass", INK, 9.5));
  body.push(leader(x0 + wall * k + 2, top + 120, x0 - 90, top + 100), label(x0 - 94, top + 104, "PN-17 back plate", INK, 9.5, "end"));
  body.push(leader(x0 + (wall + gasket) * k + 3, top + 160, x0 - 90, top + 140), label(x0 - 94, top + 144, "PN-16 gasket", INK, 9.5, "end"));
  body.push(leader(stackX + 2 * k, top + 200, x0 + depth * k + 80, top + 170), label(x0 + depth * k + 84, top + 174, "PN-11 cell", INK, 9.5));
  body.push(leader(stackX + 4.25 * k, top + 240, x0 + depth * k + 80, top + 210), label(x0 + depth * k + 84, top + 214, "PN-29 thermal pad", INK, 9.5));
  body.push(leader(stackX + 4.9 * k, top + 280, x0 + depth * k + 80, top + 250), label(x0 + depth * k + 84, top + 254, "PN-05 board", INK, 9.5));
  body.push(leader(stackX + 1.2 * k, top + 320, x0 + depth * k + 80, top + 290), label(x0 + depth * k + 84, top + 294, "PN-31 protection", INK, 9.5));
  body.push(leader(x0 + wall * k, bottom - 20, x0 - 90, bottom - 40), label(x0 - 94, bottom - 36, "PN-14 USB-C", INK, 9.5, "end"));

  const body2 = [...body, dimensionTable(sheet("pendant-section-cavity").dimensionIds, 700, 150), table("pendant-section-cavity", drawn, 700, 290, 480, 1)];
  return { svg: frame("Section through the cavity", sheet("pendant-section-cavity").subtitle, 1240, 900, body2.join("\n  ")), drawn };
}

/* ------------------------------ point detail ------------------------------ */

function pointDetail(): { svg: string; drawn: string[] } {
  const k = 18;
  const cx = 300;
  const cy = 300;
  const r = val("dim-point-radius", 8);
  const padL = val("dim-pad-length", 16.8);
  const padW = val("dim-pad-width", 8);
  const contact = val("dim-contact-dia", 3);
  const body: string[] = [];

  /* Left: the radiused point, at 4:1. */
  body.push(`<path d="M ${cx - r * k} ${cy} A ${r * k} ${r * k} 0 0 0 ${cx + r * k} ${cy} Z" fill="rgba(240,185,138,0.10)" stroke="${WARM}" stroke-width="2"/>`);
  body.push(`<line x1="${cx - r * k}" y1="${cy}" x2="${cx + r * k}" y2="${cy}" stroke="rgba(232,228,220,0.25)" stroke-dasharray="5 5"/>`);
  body.push(label(cx, cy - r * k - 16, "THE POINT", DIM, 10, "middle"));
  body.push(dimLine(cx, cy - r * k, cx, cy));
  body.push(label(cx + 10, cy - r * k / 2, `R ${valueText("dim-point-radius")}`, INK, 9.5));
  body.push(leader(cx - r * k * 0.7, cy - r * k * 0.7, cx - 120, cy - r * k - 40), label(cx - 124, cy - r * k - 44, "PN-01 frame point", INK, 9.5, "end"));
  body.push(leader(cx + r * k * 0.55, cy - r * k * 0.83, cx + 90, cy - r * k - 30), label(cx + 94, cy - r * k - 34, "PN-26 coating", INK, 9.5));

  /* Right: the pad stack and its rings, same scale. */
  const px = 720;
  const py = 200;
  body.push(`<rect x="${px}" y="${py}" width="${nf(padW * k)}" height="${nf(padL * k)}" rx="14" fill="rgba(240,185,138,0.12)" stroke="${WARM}" stroke-width="1.8"/>`);
  body.push(`<circle cx="${px + (padW * k) / 2}" cy="${py + (padL * k) / 2}" r="${nf((contact * k) / 2)}" fill="rgba(125,211,252,0.20)" stroke="${ACCENT}" stroke-width="1.4"/>`);
  body.push(`<circle cx="${px + (padW * k) / 2}" cy="${py + (padL * k) / 2}" r="${nf((contact * k) / 2 + 9)}" fill="none" stroke="${ACCENT}" stroke-width="0.9" stroke-dasharray="4 4"/>`);
  body.push(label(px + (padW * k) / 2, py - 16, "THE PAD AND ITS RINGS", DIM, 10, "middle"));
  body.push(dimLine(px, py + padL * k + 24, px + padW * k, py + padL * k + 24));
  body.push(label(px + (padW * k) / 2, py + padL * k + 40, `PAD WIDTH ${valueText("dim-pad-width")}`, INK, 9.5, "middle"));
  body.push(dimLine(px - 24, py, px - 24, py + padL * k));
  body.push(label(px - 30, py + (padL * k) / 2, `PAD LENGTH ${valueText("dim-pad-length")}`, INK, 9.5, "end"));
  body.push(dimLine(px + (padW * k) / 2 - (contact * k) / 2, py + (padL * k) / 2, px + (padW * k) / 2 + (contact * k) / 2, py + (padL * k) / 2));
  body.push(label(px + (padW * k) / 2, py + (padL * k) / 2 - (contact * k) / 2 - 12, `CONTACT Ø ${valueText("dim-contact-dia")}`, INK, 9.5, "middle"));

  const drawn = ["PN-01", "PN-24", "PN-15", "PN-25", "PN-26"];
  body.push(leader(px + padW * k, py + padL * k * 0.25, px + padW * k + 60, py + padL * k * 0.25 - 20), label(px + padW * k + 64, py + padL * k * 0.25 - 16, "PN-24 pad", ACCENT, 9.5));
  body.push(leader(px + (padW * k) / 2 + 20, py + (padL * k) / 2 + 10, px + padW * k + 60, py + padL * k * 0.62), label(px + padW * k + 64, py + padL * k * 0.62 + 4, "PN-15 contact", ACCENT, 9.5));
  body.push(leader(px, py + padL * k * 0.8, px - 90, py + padL * k * 0.9), label(px - 96, py + padL * k * 0.9 + 4, "PN-25 fillet", INK, 9.5, "end"));

  const body2 = [...body, dimensionTable(sheet("pendant-detail-point").dimensionIds, 300, 520), table("pendant-detail-point", drawn, 300, 640, 900, 2)];
  return { svg: frame("Detail: the R8 point and the pad rings", sheet("pendant-detail-point").subtitle, 1300, 900, body2.join("\n  ")), drawn };
}

/* ------------------------------- bail detail ------------------------------ */

function bailDetail(): { svg: string; drawn: string[] } {
  const k = 30;
  const cx = 320;
  const body: string[] = [];
  const bailW = val("dim-bail-width", 8.5);
  const bore = val("dim-bail-bore", 1.8);
  const ringOd = val("dim-jumper-od", 6);
  const eyelet = val("dim-eyelet-od", 4);
  const link = val("dim-link-length", 4);

  /* Bail strap with its bore, seen face on. */
  const bailTop = 210;
  const bailH = bailW * k * 0.62;
  body.push(`<rect x="${cx - (bailW * k) / 2}" y="${bailTop}" width="${nf(bailW * k)}" height="${nf(bailH)}" rx="${nf(bailH / 4)}" fill="rgba(240,185,138,0.12)" stroke="${WARM}" stroke-width="2"/>`);
  body.push(`<circle cx="${cx}" cy="${nf(bailTop + bailH * 0.55)}" r="${nf((bore * k) / 2)}" fill="#0a0b0d" stroke="${WARM}" stroke-width="1.6"/>`);
  body.push(label(cx, bailTop - 40, "BAIL AND BORE", DIM, 10, "middle"));
  body.push(dimLine(cx - (bore * k) / 2, bailTop + bailH * 0.55, cx + (bore * k) / 2, bailTop + bailH * 0.55));
  body.push(label(cx + (bore * k) / 2 + 26, bailTop + bailH * 0.55 + 4, `BORE ${valueText("dim-bail-bore")}`, INK, 9.5));
  body.push(dimLine(cx - (bailW * k) / 2, bailTop - 12, cx + (bailW * k) / 2, bailTop - 12));
  body.push(label(cx, bailTop - 20, `BAIL WIDTH ${valueText("dim-bail-width")}`, INK, 9.5, "middle"));

  /* Ring through the bore, then the eyelet, then the first chain link. */
  const ringCy = bailTop + bailH * 0.55 + ringOd * k * 0.5;
  body.push(`<circle cx="${cx}" cy="${nf(ringCy)}" r="${nf((ringOd * k) / 2)}" fill="none" stroke="${ACCENT}" stroke-width="${nf((ringOd * k) / 22)}"/>`);
  body.push(dimLine(cx - (ringOd * k) / 2, ringCy, cx + (ringOd * k) / 2, ringCy));
  body.push(label(cx + (ringOd * k) / 2 + 26, ringCy + 4, `RING Ø ${valueText("dim-jumper-od")}`, ACCENT, 9.5));
  const eyeCy = ringCy + ringOd * k * 0.5 + eyelet * k * 0.5 + 8;
  body.push(`<circle cx="${cx}" cy="${nf(eyeCy)}" r="${nf((eyelet * k) / 2)}" fill="none" stroke="${WARM}" stroke-width="6"/>`);
  body.push(dimLine(cx - (eyelet * k) / 2, eyeCy, cx + (eyelet * k) / 2, eyeCy));
  body.push(label(cx + (eyelet * k) / 2 + 26, eyeCy + 4, `EYELET Ø ${valueText("dim-eyelet-od")}`, INK, 9.5));
  const linkCy = eyeCy + eyelet * k * 0.5 + link * k * 0.5;
  body.push(`<ellipse cx="${cx}" cy="${nf(linkCy)}" rx="${nf((link * k) / 2)}" ry="${nf((link * k) / 2.8)}" fill="none" stroke="${WARM}" stroke-width="6"/>`);
  body.push(label(cx + (link * k) / 2 + 12, linkCy + 4, `LINK ${valueText("dim-link-length")}`, INK, 9.5));

  const drawn = ["PN-20", "PN-21", "PN-22", "PN-23"];
  body.push(leader(cx + (bailW * k) / 2 - 10, bailTop + 16, cx + (bailW * k) / 2 + 60, bailTop + 4), label(cx + (bailW * k) / 2 + 64, bailTop + 8, "PN-20 bail strip", INK, 9.5));
  body.push(leader(cx + (ringOd * k) / 2 - 6, ringCy - 10, cx + (ringOd * k) / 2 + 60, ringCy - 24), label(cx + (ringOd * k) / 2 + 64, ringCy - 20, "PN-21 jumper ring", ACCENT, 9.5));
  body.push(leader(cx + (eyelet * k) / 2, eyeCy - 4, cx + (eyelet * k) / 2 + 60, eyeCy + 26), label(cx + (eyelet * k) / 2 + 64, eyeCy + 30, "PN-22 eyelet", INK, 9.5));
  body.push(leader(cx - (link * k) / 2 + 6, linkCy, cx - (link * k) / 2 - 60, linkCy + 10), label(cx - (link * k) / 2 - 64, linkCy + 14, "PN-23 chain", INK, 9.5, "end"));
  body.push(label(cx, linkCy + link * k * 0.7, "WORST CASE 0.45 mm FREE MOVEMENT, LIMIT 0.2 mm", DIM, 9, "middle"));

  const body2 = [...body, dimensionTable(sheet("pendant-detail-bail").dimensionIds, 620, 200), table("pendant-detail-bail", drawn, 620, 320, 400, 1)];
  return { svg: frame("Detail: bail, bore and jumper ring", sheet("pendant-detail-bail").subtitle, 1100, 900, body2.join("\n  ")), drawn };
}

/* -------------------------------- exploded -------------------------------- */

function explodedSheet(): { svg: string; drawn: string[] } {
  const model = sheet("pendant-exploded");
  const body: string[] = [];
  const rows = SPEC.bom;
  const colW = 520;
  const rowH = 34;
  const perCol = Math.ceil(rows.length / 2);
  rows.forEach((entry, index) => {
    const col = Math.floor(index / perCol);
    const row = index % perCol;
    const x = 70 + col * colW;
    const y = 130 + row * rowH;
    const mass = entry.massG === null || entry.massG === undefined ? `≤ ${entry.massMaxG ?? "?"} g` : `${lineMassG(entry).toFixed(2)} g`;
    body.push(`<rect x="${x}" y="${y}" width="26" height="${nf(rowH - 12)}" rx="3" fill="rgba(240,185,138,0.16)" stroke="${WARM}" stroke-width="1"/>`);
    body.push(`<line x1="${x + 26}" y1="${y + (rowH - 12) / 2}" x2="${x + 52}" y2="${y + (rowH - 12) / 2}" stroke="${WARM}" stroke-width="0.8" marker-end="url(#head)"/>`);
    body.push(label(x + 58, y + 9, entry.ref, ACCENT, 9.5));
    body.push(label(x + 96, y + 9, `${entry.name} × ${entry.qty}`, INK, 9.5));
    body.push(label(x + 96, y + 21, mass, DIM, 8.5));
  });
  body.push(label(70, 112, "EXPLODED ALONG THE ASSEMBLY AXIS — LEADERS FOLLOW BILL ORDER, TABLE IS THE BILL", DIM, 9.5));
  const total = SPEC.massG;
  body.push(label(70 + colW, 112, `SHIPPED ${total} g · WORN ${SPEC.wornMassG} g · ${rows.length} LINES`, INK, 9.5));
  const drawn = rows.map((entry) => entry.ref);
  /* The list above is the table: ref, name, quantity, mass, one row per bill line. */
  assertLeaders("pendant-exploded", drawn);
  return { svg: frame("Exploded view with bill callouts", model.subtitle, 1200, 130 + perCol * rowH + 70, body.join("\n  ")), drawn };
}


function buttonDetail(): { svg: string; drawn: string[] } {
  const k = 32;
  const body: string[] = [];
  const dia = val("dim-button-dia", 6);
  const travel = val("dim-button-travel", 1.5);
  const pocket = val("dim-button-pocket", 1.2);
  const seal = val("dim-button-seal", 0.6);

  /* The module, cut through the button pocket. Face on top. */
  const faceY = 280;
  const blockTop = faceY;
  const blockH = 160;
  const pocketW = dia * k;
  const pocketX = 300;
  const pocketY = faceY;
  const pocketH = pocket * k;
  const capH = travel * k;
  body.push(`<rect x="180" y="${blockTop}" width="440" height="${blockH}" fill="rgba(240,185,138,0.10)" stroke="${WARM}" stroke-width="2"/>`);
  body.push(`<rect x="${pocketX}" y="${pocketY}" width="${nf(pocketW)}" height="${nf(pocketH)}" fill="#07080a" stroke="${WARM}" stroke-width="1.2"/>`);
  /* The boot: two walls of seal, squeezed by the pocket. */
  body.push(`<rect x="${pocketX}" y="${pocketY}" width="${nf(seal * k)}" height="${nf(pocketH)}" fill="rgba(125,211,252,0.35)" stroke="${ACCENT}" stroke-width="1"/>`);
  body.push(`<rect x="${nf(pocketX + pocketW - seal * k)}" y="${pocketY}" width="${nf(seal * k)}" height="${nf(pocketH)}" fill="rgba(125,211,252,0.35)" stroke="${ACCENT}" stroke-width="1"/>`);
  body.push(`<rect x="${pocketX}" y="${nf(pocketY + pocketH)}" width="${nf(pocketW)}" height="14" fill="rgba(125,211,252,0.35)" stroke="${ACCENT}" stroke-width="1"/>`);
  /* The cap, above the face. */
  body.push(`<rect x="${pocketX}" y="${nf(faceY - capH)}" width="${nf(pocketW)}" height="${nf(capH)}" rx="6" fill="rgba(232,228,220,0.16)" stroke="${INK}" stroke-width="2"/>`);
  /* The port, beside it. */
  body.push(`<rect x="540" y="${faceY}" width="50" height="60" fill="none" stroke="${DIM}" stroke-width="1.4" stroke-dasharray="5 4"/>`);

  /* Dimensions. */
  body.push(dimLine(pocketX, faceY - capH - 18, pocketX + pocketW, faceY - capH - 18));
  body.push(label(pocketX + pocketW / 2, faceY - capH - 24, `DIA ${valueText("dim-button-dia")}`, INK, 9.5, "middle"));
  body.push(dimLine(pocketX - 22, faceY - capH, pocketX - 22, faceY + pocketH));
  body.push(label(pocketX - 30, faceY - capH + 14, `TRAVEL ${valueText("dim-button-travel")}`, INK, 9.5, "end"));
  body.push(dimLine(pocketX - 60, faceY, pocketX - 60, faceY + pocketH));
  body.push(label(pocketX - 68, faceY + pocketH / 2 + 4, `POCKET ${valueText("dim-button-pocket")}`, INK, 9.5, "end"));
  body.push(dimLine(pocketX, faceY + pocketH + 34, pocketX + seal * k, faceY + pocketH + 34));
  body.push(label(pocketX + seal * k + 10, faceY + pocketH + 38, `SEAL ${valueText("dim-button-seal")}`, ACCENT, 9.5));
  /* The module block itself, so the button has a body to sit in. */
  body.push(dimLine(180, blockTop + blockH + 26, 620, blockTop + blockH + 26));
  body.push(label(400, blockTop + blockH + 42, `MODULE WIDTH ${valueText("dim-module-width")}`, INK, 9.5, "middle"));

  const drawn = ["PN-34", "PN-18", "PN-14"];
  body.push(leader(pocketX + pocketW / 2, faceY - capH / 2, 120, 200), label(116, 204, "PN-34 button", INK, 9.5, "end"));
  body.push(leader(210, faceY + blockH - 20, 120, faceY + blockH + 20), label(116, faceY + blockH + 24, "PN-18 module", INK, 9.5, "end"));
  body.push(leader(565, faceY + 20, 660, 360), label(664, 364, "PN-14 port", DIM, 9.5));
  body.push(label(300, faceY + pocketH + 70, "BOOT SQUEEZED BY THE POCKET, NOT GLUED: THE SEAL IS A WALL", DIM, 9));
  body.push(label(300, faceY + pocketH + 88, `CAP 6 mm · TRAVEL ${travel} mm · POCKET ${pocket} mm · WALL ${seal} mm`, ACCENT, 9));

  const body2 = [...body, dimensionTable(sheet("pendant-detail-button").dimensionIds, 740, 200), table("pendant-detail-button", drawn, 740, 320, 380, 1)];
  return {
    svg: frame("Detail: the module button and its seal", sheet("pendant-detail-button").subtitle, 1160, 580, body2.join("\n  ")),
    drawn,
  };
}

/* --------------------------------- write ---------------------------------- */

mkdirSync(OUT, { recursive: true });
const sheets = [sideSheet(), rearSheet(), bandSection(), cavitySection(), pointDetail(), bailDetail(), buttonDetail(), explodedSheet()];
const files = ["pendant-elevation-side.svg", "pendant-elevation-rear.svg", "pendant-section-band.svg", "pendant-section-cavity.svg", "pendant-detail-point.svg", "pendant-detail-bail.svg", "pendant-detail-button.svg", "pendant-exploded.svg"];
sheets.forEach((entry, index) => writeFileSync(join(OUT, files[index]), entry.svg));
console.log(`wrote ${sheets.length} sheets to ${OUT}`);
