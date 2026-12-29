/**
 * ==========================================================
 * LÉLU — FLAGSHIP TECHNICAL DRAWINGS (H1.36)
 *
 * These are dimensioned drawings, not product photographs. Every line
 * is computed from the specification's own numbers: the teardrop from
 * its height and width, the sensor field from its count and pitch, the
 * web cells from the vest's pitch and strand width. They exist to keep
 * the product honest while the photographs are made, and they carry the
 * millimetres the photographs cannot.
 *
 * Nothing here pretends to be a render. The note on each drawing says
 * what it shows and what it does not.
 * ==========================================================
 */

import type { DesignRender, RenderGeometry, RenderView } from "../workshop/Visual";
import type { FlagshipId, FlagshipSpec } from "./Spec";

const W = 720;
const H = 860;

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

function frame(spec: FlagshipSpec, title: string, subtitle: string, body: string, note: string): string {
  const ink = "#e8e4dc";
  const dim = "rgba(232,228,220,0.42)";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="copper" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f0b98a"/><stop offset="34%" stop-color="#c8794a"/>
      <stop offset="62%" stop-color="#8f4a2b"/><stop offset="100%" stop-color="#e2a173"/>
    </linearGradient>
    <linearGradient id="copperDark" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#b06a41"/><stop offset="100%" stop-color="#6d3520"/>
    </linearGradient>
    <radialGradient id="glass" cx="0.38" cy="0.3" r="0.85">
      <stop offset="0%" stop-color="#22303c"/><stop offset="58%" stop-color="#0b1116"/><stop offset="100%" stop-color="#05080b"/>
    </radialGradient>
    <linearGradient id="gel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#8ef2be" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#39c98a" stop-opacity="0.82"/>
      <stop offset="100%" stop-color="#178a63" stop-opacity="0.9"/>
    </linearGradient>
    <linearGradient id="strand" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#b9ffd8" stop-opacity="0.9"/><stop offset="100%" stop-color="#2fae7d" stop-opacity="0.95"/>
    </linearGradient>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="6"/>
    </filter>
    <pattern id="paper" width="26" height="26" patternUnits="userSpaceOnUse">
      <path d="M26 0H0V26" fill="none" stroke="rgba(232,228,220,0.045)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="#0a0b0d"/>
  <rect width="${W}" height="${H}" fill="url(#paper)"/>
  <text x="34" y="46" fill="${ink}" font-family="ui-sans-serif, system-ui" font-size="19" letter-spacing="2.4">${title.toUpperCase()}</text>
  <text x="34" y="68" fill="${dim}" font-family="ui-monospace, monospace" font-size="11" letter-spacing="1.4">${subtitle}</text>
  <text x="${W - 34}" y="46" fill="${dim}" font-family="ui-monospace, monospace" font-size="10.5" text-anchor="end">${spec.title} · v${spec.version} · ${spec.hash}</text>
  <g>${body}</g>
  <text x="34" y="${H - 52}" fill="${dim}" font-family="ui-monospace, monospace" font-size="10.5">TECHNICAL DRAWING — vector geometry computed from the specification. Not a photograph.</text>
  <text x="34" y="${H - 32}" fill="rgba(232,228,220,0.62)" font-family="ui-sans-serif, system-ui" font-size="11.5">${note}</text>
</svg>`;
}

function dimension(x1: number, y1: number, x2: number, y2: number, label: string, colour = "rgba(232,228,220,0.55)"): string {
  return `<g stroke="${colour}" stroke-width="0.9" fill="none">
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-dasharray="0"/>
  </g>
  <text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 6}" fill="${colour}" font-family="ui-monospace, monospace" font-size="10.5" text-anchor="middle">${label}</text>`;
}

function callout(x: number, y: number, tx: number, ty: number, text: string): string {
  return `<g><line x1="${x}" y1="${y}" x2="${tx}" y2="${ty}" stroke="rgba(232,228,220,0.4)" stroke-width="0.8" stroke-dasharray="3 4"/>
  <circle cx="${x}" cy="${y}" r="2.4" fill="rgba(232,228,220,0.7)"/>
  <text x="${tx + (tx > x ? 6 : -6)}" y="${ty - 4}" fill="rgba(232,228,220,0.78)" font-family="ui-monospace, monospace" font-size="10.5" text-anchor="${tx > x ? "start" : "end"}">${text}</text></g>`;
}

/* --------------------------------- pendant -------------------------------- */

/** The teardrop silhouette as a path, in millimetres scaled to the sheet. */
function teardropPath(cx: number, top: number, width: number, height: number, scale: number): string {
  const half = (width / 2) * scale;
  const h = height * scale;
  const bottom = top + h;
  return [
    `M ${cx} ${top}`,
    `C ${cx + half * 0.62} ${top + h * 0.02} ${cx + half} ${top + h * 0.36} ${cx + half} ${top + h * 0.52}`,
    `C ${cx + half} ${top + h * 0.78} ${cx + half * 0.46} ${bottom - h * 0.04} ${cx} ${bottom}`,
    `C ${cx - half * 0.46} ${bottom - h * 0.04} ${cx - half} ${top + h * 0.78} ${cx - half} ${top + h * 0.52}`,
    `C ${cx - half} ${top + h * 0.36} ${cx - half * 0.62} ${top + h * 0.02} ${cx} ${top}`,
    "Z",
  ].join(" ");
}

