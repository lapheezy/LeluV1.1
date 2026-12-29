/**
 * ==========================================================
 * LÉLU — RECONSTRUCTION AND ENGINEERING SHEETS (H1.37)
 *
 * The mission asks for eight views per product — front, rear, left,
 * right, side profile, top, bottom and a detail — and for an exploded
 * assembly, a cross-section and a component placement diagram.
 *
 * Every one of them is drawn from one parameter set. That is the point:
 * the eight views are not eight drawings of a product, they are one
 * product seen eight ways, so the rear cannot disagree with the front
 * about how many pads there are. Where the drawing carries a component
 * count, the count comes from the specification; where it carries a
 * coordinate, it comes from the placement map in the engineering
 * package.
 *
 * These are drawings, not renders. The note on each sheet says so, and
 * the sheet names the input it was reconstructed from.
 * ==========================================================
 */

import type { DesignRender, RenderGeometry } from "../workshop/Visual";
import type { FlagshipId, FlagshipSpec } from "./Spec";
import type { CrossSection, EngineeringPackage, PlacementDiagram } from "./Engineering";

const W = 720;
const H = 860;
const INK = "#e8e4dc";
const DIM = "rgba(232,228,220,0.42)";

export type DevViewId = "front" | "rear" | "left" | "right" | "profile" | "top" | "bottom" | "detail" | "exploded" | "section" | "placement";

export interface DevDrawing extends DesignRender {
  devView: DevViewId;
  /** True when the sheet is a reconstruction of a reference view. */
  reconstruction: boolean;
}

const r1 = (value: number): number => Math.round(value * 10) / 10;

function hash(svg: string): string {
  let value = 0x811c9dc5;
  for (let index = 0; index < svg.length; index += 1) {
    value ^= svg.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, "0");
}

function geometryFor(spec: FlagshipSpec, ids: string[]): RenderGeometry[] {
  const out: RenderGeometry[] = [];
  for (const id of ids) {
    const quantity = spec.quantities.find((entry) => entry.id === id);
    if (!quantity) continue;
    out.push({ id: quantity.id, label: quantity.label, value: quantity.value, unit: quantity.unit, source: quantity.formula });
  }
  return out;
}

/* ------------------------------- scaffolding ------------------------------ */

function sheet(title: string, subtitle: string, right: string, body: string, note: string, footer = "TECHNICAL DRAWING — vector geometry computed from the specification. Not a photograph."): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="copper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f0b98a"/><stop offset="34%" stop-color="#c8794a"/>
      <stop offset="62%" stop-color="#8f4a2b"/><stop offset="100%" stop-color="#e2a173"/>
    </linearGradient>
    <linearGradient id="gel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#8ef2be" stop-opacity="0.9"/>
      <stop offset="48%" stop-color="#39c98a" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#178a63" stop-opacity="0.85"/>
    </linearGradient>
    <pattern id="paper" width="26" height="26" patternUnits="userSpaceOnUse">
      <path d="M26 0H0V26" fill="none" stroke="rgba(232,228,220,0.045)" stroke-width="1"/>
    </pattern>
    <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="7" stroke="rgba(232,228,220,0.3)" stroke-width="0.9"/>
    </pattern>
    <pattern id="hatch2" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <line x1="0" y1="0" x2="0" y2="5" stroke="rgba(125,211,252,0.35)" stroke-width="0.8"/>
    </pattern>
    <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
      <path d="M0,0 L6,3 L0,6 z" fill="rgba(232,228,220,0.62)"/>
    </marker>
  </defs>
  <rect width="${W}" height="${H}" fill="#0a0b0d"/>
  <rect width="${W}" height="${H}" fill="url(#paper)"/>
  <text x="34" y="46" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="19" letter-spacing="2.4">${title.toUpperCase()}</text>
  <text x="34" y="68" fill="${DIM}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1.2">${subtitle}</text>
  <text x="${W - 34}" y="46" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10.5" text-anchor="end">${right}</text>
  <g>${body}</g>
  <text x="34" y="${H - 52}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10.5">${footer}</text>
  <text x="34" y="${H - 32}" fill="rgba(232,228,220,0.62)" font-family="ui-sans-serif, system-ui" font-size="11.5">${note}</text>
</svg>`;
}

function hDim(x1: number, x2: number, y: number, text: string): string {
  return `<g stroke="rgba(232,228,220,0.55)" stroke-width="0.9">
    <line x1="${x1}" y1="${y - 4}" x2="${x1}" y2="${y + 4}"/>
    <line x1="${x2}" y1="${y - 4}" x2="${x2}" y2="${y + 4}"/>
    <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
  </g>
  <text x="${(x1 + x2) / 2}" y="${y - 7}" fill="rgba(232,228,220,0.7)" font-family="ui-monospace, monospace" font-size="10.5" text-anchor="middle">${text}</text>`;
}

function vDim(y1: number, y2: number, x: number, text: string): string {
  return `<g stroke="rgba(232,228,220,0.55)" stroke-width="0.9">
    <line x1="${x - 4}" y1="${y1}" x2="${x + 4}" y2="${y1}"/>
    <line x1="${x - 4}" y1="${y2}" x2="${x + 4}" y2="${y2}"/>
    <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
  </g>
  <text x="${x - 7}" y="${(y1 + y2) / 2}" fill="rgba(232,228,220,0.7)" font-family="ui-monospace, monospace" font-size="10.5" text-anchor="end" transform="rotate(-90 ${x - 7} ${(y1 + y2) / 2})">${text}</text>`;
}

function lead(x: number, y: number, tx: number, ty: number, text: string): string {
  return `<g><line x1="${x}" y1="${y}" x2="${tx}" y2="${ty}" stroke="rgba(232,228,220,0.38)" stroke-width="0.8" stroke-dasharray="3 4"/>
  <circle cx="${x}" cy="${y}" r="2.2" fill="rgba(232,228,220,0.7)"/>
  <text x="${tx + (tx > x ? 6 : -6)}" y="${ty - 4}" fill="rgba(232,228,220,0.76)" font-family="ui-monospace, monospace" font-size="10.5" text-anchor="${tx > x ? "start" : "end"}">${text}</text></g>`;
}

function hatching(x: number, y: number, w: number, h: number, pattern = "url(#hatch)"): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${pattern}" stroke="rgba(232,228,220,0.4)" stroke-width="0.8"/>`;
}

