/**
 * H1.46 — the two inspection sheets.
 *
 * One sheet per product: the part drawn with a numbered marker at every point
 * that needs a reading, and a table beside it with one row per marker. The
 * number on the drawing is the row number in the table and in
 * `evidence/MEASUREMENT-RETURN.md`, so a reading can be typed straight back in.
 *
 * Each row carries four empty boxes: reading, date, instrument, initials. The
 * sheet is meant to be printed and filled in with a pen.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/render-inspection.mts
 *   FONTCONFIG_FILE=$PWD/tmp/fonts.conf ./node_modules/.bin/tsx --tsconfig tsconfig.test.json \
 *     scripts/h1-38/rasterise-drawings.mts docs/missions/h1-38/sheets/pendant-inspection.svg
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  PENDANT_MEASUREMENT_WORK,
  VEST_MEASUREMENT_WORK,
  type MeasurementWork,
} from "../../src/core/projects/flagship/spec/measurements";

const OUT = join("docs", "missions", "h1-38", "sheets");
const INK = "#e8e4dc";
const DIM = "#8d8a83";
const ACCENT = "#7dd3fc";
const WARM = "#f0b98a";
const BOX = "rgba(232,228,220,0.35)";

const clip = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;

const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface Marker {
  point: number;
  x: number;
  y: number;
  /** Where the leader ends, on the feature. */
  tx: number;
  ty: number;
}

function frame(title: string, subtitle: string, width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}">
  <rect width="${width}" height="${height}" fill="#0a0b0d"/>
  <text x="40" y="48" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="24" letter-spacing="2.4">${esc(title.toUpperCase())}</text>
  <text x="40" y="76" fill="${DIM}" font-family="ui-monospace, monospace" font-size="12" letter-spacing="0.8">${esc(subtitle)}</text>
  <line x1="40" y1="94" x2="${width - 40}" y2="94" stroke="rgba(232,228,220,0.18)"/>
  ${body}
  <text x="40" y="${height - 18}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11">NO READING IS TAKEN YET — every row stays open until a number comes back in evidence/MEASUREMENT-RETURN.md</text>