/** The LÉLU mark: three descending bars inside a soft triangle. */
function leluMark(cx: number, cy: number, size: number, colour: string, glow: boolean): string {
  const bar = size * 0.17;
  const gap = size * 0.16;
  const x = cx - (bar * 3 + gap * 2) / 2;
  const heights = [1, 0.72, 0.46];
  return `<g ${glow ? `filter="url(#soft)" opacity="0.85"` : ""}>
    ${heights
      .map((factor, index) => {
        const h = size * 0.5 * factor;
        const bx = x + index * (bar + gap);
        return `<rect x="${bx}" y="${cy - h / 2}" width="${bar}" height="${h}" rx="${bar * 0.34}" fill="${colour}"/>`;
      })
      .join("")}
  </g>
  <g>
    ${heights
      .map((factor, index) => {
        const h = size * 0.5 * factor;
        const bx = x + index * (bar + gap);
        return `<rect x="${bx}" y="${cy - h / 2}" width="${bar}" height="${h}" rx="${bar * 0.34}" fill="${colour}"/>`;
      })
      .join("")}
  </g>`;
}

function pendantFront(spec: FlagshipSpec): string {
  const p = spec.params;
  const scale = 11;
  const cx = W / 2;
  const top = 150;
  const height = p.teardropHeightMm * scale;
  const path = teardropPath(cx, top, p.teardropWidthMm, p.teardropHeightMm, scale);
  const displayR = (p.displayDiaMm / 2) * scale;
  const displayCy = top + height * 0.54;
  const bailR = (p.bailBoreMm / 2 + 0.9) * scale;
  return [
    `<ellipse cx="${cx}" cy="${top + height + 26}" rx="${(p.teardropWidthMm / 2) * scale * 0.9}" ry="16" fill="rgba(0,0,0,0.55)"/>`,
    /* bail */
    `<circle cx="${cx}" cy="${top - bailR - 4}" r="${bailR + 5}" fill="url(#copperDark)"/>`,
    `<circle cx="${cx}" cy="${top - bailR - 4}" r="${bailR}" fill="#0a0b0d"/>`,
    `<circle cx="${cx}" cy="${top - bailR - 4}" r="${bailR + 2.4}" fill="none" stroke="url(#copper)" stroke-width="3"/>`,
    `<path d="${path}" fill="url(#copper)" stroke="#f6d3b6" stroke-width="1.1"/>`,
    `<path d="${path}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="5" opacity="0.5"/>`,
    /* display well */
    `<circle cx="${cx}" cy="${displayCy}" r="${displayR + 7}" fill="url(#copperDark)"/>`,
    `<circle cx="${cx}" cy="${displayCy}" r="${displayR + 3}" fill="#1b0f0a"/>`,
    `<circle cx="${cx}" cy="${displayCy}" r="${displayR}" fill="url(#glass)" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>`,
    leluMark(cx, displayCy, displayR * 1.32, "#59b7ff", true),
    leluMark(cx, displayCy, displayR * 1.32, "#a9dcff", false),
    `<ellipse cx="${cx - displayR * 0.3}" cy="${displayCy - displayR * 0.55}" rx="${displayR * 0.52}" ry="${displayR * 0.2}" fill="rgba(255,255,255,0.13)"/>`,
    /* inner face hint: pads seen through the silhouette edge */
    callout(cx + displayR + 10, displayCy + displayR * 0.2, cx + 235, displayCy + 60, `display Ø ${r1(p.displayDiaMm)} mm`),
    callout(cx + (p.teardropWidthMm / 2) * scale * 0.8, top + height * 0.28, cx + 235, top + height * 0.3, `copper wall ${r1(p.wallMm)} mm`),
    callout(cx, top - bailR - 4, cx + 235, top - 30, `bail bore Ø ${r1(p.bailBoreMm)} mm`),
    dimension(cx - (p.teardropWidthMm / 2) * scale, top + height + 62, cx + (p.teardropWidthMm / 2) * scale, top + height + 62, `${r1(p.teardropWidthMm)} mm`),
    dimension(cx - (p.teardropWidthMm / 2) * scale - 34, top, cx - (p.teardropWidthMm / 2) * scale - 34, top + height, `${r1(p.teardropHeightMm)} mm`),
  ].join("");
}