/* --------------------------------- pendant -------------------------------- */

function teardrop(cx: number, top: number, width: number, height: number, scale: number): string {
  const half = (width / 2) * scale;
  const h = height * scale;
  const bottom = top + h;
  return [
    `M ${cx} ${top}`,
    `C ${cx + half * 0.55} ${top + h * 0.02} ${cx + half} ${top + h * 0.28} ${cx + half} ${top + h * 0.46}`,
    `C ${cx + half} ${top + h * 0.74} ${cx + half * 0.32} ${bottom - h * 0.06} ${cx} ${bottom}`,
    `C ${cx - half * 0.32} ${bottom - h * 0.06} ${cx - half} ${top + h * 0.74} ${cx - half} ${top + h * 0.46}`,
    `C ${cx - half} ${top + h * 0.28} ${cx - half * 0.55} ${top + h * 0.02} ${cx} ${top}`,
    "Z",
  ].join(" ");
}

function mark(cx: number, cy: number, size: number, colour: string): string {
  const bar = size * 0.17;
  const gap = size * 0.16;
  const x = cx - (bar * 3 + gap * 2) / 2;
  return [1, 0.72, 0.46]
    .map((factor, index) => {
      const h = size * 0.5 * factor;
      return `<rect x="${x + index * (bar + gap)}" y="${cy - h / 2}" width="${bar}" height="${h}" rx="${bar * 0.34}" fill="${colour}"/>`;
    })
    .join("");
}

function pendantFront(spec: FlagshipSpec): { body: string; note: string } {
  const p = spec.params;
  const scale = 10.5;
  const cx = W / 2;
  const top = 190;
  const height = p.teardropHeightMm * scale;
  const path = teardrop(cx, top, p.teardropWidthMm, p.teardropHeightMm, scale);
  const displayR = (p.displayDiaMm / 2) * scale;
  const displayCy = top + height * 0.54;
  const bailR = (p.bailBoreMm / 2 + 1) * scale;
  const halfW = (p.teardropWidthMm / 2) * scale;
  const body = [
    `<path d="${path}" fill="url(#copper)" stroke="#f6d3b6" stroke-width="1.1"/>`,
    `<path d="${path}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="4"/>`,
    `<circle cx="${cx}" cy="${top - bailR - 6}" r="${bailR + 4}" fill="none" stroke="url(#copper)" stroke-width="3.4"/>`,
    `<circle cx="${cx}" cy="${top - bailR - 6}" r="${bailR}" fill="#0a0b0d" stroke="rgba(232,228,220,0.35)" stroke-width="0.8"/>`,
    `<circle cx="${cx}" cy="${displayCy}" r="${displayR + 6}" fill="#1b0f0a"/>`,
    `<circle cx="${cx}" cy="${displayCy}" r="${displayR}" fill="#0b1116" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>`,
    mark(cx, displayCy, displayR * 1.3, "#59b7ff"),
    vDim(top, top + height, cx - halfW - 46, `${r1(p.teardropHeightMm)} mm`),
    hDim(cx - halfW, cx + halfW, top + height + 54, `${r1(p.teardropWidthMm)} mm`),
    lead(cx + displayR * 0.7, displayCy - displayR * 0.7, cx + halfW + 60, displayCy - 70, `Ø ${r1(p.displayDiaMm)} mm display`),
    lead(cx, displayCy, cx + halfW + 60, displayCy + 70, "three-bar mark, edge lit"),
    lead(cx, top - bailR - 6, cx + halfW + 60, top - 90, `bail bore Ø ${r1(p.bailBoreMm)} mm`),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">ORTHOGRAPHIC · FRONT · scale 1:1 at ${scale} px/mm · one parameter set drives all eight views</text>`,
  ].join("");
  return {
    body,
    note: "The face: copper teardrop, round display, illuminated mark, coil bail. What it does not show is the contact face.",
  };
}

function pendantRear(spec: FlagshipSpec, placement: PlacementDiagram): { body: string; note: string } {
  const p = spec.params;
  const scale = 10.5;
  const cx = W / 2;
  const top = 190;
  const height = p.teardropHeightMm * scale;
  const path = teardrop(cx, top, p.teardropWidthMm, p.teardropHeightMm, scale);
  const rowY = top + height * 0.68;
  const padR = (p.sensorPadDiaMm / 2) * scale;
  const pads = placement.items
    .map((item) => {
      const x = cx + item.xMm * scale;
      return `<g><circle cx="${x}" cy="${rowY}" r="${padR + 3}" fill="#1a0f0a"/>
        <circle cx="${x}" cy="${rowY}" r="${padR}" fill="url(#copper)" stroke="#f3d0b3" stroke-width="0.8"/>
        <circle cx="${x}" cy="${rowY}" r="${padR * 0.5}" fill="#f0c9a4"/>
        <circle cx="${x}" cy="${rowY}" r="${padR * 0.22}" fill="#2a150c"/></g>`;
    })
    .join("");
  const seam = `M ${cx} ${top + 12} C ${cx + 60} ${top + height * 0.3} ${cx + 60} ${top + height * 0.8} ${cx} ${top + height - 10}`;
  const halfW = (p.teardropWidthMm / 2) * scale;
  const pitchPx = p.sensorSpacingMm * scale;
  const field = (p.sensorCount - 1) * p.sensorSpacingMm + p.sensorPadDiaMm;
  const body = [
    `<path d="${path}" fill="url(#copper)" stroke="#f6d3b6" stroke-width="1.1"/>`,
    `<path d="${seam}" fill="none" stroke="rgba(20,10,6,0.55)" stroke-width="1.4" stroke-dasharray="6 3"/>`,
    pads,
    placement.items.length > 1
      ? hDim(cx + placement.items[0].xMm * scale, cx + placement.items[1].xMm * scale, rowY + padR + 26, `${r1(p.sensorSpacingMm)} mm pitch`)
      : "",
    hDim(cx - ((p.sensorCount - 1) * pitchPx) / 2 - padR, cx + ((p.sensorCount - 1) * pitchPx) / 2 + padR, rowY + padR + 54, `field ${r1(field)} mm`),
    vDim(top, top + height, cx - halfW - 46, `${r1(p.teardropHeightMm)} mm`),
    lead(cx + ((p.sensorCount - 1) * pitchPx) / 2, rowY, cx + halfW + 60, rowY - 60, `${p.sensorCount} dry pads, Ø ${r1(p.sensorPadDiaMm)} mm`),
    lead(cx, top + height * 0.9, cx + halfW + 60, top + height * 0.86, "gasket land 0.6 mm, magnetic latch"),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">ORTHOGRAPHIC · REAR · pad row from the placement map, not redrawn by eye</text>`,
  ].join("");
  return {
    body,
    note: `The contact face carries ${p.sensorCount} pads at a ${r1(p.sensorSpacingMm)} mm pitch. The count is an assumption, not an observation: no original photograph shows it.`,
  };
}

