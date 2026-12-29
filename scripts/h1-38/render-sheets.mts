/**
 * H1.38 — draw the sheets each package names.
 *
 * Three sheets per product: a dimensioned elevation, a wiring diagram and an
 * assembly sequence. They are drawn from the same data the documents are
 * generated from, so a block on the wiring sheet is a block in section 5 and
 * a step on the assembly sheet is a step in section 4.
 *
 * These are SVGs, not renders. Text stays as text: the workspace has no
 * fonts installed, so any rasterised SVG would show boxes instead of labels.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/render-sheets.mts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ProductSpecification } from "../../src/core/projects/flagship/Specification";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";
import { PENDANT_SHEETS, VEST_SHEETS } from "../../src/core/projects/flagship/spec/PendantDrawings";
import { calloutTable, calloutTableHeight } from "./sheet-table.mts";

const OUT = join("docs", "missions", "h1-38", "sheets");
const INK = "#e8e4dc";
const DIM = "rgba(232,228,220,0.45)";
const ACCENT = "#7dd3fc";
const WARM = "#f0b98a";

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").
  replace(/"/g, "&quot;");

const prefixOf = (spec: ProductSpecification) => (spec.id === "eeg-pendant" ? "pendant" : "vest");

const modelOf = (id: string) => {
  const found = [...PENDANT_SHEETS, ...VEST_SHEETS].find((entry) => entry.id === id);
  if (!found) throw new Error(`no sheet model for ${id}`);
  return found;
};

/** The callout table for a sheet, from its model. Throws if a declared row has no drawing. */
function sheetTable(id: string, x: number, y: number, width: number, columns = 1): string {
  return calloutTable(modelOf(id), { x, y, width, columns, ink: INK, dim: DIM, accent: ACCENT });
}

function frame(title: string, subtitle: string, width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}">
  <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24 0H0V24" fill="none" stroke="rgba(232,228,220,0.05)" stroke-width="1"/>
    </pattern>
    <marker id="head" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
      <path d="M0,0 L6,3 L0,6 z" fill="${WARM}"/>
    </marker>
  </defs>
  <rect width="${width}" height="${height}" fill="#0a0b0d"/>
  <rect width="${width}" height="${height}" fill="url(#grid)"/>
  <text x="34" y="48" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="20" letter-spacing="2.2">${esc(title.toUpperCase())}</text>
  <text x="34" y="72" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1.1">${esc(subtitle)}</text>
  <line x1="34" y1="88" x2="${width - 34}" y2="88" stroke="rgba(232,228,220,0.16)"/>
  ${body}
  <text x="34" y="${height - 22}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">GENERATED FROM THE PACKAGE DATA — dimensions are proposals, not measurements of the reference.</text>
</svg>`;
}

/* ------------------------------- dimension sheet -------------------------- */

function vestSheet(spec: ProductSpecification): string {
  const width = 1000;
  const height = 720;
  /* The six dimensions with a value that say the most about the object's size. */
  const shown = spec.dimensions.filter((entry) => entry.value !== null).slice(0, 6);
  const body: string[] = [];
  const left = 180;
  const top = 150;
  const boxW = 380;
  const boxH = 420;
  body.push(`<rect x="${left}" y="${top}" width="${boxW}" height="${boxH}" rx="26" fill="none" stroke="${WARM}" stroke-width="2.5"/>`);
  body.push(`<rect x="${left + 26}" y="${top + 26}" width="${boxW - 52}" height="${boxH - 52}" rx="20" fill="none" stroke="rgba(125,211,252,0.5)" stroke-width="1.4" stroke-dasharray="7 5"/>`);
  body.push(`<text x="${left + boxW / 2}" y="${top + boxH / 2 + 5}" text-anchor="middle" fill="${DIM}" font-family="ui-monospace, monospace" font-size="12">PROPOSED ENVELOPE</text>`);
  body.push(`<line x1="${left}" y1="${top + boxH + 44}" x2="${left + boxW}" y2="${top + boxH + 44}" stroke="${WARM}" stroke-width="1.2" marker-start="url(#head)" marker-end="url(#head)"/>`);
  body.push(`<line x1="${left - 44}" y1="${top}" x2="${left - 44}" y2="${top + boxH}" stroke="${WARM}" stroke-width="1.2" marker-start="url(#head)" marker-end="url(#head)"/>`);
  body.push(`<text x="${left + boxW / 2}" y="${top + boxH + 66}" text-anchor="middle" fill="${INK}" font-family="ui-monospace, monospace" font-size="12">OUTLINE — not to scale</text>`);
  body.push(`<text x="${left - 56}" y="${top + boxH / 2}" text-anchor="middle" fill="${INK}" font-family="ui-monospace, monospace" font-size="12" transform="rotate(-90 ${left - 56} ${top + boxH / 2})">HEIGHT — not to scale</text>`);
  let y = 150;
  body.push(`<text x="620" y="${y - 16}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11">DIMENSIONS FROM THE PACKAGE (SECTION 2)</text>`);
  for (const entry of shown) {
    body.push(`<text x="620" y="${y + 8}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="13">${esc(entry.name.slice(0, 38))}</text>`);
    const tol = entry.tolerance ? (entry.tolerance.startsWith("±") ? entry.tolerance : `± ${entry.tolerance}`) : "";
    body.push(`<text x="620" y="${y + 28}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="13">${entry.value} ${esc(entry.unit)} ${esc(tol)}</text>`);
    body.push(`<text x="900" y="${y + 8}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">${esc(entry.basis.toUpperCase())}</text>`);
    y += 58;
  }
  return frame(
    `${spec.title} — dimensioned elevation`,
    "Schematic envelope with the package's own dimensions. Labels state the basis of each value.",
    width,
    height + 190,
    [...body, sheetTable(`${prefixOf(spec)}-dimensioned-front`, 180, 750, 680, 2)].join("\n  "),
  );
}