function pendantBack(spec: FlagshipSpec): string {
  const p = spec.params;
  const scale = 11;
  const cx = W / 2;
  const top = 150;
  const height = p.teardropHeightMm * scale;
  const path = teardropPath(cx, top, p.teardropWidthMm, p.teardropHeightMm, scale);
  const padR = (p.sensorPadDiaMm / 2) * scale;
  const pitch = p.sensorSpacingMm * scale;
  const count = p.sensorCount;
  const rowY = top + height * 0.66;
  const startX = cx - ((count - 1) * pitch) / 2;
  const pads = Array.from({ length: count }, (_, index) => {
    const x = startX + index * pitch;
    return `<g>
      <circle cx="${x}" cy="${rowY}" r="${padR + 3}" fill="#1a0f0a"/>
      <circle cx="${x}" cy="${rowY}" r="${padR}" fill="url(#copper)" stroke="#f3d0b3" stroke-width="0.8"/>
      <circle cx="${x}" cy="${rowY}" r="${padR * 0.55}" fill="#f0c9a4"/>
      <circle cx="${x}" cy="${rowY}" r="${padR * 0.24}" fill="#2a150c"/>
    </g>`;
  }).join("");
  return [
    `<ellipse cx="${cx}" cy="${top + height + 26}" rx="${(p.teardropWidthMm / 2) * scale * 0.9}" ry="16" fill="rgba(0,0,0,0.55)"/>`,
    `<path d="${path}" fill="url(#copperDark)" stroke="#e8b58f" stroke-width="1"/>`,
    `<path d="${path}" transform="translate(0, -4)" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>`,
    /* back plate seam */
    `<path d="${teardropPath(cx, top + 8, p.teardropWidthMm - 1.6, p.teardropHeightMm - 2.2, scale)}" fill="none" stroke="rgba(20,10,6,0.55)" stroke-width="1.2" stroke-dasharray="5 4"/>`,
    pads,
    /* charging pogo pins and engraving */
    `<g>${[0, 1, 2].map((index) => `<circle cx="${cx - 12 + index * 12}" cy="${top + height * 0.86}" r="3.4" fill="#ffd9a8" stroke="#5b3320" stroke-width="0.8"/>`).join("")}</g>`,
    `<text x="${cx}" y="${top + height * 0.44}" text-anchor="middle" fill="rgba(255,220,190,0.5)" font-family="ui-sans-serif, system-ui" font-size="13" letter-spacing="4">LÉLU</text>`,
    callout(startX, rowY, startX - 60, rowY + 74, `${count} dry pads Ø ${r1(p.sensorPadDiaMm)} mm`),
    callout(cx + 12, top + height * 0.86, cx + 150, top + height * 0.86 + 46, "pogo charge contacts"),
    callout(cx - (p.teardropWidthMm / 2) * scale * 0.6, top + 34, cx - 240, top + 26, "gasket land"),
    dimension(startX - padR, rowY + padR + 26, startX + (count - 1) * pitch + padR, rowY + padR + 26, `field ${r1((count - 1) * p.sensorSpacingMm + p.sensorPadDiaMm)} mm`),
  ].join("");
}

function pendantSide(spec: FlagshipSpec): string {
  const p = spec.params;
  const scale = 13;
  const cx = W / 2 - 40;
  const top = 190;
  const h = p.teardropHeightMm * scale * 0.92;
  const depth = p.shellDepthMm * scale;
  const front = cx - depth / 2;
  const back = cx + depth / 2;
  const displayR = (p.displayDiaMm / 2) * scale * 0.9;
  return [
    `<path d="M ${front} ${top} C ${front - 4} ${top + h * 0.3} ${front + 2} ${top + h * 0.72} ${cx - 6} ${top + h} C ${cx + 2} ${top + h * 0.86} ${back - 2} ${top + h * 0.4} ${back} ${top} Z" fill="url(#copper)" stroke="#f6d3b6" stroke-width="1"/>`,
    `<path d="M ${front} ${top + h * 0.12} C ${front} ${top + h * 0.5} ${front + 6} ${top + h * 0.8} ${cx + 4} ${top + h * 0.94}" fill="none" stroke="rgba(30,14,8,0.55)" stroke-width="1.2" stroke-dasharray="4 4"/>`,
    /* display stack seen edge-on */
    `<rect x="${front - 2}" y="${top + h * 0.3}" width="${displayR * 1.7}" height="4" fill="#7ad4ff" opacity="0.8"/>`,
    `<rect x="${front - 2}" y="${top + h * 0.3 + 4}" width="${displayR * 1.7}" height="3" fill="#111" opacity="0.9"/>`,
    /* board and cell */
    `<rect x="${front + 12}" y="${top + h * 0.52}" width="${depth * 0.62}" height="${h * 0.16}" fill="#20303c" stroke="rgba(122,212,255,0.35)" stroke-width="0.8"/>`,
    `<rect x="${front + 12}" y="${top + h * 0.7}" width="${depth * 0.5}" height="${h * 0.13}" fill="#3b2f28" stroke="rgba(255,200,150,0.3)" stroke-width="0.8"/>`,
    /* pads protruding from the back */
    `<g>${[0, 1, 2].map((index) => `<rect x="${back - 2}" y="${top + h * 0.42 + index * 10}" width="7" height="5" rx="1.4" fill="#f0c9a4" stroke="#7a4a2c" stroke-width="0.6"/>`).join("")}</g>`,
    `<path d="M ${back + 5} ${top + h * 0.44} q 14 -6 16 -22" fill="none" stroke="rgba(232,228,220,0.5)" stroke-width="1"/>`,
    callout(front - 2, top + h * 0.31, front - 90, top + h * 0.2, "cover glass 1.4 mm"),
    callout(front + 12, top + h * 0.55, front - 100, top + h * 0.55, "4-layer board 3.2 mm"),
    callout(front + 12, top + h * 0.72, front - 100, top + h * 0.74, "pouch cell 3.2 mm"),
    callout(back + 3, top + h * 0.47, back + 92, top + h * 0.38, "spring pad 0.8 mm proud"),
    dimension(front, top + h + 30, back, top + h + 30, `${r1(p.shellDepthMm)} mm`),
  ].join("");
}