function pendantProfile(spec: FlagshipSpec, side: "left" | "right"): { body: string; note: string } {
  const p = spec.params;
  const scale = 10.5;
  const cx = W / 2;
  const top = 190;
  const height = p.teardropHeightMm * scale;
  const depth = p.shellDepthMm * scale;
  const dir = side === "left" ? -1 : 1;
  const frontEdge = cx + dir * depth * 0.5;
  const backEdge = cx - dir * depth * 0.5;
  const padR = (p.sensorPadDiaMm / 2) * scale;
  const body = [
    /* dome in front, flat back */
    `<path d="M ${backEdge} ${top + height * 0.16} L ${frontEdge} ${top + height * 0.52} L ${backEdge} ${top + height * 0.86} Z" fill="url(#copper)" stroke="#f6d3b6" stroke-width="1"/>`,
    `<path d="M ${backEdge} ${top + height * 0.16} C ${backEdge + dir * depth * 0.24} ${top + height * 0.34} ${backEdge + dir * depth * 0.24} ${top + height * 0.72} ${backEdge} ${top + height * 0.86}" fill="none" stroke="rgba(20,10,6,0.4)" stroke-width="1.2"/>`,
    `<rect x="${backEdge - padR * 0.5}" y="${top + height * 0.6}" width="${padR}" height="${padR * 3.4}" fill="url(#copper)" stroke="#f3d0b3" stroke-width="0.7"/>`,
    vDim(top + height * 0.16, top + height * 0.86, cx + (dir > 0 ? 150 : -150), `${r1(p.shellDepthMm)} mm deep`),
    hDim(backEdge, frontEdge, top + height * 0.02, `depth ${r1(p.shellDepthMm)} mm`),
    lead(backEdge, top + height * 0.7, cx + (dir > 0 ? 200 : -200), top + height * 0.78, `pad stands ${r1(p.sensorPadDiaMm)} mm proud of the flat back`),
    lead(backEdge + dir * depth * 0.4, top + height * 0.5, cx + (dir > 0 ? 200 : -200), top + height * 0.2, `side band ${r1(p.shellDepthMm - 2 * p.wallMm)} mm wide`),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">ORTHOGRAPHIC · ${side.toUpperCase()} · convex face, flat skin back</text>`,
  ].join("");
  return {
    body,
    note: "The side view is where the pendant's real problem shows: the band is the only place a contact can sit without widening the back.",
  };
}

function pendantPlan(spec: FlagshipSpec, from: "top" | "bottom"): { body: string; note: string } {
  const p = spec.params;
  const scale = 11;
  const cx = W / 2;
  const cy = 420;
  const rx = (p.teardropWidthMm / 2) * scale;
  const ry = (p.shellDepthMm / 2) * scale;
  const bailR = (p.bailBoreMm / 2 + 1) * scale;
  const pads = from === "bottom" && p.sensorCount > 1
    ? Array.from({ length: p.sensorCount }, (_, index) => {
        const x = cx + (-(((p.sensorCount - 1) * p.sensorSpacingMm) / 2) + index * p.sensorSpacingMm) * scale;
        return `<circle cx="${x}" cy="${cy + ry * 0.25}" r="${(p.sensorPadDiaMm / 2) * scale}" fill="none" stroke="rgba(232,228,220,0.55)" stroke-width="0.9" stroke-dasharray="3 3"/>`;
      }).join("")
    : "";
  const body = [
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#copper)" stroke="#f6d3b6" stroke-width="1.1"/>`,
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.84}" ry="${ry * 0.7}" fill="none" stroke="rgba(20,10,6,0.32)" stroke-width="0.9"/>`,
    from === "top" ? `<circle cx="${cx}" cy="${cy - ry - bailR - 2}" r="${bailR}" fill="none" stroke="url(#copper)" stroke-width="3"/>` : "",
    pads,
    hDim(cx - rx, cx + rx, cy + ry + 46, `${r1(p.teardropWidthMm)} mm`),
    vDim(cy - ry, cy + ry, cx + rx + 46, `${r1(p.shellDepthMm)} mm`),
    lead(cx, cy, cx + rx + 70, cy - 40, from === "top" ? "bail coil, brazed" : "pads hidden: dotted"),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">ORTHOGRAPHIC · ${from.toUpperCase()} · plan view of the same shell</text>`,
  ].join("");
  return {
    body,
    note: from === "top" ? "The plan shows how thin the piece is: the depth is a little over a quarter of the width." : "From below, the back plate and its pad row are visible as hidden edges.",
  };
}