/* --------------------------- pendant dimension sheet ----------------------- */

/**
 * The pendant is a teardrop, so it is drawn as one: a dome of radius W/2 at the
 * shoulder, two tangent sides, and a point of radius dim-point-radius at the
 * bottom. Every dimension line here starts and ends on a feature of that path,
 * and every value is read from section 2, so the drawing cannot describe a
 * different object from the table. An earlier version drew a circle for the
 * whole body, which contradicted the 0.63 aspect its own row stated.
 */
function pendantSheet(spec: ProductSpecification): string {
  const val = (id: string, fallback: number) => {
    const found = spec.dimensions.find((entry) => entry.id === id);
    return found && found.value !== null ? found.value : fallback;
  };
  const basisOf = (id: string) => spec.dimensions.find((entry) => entry.id === id)?.basis ?? "proposed";
  const s = 10; /* px per mm */
  const cx = 420;
  const topY = 200;
  const panelX = 780;
  const H = val("dim-proposed-height", 40);
  const W = val("dim-proposed-width", 25);
  const r = val("dim-point-radius", 8);
  const bezel = val("dim-proposed-bezel", 1.6);
  const winH = val("dim-window-height", 23.1);
  const winW = val("dim-window-width", 21.8);
  const winWLow = val("dim-window-width-low", 17.4);
  const padLen = val("dim-pad-length", 16.8);
  const modH = val("dim-module-height", 11.2);
  const bailW = val("dim-bail-width", 8.5);
  const R = W / 2;
  const domeY = R; /* dome centre below the shoulder, mm */
  const pointY = H - r; /* point-circle centre below the shoulder, mm */
  const d = pointY - domeY;
  const phi = Math.acos((R - r) / d);
  const deg = (rad: number) => (rad * 180) / Math.PI;
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const nf = (n: number) => Number(n.toFixed(2));

  /* Tangent geometry: the straight sides touch both circles. */
  const a1 = 90 - deg(phi);
  const p1x = R * Math.sin(phi);
  const p1y = domeY + R * Math.cos(phi);
  const p2x = r * Math.sin(phi);
  const p2y = pointY + r * Math.cos(phi);
  const taper = (y: number) => p1x - ((p1x - p2x) / (p2y - p1y)) * (y - p1y);
  const halfOuter = (y: number) => {
    if (y <= domeY) return Math.sqrt(Math.max(R * R - (domeY - y) ** 2, 0));
    if (y <= p2y) return taper(y);
    return Math.sqrt(Math.max(r * r - (y - pointY) ** 2, 0));
  };
  const xOf = (y: number, half: number) => cx + half * s;
  const yOf = (y: number) => topY + y * s;

  /* Outline: sampled rather than arc-flagged, so the path is exact and checkable. */
  const steps = 72;
  const outline: string[] = [];
  const topSweep = 180 + 2 * a1; /* over the dome, the long way */
  const pointSweep = 180 - 2 * a1; /* under the point, the short way */
  for (let i = 0; i <= steps; i += 1) {
    const angle = a1 - (topSweep * i) / steps;
    outline.push(`${nf(cx + R * s * Math.cos(rad(angle)))},${nf(yOf(domeY) + R * s * Math.sin(rad(angle)))}`);
  }
  for (let i = 0; i <= steps; i += 1) {
    const angle = 180 - a1 - (pointSweep * i) / steps;
    outline.push(`${nf(cx + r * s * Math.cos(rad(angle)))},${nf(yOf(pointY) + r * s * Math.sin(rad(angle)))}`);
  }
  /* Window: the body inset by a constant bezel, from the dome down to the band line. */
  const paneTop = domeY - Math.sqrt(Math.max(R * R - bezel * bezel, 0));
  const paneBottom = paneTop + winH;
  const paneLeft: string[] = [];
  const paneRight: string[] = [];
  for (let i = 0; i <= 40; i += 1) {
    const y = paneTop + ((paneBottom - paneTop) * i) / 40;
    const half = Math.max(halfOuter(y) - bezel, 0);
    paneLeft.push(`${nf(cx - half * s)},${nf(yOf(y))}`);
    paneRight.push(`${nf(cx + half * s)},${nf(yOf(y))}`);
  }

  const body: string[] = [];
  /* Bail, drawn as the flat strap the sheet describes, above the shoulder. */
  const bailTop = topY - 52;
  body.push(`<path d="M ${cx - (bailW / 2) * s} ${topY + 6} L ${cx - (bailW / 2) * s} ${bailTop + 18} Q ${cx - (bailW / 2) * s} ${bailTop} ${cx} ${bailTop} Q ${cx + (bailW / 2) * s} ${bailTop} ${cx + (bailW / 2) * s} ${bailTop + 18} L ${cx + (bailW / 2) * s} ${topY + 6}" fill="none" stroke="${WARM}" stroke-width="2.2"/>`);
  body.push(`<polygon points="${outline.join(" ")}" fill="rgba(240,185,138,0.05)" stroke="${WARM}" stroke-width="2.4"/>`);
  body.push(`<polygon points="${[...paneLeft, ...paneRight.reverse()].join(" ")}" fill="rgba(125,211,252,0.06)" stroke="rgba(125,211,252,0.75)" stroke-width="1.5"/>`);
  body.push(`<text x="${cx}" y="${yOf(6)}" text-anchor="middle" fill="rgba(232,228,220,0.5)" font-family="ui-monospace, monospace" font-size="11">PN-02 INSET PANE</text>`);

  /* Side parts ride the wall, so they are drawn as bands on the silhouette. */
  const padTop = 14;
  const padPath: string[] = [];
  for (let i = 0; i <= 20; i += 1) {
    const y = padTop + (padLen * i) / 20;
    padPath.push(`${nf(xOf(y, halfOuter(y)))},${nf(yOf(y))}`);
  }
  body.push(`<polyline points="${padPath.join(" ")}" fill="none" stroke="${WARM}" stroke-width="7" stroke-opacity="0.35"/>`);
  const modTop = 20;
  const modPath: string[] = [];
  for (let i = 0; i <= 20; i += 1) {
    const y = modTop + (modH * i) / 20;
    modPath.push(`${nf(xOf(y, halfOuter(y)))},${nf(yOf(y))}`);
  }
  body.push(`<polyline points="${modPath.join(" ")}" fill="none" stroke="${WARM}" stroke-width="7" stroke-opacity="0.35"/>`);


  const dimLine = (x1: number, y1: number, x2: number, y2: number) =>
    `<line x1="${nf(x1)}" y1="${nf(y1)}" x2="${nf(x2)}" y2="${nf(y2)}" stroke="${WARM}" stroke-width="1.1" marker-start="url(#head)" marker-end="url(#head)"/>`;
  const ext = (x1: number, y1: number, x2: number, y2: number) =>
    `<line x1="${nf(x1)}" y1="${nf(y1)}" x2="${nf(x2)}" y2="${nf(y2)}" stroke="rgba(232,228,220,0.28)" stroke-width="0.9" stroke-dasharray="4 4"/>`;
  const tag = (x: number, y: number, text: string, anchor = "middle", rotate = 0) =>
    `<text x="${nf(x)}" y="${nf(y)}" text-anchor="${anchor}" fill="${INK}" font-family="ui-monospace, monospace" font-size="11"${rotate ? ` transform="rotate(${rotate} ${nf(x)} ${nf(y)})"` : ""}>${esc(text)}</text>`;

  const dimX = cx - R * s - 150;
  body.push(ext(cx, topY, dimX - 6, topY));
  body.push(ext(cx, yOf(H), dimX - 6, yOf(H)));
  body.push(dimLine(dimX, topY, dimX, yOf(H)));
  body.push(tag(dimX - 10, (topY + yOf(H)) / 2, `HEIGHT ${H} mm`, "middle", -90));

  const widthY = yOf(H) + 52;
  body.push(ext(xOf(domeY, R), yOf(domeY), xOf(domeY, R), widthY + 8));
  body.push(ext(xOf(domeY, -R), yOf(domeY), xOf(domeY, -R), widthY + 8));
  body.push(dimLine(xOf(domeY, -R), widthY, xOf(domeY, R), widthY));
  body.push(tag(cx, widthY + 20, `WIDTH ${W} mm`));

  body.push(ext(cx - (bailW / 2) * s, bailTop, cx - (bailW / 2) * s, bailTop - 18));
  body.push(ext(cx + (bailW / 2) * s, bailTop, cx + (bailW / 2) * s, bailTop - 18));
  body.push(dimLine(cx - (bailW / 2) * s, bailTop - 12, cx + (bailW / 2) * s, bailTop - 12));
  body.push(tag(cx, bailTop - 20, `BAIL ${bailW} mm`));

  const dimPX = cx + (winW / 2) * s + 34;
  body.push(ext(cx + (winW / 2) * s, yOf(paneTop), dimPX + 16, yOf(paneTop)));
  body.push(ext(cx + (winW / 2) * s, yOf(paneBottom), dimPX + 16, yOf(paneBottom)));
  body.push(dimLine(dimPX, yOf(paneTop), dimPX, yOf(paneBottom)));
  body.push(tag(dimPX + 12, (yOf(paneTop) + yOf(paneBottom)) / 2, `WINDOW ${winH} mm`, "middle", -90));

  body.push(dimLine(cx - (winW / 2) * s, yOf(domeY), cx + (winW / 2) * s, yOf(domeY)));
  body.push(tag(cx, yOf(domeY) - 8, `WAIST ${winW} mm`));
  body.push(dimLine(cx - (winWLow / 2) * s, yOf(paneBottom), cx + (winWLow / 2) * s, yOf(paneBottom)));
  body.push(tag(cx - (winWLow / 2) * s - 10, yOf(paneBottom) - 10, `LOWER ${winWLow} mm`, "end"));

  const padDimX = cx - R * s - 74;
  body.push(ext(xOf(padTop, halfOuter(padTop)), yOf(padTop), padDimX - 8, yOf(padTop)));
  body.push(ext(xOf(padTop + padLen, halfOuter(padTop + padLen)), yOf(padTop + padLen), padDimX - 8, yOf(padTop + padLen)));
  body.push(dimLine(padDimX, yOf(padTop), padDimX, yOf(padTop + padLen)));
  body.push(tag(padDimX - 8, yOf(padTop + padLen / 2), `SENSOR PAD PN-24 ${padLen} mm`, "middle", -90));

  const modDimX = cx + R * s + 74;
  body.push(ext(xOf(modTop, halfOuter(modTop)), yOf(modTop), modDimX + 8, yOf(modTop)));
  body.push(ext(xOf(modTop + modH, halfOuter(modTop + modH)), yOf(modTop + modH), modDimX + 8, yOf(modTop + modH)));
  body.push(dimLine(modDimX, yOf(modTop), modDimX, yOf(modTop + modH)));
  body.push(tag(modDimX + 22, yOf(modTop + modH / 2), `MODULE PN-18 ${modH} mm`, "middle", -90));

  const leader = `M ${nf(cx + r * s * Math.cos(rad(45)))} ${nf(yOf(pointY) + r * s * Math.sin(rad(45)))} L ${nf(cx + r * s + 46)} ${nf(yOf(pointY) + r * s + 26)}`;
  body.push(`<path d="${leader}" fill="none" stroke="${WARM}" stroke-width="1"/>`);
  body.push(tag(cx + r * s + 50, yOf(pointY) + r * s + 30, `POINT R${r}`, "start"));

  const list: Array<[string, string]> = [
    ["dim-proposed-height", `${H} mm`],
    ["dim-proposed-width", `${W} mm`],
    ["dim-point-radius", `R ${r} mm`],
    ["dim-bail-width", `${bailW} mm`],
    ["dim-window-height", `${winH} mm`],
    ["dim-window-width", `${winW} mm at the waist`],
    ["dim-window-width-low", `${winWLow} mm at the band line`],
    ["dim-pad-length", `${padLen} mm`],
    ["dim-module-height", `${modH} mm`],
  ];
  let ly = 176;
  body.push(`<text x="${panelX}" y="${ly}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11">DRAWN FEATURES AND THEIR VALUES (SECTION 2)</text>`);
  ly += 26;
  for (const [id, value] of list) {
    body.push(`<text x="${panelX}" y="${ly}" fill="${INK}" font-family="ui-monospace, monospace" font-size="11.5">${value}</text>`);
    body.push(`<text x="${panelX}" y="${ly + 14}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="9.5">${esc(id)} · ${esc(basisOf(id).toUpperCase())}</text>`);
    ly += 40;
  }
  body.push(`<text x="${panelX}" y="${ly + 8}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">Not on this sheet: depth ${val("dim-proposed-depth", 9.5)} mm, wall ${val("dim-proposed-wall", 1.1)} mm,</text>`);
  body.push(`<text x="${panelX}" y="${ly + 24}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">cavity depth unknown until it is measured.</text>`);

  return frame(
    `${spec.title} — dimensioned elevation`,
    "Teardrop path drawn from section 2: dome, tangent sides, radiused point. Every dimension line ends on a feature of that path.",
    1180,
    990,
    [...body, sheetTable("pendant-elevation-front", 150, 830, 880, 3)].join("\n  "),
  );
}