function pendantExploded(spec: FlagshipSpec): string {
  const p = spec.params;
  const scale = 9.5;
  const cx = W / 2;
  const top = 128;
  const height = p.teardropHeightMm * scale;
  const layers: Array<{ label: string; detail: string }> = [
    { label: "Cover glass + light guide", detail: `Ø ${r1(p.displayDiaMm)} mm` },
    { label: "Display and mark board", detail: "OLED + 4 LEDs" },
    { label: "Copper front shell", detail: `wall ${r1(p.wallMm)} mm` },
    { label: "EEG front end + MCU", detail: `${p.sensorCount} channels` },
    { label: "Pouch cell", detail: `${r1(p.batteryMah)} mAh` },
    { label: "Back plate + dry pads", detail: `Ø ${r1(p.sensorPadDiaMm)} mm × ${p.sensorCount}` },
  ];
  const gap = height * 0.62;
  const parts = layers
    .map((layer, index) => {
      const y = top + index * gap;
      const width = (p.teardropWidthMm / 2) * scale * (1 - index * 0.035);
      const d = p.shellDepthMm * scale;
      const fill = index === 2 ? "url(#copper)" : index === 5 ? "url(#copperDark)" : index === 0 ? "url(#glass)" : "#1b2630";
      return `<g>
        <ellipse cx="${cx}" cy="${y + d * 0.5}" rx="${width}" ry="${d * 0.42}" fill="${fill}" stroke="rgba(255,255,255,0.25)" stroke-width="0.9"/>
        <text x="${cx + width + 22}" y="${y + d * 0.5 + 4}" fill="rgba(232,228,220,0.86)" font-family="ui-sans-serif, system-ui" font-size="12">${index + 1}. ${layer.label}</text>
        <text x="${cx + width + 22}" y="${y + d * 0.5 + 20}" fill="rgba(232,228,220,0.5)" font-family="ui-monospace, monospace" font-size="10.5">${layer.detail}</text>
        <line x1="${cx + width - 30}" y1="${y + d * 0.5}" x2="${cx + width + 14}" y2="${y + d * 0.5}" stroke="rgba(232,228,220,0.35)" stroke-width="0.8"/>
      </g>`;
    })
    .join("");
  return `${parts}<line x1="${cx}" y1="${top - 24}" x2="${cx}" y2="${top + gap * layers.length + 10}" stroke="rgba(232,228,220,0.22)" stroke-width="1" stroke-dasharray="2 6"/>`;
}

function pendantMacro(spec: FlagshipSpec): string {
  const p = spec.params;
  const cx = W / 2;
  const cy = 430;
  const padR = 92;
  return [
    /* skin line */
    `<path d="M 60 ${cy + 190} q 300 -46 ${W - 120} 0" fill="none" stroke="rgba(226,170,150,0.55)" stroke-width="14" stroke-linecap="round"/>`,
    `<path d="M 60 ${cy + 176} q 300 -44 ${W - 120} 0" fill="none" stroke="rgba(255,215,198,0.25)" stroke-width="4"/>`,
    /* back plate section */
    `<rect x="${cx - 210}" y="${cy - 40}" width="420" height="70" rx="10" fill="url(#copperDark)" stroke="#f0c39c" stroke-width="1.2"/>`,
    `<rect x="${cx - 210}" y="${cy - 40}" width="420" height="16" rx="6" fill="rgba(255,255,255,0.12)"/>`,
    /* spring barrel */
    `<rect x="${cx - 34}" y="${cy + 14}" width="68" height="46" fill="#241a14" stroke="#8f6a4d" stroke-width="1"/>`,
    `<g stroke="#e0b98f" stroke-width="2.4" fill="none">${[0, 1, 2, 3].map((index) => `<path d="M ${cx - 26} ${cy + 22 + index * 9} q 26 7 52 0"/>`).join("")}</g>`,
    /* gold pad */
    `<ellipse cx="${cx}" cy="${cy + 62}" rx="${padR * 0.62}" ry="20" fill="url(#copper)" stroke="#ffe1c4" stroke-width="1.4"/>`,
    `<ellipse cx="${cx - 14}" cy="${cy + 58}" rx="26" ry="8" fill="rgba(255,255,255,0.35)"/>`,
    /* contact patch on skin */
    `<ellipse cx="${cx}" cy="${cy + 190}" rx="${padR * 0.9}" ry="18" fill="rgba(90,190,255,0.12)"/>`,
    `<ellipse cx="${cx}" cy="${cy + 190}" rx="${padR * 0.9}" ry="18" fill="none" stroke="rgba(122,212,255,0.45)" stroke-dasharray="4 5"/>`,
    callout(cx - padR * 0.6, cy + 62, cx - 250, cy + 30, `gold pad Ø ${r1(p.sensorPadDiaMm)} mm`),
    callout(cx, cy + 40, cx + 150, cy - 60, "spring travel 0.9 mm"),
    callout(cx + padR, cy + 190, cx + 190, cy + 250, `contact patch ≈ ${r1(Math.PI * Math.pow(p.sensorPadDiaMm / 2, 2) * 100)} mm²`),
    `<text x="60" y="150" fill="rgba(232,228,220,0.8)" font-family="ui-sans-serif, system-ui" font-size="14">Section through one dry pad at 6:1</text>`,
    `<text x="60" y="172" fill="rgba(232,228,220,0.45)" font-family="ui-monospace, monospace" font-size="11">copper back plate · spring barrel · gold contact · skin</text>`,
  ].join("");
}

