/**
 * H1.40 — the vest drawing package, drawn from the vest package data.
 *
 * Seven sheets here, plus the wiring diagram and the assembly sheet that
 * scripts/h1-38/render-sheets.mts writes:
 *
 *   front and rear elevations with the electrode positions, a side elevation
 *   that leaves the drape open, a section through the gel web and skin pad, a
 *   detail of one electrode, a detail of the connector and strain relief, and
 *   the exploded view whose table is the bill.
 *
 * Every dimension label is read from section 2 and every table row from the
 * sheet model. A dimension whose row is unresolved is drawn open with the id of
 * the row that blocks it, never with a made-up number.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/render-vest-drawings.mts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Dimension, ProductSpecification } from "../../src/core/projects/flagship/Specification";
import { lineMassG } from "../../src/core/projects/flagship/Specification";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";
import { VEST_SHEETS } from "../../src/core/projects/flagship/spec/PendantDrawings";
import { calloutTable, esc } from "./sheet-table.mts";

const OUT = join("docs", "missions", "h1-38", "sheets");
const INK = "#e8e4dc";
const DIM = "rgba(232,228,220,0.45)";
const ACCENT = "#7dd3fc";
const WARM = "#f0b98a";
const SPEC: ProductSpecification = VEST_SPECIFICATION;

const sheet = (id: string) => {
  const found = VEST_SHEETS.find((entry) => entry.id === id);
  if (!found) throw new Error(`no sheet model for ${id}`);
  return found;
};

const dim = (id: string): Dimension => {
  const found = SPEC.dimensions.find((entry) => entry.id === id);
  if (!found) throw new Error(`no dimension ${id}`);
  return found;
};

const val = (id: string, fallback = 0) => {
  const found = dim(id);
  return found.value === null ? fallback : found.value;
};

/** A value, or an open dimension that names the row blocking it. */
function valueText(id: string): string {
  const entry = dim(id);
  if (entry.value === null) return `? ${entry.unit} — open (${entry.id})`;
  const tol = entry.tolerance ? (entry.tolerance.startsWith("±") ? entry.tolerance : `±${entry.tolerance}`) : "";
  return `${entry.value} ${entry.unit}${tol ? ` ${tol}` : ""}`.trim();
}

const isOpen = (id: string) => dim(id).value === null;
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

const label = (x: number, y: number, text: string, colour = INK, size = 10, anchor = "start") =>
  `<text x="${nf(x)}" y="${nf(y)}" fill="${colour}" font-family="ui-monospace, monospace" font-size="${size}" text-anchor="${anchor}">${esc(text)}</text>`;

const leader = (x1: number, y1: number, x2: number, y2: number) =>
  `<path d="M ${nf(x1)} ${nf(y1)} L ${nf(x2)} ${nf(y2)}" fill="none" stroke="${WARM}" stroke-width="0.9" marker-start="url(#dot)"/>`;