function pendantDetail(spec: FlagshipSpec): { body: string; note: string } {
  const p = spec.params;
  const scale = 26;
  const cx = W / 2 - 90;
  const cy = 340;
  const padR = (p.sensorPadDiaMm / 2) * scale;
  const pitchPx = p.sensorSpacingMm * scale;
  const body = [
    `<rect x="70" y="180" width="${W - 140}" height="360" fill="rgba(255,255,255,0.02)" stroke="rgba(232,228,220,0.12)"/>`,
    `<line x1="70" y1="${cy + padR + 30}" x2="${W - 70}" y2="${cy + padR + 30}" stroke="rgba(232,228,220,0.18)" stroke-width="0.8"/>`,
    `<g>${[0, 1, 2].map((index) => {
      const x = cx + (index - 1) * pitchPx;
      return `<circle cx="${x}" cy="${cy}" r="${padR}" fill="url(#copper)" stroke="#f3d0b3" stroke-width="1.2"/>
        <circle cx="${x}" cy="${cy}" r="${padR * 0.55}" fill="#f0c9a4"/>
        <circle cx="${x}" cy="${cy}" r="${padR * 0.2}" fill="#2a150c"/>
        <line x1="${x}" y1="${cy + padR}" x2="${x}" y2="${cy + padR + 30}" stroke="rgba(232,228,220,0.28)" stroke-width="0.7" stroke-dasharray="2 3"/>`;
    }).join("")}</g>`,
    hDim(cx - pitchPx, cx, cy + padR + 74, `${r1(p.sensorSpacingMm)} mm`),
    hDim(cx - padR, cx + padR, cy - padR - 34, `Ø ${r1(p.sensorPadDiaMm)} mm`),
    lead(cx + padR * 0.4, cy - padR * 0.4, cx + pitchPx * 1.6, cy - padR - 90, "gold-plated dome, spring loaded"),
    lead(cx - pitchPx, cy + padR, cx - pitchPx * 1.9, cy + padR + 120, "gasket land 0.6 mm"),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">DETAIL · contact row at 2.5:1 · ${p.sensorCount} pads in the specification</text>`,
  ].join("");
  return {
    body,
    note: "A dry contact is a spring, a dome and a land. Every dimension here is a choice, not a measurement of the original.",
  };
}

/* ---------------------------------- vest ---------------------------------- */

/** The vest outline as a path: shoulders, armhole, side seam, hem. */
function vestOutline(cx: number, top: number, width: number, height: number, scale: number): string {
  const half = (width / 2) * scale;
  const h = height * scale;
  const shoulder = top + h * 0.12;
  return [
    `M ${cx - half * 0.34} ${top}`,
    `C ${cx - half * 0.72} ${top + h * 0.02} ${cx - half} ${shoulder} ${cx - half} ${top + h * 0.34}`,
    `C ${cx - half} ${top + h * 0.62} ${cx - half * 0.92} ${top + h * 0.84} ${cx - half * 0.86} ${top + h}`,
    `L ${cx + half * 0.86} ${top + h}`,
    `C ${cx + half * 0.92} ${top + h * 0.84} ${cx + half} ${top + h * 0.62} ${cx + half} ${top + h * 0.34}`,
    `C ${cx + half} ${shoulder} ${cx + half * 0.72} ${top + h * 0.02} ${cx + half * 0.34} ${top}`,
    `C ${cx + half * 0.22} ${top - h * 0.055} ${cx + half * 0.12} ${top - h * 0.06} ${cx} ${top - h * 0.06}`,
    `C ${cx - half * 0.12} ${top - h * 0.06} ${cx - half * 0.22} ${top - h * 0.055} ${cx - half * 0.34} ${top}`,
    "Z",
  ].join(" ");
}

/** A lattice of web cells: rows of diamonds from the pitch and the strand width. */
function webCells(cx: number, top: number, width: number, height: number, scale: number, pitch: number, strand: number): string {
  const pitchPx = pitch * scale;
  const strandPx = strand * scale;
  const half = (width / 2) * scale;
  const out: string[] = [];
  const rows = Math.max(1, Math.floor((height * scale) / pitchPx));
  const cols = Math.max(1, Math.floor((width * scale) / pitchPx) + 2);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = cx - half + col * pitchPx + (row % 2 ? pitchPx / 2 : 0);
      const y = top + 26 + row * pitchPx * 0.86;
      const rx = (pitchPx - strandPx) / 2;
      const ry = (pitchPx * 0.86 - strandPx) / 2;
      if (rx < 1.6 || ry < 1.6) continue;
      out.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#0a0b0d" stroke="rgba(23,138,99,0.5)" stroke-width="0.8"/>`);
    }
  }
  return out.join("");
}