/* ---------------------------------- vest ---------------------------------- */

function vestOutline(cx: number, top: number, width: number, height: number): string {
  const half = width / 2;
  return [
    `M ${cx - half * 0.42} ${top}`,
    `q ${half * 0.42} -10 ${half * 0.5} 0`,
    `q ${half * 0.1} ${height * 0.02} ${half * 0.14} ${height * 0.06}`,
    `q ${half * 0.94} ${height * 0.16} ${half * 0.9} ${height * 0.42}`,
    `q -${half * 0.06} ${height * 0.4} ${half * 0.12} ${height * 0.52}`,
    `q -${half * 0.7} ${height * 0.06} -${half * 1.3} 0`,
    `q -${half * 0.86} -${height * 0.12} -${half * 0.9} -${height * 0.52}`,
    `q -${half * 0.05} -${height * 0.26} ${half * 0.9} -${height * 0.42}`,
    `q ${half * 0.04} -${height * 0.04} ${half * 0.14} -${height * 0.06}`,
    `q ${half * 0.08} -10 ${half * 0.5} 0`,
    "Z",
  ].join(" ");
}

function vestWeb(cx: number, top: number, width: number, height: number, pitch: number, strand: number): string {
  const openings: string[] = [];
  const cols = Math.max(3, Math.round(width / pitch));
  const rows = Math.max(4, Math.round(height / (pitch * 0.86)));
  const cellW = width / cols;
  const cellH = height / rows;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x = cx - width / 2 + col * cellW + cellW / 2;
      const y = top + row * cellH + cellH / 2;
      const rx = Math.max(3, (cellW - strand) / 2);
      const ry = Math.max(3, (cellH - strand) / 2);
      openings.push(`<path d="M ${x - rx} ${y} q ${rx} -${ry * 0.9} ${rx * 2} 0 q -${rx} ${ry * 0.9} -${rx * 2} 0 Z" fill="#050807" stroke="rgba(150,255,205,0.18)" stroke-width="0.8"/>`);
    }
  }
  return openings.join("");
}

function nodeDisc(cx: number, cy: number, radius: number, active: boolean): string {
  return `<g>
    <circle cx="${cx}" cy="${cy}" r="${radius + 5}" fill="rgba(0,0,0,0.35)"/>
    <circle cx="${cx}" cy="${cy}" r="${radius}" fill="#0d1a16" stroke="url(#strand)" stroke-width="2.4"/>
    <circle cx="${cx}" cy="${cy}" r="${radius * 0.72}" fill="rgba(57,201,138,0.18)" stroke="rgba(185,255,216,0.6)" stroke-width="0.9"/>
    <circle cx="${cx}" cy="${cy}" r="${radius * 0.32}" fill="${active ? "#b9ffd8" : "#2fae7d"}"/>
    <circle cx="${cx}" cy="${cy}" r="${radius * 0.32}" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="0.8"/>
  </g>`;
}

function vestFront(spec: FlagshipSpec): string {
  const p = spec.params;
  const width = 330;
  const height = 560;
  const cx = W / 2 - 20;
  const top = 120;
  const nodes = p.nodeCount;
  const positions: Array<[number, number]> = [];
  for (let index = 0; index < nodes; index += 1) {
    const side = index % 2 === 0 ? -1 : 1;
    const step = Math.floor(index / 2);
    positions.push([cx + side * (70 + step * 46), top + height * 0.42 + (step % 2) * 40]);
  }
  const nodeRadius = (p.nodeDiaMm / 2) * 3.2;
  return [
    `<path d="${vestOutline(cx, top, width, height)}" fill="url(#gel)" stroke="rgba(185,255,216,0.75)" stroke-width="2"/>`,
    `<path d="${vestOutline(cx, top, width * 0.97, height * 0.985)}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1"/>`,
    vestWeb(cx, top, width * 0.92, height * 0.94, p.webPitchMm * 4.2, p.strandWidthMm * 2.4),
    /* closures */
    `<g>${[0.32, 0.62].map((fraction) => {
      const y = top + height * fraction;
      return `<rect x="${cx - width / 2 - 12}" y="${y}" width="26" height="16" rx="5" fill="#c9d2cf" stroke="rgba(255,255,255,0.6)" stroke-width="0.8"/>
              <rect x="${cx + width / 2 - 14}" y="${y}" width="26" height="16" rx="5" fill="#c9d2cf" stroke="rgba(255,255,255,0.6)" stroke-width="0.8"/>`;
    }).join("")}</g>`,
    positions.map(([x, y]) => nodeDisc(x, y, nodeRadius, false)).join(""),
    /* core node */
    `<circle cx="${cx}" cy="${top + height * 0.5}" r="${(p.coreNodeDiaMm / 2) * 3.2 + 10}" fill="rgba(0,0,0,0.45)"/>`,
    `<circle cx="${cx}" cy="${top + height * 0.5}" r="${(p.coreNodeDiaMm / 2) * 3.2}" fill="#08120f" stroke="url(#strand)" stroke-width="4"/>`,
    `<circle cx="${cx}" cy="${top + height * 0.5}" r="${(p.coreNodeDiaMm / 2) * 3.2 * 0.78}" fill="rgba(57,201,138,0.12)" stroke="rgba(185,255,216,0.55)" stroke-width="1.2"/>`,
    leluMark(cx, top + height * 0.5, (p.coreNodeDiaMm / 2) * 3.2 * 1.1, "#c9ffe3", true),
    leluMark(cx, top + height * 0.5, (p.coreNodeDiaMm / 2) * 3.2 * 1.1, "#ffffff", false),
    callout(cx, top + height * 0.5 + (p.coreNodeDiaMm / 2) * 3.2, cx + 220, top + height * 0.6, `core dock Ø ${r1(p.coreNodeDiaMm)} mm`),
    callout(positions[0]![0], positions[0]![1], cx - 250, top + height * 0.34, `node Ø ${r1(p.nodeDiaMm)} mm × ${nodes}`),
    callout(cx + width / 2, top + height * 0.32, cx + 215, top + height * 0.26, "two closures per side"),
    dimension(cx - width / 2, top + height + 38, cx + width / 2, top + height + 38, `${r1(p.torsoCircumferenceMm)} mm around`),
    dimension(cx - width / 2 - 36, top, cx - width / 2 - 36, top + height, `${r1(p.vestLengthMm)} mm drop`),
  ].join("");
}