</svg>`;
}

function markers(list: Marker[]): string {
  return list
    .map((marker) => {
      const parts: string[] = [];
      parts.push(
        `<line x1="${marker.x}" y1="${marker.y}" x2="${marker.tx}" y2="${marker.ty}" stroke="${ACCENT}" stroke-width="1.2"/>`,
      );
      parts.push(`<circle cx="${marker.tx}" cy="${marker.ty}" r="3" fill="${ACCENT}"/>`);
      parts.push(
        `<circle cx="${marker.x}" cy="${marker.y}" r="13" fill="#0a0b0d" stroke="${ACCENT}" stroke-width="1.6"/>`,
      );
      parts.push(
        `<text x="${marker.x}" y="${marker.y + 5}" text-anchor="middle" fill="${INK}" font-family="ui-monospace, monospace" font-size="13">${marker.point}</text>`,
      );
      return parts.join("\n  ");
    })
    .join("\n  ");
}

function table(rows: MeasurementWork[], top: number, width: number): string {
  const parts: string[] = [];
  const rowH = 56;
  const cols = {
    point: 44,
    id: 78,
    what: 232,
    instrument: 572,
    res: 764,
    repeats: 860,
    reading: 1000,
    date: 1150,
    instr: 1270,
    initials: 1390,
  };
  parts.push(
    `<text x="${cols.point}" y="${top - 12}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">#</text>`,
  );
  parts.push(
    `<text x="${cols.id}" y="${top - 12}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">ROW ID</text>`,
  );
  parts.push(
    `<text x="${cols.what}" y="${top - 12}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">WHAT TO MEASURE · WHERE</text>`,
  );
  parts.push(
    `<text x="${cols.instrument}" y="${top - 12}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">INSTRUMENT</text>`,
  );
  parts.push(
    `<text x="${cols.res}" y="${top - 12}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">RES</text>`,
  );
  parts.push(
    `<text x="${cols.repeats}" y="${top - 12}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">N</text>`,
  );
  parts.push(
    `<text x="${cols.reading}" y="${top - 12}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">READING</text>`,
  );
  parts.push(
    `<text x="${cols.date}" y="${top - 12}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">DATE</text>`,
  );
  parts.push(
    `<text x="${cols.instr}" y="${top - 12}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">INSTR</text>`,
  );
  parts.push(
    `<text x="${cols.initials}" y="${top - 12}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1">INIT</text>`,
  );

  rows.forEach((row, index) => {
    const y = top + index * rowH;
    parts.push(
      `<line x1="40" y1="${y + rowH - 6}" x2="${width - 40}" y2="${y + rowH - 6}" stroke="rgba(232,228,220,0.10)"/>`,
    );
    parts.push(
      `<text x="${cols.point}" y="${y + 22}" fill="${INK}" font-family="ui-monospace, monospace" font-size="14">${row.point}</text>`,
    );
    parts.push(
      `<text x="${cols.id}" y="${y + 22}" fill="${row.check ? WARM : INK}" font-family="ui-monospace, monospace" font-size="12">${esc(row.id)}</text>`,
    );
    parts.push(
      `<text x="${cols.what}" y="${y + 18}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="11">${esc(clip(row.what, 50))}</text>`,
    );
    parts.push(
      `<text x="${cols.what}" y="${y + 34}" fill="${DIM}" font-family="ui-sans-serif, system-ui" font-size="9.5">${esc(clip(row.where, 58))}</text>`,
    );
    parts.push(
      `<text x="${cols.instrument}" y="${y + 18}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="9.5">${esc(clip(row.instrument, 30))}</text>`,
    );
    parts.push(
      `<text x="${cols.instrument}" y="${y + 34}" fill="${row.cutOpen ? WARM : DIM}" font-family="ui-monospace, monospace" font-size="9">${row.cutOpen ? "PART MUST BE OPENED" : "no cutting"}</text>`,
    );
    parts.push(
      `<text x="${cols.res}" y="${y + 18}" fill="${INK}" font-family="ui-monospace, monospace" font-size="10">${esc(clip(row.resolution, 14))}</text>`,
    );
    parts.push(
      `<text x="${cols.res}" y="${y + 34}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="8.5">${row.check ? "CHECK ROW" : ""}</text>`,
    );
    parts.push(
      `<text x="${cols.repeats}" y="${y + 18}" fill="${INK}" font-family="ui-monospace, monospace" font-size="10">${esc(clip(row.repeats.split(",")[0], 20))}</text>`,
    );
    /* Four boxes to fill in with a pen. */
    for (const [x, w] of [
      [cols.reading, 130],
      [cols.date, 100],
      [cols.instr, 100],
      [cols.initials, 90],
    ] as const) {
      parts.push(
        `<rect x="${x}" y="${y + 4}" width="${w}" height="34" fill="none" stroke="${BOX}" stroke-width="1"/>`,
      );
    }
  });
  return parts.join("\n  ");
}

/* --------------------------------- pendant -------------------------------- */

const PENDANT_MARKERS: Marker[] = [
  { point: 1, x: 250, y: 150, tx: 380, ty: 176 },
  { point: 2, x: 210, y: 330, tx: 300, ty: 380 },
  { point: 3, x: 560, y: 250, tx: 470, ty: 300 },
  { point: 4, x: 250, y: 620, tx: 372, ty: 640 },
  { point: 5, x: 520, y: 200, tx: 400, ty: 262 },
  { point: 6, x: 210, y: 470, tx: 300, ty: 480 },
  { point: 7, x: 560, y: 430, tx: 470, ty: 470 },
  { point: 8, x: 560, y: 520, tx: 470, ty: 520 },
  { point: 9, x: 300, y: 122, tx: 380, ty: 132 },
  { point: 10, x: 470, y: 120, tx: 430, ty: 140 },
  { point: 11, x: 250, y: 230, tx: 340, ty: 212 },
  { point: 12, x: 210, y: 545, tx: 300, ty: 520 },
  { point: 13, x: 520, y: 330, tx: 400, ty: 330 },
  { point: 14, x: 470, y: 700, tx: 380, ty: 690 },
  { point: 15, x: 250, y: 690, tx: 330, ty: 600 },
  { point: 16, x: 520, y: 600, tx: 400, ty: 560 },
  { point: 17, x: 620, y: 300, tx: 420, ty: 240 },
];

