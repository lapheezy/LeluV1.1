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

const OUT = join("docs", "missions", "h1-38", "sheets");
const INK = "#e8e4dc";
const DIM = "rgba(232,228,220,0.45)";
const ACCENT = "#7dd3fc";
const WARM = "#f0b98a";

const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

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

function dimensionSheet(spec: ProductSpecification): string {
  const width = 1000;
  const height = 720;
  /* The six dimensions with a value that say the most about the object's size. */
  const shown = spec.dimensions.filter((entry) => entry.value !== null).slice(0, 6);
  const body: string[] = [];
  const left = 180;
  const top = 150;
  const boxW = 380;
  const boxH = 420;
  body.push(`<rect x="${left}" y="${top}" width="${boxW}" height="${boxH}" rx="${spec.id === "eeg-pendant" ? 190 : 26}" fill="none" stroke="${WARM}" stroke-width="2.5"/>`);
  body.push(`<rect x="${left + 26}" y="${top + 26}" width="${boxW - 52}" height="${boxH - 52}" rx="${spec.id === "eeg-pendant" ? 165 : 20}" fill="none" stroke="rgba(125,211,252,0.5)" stroke-width="1.4" stroke-dasharray="7 5"/>`);
  body.push(`<text x="${left + boxW / 2}" y="${top + boxH / 2 + 5}" text-anchor="middle" fill="${DIM}" font-family="ui-monospace, monospace" font-size="12">PROPOSED ENVELOPE</text>`);
  body.push(`<line x1="${left}" y1="${top + boxH + 44}" x2="${left + boxW}" y2="${top + boxH + 44}" stroke="${WARM}" stroke-width="1.2" marker-start="url(#head)" marker-end="url(#head)"/>`);
  body.push(`<line x1="${left - 44}" y1="${top}" x2="${left - 44}" y2="${top + boxH}" stroke="${WARM}" stroke-width="1.2" marker-start="url(#head)" marker-end="url(#head)"/>`);
  body.push(`<text x="${left + boxW / 2}" y="${top + boxH + 66}" text-anchor="middle" fill="${INK}" font-family="ui-monospace, monospace" font-size="12">OUTLINE — not to scale</text>`);
  body.push(`<text x="${left - 56}" y="${top + boxH / 2}" text-anchor="middle" fill="${INK}" font-family="ui-monospace, monospace" font-size="12" transform="rotate(-90 ${left - 56} ${top + boxH / 2})">HEIGHT — not to scale</text>`);
  let y = 150;
  body.push(`<text x="620" y="${y - 16}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11">DIMENSIONS FROM THE PACKAGE (SECTION 2)</text>`);
  for (const entry of shown) {
    body.push(`<text x="620" y="${y + 8}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="13">${esc(entry.name.slice(0, 46))}</text>`);
    body.push(`<text x="620" y="${y + 28}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="13">${entry.value} ${esc(entry.unit)} ${entry.tolerance ? `± ${esc(entry.tolerance)}` : ""}</text>`);
    body.push(`<text x="900" y="${y + 8}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">${esc(entry.basis.toUpperCase())}</text>`);
    y += 58;
  }
  return frame(
    `${spec.title} — dimensioned elevation`,
    "Schematic envelope with the package's own dimensions. Labels state the basis of each value.",
    width,
    height,
    body.join("\n  "),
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
  return frame(
    `${spec.title} — wiring diagram`,
    `${blocks.length} blocks, ${spec.electrical.nets.length} nets, drawn from the package's electrical section.`,
    width,
    height,
    body.join("\n  "),
  );
}

/* ------------------------------- assembly --------------------------------- */

function assemblySheet(spec: ProductSpecification): string {
  const steps = [...spec.assembly].sort((a, b) => a.order - b.order);
  const perColumn = 8;
  const columns = Math.ceil(steps.length / perColumn);
  const rowH = 66;
  const colW = 330;
  const width = Math.max(1000, 60 + columns * colW);
  const height = 150 + perColumn * rowH + 60;
  const body: string[] = [];
  steps.forEach((step, index) => {
    const col = Math.floor(index / perColumn);
    const row = index % perColumn;
    const x = 60 + col * colW;
    const y = 140 + row * rowH;
    body.push(`<circle cx="${x + 16}" cy="${y + 14}" r="13" fill="none" stroke="${WARM}" stroke-width="1.3"/>`);
    body.push(`<text x="${x + 16}" y="${y + 19}" text-anchor="middle" fill="${INK}" font-family="ui-monospace, monospace" font-size="12">${step.order}</text>`);
    body.push(`<text x="${x + 40}" y="${y + 12}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="11.5">${esc(step.action.slice(0, 44))}</text>`);
    body.push(`<text x="${x + 40}" y="${y + 30}" fill="${ACCENT}" font-family="ui-monospace, monospace" font-size="10">${esc(step.parts.slice(0, 3).join(" "))}${step.parts.length > 3 ? " …" : ""} · ${step.minutes} min</text>`);
    body.push(`<text x="${x + 40}" y="${y + 46}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="9.5">${esc(step.check.slice(0, 52))}</text>`);
  });
  const total = steps.reduce((sum, step) => sum + step.minutes, 0);
  body.push(`<text x="60" y="${height - 52}" fill="${INK}" font-family="ui-monospace, monospace" font-size="12">${steps.length} STEPS — ${total} min — each step carries the operator check from section 4</text>`);
  return frame(
    `${spec.title} — assembly sequence`,
    `${steps.length} operations in order, with the sub-assembly each step closes.`,
    width,
    height,
    body.join("\n  "),
  );
}

mkdirSync(OUT, { recursive: true });
for (const spec of [PENDANT_SPECIFICATION, VEST_SPECIFICATION]) {
  const prefix = spec.id === "eeg-pendant" ? "pendant" : "vest";
  writeFileSync(join(OUT, `${prefix}-dimensioned-front.svg`), dimensionSheet(spec));
  writeFileSync(join(OUT, `${prefix}-wiring.svg`), wiringSheet(spec));
  writeFileSync(join(OUT, `${prefix}-assembly.svg`), assemblySheet(spec));
}
console.log("wrote", OUT);