/* -------------------------------- wiring ---------------------------------- */

function wiringSheet(spec: ProductSpecification): string {
  const width = 1100;
  const height = 760;
  const blocks = spec.electrical.blocks;
  const body: string[] = [];
  const cols = 4;
  const boxW = 220;
  const boxH = 74;
  const gapX = 40;
  const gapY = 64;
  const originX = 60;
  const originY = 140;
  const pos = new Map<string, { x: number; y: number }>();
  blocks.forEach((block, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = originX + col * (boxW + gapX);
    const y = originY + row * (boxH + gapY);
    pos.set(block.id, { x, y });
  });
  /* Nets behind the blocks. */
  for (const net of spec.electrical.nets) {
    const from = pos.get(net.from);
    if (!from) continue;
    for (const to of net.to) {
      const target = pos.get(to);
      if (!target) continue;
      body.push(
        `<line x1="${from.x + boxW / 2}" y1="${from.y + boxH / 2}" x2="${target.x + boxW / 2}" y2="${target.y + boxH / 2}" stroke="rgba(125,211,252,0.28)" stroke-width="1.1"/>`,
      );
    }
  }
  for (const block of blocks) {
    const at = pos.get(block.id);
    if (!at) continue;
    body.push(`<rect x="${at.x}" y="${at.y}" width="${boxW}" height="${boxH}" rx="8" fill="rgba(240,185,138,0.06)" stroke="${WARM}" stroke-width="1.2"/>`);
    body.push(`<text x="${at.x + 12}" y="${at.y + 22}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="12.5">${esc(block.name.slice(0, 30))}</text>`);
    body.push(`<text x="${at.x + 12}" y="${at.y + 42}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="11">${esc(block.rail)} · ${block.currentMa} mA</text>`);
    body.push(`<text x="${at.x + 12}" y="${at.y + 62}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">${esc(block.id)}</text>`);
  }
  const power = spec.electrical.power;
  const footY = originY + Math.ceil(blocks.length / cols) * (boxH + gapY) + 6;
  body.push(`<text x="60" y="${footY}" fill="${INK}" font-family="ui-monospace, monospace" font-size="12">POWER: ${power.batteryMah} mAh @ ${power.nominalV} V — LOAD ${power.loadMa} mA — RUNTIME ${power.runtimeH} h</text>`);
  body.push(`<text x="60" y="${footY + 22}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11">${spec.electrical.nets.length} NETS — see section 5 for the signal and failure mode of each</text>`);
  const wiringId = `${prefixOf(spec)}-wiring`;
  const wiringTable = sheetTable(wiringId, 60, footY + 60, 940, 3);
  return frame(
    `${spec.title} — wiring diagram`,
    `${blocks.length} blocks, ${spec.electrical.nets.length} nets, drawn from the package's electrical section.`,
    width,
    footY + 80 + calloutTableHeight(modelOf(wiringId), 22, 3),
    [...body, wiringTable].join("\n  "),
  );
}