function pendantSheet(): string {
  const outline = `<path d="M 380 176 C 452 176 470 250 470 330 C 470 470 420 600 380 700 C 340 600 290 470 290 330 C 290 250 308 176 380 176 Z" fill="rgba(240,185,138,0.10)" stroke="${WARM}" stroke-width="2"/>`;
  const window = `<rect x="330" y="240" width="100" height="120" rx="10" fill="none" stroke="${ACCENT}" stroke-width="1.4"/>`;
  const bail = `<circle cx="380" cy="150" r="16" fill="none" stroke="${WARM}" stroke-width="3"/>`;
  const body = [
    `<g transform="translate(150, 10) scale(1.05)">`,
    outline,
    window,
    bail,
    markers(PENDANT_MARKERS),
    `</g>`,
    `<text x="380" y="830" text-anchor="middle" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11">FRONT FACE — NOT TO SCALE</text>`,
    table(PENDANT_MEASUREMENT_WORK, 880, 1600),
  ].join("\n  ");
  return frame(
    "LÉLU EEG pendant — inspection sheet",
    "17 points, one row each. The number on the drawing is the row id in the table and in the return form.",
    1600,
    880 + PENDANT_MEASUREMENT_WORK.length * 56 + 60,
    body,
  );
}

/* ---------------------------------- vest ---------------------------------- */

const VEST_MARKERS: Marker[] = [
  { point: 1, x: 180, y: 300, tx: 300, ty: 400 },
  { point: 2, x: 470, y: 220, tx: 400, ty: 300 },
  { point: 3, x: 180, y: 400, tx: 300, ty: 350 },
  { point: 4, x: 570, y: 300, tx: 400, ty: 260 },
  { point: 5, x: 620, y: 470, tx: 540, ty: 480 },
  { point: 6, x: 470, y: 160, tx: 400, ty: 220 },
  { point: 7, x: 180, y: 560, tx: 330, ty: 560 },
];

function vestSheet(): string {
  const outline = `<path d="M 300 180 L 500 180 L 560 260 L 560 560 L 240 560 L 240 260 Z" fill="rgba(125,211,252,0.08)" stroke="${WARM}" stroke-width="2"/>`;
  const nodes = [
    [330, 260],
    [470, 260],
    [330, 350],
    [470, 350],
    [330, 440],
    [470, 440],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="${ACCENT}" stroke-width="1.4"/>`)
    .join("\n  ");
  const body = [
    `<g transform="translate(150, 10) scale(1.05)">`,
    outline,
    nodes,
    `<rect x="380" y="200" width="40" height="30" fill="none" stroke="${WARM}" stroke-width="1.4"/>`,
    markers(VEST_MARKERS),
    `</g>`,
    `<text x="400" y="650" text-anchor="middle" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11">FRONT FACE — NOT TO SCALE</text>`,
    table(VEST_MEASUREMENT_WORK, 720, 1600),
  ].join("\n  ");
  return frame(
    "LÉLU Slime Vest — inspection sheet",
    "7 points, one row each. The number on the drawing is the row id in the table and in the return form.",
    1600,
    720 + VEST_MEASUREMENT_WORK.length * 56 + 60,
    body,
  );
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "pendant-inspection.svg"), pendantSheet());
writeFileSync(join(OUT, "vest-inspection.svg"), vestSheet());
console.log("wrote 2 inspection sheets to", OUT);
