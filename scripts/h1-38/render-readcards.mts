/**
 * H1.50 — read cards: one small, large-type card per drawing for phone use.
 *
 * Heru reads on a phone. A 1240 px drawing with 9 px labels renders at 2.8 px
 * at 390 px, which is nothing. Each card is 800 px wide with no type below
 * 20 px, so its smallest text is 9.75 px at 390 px. The card is not a drawing:
 * it carries the title, the subtitle and the key rows, and names the full sheet.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DrawingSheet } from "../../src/core/projects/flagship/DrawingChecks";
import { PENDANT_SHEETS, VEST_SHEETS } from "../../src/core/projects/flagship/spec/PendantDrawings";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";

const OUT = join("docs", "missions", "h1-38", "sheets");
const INK = "#e8e4dc";
const DIM = "#8d8a83";
const ACCENT = "#7fd6a4";
const WARM = "#e0a25a";
const WIDTH = 800;
const PAD = 44;

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function wrap(text: string, perLine: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > perLine) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function card(sheet: DrawingSheet, valueOf: (id: string) => string): string {
  const body: string[] = [];
  let y = 120;
  /* The title shrinks to fit the card, but never below 20 px. */
  const title = sheet.title.toUpperCase();
  const titlePx = Math.max(20, Math.min(34, Math.floor((WIDTH - PAD * 2) / (title.length * 0.66))));
  body.push(`<text x="${PAD}" y="${y}" fill="${INK}" font-family="ui-monospace, monospace" font-size="${titlePx}" letter-spacing="2">${esc(title)}</text>`);
  y += 44;
  for (const line of wrap(sheet.subtitle, 54).slice(0, 3)) {
    body.push(`<text x="${PAD}" y="${y}" fill="${DIM}" font-family="ui-sans-serif, system-ui" font-size="20">${esc(line)}</text>`);
    y += 28;
  }
  y += 24;
  body.push(`<line x1="${PAD}" y1="${y}" x2="${WIDTH - PAD}" y2="${y}" stroke="rgba(232,228,220,0.18)"/>`);
  y += 44;
  const ids = sheet.dimensionIds;
  if (ids.length === 0) {
    body.push(`<text x="${PAD}" y="${y}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="21">NO DIMENSIONS ON THIS SHEET</text>`);
    y += 34;
  }
  for (const id of ids) {
    body.push(`<text x="${PAD}" y="${y}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="21">${esc(id)}</text>`);
    body.push(`<text x="${PAD + 250}" y="${y}" fill="${INK}" font-family="ui-monospace, monospace" font-size="21">${esc(valueOf(id))}</text>`);
    y += 34;
  }
  y += 16;
  body.push(`<text x="${PAD}" y="${y}" fill="${DIM}" font-family="ui-sans-serif, system-ui" font-size="20">${sheet.callouts.length} part callout(s) on the full sheet</text>`);
  y += 40;
  body.push(`<text x="${PAD}" y="${y}" fill="${WARM}" font-family="ui-monospace, monospace" font-size="20">FULL DRAWING: ${esc(sheet.file)}</text>`);
  y += 60;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${y}" width="${WIDTH}" height="${y}" role="img" aria-label="${esc(sheet.title)} read card">
  <rect width="${WIDTH}" height="${y}" fill="#0a0b0d"/>
  <g>${body.join("\n  ")}</g>
  <text x="${PAD}" y="${y - 24}" fill="#5f5c57" font-family="ui-monospace, monospace" font-size="20">READ CARD · 800 px canvas · no type below 20 px</text>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
let wrote = 0;
for (const [sheets, spec] of [
  [PENDANT_SHEETS, PENDANT_SPECIFICATION],
  [VEST_SHEETS, VEST_SPECIFICATION],
] as const) {
  const byId = new Map(spec.dimensions.map((dim) => [dim.id, dim]));
  const valueOf = (id: string) => {
    const row = byId.get(id);
    if (!row) return "not in section 2";
    return row.value === null ? `${row.unit} (not measured)` : `${row.value} ${row.unit} ${row.tolerance === "±0" ? "" : row.tolerance}`.trim();
  };
  for (const sheet of sheets) {
    if (!sheet.readCard) continue;
    writeFileSync(join(OUT, `${sheet.id}-read.svg`), card(sheet, valueOf));
    wrote += 1;
  }
}
console.log(`wrote ${wrote} read cards to ${OUT}`);