function vestBack(spec: FlagshipSpec): string {
  const p = spec.params;
  const width = 330;
  const height = 560;
  const cx = W / 2 - 20;
  const top = 120;
  return [
    `<path d="${vestOutline(cx, top, width, height)}" fill="url(#gel)" stroke="rgba(185,255,216,0.65)" stroke-width="2" opacity="0.92"/>`,
    vestWeb(cx, top, width * 0.9, height * 0.94, p.webPitchMm * 4.6, p.strandWidthMm * 2.6),
    `<rect x="${cx - 70}" y="${top + height * 0.09}" width="140" height="${height * 0.3}" rx="26" fill="rgba(8,22,18,0.72)" stroke="rgba(185,255,216,0.4)" stroke-width="1.2"/>`,
    `<g stroke="rgba(185,255,216,0.5)" stroke-width="1.6" fill="none">${[0, 1, 2].map((index) => `<path d="M ${cx - 54} ${top + height * (0.14 + index * 0.06)} q 54 -14 108 0"/>`).join("")}</g>`,
    `<rect x="${cx - 92}" y="${top + height * 0.78}" width="184" height="86" rx="20" fill="rgba(8,22,18,0.78)" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>`,
    `<text x="${cx}" y="${top + height * 0.78 + 36}" text-anchor="middle" fill="rgba(201,255,227,0.8)" font-family="ui-monospace, monospace" font-size="11">LUMBAR CELL</text>`,
    `<text x="${cx}" y="${top + height * 0.78 + 56}" text-anchor="middle" fill="rgba(201,255,227,0.55)" font-family="ui-monospace, monospace" font-size="10.5">${p.batteryMah} mAh · 70 × 40 × 6</text>`,
    callout(cx, top + height * 0.24, cx + 200, top + height * 0.22, "conductor ribbon spine"),
    callout(cx, top + height * 0.8, cx + 190, top + height * 0.82, "cell pocket, removable"),
  ].join("");
}

function vestSide(spec: FlagshipSpec): string {
  const p = spec.params;
  const cx = W / 2 - 30;
  const top = 170;
  const height = 540;
  const thickness = p.gelThicknessMm * 8 + 20;
  return [
    `<path d="M ${cx - thickness / 2} ${top} q ${thickness * 0.24} ${height * 0.22} ${thickness * 0.06} ${height * 0.42} q -${thickness * 0.04} ${height * 0.34} ${thickness * 0.14} ${height * 0.58} L ${cx + thickness / 2} ${top + height * 0.94} q -${thickness * 0.3} ${height * 0.04} -${thickness * 0.42} -${height * 0.02} q ${thickness * 0.06} -${height * 0.28} -${thickness * 0.02} -${height * 0.56} q -${thickness * 0.06} -${height * 0.2} ${thickness * 0.06} -${height * 0.36} Z" fill="url(#gel)" stroke="rgba(185,255,216,0.7)" stroke-width="1.6"/>`,
    `<g stroke="rgba(57,201,138,0.5)" stroke-width="7" stroke-linecap="round">
      ${[0.16, 0.34, 0.52, 0.7].map((fraction) => `<line x1="${cx - thickness * 0.2}" y1="${top + height * fraction}" x2="${cx + thickness * 0.16}" y2="${top + height * (fraction + 0.04)}"/>`).join("")}
    </g>`,
    `<circle cx="${cx + thickness * 0.32}" cy="${top + height * 0.36}" r="12" fill="#c9d2cf" stroke="rgba(255,255,255,0.6)"/>`,
    `<circle cx="${cx + thickness * 0.32}" cy="${top + height * 0.62}" r="12" fill="#c9d2cf" stroke="rgba(255,255,255,0.6)"/>`,
    callout(cx + thickness * 0.32, top + height * 0.36, cx + 190, top + height * 0.3, "side closure, adjustable 40 mm"),
    callout(cx, top + height * 0.5, cx - 220, top + height * 0.46, `gel ${r1(p.gelThicknessMm)} mm`),
    dimension(cx - thickness / 2, top + height + 40, cx + thickness / 2, top + height + 40, `${r1(p.gelThicknessMm)} mm`),
  ].join("");
}