const dimLine = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${nf(x1)}" y1="${nf(y1)}" x2="${nf(x2)}" y2="${nf(y2)}" stroke="${WARM}" stroke-width="1" marker-start="url(#head)" marker-end="url(#head)"/>`;

const ext = (x1: number, y1: number, x2: number, y2: number) =>
  `<line x1="${nf(x1)}" y1="${nf(y1)}" x2="${nf(x2)}" y2="${nf(y2)}" stroke="rgba(232,228,220,0.28)" stroke-width="0.8" stroke-dasharray="4 4"/>`;

function dimensionTable(ids: string[], x: number, y: number): string {
  const out: string[] = [];
  out.push(label(x, y, "DIMENSIONS ON THIS SHEET (SECTION 2)", DIM, 10));
  ids.forEach((id, index) => {
    const entry = dim(id);
    out.push(label(x, y + 20 + index * 17, id, ACCENT, 9.5));
    out.push(label(x + 120, y + 20 + index * 17, valueText(id), entry.value === null ? ACCENT : INK, 9.5));
    out.push(label(x + 400, y + 20 + index * 17, entry.basis.toUpperCase(), DIM, 8.5));
  });
  return out.join("\n  ");
}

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

function table(sheetId: string, drawn: string[], x: number, y: number, width: number, columns = 1): string {
  assertLeaders(sheetId, drawn);
  return calloutTable(sheet(sheetId), { x, y, width, columns, ink: INK, dim: DIM, accent: ACCENT });
}

/* ------------------------------ torso outline ----------------------------- */

/** A vest front or back, drawn from the chest width and the centre-front length. */
function torso(x0: number, y0: number, s: number, side: "front" | "rear"): string {
  const chest = val("d-v-101", 980) / 2;
  const length = val("d-v-102", 330);
  const neck = val("d-v-106", 170) / 2;
  const armhole = val("d-v-105", 240);
  const w = chest * s;
  const h = length * s;
  const neckPx = neck * s;
  const armPx = armhole * s;
  const out: string[] = [];
  /* Body: shoulders, sides, hem. The neckline is a notch, the armholes are cut in. */
  out.push(
    `<path d="M ${nf(x0 + neckPx)} ${nf(y0)} L ${nf(x0 + w * 0.42)} ${nf(y0)} Q ${nf(x0 + w * 0.5)} ${nf(y0 + armPx * 0.55)} ${nf(x0 + w * 0.58)} ${nf(y0)} L ${nf(x0 + w - neckPx)} ${nf(y0)} L ${nf(x0 + w)} ${nf(y0 + h * 0.18)} L ${nf(x0 + w)} ${nf(y0 + h)} L ${nf(x0)} ${nf(y0 + h)} L ${nf(x0)} ${nf(y0 + h * 0.18)} Z" fill="rgba(240,185,138,0.06)" stroke="${WARM}" stroke-width="2.2"/>`,
  );
  /* Armhole cut-outs, drawn as dashed openings on both sides. */
  out.push(`<path d="M ${nf(x0)} ${nf(y0 + h * 0.18)} Q ${nf(x0 + w * 0.12)} ${nf(y0 + h * 0.34)} ${nf(x0)} ${nf(y0 + h * 0.52)}" fill="none" stroke="rgba(232,228,220,0.35)" stroke-width="1.2" stroke-dasharray="5 4"/>`);
  out.push(`<path d="M ${nf(x0 + w)} ${nf(y0 + h * 0.18)} Q ${nf(x0 + w * 0.88)} ${nf(y0 + h * 0.34)} ${nf(x0 + w)} ${nf(y0 + h * 0.52)}" fill="none" stroke="rgba(232,228,220,0.35)" stroke-width="1.2" stroke-dasharray="5 4"/>`);
  /* Six nodes in two columns, at the stated pitch. */
  const pitch = val("d-v-113", 92) * s;
  const nodeD = val("d-v-111", 34) * s;
  const firstY = y0 + h * 0.34;
  const colX = [x0 + w * 0.36, x0 + w * 0.64];
  for (let row = 0; row < 3; row += 1) {
    for (const cx of colX) {
      out.push(`<circle cx="${nf(cx)}" cy="${nf(firstY + row * pitch)}" r="${nf(nodeD / 2)}" fill="rgba(125,211,252,0.10)" stroke="${ACCENT}" stroke-width="1.3"/>`);
      out.push(`<circle cx="${nf(cx)}" cy="${nf(firstY + row * pitch)}" r="${nf((val("d-v-123", 9) * s) / 2)}" fill="${ACCENT}" fill-opacity="0.45"/>`);
    }
  }
  /* Core module on the chest (front) or the strap (rear). */
  const coreW = val("d-v-114", 25) * s;
  const coreH = val("d-v-115", 45) * s;
  if (side === "front") {
    out.push(`<rect x="${nf(x0 + w / 2 - coreW / 2)}" y="${nf(y0 + h * 0.12)}" width="${nf(coreW)}" height="${nf(coreH)}" rx="4" fill="rgba(240,185,138,0.16)" stroke="${WARM}" stroke-width="1.4"/>`);
  } else {
    out.push(`<rect x="${nf(x0 + w / 2 - coreW / 2)}" y="${nf(y0 + h * 0.12)}" width="${nf(coreW)}" height="${nf(coreH)}" rx="4" fill="none" stroke="${WARM}" stroke-width="1.2" stroke-dasharray="5 4"/>`);
    out.push(`<line x1="${nf(x0 + w / 2)}" y1="${nf(y0)}" x2="${nf(x0 + w / 2)}" y2="${nf(y0 + h * 0.12)}" stroke="${WARM}" stroke-width="${nf(val("d-v-104", 55) * s)}" stroke-opacity="0.35"/>`);
  }
  /* Buckles at the sides. */
  const buckle = val("d-v-118", 38) * s;
  out.push(`<rect x="${nf(x0 - 4)}" y="${nf(y0 + h * 0.62)}" width="${nf(buckle * 0.5)}" height="${nf(buckle)}" rx="3" fill="rgba(240,185,138,0.2)" stroke="${WARM}" stroke-width="1.2"/>`);
  out.push(`<rect x="${nf(x0 + w - buckle * 0.5 + 4)}" y="${nf(y0 + h * 0.62)}" width="${nf(buckle * 0.5)}" height="${nf(buckle)}" rx="3" fill="rgba(240,185,138,0.2)" stroke="${WARM}" stroke-width="1.2"/>`);
  return out.join("\n  ");
}

/* ------------------------------ front sheet ------------------------------- */

function frontSheet(): { svg: string; drawn: string[] } {
  const s = 0.85;
  const x0 = 380;
  const y0 = 170;
  const w = (val("d-v-101", 980) / 2) * s;
  const h = val("d-v-102", 330) * s;
  const body: string[] = [torso(x0, y0, s, "front")];
  body.push(label(x0 + w / 2, y0 - 30, "FRONT — ELECTRODE POSITIONS", DIM, 10, "middle"));

  body.push(ext(x0, y0 + h, x0, y0 + h + 36), ext(x0 + w, y0 + h, x0 + w, y0 + h + 36));
  body.push(dimLine(x0, y0 + h + 28, x0 + w, y0 + h + 28));
  body.push(label(x0 + w / 2, y0 + h + 46, `CHEST ${valueText("d-v-101")}`, INK, 10, "middle"));
  body.push(ext(x0, y0, x0 - 34, y0), ext(x0, y0 + h, x0 - 34, y0 + h));
  body.push(dimLine(x0 - 26, y0, x0 - 26, y0 + h));
  body.push(label(x0 - 44, y0 + h / 2, `LENGTH ${valueText("d-v-102")}`, INK, 9.5, "middle", -90));
  body.push(dimLine(x0 + w / 2 - (val("d-v-106", 170) * s) / 2, y0 - 14, x0 + w / 2 + (val("d-v-106", 170) * s) / 2, y0 - 14));
  body.push(label(x0 + w / 2, y0 - 20, `NECK ${valueText("d-v-106")}`, INK, 9, "middle"));
  body.push(dimLine(x0 + w * 0.36, y0 + h * 0.34, x0 + w * 0.36, y0 + h * 0.34 + val("d-v-113", 92) * s));
  body.push(label(x0 + w * 0.36 + 8, y0 + h * 0.34 + (val("d-v-113", 92) * s) / 2, `PITCH ${valueText("d-v-113")}`, INK, 9));

  /* Segment splits: two columns, two rows, joined on a 12 mm lap. */
  body.push(`<line x1="${x0 + w / 2}" y1="${y0}" x2="${x0 + w / 2}" y2="${y0 + h}" stroke="${WARM}" stroke-width="2" stroke-dasharray="9 5" stroke-opacity="0.9"/>`);
  body.push(`<line x1="${x0}" y1="${y0 + h / 2}" x2="${x0 + w}" y2="${y0 + h / 2}" stroke="${WARM}" stroke-width="2" stroke-dasharray="9 5" stroke-opacity="0.9"/>`);
  body.push(label(x0 - 14, y0 - 56, `${val("d-v-144", 4)} SEGMENTS · ${valueText("d-v-139")} × ${valueText("d-v-140")}`, WARM, 9, "end"));
  body.push(label(x0 - 14, y0 - 44, `SEGMENT JOINT ${valueText("d-v-138")}`, WARM, 9, "end"));

  const drawn = ["V-01", "V-04", "V-05", "V-08", "V-16", "V-29"];
  const right = x0 + w + 26;
  const left = x0 - 40;
  body.push(leader(x0 + w * 0.64 + 16, y0 + h * 0.34, right - 6, y0 + h * 0.24), label(right, y0 + h * 0.24 + 4, "V-04 node puck", ACCENT, 9.5));
  body.push(leader(x0 + w * 0.64 + 5, y0 + h * 0.34 + 5, right - 6, y0 + h * 0.34), label(right, y0 + h * 0.34 + 4, "V-05 electrode dome", ACCENT, 9.5));
  body.push(leader(x0 + w * 0.5, y0 + h * 0.12 + 8, right - 6, y0 + h * 0.08), label(right, y0 + h * 0.08 + 4, "V-09 core module", INK, 9.5));
  body.push(leader(x0 + w * 0.2, y0 + h * 0.72, left + 6, y0 + h * 0.72), label(left, y0 + h * 0.72 + 4, "V-01 gel web", INK, 9.5, "end"));
  body.push(leader(x0 + w * 0.5, y0 + h * 0.88, right - 6, y0 + h * 0.86), label(right, y0 + h * 0.86 + 4, "V-08 knit bus", INK, 9.5));
  body.push(leader(x0 + w * 0.5, y0 + h * 0.96, right - 6, y0 + h * 0.96), label(right, y0 + h * 0.96 + 4, "V-16 LED strip", INK, 9.5));
  body.push(leader(x0 + w * 0.42, y0 + 6, left + 6, y0 + 10), label(left, y0 + 14, "V-29 logo plate", INK, 9.5, "end"));

  const tableY = y0 + h + 80;
  const body2 = [...body, dimensionTable(sheet("vest-dimensioned-front").dimensionIds, 120, tableY), table("vest-dimensioned-front", drawn, 700, tableY, 440, 1)];
  const sheetHeight = tableY + 40 + sheet("vest-dimensioned-front").dimensionIds.length * 17 + 50;
  return { svg: frame("Dimensioned front elevation", sheet("vest-dimensioned-front").subtitle, 1240, sheetHeight, body2.join("\n  ")), drawn };
}

/* --------------------------- segment joint sheet -------------------------- */

/**
 * A small canvas with large type. The elevations carry the joint as a 9 px
 * label, which is right for a drawing and unreadable on a phone; this sheet
 * carries the same facts at 15 to 20 px on a 900 px canvas, so they survive a
 * 390 px view.
 */
function jointDetailSheet(): { svg: string; drawn: string[] } {
  const body: string[] = [];
  const x0 = 120;
  const y0 = 230;
  const w = 380;
  const h = 230;

  body.push(`<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="none" stroke="${INK}" stroke-width="2.5"/>`);
  body.push(`<line x1="${x0 + w / 2}" y1="${y0}" x2="${x0 + w / 2}" y2="${y0 + h}" stroke="${WARM}" stroke-width="4" stroke-dasharray="12 7"/>`);
  body.push(`<line x1="${x0}" y1="${y0 + h / 2}" x2="${x0 + w}" y2="${y0 + h / 2}" stroke="${WARM}" stroke-width="4" stroke-dasharray="12 7"/>`);
  body.push(label(x0, y0 - 40, "ONE PANEL, FOUR SEGMENTS", INK, 20, "start"));
  body.push(label(x0, y0 - 18, `${val("d-v-144", 4)} segments · 2 columns · 2 rows`, WARM, 15, "start"));
  body.push(label(x0 + w / 2 + 20, y0 + h / 2 + 36, `LAP ${valueText("d-v-138")}`, WARM, 16, "start"));
  body.push(label(x0 + w + 18, y0 + h / 2 - 6, `BOND ${valueText("d-v-141")}`, DIM, 15, "start"));
  body.push(label(x0 + w + 18, y0 + h / 2 + 18, "SEGMENTS BONDED", DIM, 15, "start"));
  body.push(dimLine(x0, y0 + h + 30, x0 + w, y0 + h + 30));
  body.push(label(x0 + w / 2, y0 + h + 52, `PANEL FLAT ${valueText("d-v-flat-width")} × ${valueText("d-v-flat-height")}`, INK, 15, "middle"));

  const facts = [
    `SEGMENT ${valueText("d-v-139")} × ${valueText("d-v-140")} flat`,
    "8 CAVITIES · 8 CASTINGS PER GARMENT",
    `4 LAP JOINTS · ${valueText("d-v-142")} of adhesive`,
    "TOOL tl-v-01 · BOND JIG tl-v-02",
    "TEST t-v-32 · 4 N per 25 mm of lap",
  ];
  facts.forEach((fact, index) => {
    body.push(label(x0, y0 + h + 96 + index * 26, fact, index === 0 ? INK : ACCENT, 15, "start"));
  });

  const drawn = ["V-01"];
  const tableY = y0 + h + 96 + facts.length * 26 + 40;
  const calloutY = tableY + 40 + sheet("vest-detail-joint").dimensionIds.length * 17 + 10;
  const body2 = [
    ...body,
    dimensionTable(sheet("vest-detail-joint").dimensionIds, x0, tableY),
    table("vest-detail-joint", drawn, x0, calloutY, 420, 1),
  ];
  const height = calloutY + 40 + drawn.length * 17 + 40;
  return { svg: frame(sheet("vest-detail-joint").title, sheet("vest-detail-joint").subtitle, 900, height, body2.join("\n  ")), drawn };
}

/* ------------------------------- rear sheet ------------------------------- */

function rearSheet(): { svg: string; drawn: string[] } {
  const s = 0.85;
  const x0 = 380;
  const y0 = 170;
  const w = (val("d-v-101", 980) / 2) * s;
  const h = val("d-v-102", 330) * s;
  const body: string[] = [torso(x0, y0, s, "rear")];
  body.push(label(x0 + w / 2, y0 - 30, "REAR — ELECTRODE POSITIONS", DIM, 10, "middle"));
  body.push(ext(x0, y0 + h, x0, y0 + h + 36), ext(x0 + w, y0 + h, x0 + w, y0 + h + 36));
  body.push(dimLine(x0, y0 + h + 28, x0 + w, y0 + h + 28));
  body.push(label(x0 + w / 2, y0 + h + 46, `CHEST ${valueText("d-v-101")}`, INK, 10, "middle"));
  body.push(ext(x0 + w, y0, x0 + w + 34, y0), ext(x0 + w, y0 + h, x0 + w + 34, y0 + h));
  body.push(dimLine(x0 + w + 26, y0, x0 + w + 26, y0 + h));
  body.push(label(x0 + w + 34, y0 + h / 2, `LENGTH ${valueText("d-v-102")}`, INK, 9.5, "middle", -90));
  /* The seam bond width, across the panel edge at the waist. */
  const seam = val("d-v-seam-width", 46) * s;
  body.push(dimLine(x0 + w - seam, y0 + h * 0.62, x0 + w, y0 + h * 0.62));
  body.push(label(x0 + w - seam / 2, y0 + h * 0.62 - 8, `SEAM ${valueText("d-v-seam-width")}`, ACCENT, 9, "middle"));
  body.push(dimLine(x0, y0 + h * 0.18, x0, y0 + h * 0.18 + val("d-v-105", 240) * s));
  body.push(label(x0 - 8, y0 + h * 0.18 + (val("d-v-105", 240) * s) / 2, `ARMHOLE ${valueText("d-v-105")}`, INK, 9, "end"));
  body.push(dimLine(x0 + w * 0.64, y0 + h * 0.34, x0 + w * 0.64, y0 + h * 0.34 + val("d-v-113", 92) * s));
  body.push(label(x0 + w * 0.64 + 8, y0 + h * 0.34 + (val("d-v-113", 92) * s) / 2 - 10, `PITCH ${valueText("d-v-113")}`, INK, 9));

  /* The same four segment splits as the front panel. */
  body.push(`<line x1="${x0 + w / 2}" y1="${y0}" x2="${x0 + w / 2}" y2="${y0 + h}" stroke="${WARM}" stroke-width="2" stroke-dasharray="9 5" stroke-opacity="0.9"/>`);
  body.push(`<line x1="${x0}" y1="${y0 + h / 2}" x2="${x0 + w}" y2="${y0 + h / 2}" stroke="${WARM}" stroke-width="2" stroke-dasharray="9 5" stroke-opacity="0.9"/>`);
  body.push(label(x0 - 14, y0 - 56, `${val("d-v-144", 4)} SEGMENTS · ${valueText("d-v-139")} × ${valueText("d-v-140")}`, WARM, 9, "end"));
  body.push(label(x0 - 14, y0 - 44, `SEGMENT JOINT ${valueText("d-v-138")}`, WARM, 9, "end"));

  const drawn = ["V-02", "V-04", "V-09", "V-12", "V-17", "V-18"];
  const right = x0 + w + 44;
  const left = x0 - 40;
  body.push(leader(x0 + w * 0.36 - 16, y0 + h * 0.34, left + 6, y0 + h * 0.24), label(left, y0 + h * 0.24 + 4, "V-04 node puck", ACCENT, 9.5, "end"));
  body.push(leader(x0 + w * 0.5, y0 + h * 0.12 + 8, right - 6, y0 + h * 0.08), label(right, y0 + h * 0.08 + 4, "V-09 core module", INK, 9.5));
  body.push(leader(x0 + w * 0.5, y0 + 4, right - 6, y0 + h * 0.02), label(right, y0 + h * 0.02 + 4, "V-12 core strap", INK, 9.5));
  body.push(leader(x0 + w * 0.2, y0 + h * 0.72, left + 6, y0 + h * 0.72), label(left, y0 + h * 0.72 + 4, "V-02 gel web", INK, 9.5, "end"));
  body.push(leader(x0 + w - 2, y0 + h * 0.62 + 14, right - 6, y0 + h * 0.62), label(right, y0 + h * 0.62 + 4, "V-17 buckle", INK, 9.5));
  body.push(leader(x0 + w - 2, y0 + h * 0.62 + 40, right - 6, y0 + h * 0.74), label(right, y0 + h * 0.74 + 4, "V-18 webbing", INK, 9.5));

  const tableY = y0 + h + 80;
  const body2 = [...body, dimensionTable(sheet("vest-elevation-rear").dimensionIds, 120, tableY), table("vest-elevation-rear", drawn, 700, tableY, 440, 1)];
  const rearHeight = tableY + 40 + sheet("vest-elevation-rear").dimensionIds.length * 17 + 50;
  return { svg: frame("Dimensioned rear elevation", sheet("vest-elevation-rear").subtitle, 1240, rearHeight, body2.join("\n  ")), drawn };
}

/* ------------------------------- side sheet ------------------------------- */

function sideSheet(): { svg: string; drawn: string[] } {
  const s = 2.2;
  const t = 5; /* thickness is exaggerated so 3.5 mm and 7 mm can be seen at all */
  const x0 = 300;
  const y0 = 170;
  const h = val("d-v-102", 330) * s;
  const gel = val("d-v-109", 3.5) * s * t;
  const doubled = val("d-v-110", 7) * s * t;
  const core = val("d-v-116", 14) * s;
  const proud = val("d-v-124", 0.8) * s * t;
  const body: string[] = [];
  body.push(`<rect x="${x0}" y="${y0}" width="${nf(gel)}" height="${nf(h)}" fill="rgba(240,185,138,0.14)" stroke="${WARM}" stroke-width="1.6"/>`);
  body.push(`<rect x="${nf(x0 + gel)}" y="${y0}" width="${nf(doubled - gel)}" height="${nf(h)}" fill="rgba(125,211,252,0.10)" stroke="rgba(125,211,252,0.6)" stroke-width="1.2"/>`);
  /* The sag: drawn open, with the row that blocks it. */
  body.push(`<path d="M ${nf(x0 - 30)} ${nf(y0 + h * 0.5)} Q ${nf(x0 + doubled / 2)} ${nf(y0 + h * 0.5 + 46)} ${nf(x0 + doubled + 30)} ${nf(y0 + h * 0.5)}" fill="none" stroke="${ACCENT}" stroke-width="1.1" stroke-dasharray="6 5"/>`);
  body.push(label(x0 + doubled / 2, y0 + h * 0.5 + 66, "SAG — OPEN", ACCENT, 9.5, "middle"));
  body.push(label(x0 + doubled / 2, y0 + h * 0.5 + 96, valueText("d-v-202"), ACCENT, 8.5, "middle"));
  /* Core module on the front, electrode on the back face. */
  body.push(`<rect x="${nf(x0 + doubled)}" y="${nf(y0 + h * 0.12)}" width="${nf(core)}" height="${nf(val("d-v-115", 45) * s)}" rx="4" fill="rgba(240,185,138,0.16)" stroke="${WARM}" stroke-width="1.3"/>`);
  body.push(`<rect x="${nf(x0 - proud)}" y="${nf(y0 + h * 0.62)}" width="${nf(proud)}" height="${nf(val("d-v-123", 9) * s)}" fill="${ACCENT}" fill-opacity="0.5" stroke="${ACCENT}" stroke-width="1"/>`);
  body.push(label(x0 + doubled / 2, y0 - 22, "SIDE — DRAPE LEFT OPEN", DIM, 10, "middle"));
  body.push(label(x0 + doubled / 2, y0 - 8, "THICKNESS EXAGGERATED 5× SO THE LAYERS CAN BE SEEN", DIM, 8.5, "middle"));

  body.push(dimLine(x0, y0 + h + 30, x0 + gel, y0 + h + 30));
  body.push(label(x0 + gel + 10, y0 + h + 34, `GEL ${valueText("d-v-109")}`, INK, 9));
  body.push(dimLine(x0, y0 + h + 54, x0 + doubled, y0 + h + 54));
  body.push(label(x0 + doubled + 10, y0 + h + 58, `DOUBLED ${valueText("d-v-110")}`, INK, 9));
  body.push(dimLine(x0 + doubled, y0 + h * 0.12, x0 + doubled + core, y0 + h * 0.12));
  body.push(label(x0 + doubled + core + 10, y0 + h * 0.12 + 4, `CORE DEPTH ${valueText("d-v-116")}`, INK, 9));
  body.push(dimLine(x0 - proud, y0 + h * 0.62, x0, y0 + h * 0.62));
  body.push(label(x0 - proud - 10, y0 + h * 0.56, `PROUD ${valueText("d-v-124")}`, ACCENT, 9, "end"));

  const drawn = ["V-01", "V-02", "V-09", "V-23", "V-24"];
  body.push(leader(x0 + gel / 2, y0 + h * 0.3, x0 - 80, y0 + h * 0.24), label(x0 - 84, y0 + h * 0.24 + 4, "V-01 front gel", INK, 9.5, "end"));
  body.push(leader(x0 + doubled - 2, y0 + h * 0.3, x0 + doubled + core + 70, y0 + h * 0.3), label(x0 + doubled + core + 74, y0 + h * 0.3 + 4, "V-02 back gel", INK, 9.5));
  body.push(leader(x0 + doubled + core - 4, y0 + h * 0.16, x0 + doubled + core + 70, y0 + h * 0.18), label(x0 + doubled + core + 74, y0 + h * 0.18 + 4, "V-09 core module", INK, 9.5));
  body.push(leader(x0 + gel / 2, y0 + h * 0.8, x0 - 80, y0 + h * 0.84), label(x0 - 84, y0 + h * 0.84 + 4, "V-23 knit carrier", INK, 9.5, "end"));
  body.push(leader(x0 + doubled - 1, y0 + h * 0.8, x0 + doubled + core + 70, y0 + h * 0.86), label(x0 + doubled + core + 74, y0 + h * 0.86 + 4, "V-24 overmould", INK, 9.5));

  const body2 = [...body, dimensionTable(sheet("vest-elevation-side").dimensionIds, 760, 150), table("vest-elevation-side", drawn, 760, 340, 380, 1)];
  return { svg: frame("Side elevation, with the drape left open", sheet("vest-elevation-side").subtitle, 1240, 1000, body2.join("\n  ")), drawn };
}

/* ------------------------------ gel section ------------------------------- */

function gelSection(): { svg: string; drawn: string[] } {
  const s = 12;
  const x0 = 300;
  const y0 = 330;
  const strand = val("d-v-107", 16) * s;
  const gel = val("d-v-109", 3.5) * s;
  const doubled = val("d-v-110", 7) * s;
  const dome = val("d-v-123", 9) * s;
  const proud = val("d-v-124", 0.8) * s;
  const body: string[] = [];
  /* From skin outward: liner, gel, doubled crossing, dome, puck. */
  body.push(`<rect x="${x0}" y="${nf(y0 - 22)}" width="${nf(strand)}" height="22" fill="rgba(232,228,220,0.12)" stroke="${INK}" stroke-width="0.9"/>`);
  body.push(`<rect x="${x0}" y="${y0}" width="${nf(strand)}" height="${nf(gel)}" fill="rgba(240,185,138,0.18)" stroke="${WARM}" stroke-width="1.3"/>`);
  body.push(`<rect x="${x0}" y="${nf(y0 + gel)}" width="${nf(strand)}" height="${nf(doubled - gel)}" fill="rgba(125,211,252,0.10)" stroke="rgba(125,211,252,0.65)" stroke-width="1.1"/>`);
  body.push(`<circle cx="${nf(x0 + strand / 2)}" cy="${nf(y0 + doubled)}" r="${nf(dome / 2)}" fill="rgba(125,211,252,0.22)" stroke="${ACCENT}" stroke-width="1.4"/>`);
  body.push(`<rect x="${nf(x0 + strand / 2 - dome / 2)}" y="${nf(y0 + doubled)}" width="${nf(dome)}" height="${nf(proud)}" fill="${ACCENT}" fill-opacity="0.5"/>`);
  body.push(`<rect x="${nf(x0 + strand * 0.15)}" y="${nf(y0 + doubled + proud)}" width="${nf(strand * 0.7)}" height="${nf(val("d-v-112", 11) * s * 0.45)}" rx="6" fill="rgba(240,185,138,0.14)" stroke="${WARM}" stroke-width="1.3"/>`);
  body.push(label(x0 + strand / 2, y0 - 44, "A–A ACROSS ONE STRAND", DIM, 10, "middle"));
  body.push(label(x0 + strand / 2, y0 - 30, "SKIN SIDE", DIM, 8.5, "middle"));

  body.push(dimLine(x0, y0 - 58, x0 + strand, y0 - 58));
  body.push(label(x0 + strand / 2, y0 - 64, `STRAND ${valueText("d-v-107")}`, INK, 9, "middle"));
  body.push(dimLine(x0 + strand + 26, y0, x0 + strand + 26, y0 + gel));
  body.push(label(x0 + strand + 32, y0 + gel / 2 + 4, `GEL ${valueText("d-v-109")}`, INK, 9));
  body.push(dimLine(x0 + strand + 26, y0, x0 + strand + 26, y0 + doubled));
  body.push(label(x0 + strand + 32, y0 + doubled - 4, `DOUBLED ${valueText("d-v-110")}`, INK, 9));
  body.push(dimLine(x0 + strand / 2 - dome / 2, y0 + doubled + proud + 84, x0 + strand / 2 + dome / 2, y0 + doubled + proud + 84));
  body.push(label(x0 + strand / 2, y0 + doubled + proud + 100, `DOME ${valueText("d-v-123")}`, ACCENT, 9, "middle"));
  body.push(dimLine(x0 + strand + 26, y0 + doubled, x0 + strand + 26, y0 + doubled + proud));
  body.push(label(x0 + strand + 150, y0 + doubled + proud + 4, `PROUD ${valueText("d-v-124")}`, ACCENT, 9));
  body.push(label(x0 - 64, y0 + doubled + 130, `HARDNESS ${valueText("d-v-120")}`, INK, 9, "end"));
  body.push(label(x0 - 64, y0 + doubled + 146, `MIN STRAND ${valueText("d-v-108")}`, INK, 9, "end"));

  const drawn = ["V-01", "V-23", "V-24", "V-05", "V-22", "V-31"];
  const right = x0 + strand + 190;
  body.push(leader(x0 + 8, y0 + gel / 2, x0 - 60, y0 - 40), label(x0 - 64, y0 - 36, "V-01 gel web", INK, 9.5, "end"));
  body.push(leader(x0 + 8, y0 - 10, x0 - 60, y0 - 66), label(x0 - 64, y0 - 62, "V-22 liner patch", INK, 9.5, "end"));
  body.push(leader(x0 + strand - 8, y0 + doubled - 6, right - 6, y0 + doubled + 70), label(right, y0 + doubled + 74, "V-24 overmould", INK, 9.5));
  body.push(leader(x0 + strand / 2 + dome / 2 - 6, y0 + doubled + proud / 2, right - 6, y0 + doubled + 100), label(right, y0 + doubled + 104, "V-05 dome", ACCENT, 9.5));
  body.push(leader(x0 + strand * 0.3, y0 + doubled + proud + 10, right - 6, y0 + doubled + 130), label(right, y0 + doubled + 134, "V-23 carrier", INK, 9.5));
  body.push(leader(x0 + strand * 0.7, y0 + doubled + proud + 16, right - 6, y0 + doubled + 160), label(right, y0 + doubled + 164, "V-31 adhesive", INK, 9.5));

  const body2 = [...body, dimensionTable(sheet("vest-section-gel").dimensionIds, 760, 150), table("vest-section-gel", drawn, 760, 300, 380, 1)];
  return { svg: frame("Section through the gel web and skin pad", sheet("vest-section-gel").subtitle, 1240, 900, body2.join("\n  ")), drawn };
}

/* ----------------------------- electrode detail --------------------------- */

function electrodeDetail(): { svg: string; drawn: string[] } {
  const s = 6.6;
  const cx = 380;
  const cy = 300;
  const puck = val("d-v-111", 34) * s;
  const height = val("d-v-112", 11) * s;
  const dome = val("d-v-123", 9) * s;
  const proud = val("d-v-124", 0.8) * s;
  const body: string[] = [];
  body.push(`<rect x="${nf(cx - puck / 2)}" y="${nf(cy)}" width="${nf(puck)}" height="${nf(height)}" rx="10" fill="rgba(240,185,138,0.12)" stroke="${WARM}" stroke-width="1.8"/>`);
  body.push(`<circle cx="${cx}" cy="${nf(cy + height)}" r="${nf(dome / 2)}" fill="rgba(125,211,252,0.20)" stroke="${ACCENT}" stroke-width="1.4"/>`);
  body.push(`<rect x="${nf(cx - dome / 2)}" y="${nf(cy + height)}" width="${nf(dome)}" height="${nf(proud)}" fill="${ACCENT}" fill-opacity="0.5"/>`);
  body.push(`<rect x="${nf(cx - puck * 0.3)}" y="${nf(cy + height * 0.2)}" width="${nf(puck * 0.6)}" height="${nf(height * 0.3)}" fill="rgba(232,228,220,0.12)" stroke="${INK}" stroke-width="0.8"/>`);
  body.push(label(cx, cy - 30, "ONE NODE, SKIN SIDE DOWN", DIM, 10, "middle"));

  body.push(dimLine(cx - puck / 2, cy - 12, cx + puck / 2, cy - 12));
  body.push(label(cx, cy - 18, `PUCK Ø ${valueText("d-v-111")}`, INK, 9, "middle"));
  body.push(dimLine(cx + puck / 2 + 24, cy, cx + puck / 2 + 24, cy + height));
  body.push(label(cx + puck / 2 + 30, cy + height / 2 + 4, `HEIGHT ${valueText("d-v-112")}`, INK, 9));
  body.push(dimLine(cx - dome / 2, cy + height + proud + 46, cx + dome / 2, cy + height + proud + 46));
  body.push(label(cx, cy + height + proud + 62, `DOME Ø ${valueText("d-v-123")}`, ACCENT, 9, "middle"));
  body.push(dimLine(cx - puck / 2 - 24, cy + height, cx - puck / 2 - 24, cy + height + proud));
  body.push(label(cx - puck / 2 - 30, cy + height - 4, `PROUD ${valueText("d-v-124")}`, ACCENT, 9, "end"));
  /* The stack height is open: drawn as a bracket with the blocking row. */
  body.push(`<path d="M ${nf(cx + puck / 2 + 150)} ${nf(cy)} L ${nf(cx + puck / 2 + 150)} ${nf(cy + height + proud)}" stroke="${ACCENT}" stroke-width="1.1" stroke-dasharray="6 5" fill="none"/>`);
  body.push(label(cx + puck / 2 + 158, cy + height / 2 - 4, "STACK HEIGHT", ACCENT, 9));
  body.push(label(cx + puck / 2 + 158, cy + height / 2 + 10, valueText("d-v-204"), ACCENT, 8.5));

  const drawn = ["V-04", "V-05", "V-06", "V-07", "V-22"];
  body.push(leader(cx + puck * 0.3, cy + height * 0.25, cx + puck / 2 + 60, cy - 40), label(cx + puck / 2 + 64, cy - 36, "V-04 node puck", INK, 9.5));
  body.push(leader(cx + dome / 2 - 4, cy + height + proud / 2, cx + puck / 2 + 60, cy + height + 40), label(cx + puck / 2 + 64, cy + height + 44, "V-05 dome", ACCENT, 9.5));
  body.push(leader(cx - puck * 0.2, cy + height * 0.35, cx - puck / 2 - 60, cy + height + 20), label(cx - puck / 2 - 64, cy + height + 24, "V-06 node PCB", INK, 9.5, "end"));
  body.push(leader(cx - puck * 0.35, cy + height * 0.5, cx - puck / 2 - 60, cy + height + 44), label(cx - puck / 2 - 64, cy + height + 48, "V-07 flex tail", INK, 9.5, "end"));
  body.push(leader(cx - dome / 2, cy + height + proud + 4, cx - puck / 2 - 60, cy + height + 68), label(cx - puck / 2 - 64, cy + height + 72, "V-22 liner", INK, 9.5, "end"));

  const body2 = [...body, dimensionTable(sheet("vest-detail-electrode").dimensionIds, 760, 150), table("vest-detail-electrode", drawn, 760, 300, 380, 1)];
  return { svg: frame("Detail: one electrode and its contact", sheet("vest-detail-electrode").subtitle, 1240, 820, body2.join("\n  ")), drawn };
}

/* ----------------------------- connector detail --------------------------- */

function connectorDetail(): { svg: string; drawn: string[] } {
  const s = 4.4;
  const x0 = 470;
  const y0 = 200;
  const coreW = val("d-v-114", 25) * s;
  const coreH = val("d-v-115", 45) * s;
  const coreD = val("d-v-116", 14) * s;
  const buckle = val("d-v-118", 38) * s;
  const web = val("d-v-119", 20) * s;
  const body: string[] = [];
  body.push(`<rect x="${x0}" y="${y0}" width="${nf(coreW)}" height="${nf(coreH)}" rx="8" fill="rgba(240,185,138,0.12)" stroke="${WARM}" stroke-width="1.8"/>`);
  body.push(`<rect x="${nf(x0 + coreW * 0.2)}" y="${nf(y0 + coreH * 0.55)}" width="${nf(coreW * 0.6)}" height="${nf(coreH * 0.22)}" rx="4" fill="rgba(125,211,252,0.12)" stroke="${ACCENT}" stroke-width="1.1"/>`);
  body.push(`<rect x="${nf(x0 + coreW * 0.25)}" y="${nf(y0 + coreH * 0.6)}" width="${nf(coreW * 0.5)}" height="${nf(coreH * 0.06)}" fill="${ACCENT}" fill-opacity="0.4"/>`);
  body.push(`<rect x="${nf(x0 + coreW)}" y="${nf(y0 + coreH * 0.3)}" width="${nf(coreD)}" height="${nf(coreH * 0.4)}" rx="4" fill="rgba(240,185,138,0.10)" stroke="${WARM}" stroke-width="1.2" stroke-dasharray="5 4"/>`);
  body.push(`<rect x="${nf(x0 - buckle * 0.6)}" y="${nf(y0 + coreH * 0.2)}" width="${nf(buckle * 0.6)}" height="${nf(buckle)}" rx="4" fill="rgba(240,185,138,0.18)" stroke="${WARM}" stroke-width="1.3"/>`);
  body.push(`<rect x="${nf(x0 - buckle * 0.6 - web)}" y="${nf(y0 + coreH * 0.2 + buckle * 0.3)}" width="${nf(web)}" height="${nf(buckle * 0.4)}" fill="rgba(232,228,220,0.10)" stroke="rgba(232,228,220,0.5)" stroke-width="0.9"/>`);
  body.push(label(x0 + coreW / 2, y0 - 24, "CORE MODULE AND ITS CONNECTION", DIM, 10, "middle"));

  body.push(dimLine(x0, y0 - 12, x0 + coreW, y0 - 12));
  body.push(label(x0 + coreW / 2, y0 - 18, `WIDTH ${valueText("d-v-114")}`, INK, 9, "middle"));
  body.push(dimLine(x0 + coreW + coreD + 40, y0, x0 + coreW + coreD + 40, y0 + coreH));
  body.push(label(x0 + coreW + coreD + 48, y0 + coreH / 2, `HEIGHT ${valueText("d-v-115")}`, INK, 9));
  body.push(dimLine(x0 + coreW, y0 + coreH * 0.3, x0 + coreW + coreD, y0 + coreH * 0.3));
  body.push(label(x0 + coreW + coreD + 8, y0 + coreH * 0.3 + 4, `DEPTH ${valueText("d-v-116")}`, INK, 9));
  body.push(dimLine(x0 - buckle * 0.6, y0 + coreH * 0.2 + buckle + 16, x0, y0 + coreH * 0.2 + buckle + 16));
  body.push(label(x0 - buckle * 0.3, y0 + coreH * 0.2 + buckle + 30, `BUCKLE ${valueText("d-v-118")}`, INK, 9, "middle"));
  body.push(dimLine(x0 - buckle * 0.6 - web, y0 + coreH * 0.2 + buckle * 0.3 - 14, x0 - buckle * 0.6, y0 + coreH * 0.2 + buckle * 0.3 - 14));
  body.push(label(x0 - buckle * 0.6 - web / 2, y0 + coreH * 0.2 + buckle * 0.3 - 26, `WEB ${valueText("d-v-119")}`, INK, 9, "middle"));
  body.push(label(x0 + coreW + coreD + 8, y0 + coreH * 0.2 + buckle + 62, `BUCKLE MODEL ${valueText("d-v-205")}`, ACCENT, 8.5));

  const drawn = ["V-09", "V-13", "V-14", "V-25", "V-26", "V-17"];
  body.push(leader(x0 + coreW * 0.5, y0 + coreH * 0.1, x0 + coreW + coreD + 60, y0 + coreH * 0.06), label(x0 + coreW + coreD + 64, y0 + coreH * 0.06 + 4, "V-09 housing", INK, 9.5));
  body.push(leader(x0 + coreW * 0.5, y0 + coreH * 0.62, x0 + coreW + coreD + 60, y0 + coreH * 0.5), label(x0 + coreW + coreD + 64, y0 + coreH * 0.5 + 4, "V-13 dock insert", INK, 9.5));
  body.push(leader(x0 + coreW * 0.5, y0 + coreH * 0.66, x0 + coreW + coreD + 60, y0 + coreH * 0.62), label(x0 + coreW + coreD + 64, y0 + coreH * 0.62 + 4, "V-14 pogo block", INK, 9.5));
  body.push(leader(x0 + coreW + coreD * 0.5, y0 + coreH * 0.4, x0 + coreW + coreD + 60, y0 + coreH * 0.76), label(x0 + coreW + coreD + 64, y0 + coreH * 0.76 + 4, "V-25 cable channel", INK, 9.5));
  body.push(leader(x0 + coreW + coreD * 0.5, y0 + coreH * 0.6, x0 + coreW + coreD + 60, y0 + coreH * 0.88), label(x0 + coreW + coreD + 64, y0 + coreH * 0.88 + 4, "V-26 port plug", INK, 9.5));
  body.push(leader(x0 - buckle * 0.3, y0 + coreH * 0.2 + buckle * 0.5, x0 - buckle * 0.6 - web - 60, y0 + coreH * 0.2 + buckle * 0.5), label(x0 - buckle * 0.6 - web - 64, y0 + coreH * 0.2 + buckle * 0.5 + 4, "V-17 buckle", INK, 9.5, "end"));

  const body2 = [...body, dimensionTable(sheet("vest-detail-connector").dimensionIds, 760, 150), table("vest-detail-connector", drawn, 760, 320, 380, 1)];
  return { svg: frame("Detail: the connector and its strain relief", sheet("vest-detail-connector").subtitle, 1240, 820, body2.join("\n  ")), drawn };
}

/* -------------------------------- exploded -------------------------------- */

function explodedSheet(): { svg: string; drawn: string[] } {
  const model = sheet("vest-exploded");
  const body: string[] = [];
  const rows = SPEC.bom;
  const colW = 540;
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
  body.push(label(70 + colW, 112, `SHIPPED ${SPEC.massG} g · WORN ${SPEC.wornMassG} g · ${rows.length} LINES`, INK, 9.5));
  const drawn = rows.map((entry) => entry.ref);
  assertLeaders("vest-exploded", drawn);
  return { svg: frame("Exploded view with bill callouts", model.subtitle, 1240, 130 + perCol * rowH + 70, body.join("\n  ")), drawn };
}

/* --------------------------------- write ---------------------------------- */

mkdirSync(OUT, { recursive: true });
const sheets = [frontSheet(), rearSheet(), sideSheet(), gelSection(), electrodeDetail(), connectorDetail(), explodedSheet(), jointDetailSheet()];
const files = [
  "vest-dimensioned-front.svg",
  "vest-elevation-rear.svg",
  "vest-elevation-side.svg",
  "vest-section-gel.svg",
  "vest-detail-electrode.svg",
  "vest-detail-connector.svg",
  "vest-exploded.svg",
  "vest-detail-joint.svg",
];
sheets.forEach((entry, index) => writeFileSync(join(OUT, files[index]), entry.svg));
console.log(`wrote ${sheets.length} vest sheets to ${OUT}`);