function vestFront(spec: FlagshipSpec, placement: PlacementDiagram, rear: boolean): { body: string; note: string } {
  const p = spec.params;
  /* One panel is about half the circumference. */
  const scale = 0.92;
  const panelWidth = p.torsoCircumferenceMm / 2;
  const cx = W / 2;
  const top = 150;
  const height = p.vestLengthMm;
  const path = vestOutline(cx, top, panelWidth, height, scale);
  const frontCount = Math.ceil(p.nodeCount * 0.6);
  const nodes = placement.items
    .filter((item) => item.id !== "pl-core" && item.name.includes(rear ? "back" : "front"))
    .map((item) => {
      const x = cx + item.xMm * scale;
      const y = top + height * (rear ? 0.62 : 0.42) + item.yMm * scale;
      return `<g><circle cx="${x}" cy="${y}" r="${(item.diaMm / 2) * scale + 2.5}" fill="rgba(5,40,28,0.9)" stroke="rgba(185,255,216,0.5)" stroke-width="1"/>
        <circle cx="${x}" cy="${y}" r="${(item.diaMm / 2) * scale}" fill="url(#gel)" stroke="rgba(255,255,255,0.25)" stroke-width="0.7"/>
        <circle cx="${x}" cy="${y}" r="${(item.diaMm / 2) * scale * 0.32}" fill="#0d3a2a"/></g>`;
    })
    .join("");
  const core = rear
    ? ""
    : `<g><circle cx="${cx}" cy="${top + height * 0.34}" r="${(p.coreNodeDiaMm / 2) * scale}" fill="rgba(5,40,28,0.94)" stroke="rgba(185,255,216,0.7)" stroke-width="1.6"/>
       <circle cx="${cx}" cy="${top + height * 0.34}" r="${(p.coreNodeDiaMm / 2) * scale * 0.62}" fill="url(#gel)"/>
       <circle cx="${cx}" cy="${top + height * 0.34}" r="${(p.nodeDiaMm / 5) * scale}" fill="#0b2f22"/></g>`;
  const closures = Array.from({ length: p.closureCount / 2 }, (_, index) => {
    const y = top + height * (0.42 + index * 0.16);
    return `<g><rect x="${cx - (panelWidth / 2) * scale - 7}" y="${y}" width="14" height="22" rx="3" fill="#2b2f33" stroke="rgba(232,228,220,0.4)"/>
      <rect x="${cx + (panelWidth / 2) * scale - 7}" y="${y}" width="14" height="22" rx="3" fill="#2b2f33" stroke="rgba(232,228,220,0.4)"/></g>`;
  }).join("");
  const body = [
    `<path d="${path}" fill="url(#gel)" stroke="rgba(185,255,216,0.85)" stroke-width="1.2"/>`,
    webCells(cx, top, panelWidth, height, scale, p.webPitchMm, p.strandWidthMm),
    core,
    nodes,
    closures,
    /* armhole and neck as construction arcs */
    `<path d="M ${cx - (panelWidth / 2) * scale * 0.82} ${top + height * 0.16} C ${cx - (panelWidth / 2) * scale * 0.9} ${top + height * 0.26} ${cx - (panelWidth / 2) * scale * 0.9} ${top + height * 0.34} ${cx - (panelWidth / 2) * scale * 0.8} ${top + height * 0.5}" fill="none" stroke="rgba(232,228,220,0.3)" stroke-width="0.8" stroke-dasharray="5 4"/>`,
    hDim(cx - (panelWidth / 2) * scale, cx + (panelWidth / 2) * scale, top + height * scale + 42, `panel ${r1(panelWidth)} mm of ${r1(p.torsoCircumferenceMm)} mm circumference`),
    vDim(top - height * 0.06 * scale, top + height * scale, cx - (panelWidth / 2) * scale - 34, `${r1(height)} mm drop`),
    lead(cx + (p.coreNodeDiaMm / 2) * scale, top + height * 0.34, cx + (panelWidth / 2) * scale + 40, top + height * 0.3, rear ? "" : `core dock Ø ${p.coreNodeDiaMm} mm`),
    lead(cx - (panelWidth / 2) * scale, top + height * 0.5, cx + (panelWidth / 2) * scale + 40, top + height * 0.56, `${p.closureCount} closures, 2 per side`),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">ORTHOGRAPHIC · ${rear ? "REAR" : "FRONT"} · ${p.nodeCount} nodes, ${p.ledZones} LED zones, ${p.hapticCount} haptics</text>`,
  ].join("");
  return {
    body,
    note: rear
      ? `The back is the same web at the same pitch, with ${p.nodeCount - frontCount} nodes and no core dock.`
      : `The front carries the core dock and ${frontCount} nodes on a ${p.webPitchMm} mm web. The cell count of ${p.nodeCount} is an assumption.`,
  };
}

function vestProfile(spec: FlagshipSpec, side: "left" | "right"): { body: string; note: string } {
  const p = spec.params;
  const scale = 0.62;
  const cx = W / 2;
  const top = 170;
  const height = p.vestLengthMm * scale;
  const depth = (p.torsoCircumferenceMm / 2 / Math.PI) * 2 * scale;
  const thickness = p.gelThicknessMm * 4;
  const body = [
    `<path d="M ${cx - depth * 0.4} ${top} C ${cx - depth * 0.52} ${top + height * 0.3} ${cx - depth * 0.5} ${top + height * 0.7} ${cx - depth * 0.44} ${top + height}
      L ${cx + depth * 0.44} ${top + height} C ${cx + depth * 0.5} ${top + height * 0.7} ${cx + depth * 0.52} ${top + height * 0.3} ${cx + depth * 0.4} ${top} Z"
      fill="none" stroke="rgba(232,228,220,0.5)" stroke-width="1.2"/>`,
    `<path d="M ${cx - depth * 0.4} ${top + height * 0.1} C ${cx - depth * 0.5} ${top + height * 0.4} ${cx - depth * 0.48} ${top + height * 0.7} ${cx - depth * 0.43} ${top + height * 0.96}" fill="none" stroke="url(#gel)" stroke-width="${thickness}" stroke-linecap="round" opacity="0.9"/>`,
    hDim(cx - depth * 0.44, cx + depth * 0.44, top + height + 42, `${r1(p.torsoCircumferenceMm / Math.PI)} mm across`),
    vDim(top, top + height, cx + depth * 0.5 + 44, `${r1(p.vestLengthMm)} mm drop`),
    lead(cx - depth * 0.48, top + height * 0.5, cx + depth * 0.5 + 40, top + height * 0.2, `gel ${p.gelThicknessMm} mm on a ${p.torsoCircumferenceMm} mm girth`),
    lead(cx + depth * 0.44, top + height * 0.8, cx - depth * 0.52 - 40, top + height * 0.86, "hem sits 90 mm below the waist"),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">ORTHOGRAPHIC · ${side.toUpperCase()} · the gel is a skin, not a panel</text>`,
  ].join("");
  return {
    body,
    note: "The profile is the honest view of a gel vest: the thickness is small, and the fit has to come from the web's tension.",
  };
}