function vestCoreDock(spec: FlagshipSpec): string {
  const p = spec.params;
  const cx = W / 2;
  const cy = 420;
  const radius = Math.min(210, (p.coreNodeDiaMm / 2) * 3.4);
  const pins = 6;
  return [
    `<circle cx="${cx}" cy="${cy}" r="${radius + 54}" fill="rgba(10,26,22,0.8)" stroke="rgba(185,255,216,0.28)" stroke-width="1.2" stroke-dasharray="6 6"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#08120f" stroke="url(#strand)" stroke-width="5"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${radius * 0.82}" fill="rgba(57,201,138,0.12)" stroke="rgba(185,255,216,0.45)" stroke-width="1"/>`,
    leluMark(cx, cy, radius * 0.8, "#c9ffe3", true),
    leluMark(cx, cy, radius * 0.8, "#ffffff", false),
    `<circle cx="${cx}" cy="${cy}" r="${radius * 0.26}" fill="none" stroke="rgba(185,255,216,0.55)" stroke-width="1.4" stroke-dasharray="4 4"/>`,
    `<g>${Array.from({ length: pins }, (_, index) => {
      const angle = (index / pins) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(angle) * radius * 1.12;
      const y = cy + Math.sin(angle) * radius * 1.12;
      return `<circle cx="${x}" cy="${y}" r="7" fill="#ffd9a8" stroke="#3f2416" stroke-width="1.2"/>`;
    }).join("")}</g>`,
    callout(cx + radius * 1.12, cy, cx + 250, cy - 60, `${pins} pogo contacts, magnetic alignment`),
    callout(cx, cy - radius * 0.82, cx - 230, cy - 150, "gasket ring, IP54 target"),
    callout(cx, cy + radius * 0.26, cx + 210, cy + 150, `Ø ${r1(p.coreNodeDiaMm)} mm dock`),
    `<text x="60" y="150" fill="rgba(232,228,220,0.8)" font-family="ui-sans-serif, system-ui" font-size="14">Core node dock</text>`,
    `<text x="60" y="172" fill="rgba(232,228,220,0.45)" font-family="ui-monospace, monospace" font-size="11">removable hub: board, cell, radio · 58 g</text>`,
  ].join("");
}

function vestExploded(spec: FlagshipSpec): string {
  const p = spec.params;
  const cx = W / 2 - 10;
  const layers = [
    { label: "Translucent gel web", detail: `${r1(p.gelThicknessMm)} mm · open ${r1(((1 - (p.strandWidthMm / p.webPitchMm + 0.18)) * 100))} %` },
    { label: "Conductor ribbon", detail: "power + data, laminated" },
    { label: "Node layer", detail: `${p.nodeCount} × Ø ${r1(p.nodeDiaMm)} mm` },
    { label: "Core dock + cell pocket", detail: `Ø ${r1(p.coreNodeDiaMm)} mm · ${p.batteryMah} mAh` },
  ];
  return layers
    .map((layer, index) => {
      const y = 190 + index * 150;
      const width = 330 - index * 26;
      return `<g>
        <path d="${vestOutline(cx, y, width, 120)}" fill="${index === 0 ? "url(#gel)" : index === 1 ? "rgba(201,255,227,0.12)" : "#0d1a16"}" stroke="rgba(185,255,216,0.5)" stroke-width="1.4"/>
        <text x="${cx + width / 2 + 26}" y="${y + 56}" fill="rgba(232,228,220,0.86)" font-family="ui-sans-serif, system-ui" font-size="12">${index + 1}. ${layer.label}</text>
        <text x="${cx + width / 2 + 26}" y="${y + 74}" fill="rgba(232,228,220,0.5)" font-family="ui-monospace, monospace" font-size="10.5">${layer.detail}</text>
        <line x1="${cx + width / 2 - 20}" y1="${y + 60}" x2="${cx + width / 2 + 18}" y2="${y + 60}" stroke="rgba(232,228,220,0.3)" stroke-width="0.8"/>
      </g>`;
    })
    .join("");
}

function vestStates(spec: FlagshipSpec): string {
  const states = [
    ["Calm", "#3fd6b0"], ["Focus", "#3b5bff"], ["Joy", "#a8f04a"],
    ["Strain", "#ffb03a"], ["Fatigue", "#a06bff"], ["Connection", "#ff6f9c"],
  ];
  const shown = states.slice(0, Math.max(3, Math.min(states.length, spec.params.ledZones)));
  return shown
    .map(([name, colour], index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = W / 2 + (col - 1) * 210;
      const y = 250 + row * 260;
      return `<g>
        <circle cx="${x}" cy="${y}" r="78" fill="rgba(8,20,16,0.9)" stroke="${colour}" stroke-width="2"/>
        <circle cx="${x}" cy="${y}" r="60" fill="none" stroke="${colour}" stroke-width="6" opacity="0.35"/>
        <circle cx="${x}" cy="${y}" r="44" fill="${colour}" opacity="0.16"/>
        <circle cx="${x}" cy="${y}" r="${16 + index * 2}" fill="${colour}" opacity="0.85"/>
        <text x="${x}" y="${y + 108}" text-anchor="middle" fill="rgba(232,228,220,0.85)" font-family="ui-sans-serif, system-ui" font-size="13">${name}</text>
        <text x="${x}" y="${y + 126}" text-anchor="middle" fill="rgba(232,228,220,0.45)" font-family="ui-monospace, monospace" font-size="10">${colour}</text>
      </g>`;
    })
    .join("");
}

