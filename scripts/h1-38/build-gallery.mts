/**
 * H1.42 — build the two gallery pictures.
 *
 * One contact sheet per product: every current drawing, in sheet order, with
 * its file name and title under it. The gallery is an SVG that embeds the PNGs
 * by relative path, so it is rebuilt from whatever the renderer last wrote and
 * cannot go stale on its own.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/build-gallery.mts
 *   FONTCONFIG_FILE=$PWD/tmp/fonts.conf ./node_modules/.bin/tsx --tsconfig tsconfig.test.json \
 *     scripts/h1-38/rasterise-drawings.mts docs/missions/h1-38/evidence/gallery/pendant-sheets.svg
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PENDANT_SHEETS, VEST_SHEETS } from "../../src/core/projects/flagship/spec/PendantDrawings";
import type { DrawingSheet } from "../../src/core/projects/flagship/DrawingChecks";

const SHEETS = join("docs", "missions", "h1-38", "sheets");
const OUT = join("docs", "missions", "h1-38", "evidence", "gallery");

const INK = "#e8e4dc";
const DIM = "#8d8a83";
const ACCENT = "#7fd6a4";

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function gallery(title: string, subtitle: string, sheets: DrawingSheet[], file: string): string {
  const columns = 3;
  const cellW = 620;
  const cellH = 400;
  const pad = 40;
  /* Every sheet, then the read card of every sheet that needs one on a phone. */
  const cells = [
    ...sheets.map((sheet) => ({ png: sheet.file.replace(/\.svg$/, ".png"), title: sheet.title })),
    ...sheets
      .filter((sheet) => sheet.readCard)
      .map((sheet) => ({ png: `${sheet.id}-read.png`, title: `Read card: ${sheet.title}` })),
  ];
  const rows = Math.ceil(cells.length / columns);
  const width = pad * 2 + columns * cellW;
  const height = 150 + rows * cellH + 40;
  const body: string[] = [];

  cells.forEach((cell, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = pad + col * cellW;
    const y = 130 + row * cellH;
    const png = cell.png;
    body.push(
      `<image x="${x}" y="${y}" width="${cellW - 20}" height="${cellH - 60}" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${readFileSync(join(SHEETS, png)).toString("base64")}"/>`,
    );
    body.push(
      `<rect x="${x}" y="${y}" width="${cellW - 20}" height="${cellH - 60}" fill="none" stroke="rgba(232,228,220,0.14)"/>`,
    );
    body.push(
      `<text x="${x}" y="${y + cellH - 38}" fill="${INK}" font-family="ui-monospace, monospace" font-size="13">${esc(png)}</text>`,
    );
    body.push(
      `<text x="${x}" y="${y + cellH - 20}" fill="${DIM}" font-family="ui-sans-serif, system-ui" font-size="12">${esc(cell.title)}</text>`,
    );
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}">
  <rect width="${width}" height="${height}" fill="#0a0b0d"/>
  <text x="${pad}" y="56" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="26" letter-spacing="3">${esc(title.toUpperCase())}</text>
  <text x="${pad}" y="86" fill="${DIM}" font-family="ui-monospace, monospace" font-size="12" letter-spacing="1">${esc(subtitle)}</text>
  <line x1="${pad}" y1="104" x2="${width - pad}" y2="104" stroke="rgba(232,228,220,0.16)"/>
  ${body.join("\n  ")}
  <text x="${pad}" y="${height - 14}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="11">${sheets.length} SHEETS + ${cells.length - sheets.length} READ CARDS — every one generated from the package data, none of them a screenshot</text>
</svg>`;
}

mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, "pendant-sheets.svg"),
  gallery("LÉLU EEG pendant — sheet gallery", "Every current sheet, in package order", PENDANT_SHEETS, "pendant-sheets"),
);
writeFileSync(
  join(OUT, "vest-sheets.svg"),
  gallery("LÉLU Slime Vest — sheet gallery", "Every current sheet, in package order", VEST_SHEETS, "vest-sheets"),
);
console.log("wrote", OUT);