function vestPlan(spec: FlagshipSpec, from: "top" | "bottom"): { body: string; note: string } {
  const p = spec.params;
  const cx = W / 2;
  const cy = 430;
  const rx = 250;
  const ry = from === "top" ? 68 : 92;
  const neck = rx * 0.34;
  const body = [
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#gel)" stroke="rgba(185,255,216,0.8)" stroke-width="1.2"/>`,
    from === "top"
      ? `<ellipse cx="${cx}" cy="${cy}" rx="${neck}" ry="${neck * 0.42}" fill="#0a0b0d" stroke="rgba(232,228,220,0.45)" stroke-width="1"/>`
      : `<ellipse cx="${cx}" cy="${cy}" rx="${neck * 0.8}" ry="${neck * 0.3}" fill="none" stroke="rgba(232,228,220,0.35)" stroke-width="0.9" stroke-dasharray="4 4"/>`,
    from === "bottom"
      ? Array.from({ length: p.closureCount / 2 }, (_, index) => `<circle cx="${cx - rx + 12}" cy="${cy - 30 + index * 60}" r="6" fill="#2b2f33" stroke="rgba(232,228,220,0.5)"/><circle cx="${cx + rx - 12}" cy="${cy - 30 + index * 60}" r="6" fill="#2b2f33" stroke="rgba(232,228,220,0.5)"/>`).join("")
      : "",
    hDim(cx - rx, cx + rx, cy + ry + 52, from === "top" ? `shoulder span ${r1(rx * 2)} mm` : `hem ${r1(p.torsoCircumferenceMm)} mm circumference`),
    vDim(cy - ry, cy + ry, cx + rx + 46, `${r1(ry * 2)} mm`),
    lead(cx, cy, cx + rx + 66, cy - 60, from === "top" ? `neck opening Ø ${r1(neck * 2)} mm` : "hem is open: no band"),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">ORTHOGRAPHIC · ${from.toUpperCase()} · plan through the torso</text>`,
  ].join("");
  return {
    body,
    note: from === "top" ? "The shoulder plan shows why a vest needs two closures per side: the neck hole is wide, so the load is carried at the sides." : "The hem plan gives the girth the fit is built around.",
  };
}

function vestDetail(spec: FlagshipSpec): { body: string; note: string } {
  const p = spec.params;
  const cx = W / 2 - 120;
  const cy = 340;
  const coreR = (p.coreNodeDiaMm / 2) * 2.1;
  const nodeR = (p.nodeDiaMm / 2) * 4.4;
  const body = [
    `<rect x="60" y="170" width="${W - 120}" height="380" fill="rgba(255,255,255,0.02)" stroke="rgba(232,228,220,0.12)"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${coreR}" fill="rgba(5,40,28,0.95)" stroke="rgba(185,255,216,0.8)" stroke-width="1.6"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${coreR * 0.66}" fill="url(#gel)"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${coreR * 0.18}" fill="#0b2f22"/>`,
    Array.from({ length: 6 }, (_, index) => {
      const angle = (index / 6) * Math.PI * 2;
      return `<circle cx="${cx + Math.cos(angle) * coreR * 0.86}" cy="${cy + Math.sin(angle) * coreR * 0.86}" r="4" fill="#f0c9a4"/>`;
    }).join(""),
    `<circle cx="${cx + coreR + nodeR + 40}" cy="${cy}" r="${nodeR}" fill="rgba(5,40,28,0.95)" stroke="rgba(185,255,216,0.7)" stroke-width="1.4"/>`,
    `<circle cx="${cx + coreR + nodeR + 40}" cy="${cy}" r="${nodeR * 0.5}" fill="url(#gel)"/>`,
    hDim(cx - coreR, cx + coreR, cy + coreR + 44, `core Ø ${p.coreNodeDiaMm} mm`),
    hDim(cx + coreR + nodeR * 2 + 40 - nodeR, cx + coreR + nodeR * 2 + 40 + nodeR, cy + coreR + 44, `node Ø ${p.nodeDiaMm} mm`),
    lead(cx + coreR * 0.86, cy, cx + coreR + 30, cy - coreR - 40, "six pogo contacts, magnetic ring"),
    lead(cx + coreR + nodeR + 40, cy + nodeR, cx + coreR + nodeR + 80, cy + coreR + 90, "gold skin contacts, two per node"),
    `<text x="34" y="${H - 110}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">DETAIL · core dock and node at 2:1 · ${p.nodeCount} nodes in the specification</text>`,
  ].join("");
  return {
    body,
    note: "The dock is a proposal: six pogo pins and a magnetic ring are the workshop's answer to 'removable', not an observation.",
  };
}

/* ------------------------- exploded, section, placement ------------------- */