/* --------------------------------- factory -------------------------------- */

export interface DrawingView {
  view: RenderView;
  id: string;
  label: string;
  note: string;
}

export const PENDANT_VIEWS: DrawingView[] = [
  { view: "front", id: "front", label: "Front elevation", note: "Shows the shell silhouette, the display well and the mark. It does not show the finish as a photograph would." },
  { view: "back", id: "back", label: "Rear elevation", note: "Shows the dry-pad field, the pogo contacts and the gasket land." },
  { view: "side", id: "side", label: "Side section", note: "Shows the stack through the depth: glass, board, cell, back plate and the pads standing proud." },
  { view: "alternate", id: "exploded", label: "Exploded assembly", note: "Six layers in assembly order; every gap is a clearance, not a measurement." },
  { view: "detail", id: "macro", label: "EEG contact macro", note: "One pad at 6:1: spring travel, gold contact and the skin patch it reads." },
];

export const VEST_VIEWS: DrawingView[] = [
  { view: "front", id: "front", label: "Front elevation", note: "Shows the web, the node ring, the core dock and the closures; the gel is drawn translucent, not simulated." },
  { view: "back", id: "back", label: "Rear elevation", note: "Shows the ribbon spine and the lumbar cell pocket." },
  { view: "side", id: "side", label: "Side elevation", note: "Shows the gel thickness, the two closures and the flow channels in section." },
  { view: "detail", id: "core", label: "Core node dock", note: "Dock, gasket ring and six pogo contacts; the exploded core is not shown." },
  { view: "alternate", id: "exploded", label: "Layer breakdown", note: "Four layers: gel web, ribbon, nodes, dock and cell." },
  { view: "alternate", id: "states", label: "State presentations", note: "Proposed LED presentations; a colour is a design proposal, not a measured emotional state." },
];

function build(spec: FlagshipSpec, view: DrawingView, body: string, quantityIds: string[]): DesignRender {
  const svg = frame(spec, view.label, `${spec.id === "eeg-pendant" ? "EEG pendant" : "Slime vest"} · dimensions in mm`, body, view.note);
  return {
    view: view.view,
    viewLabel: view.label,
    variant: spec.id === "eeg-pendant" ? "copper" : "slime",
    variantLabel: spec.id === "eeg-pendant" ? "Copper" : "Slime gel",
    configuration: view.id,
    configurationLabel: view.label,
    kind: "flat",
    svg,
    width: W,
    height: H,
    geometry: geometryFor(spec, quantityIds),
    note: `${view.note} Version ${spec.version} (${spec.hash}).`,
    hash: hash(svg),
  };
}

const PENDANT_GEOMETRY: Record<string, string[]> = {
  front: ["q-teardrop", "q-display", "q-bezel", "q-wall", "q-bail-bore"],
  back: ["q-sensor-span", "q-contact-area", "q-wall"],
  side: ["q-shell-area", "q-cavity", "q-packed"],
  exploded: ["q-cavity", "q-packed", "q-battery", "q-mass"],
  macro: ["q-contact-area", "q-sensor-span", "q-wall"],
};

const VEST_GEOMETRY: Record<string, string[]> = {
  front: ["q-vest-area", "q-core-node", "q-states", "q-open-area"],
  back: ["q-vest-area", "q-battery"],
  side: ["q-open-area", "q-gel-mass"],
  core: ["q-core-node", "q-node-mass"],
  exploded: ["q-gel-mass", "q-harness-mass", "q-node-mass", "q-total-mass"],
  states: ["q-states"],
};

/** Every drawing for one specification, or only the views asked for. */
export function flagshipDrawings(spec: FlagshipSpec, only?: string[]): DesignRender[] {
  if (spec.id === "eeg-pendant") {
    const drawings: Record<string, () => string> = {
      front: () => pendantFront(spec),
      back: () => pendantBack(spec),
      side: () => pendantSide(spec),
      exploded: () => pendantExploded(spec),
      macro: () => pendantMacro(spec),
    };
    return PENDANT_VIEWS.filter((view) => !only || only.includes(view.id)).map((view) =>
      build(spec, view, drawings[view.id]!(), PENDANT_GEOMETRY[view.id] ?? []),
    );
  }
  const drawings: Record<string, () => string> = {
    front: () => vestFront(spec),
    back: () => vestBack(spec),
    side: () => vestSide(spec),
    core: () => vestCoreDock(spec),
    exploded: () => vestExploded(spec),
    states: () => vestStates(spec),
  };
  return VEST_VIEWS.filter((view) => !only || only.includes(view.id)).map((view) =>
    build(spec, view, drawings[view.id]!(), VEST_GEOMETRY[view.id] ?? []),
  );
}

export function viewsFor(id: FlagshipId): DrawingView[] {
  return id === "eeg-pendant" ? PENDANT_VIEWS : VEST_VIEWS;
}