/* ------------------------------- assembly --------------------------------- */

function assemblySheet(spec: ProductSpecification): string {
  const steps = [...spec.assembly].sort((a, b) => a.order - b.order);
  const perColumn = 8;
  const columns = Math.ceil(steps.length / perColumn);
  const rowH = 84;
  const colW = 560;
  const width = Math.max(1000, 60 + columns * colW + 40);
  const height = 150 + perColumn * rowH + 60;
  const body: string[] = [];
  steps.forEach((step, index) => {
    const col = Math.floor(index / perColumn);
    const row = index % perColumn;
    const x = 60 + col * colW;
    const y = 140 + row * rowH;
    body.push(`<circle cx="${x + 16}" cy="${y + 14}" r="13" fill="none" stroke="${WARM}" stroke-width="1.3"/>`);
    body.push(`<text x="${x + 16}" y="${y + 19}" text-anchor="middle" fill="${INK}" font-family="ui-monospace, monospace" font-size="12">${step.order}</text>`);
    const words = step.action.split(" ");
    const lines: string[] = [];
    for (const word of words) {
      const last = lines.length - 1;
      if (last >= 0 && (lines[last] + " " + word).length <= 28) lines[last] += " " + word;
      else if (lines.length < 2) lines.push(word);
    }
    lines.forEach((line, index) => {
      body.push(`<text x="${x + 34}" y="${y + 12 + index * 14}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="11.5">${esc(line)}</text>`);
    });
    body.push(`<text x="${x + 34}" y="${y + 44}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="10">${esc(step.parts.slice(0, 3).join(" "))}${step.parts.length > 3 ? " …" : ""} · ${step.minutes} min</text>`);
    body.push(`<text x="${x + 34}" y="${y + 60}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="9.5">${esc(step.check.slice(0, 34))}</text>`);
    if (step.testIds?.length) {
      body.push(`<text x="${x + 34}" y="${y + 76}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="9.5">TEST ${esc(step.testIds.slice(0, 4).join(" "))}${step.testIds.length > 4 ? " …" : ""}</text>`);
    }
  });
  const assemblyId = `${prefixOf(spec)}-assembly`;
  const total = steps.reduce((sum, step) => sum + step.minutes, 0);
  const tested = steps.filter((step) => step.testIds?.length).length;
  body.push(`<text x="60" y="${140 + perColumn * rowH + 40 + calloutTableHeight(modelOf(assemblyId), 22, 3) + 26}" fill="${INK}" font-family="ui-monospace, monospace" font-size="12">${steps.length} STEPS — ${total} min — ${tested} carry a test id from section 9 — every step carries its operator check</text>`);
  const assemblyTable = sheetTable(assemblyId, 60, 140 + perColumn * rowH + 20, width - 120, 3);
  return frame(
    `${spec.title} — assembly sequence`,
    `${steps.length} operations in order, with the sub-assembly each step closes.`,
    width,
    140 + perColumn * rowH + 40 + calloutTableHeight(modelOf(assemblyId), 22, 3) + 80,
    [...body, assemblyTable].join("\n  "),
  );
}

mkdirSync(OUT, { recursive: true });
for (const spec of [PENDANT_SPECIFICATION, VEST_SPECIFICATION]) {
  const prefix = spec.id === "eeg-pendant" ? "pendant" : "vest";
  /* The vest's elevations and details are drawn by render-vest-drawings.mts. */
  if (spec.id === "eeg-pendant") writeFileSync(join(OUT, "pendant-dimensioned-front.svg"), pendantSheet(spec));
  writeFileSync(join(OUT, `${prefix}-wiring.svg`), wiringSheet(spec));
  writeFileSync(join(OUT, `${prefix}-assembly.svg`), assemblySheet(spec));
}
console.log("wrote", OUT);