function explodedSheet(spec: FlagshipSpec, pkg: EngineeringPackage): string {
  const bias = spec.id === "eeg-pendant" ? 74 : 62;
  const parts = pkg.exploded;
  const body = parts
    .map((stage, index) => {
      const y = 170 + index * bias;
      const x = 170 + (index % 2 === 0 ? -14 : 14);
      const w = 210;
      const h = 42;
      return `<g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="rgba(255,255,255,0.05)" stroke="rgba(232,228,220,${index === 0 ? 0.5 : 0.26})" stroke-width="1"/>
        <text x="${x + 10}" y="${y + 18}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="11.5" font-weight="600">${stage.order}. ${stage.name}</text>
        <text x="${x + 10}" y="${y + 32}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="9.5">${stage.parts.join(" · ")} · ${stage.timeMin} min</text>
        <line x1="${x + w}" y1="${y + h / 2}" x2="${x + w + 40}" y2="${y + h / 2 + (index % 2 ? 8 : -8)}" stroke="rgba(232,228,220,0.24)" stroke-dasharray="3 4"/>
        <text x="${x + w + 46}" y="${y + h / 2 + (index % 2 ? 12 : -4)}" fill="rgba(232,228,220,0.7)" font-family="ui-monospace, monospace" font-size="9.5">${stage.operation.slice(0, 44)}${stage.operation.length > 44 ? "…" : ""}</text>
      </g>`;
    })
    .join("");
  return sheet(
    "Exploded assembly",
    `${pkg.bom.length} parts · ${pkg.exploded.length} stages · ${pkg.exploded.reduce((sum, stage) => sum + stage.timeMin, 0)} min of assembly`,
    `${spec.title} · v${spec.version} · ${spec.hash}`,
    body +
      hDim(170, 170 + bias, 170 + parts.length * bias + 40, `stage pitch ${bias} mm`) +
      `<text x="34" y="${H - 148}" fill="rgba(232,228,220,0.7)" font-family="ui-monospace, monospace" font-size="10.5">BUILD ORDER 1 → ${parts.length} · ${parts.reduce((sum, stage) => sum + stage.timeMin, 0)} min · ${pkg.bom.reduce((sum, line) => sum + line.qty, 0)} parts before assemblies</text>` +
      `<text x="34" y="${H - 130}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">The order is a proposal: it is how the parts can be reached, not how they are cheapest to assemble.</text>`,
    "Exploded stack from the bill of materials; no perspective and no render.",
  );
}

function sectionSheet(spec: FlagshipSpec, section: CrossSection): string {
  const x = 200;
  const top = 220;
  const rowH = 54;
  const scale = 26;
  const body = [
    ...section.layers.map((layer, index) => {
      const y = top + index * rowH;
      const h = Math.max(10, layer.thicknessMm * scale);
      return `<g>${hatching(x, y, 300, h, index % 2 ? "url(#hatch)" : "url(#hatch2)")}
        <text x="${x + 310}" y="${y + h / 2 + 3}" fill="${INK}" font-family="ui-sans-serif, system-ui" font-size="11">${layer.name}</text>
        <text x="${x + 310}" y="${y + h / 2 + 17}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="9.5">${layer.part} · ${r1(layer.thicknessMm)} mm ± ${layer.toleranceMm}</text>
        <line x1="${x - 6}" y1="${y}" x2="${x}" y2="${y}" stroke="rgba(232,228,220,0.3)"/></g>`;
    }),
    `<line x1="${x - 20}" y1="${top}" x2="${x - 20}" y2="${top + 300}" stroke="rgba(232,228,220,0.5)" stroke-width="1"/>`,
    vDim(top, top + 300, x - 34, `${section.availableMm} mm available`),
    `<text x="${x}" y="${top - 26}" fill="rgba(232,228,220,0.7)" font-family="ui-monospace, monospace" font-size="10.5">STACK ${section.stackMm} mm ${section.fits ? "≤" : ">"} AVAILABLE ${section.availableMm} mm → ${section.fits ? "FITS" : "DOES NOT FIT"}</text>`,
    `<text x="34" y="${H - 130}" fill="rgba(232,228,220,0.7)" font-family="ui-monospace, monospace" font-size="10">${section.cut}</text>`,
  ].join("");
  return sheet(
    "Cross-section",
    section.fits ? `Fits: ${section.slackMm} mm spare` : `Does not fit: ${Math.abs(section.slackMm)} mm over`,
    `${spec.title} · v${spec.version} · ${spec.hash}`,
    body,
    section.note,
  );
}

function placementSheet(spec: FlagshipSpec, placement: PlacementDiagram): string {
  const cx = W / 2;
  const cy = 400;
  const maxR = Math.max(...placement.items.map((item) => Math.max(Math.abs(item.xMm), Math.abs(item.yMm)) + item.diaMm / 2), 1);
  const scale = Math.min(230 / maxR, 6);
  const body = [
    `<line x1="${cx - 260}" y1="${cy}" x2="${cx + 260}" y2="${cy}" stroke="rgba(232,228,220,0.22)" stroke-width="0.8"/>`,
    `<line x1="${cx}" y1="${cy - 220}" x2="${cx}" y2="${cy + 220}" stroke="rgba(232,228,220,0.22)" stroke-width="0.8"/>`,
    ...placement.items.map((item) => {
      const x = cx + item.xMm * scale;
      const y = cy - item.yMm * scale;
      const r = Math.max(4, (item.diaMm / 2) * scale);
      const isCore = item.id.startsWith("pl-core") || item.id.startsWith("pl-node") === false && placement.items.length > 0 && item.diaMm === Math.max(...placement.items.map((entry) => entry.diaMm));
      return `<g><circle cx="${x}" cy="${y}" r="${r}" fill="${isCore ? "rgba(255,176,58,0.28)" : "rgba(125,211,252,0.22)"}" stroke="${isCore ? "rgba(255,176,58,0.8)" : "rgba(125,211,252,0.7)"}" stroke-width="1.2"/>
        <text x="${x}" y="${y + 3}" fill="rgba(232,228,220,0.8)" font-family="ui-monospace, monospace" font-size="8" text-anchor="middle">${item.name.replace(/[^0-9]/g, "") || "C"}</text></g>`;
    }),
    hDim(cx - 230, cx + 230, cy + 240, `map width ${r1(460 / scale)} mm`),
    `<text x="34" y="${H - 148}" fill="rgba(232,228,220,0.72)" font-family="ui-monospace, monospace" font-size="10.5">REQUIRED CLEARANCE ${placement.requiredClearanceMm} mm · MEASURED ${placement.measuredClearanceMm} mm → ${placement.fits ? "CLEARS" : "CROWDS"}</text>`,
    `<text x="34" y="${H - 130}" fill="${DIM}" font-family="ui-monospace, monospace" font-size="10">${placement.plane}</text>`,
  ].join("");
  return sheet("Component placement", `${placement.items.length} items · ${placement.fits ? "clears" : "does not clear"}`, `${spec.title} · v${spec.version} · ${spec.hash}`, body, placement.note);
}

/* --------------------------------- factory -------------------------------- */

const PENDANT_VIEWS: Array<{ id: DevViewId; label: string; reconstruction: boolean }> = [
  { id: "front", label: "Front", reconstruction: true },
  { id: "rear", label: "Rear", reconstruction: true },
  { id: "left", label: "Left", reconstruction: true },
  { id: "right", label: "Right", reconstruction: true },
  { id: "profile", label: "Side profile", reconstruction: true },
  { id: "top", label: "Top", reconstruction: true },
  { id: "bottom", label: "Bottom", reconstruction: true },
  { id: "detail", label: "Contact detail", reconstruction: true },
  { id: "exploded", label: "Exploded assembly", reconstruction: false },
  { id: "section", label: "Cross-section", reconstruction: false },
  { id: "placement", label: "Placement map", reconstruction: false },
];

export function developmentViews(id: FlagshipId): Array<{ id: DevViewId; label: string; reconstruction: boolean }> {
  return PENDANT_VIEWS.map((view) => ({ ...view, label: id === "slime-vest" && view.id === "detail" ? "Core and node detail" : view.label }));
}

/**
 * Every sheet for one specification. The engineering package is passed in
 * so the exploded, section and placement sheets come from the same numbers
 * the package reports, not from a second calculation.
 */
export function developmentDrawings(spec: FlagshipSpec, pkg: EngineeringPackage): DevDrawing[] {
  const pendant = spec.id === "eeg-pendant";
  const out: DevDrawing[] = [];
  const push = (view: DevViewId, label: string, svg: string, note: string, reconstruction: boolean, geometryIds: string[]) => {
    out.push({
      devView: view,
      reconstruction,
      view: view === "rear" ? "back" : view === "left" || view === "right" || view === "profile" ? "side" : view === "top" ? "top" : view === "detail" ? "detail" : view === "bottom" ? "alternate" : "front",
      viewLabel: label,
      variant: view,
      variantLabel: label,
      configuration: `h1-37-${view}`,
      configurationLabel: label,
      kind: "flat",
      svg,
      width: W,
      height: H,
      geometry: geometryFor(spec, geometryIds),
      note,
      hash: hash(svg),
    });
  };

  const right = `${spec.title} · v${spec.version} · ${spec.hash}`;
  const subtitle = pendant ? "Reconstruction · eight views, one parameter set" : "Reconstruction · eight views, one garment";

  if (pendant) {
    const front = pendantFront(spec);
    push("front", "Front", sheet("Front elevation", subtitle, right, front.body, front.note), front.note, true, ["q-teardrop", "q-display"]);
    const rear = pendantRear(spec, pkg.placement);
    push("rear", "Rear", sheet("Rear elevation", subtitle, right, rear.body, rear.note), rear.note, true, ["q-sensor-span", "q-contact-area"]);
    for (const side of ["left", "right"] as const) {
      const view = pendantProfile(spec, side);
      push(side, side === "left" ? "Left" : "Right", sheet(`${side} elevation`, subtitle, right, view.body, view.note), view.note, true, ["q-teardrop", "q-wall"]);
    }
    const profile = pendantProfile(spec, "right");
    push("profile", "Side profile", sheet("Side profile", subtitle, right, profile.body, profile.note), profile.note, true, ["q-teardrop", "q-wall"]);
    for (const plan of ["top", "bottom"] as const) {
      const view = pendantPlan(spec, plan);
      push(plan, plan === "top" ? "Top" : "Bottom", sheet(`${plan} plan`, subtitle, right, view.body, view.note), view.note, true, ["q-teardrop", "q-sensor-span"]);
    }
    const detail = pendantDetail(spec);
    push("detail", "Contact detail", sheet("Contact detail", "Detail of the dry-contact row", right, detail.body, detail.note), detail.note, true, ["q-sensor-span", "q-contact-area"]);
  } else {
    const front = vestFront(spec, pkg.placement, false);
    push("front", "Front", sheet("Front elevation", subtitle, right, front.body, front.note), front.note, true, ["q-vest-area", "q-cells"]);
    const rear = vestFront(spec, pkg.placement, true);
    push("rear", "Rear", sheet("Rear elevation", subtitle, right, rear.body, rear.note), rear.note, true, ["q-vest-area", "q-open-area"]);
    for (const side of ["left", "right"] as const) {
      const view = vestProfile(spec, side);
      push(side, side === "left" ? "Left" : "Right", sheet(`${side} elevation`, subtitle, right, view.body, view.note), view.note, true, ["q-vest-area", "q-open-area"]);
    }
    const profile = vestProfile(spec, "right");
    push("profile", "Side profile", sheet("Side profile", subtitle, right, profile.body, profile.note), profile.note, true, ["q-vest-area", "q-open-area"]);
    for (const plan of ["top", "bottom"] as const) {
      const view = vestPlan(spec, plan);
      push(plan, plan === "top" ? "Top" : "Bottom", sheet(`${plan} plan`, subtitle, right, view.body, view.note), view.note, true, ["q-vest-area", "q-core-node"]);
    }
    const detail = vestDetail(spec);
    push("detail", "Core and node detail", sheet("Core and node detail", "Dock and node at 2:1", right, detail.body, detail.note), detail.note, true, ["q-core-node", "q-states"]);
  }

  push("exploded", "Exploded assembly", explodedSheet(spec, pkg), "Build order from the bill of materials.", false, ["q-mass", "q-total-mass"]);
  push("section", "Cross-section", sectionSheet(spec, pkg.section), pkg.section.note, false, ["q-wall", "q-cavity", "q-teardrop"]);
  push("placement", "Placement map", placementSheet(spec, pkg.placement), pkg.placement.note, false, ["q-sensor-span", "q-core-node"]);

  return out;
}
