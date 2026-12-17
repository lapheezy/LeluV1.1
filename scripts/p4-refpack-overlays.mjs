/**
 * Draws one overlay PNG for each of the 15 extracted vest reference images,
 * measures the pages that state dimensions, and writes overlay metrics into
 * both manifests.
 *
 * Uses plain pixel thresholds only (no model, no network). Overlays keep the
 * source pixel dimensions. Standalone views get the largest green gel
 * component traced in cyan plus a dimensionless shape box. Base-garment-only
 * pages get a "no slime vest visible" overlay after a 0-green-pixel check.
 * Pages 14 and 15 get measured arrow spans and derived scales.
 *
 * Run: node scripts/p4-refpack-overlays.mjs
 */

import sharp from "sharp";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const CANONICAL_DIR = "docs/missions/h1-58/reference/vest-reference-pack";
const EVIDENCE_DIR = "docs/missions/universal-creative-engineering-autonomy/evidence/ref-pack";
const OVERLAY_DIR = join(EVIDENCE_DIR, "overlays");
const CANONICAL_MANIFEST = join(CANONICAL_DIR, "ref-pack-manifest.json");
const EVIDENCE_MANIFEST = join(EVIDENCE_DIR, "ref-pack-manifest.json");
const METRICS_PATH = join(EVIDENCE_DIR, "overlay-metrics.json");

const STANDALONE_PAGES = new Set([2, 3, 6, 7, 8, 9]);
const NO_VEST_PAGES = new Set([4, 5, 10, 11, 12]);
const BOARD_PAGES = new Set([13, 14, 15]);
const EXCLUSION_REASON = "base garment only, no vest";

const round = (value, digits) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const xml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const isGreen = (r, g, b) => g > 55 && g > r * 1.18 && g > b * 1.08 && g - b > 18;
const isNeutralBright = (r, g, b, threshold = 75, spread = 45) =>
  (r + g + b) / 3 > threshold && Math.abs(r - g) < spread && Math.abs(g - b) < spread;

function greenComponents(data, width, height) {
  const total = width * height;
  const mask = new Uint8Array(total);
  let greenPixelCount = 0;
  for (let i = 0, p = 0; i < total; i += 1, p += 3) {
    if (isGreen(data[p], data[p + 1], data[p + 2])) {
      mask[i] = 1;
      greenPixelCount += 1;
    }
  }
  const seen = new Uint8Array(total);
  let best = null;
  const stack = [];
  for (let start = 0; start < total; start += 1) {
    if (!mask[start] || seen[start]) continue;
    seen[start] = 1;
    stack.push(start);
    const pixels = [];
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    while (stack.length) {
      const index = stack.pop();
      pixels.push(index);
      const x = index % width;
      const y = (index - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x > 0) {
        const n = index - 1;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
      if (x < width - 1) {
        const n = index + 1;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
      if (y > 0) {
        const n = index - width;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
      if (y < height - 1) {
        const n = index + width;
        if (mask[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    if (!best || pixels.length > best.areaPx) {
      best = { pixels, areaPx: pixels.length, minX, minY, maxX, maxY };
    }
  }
  if (!best) return { greenPixelCount, largestComponent: null, mask: null };
  return {
    greenPixelCount,
    mask,
    largestComponent: {
      ...best,
      widthPx: best.maxX - best.minX + 1,
      heightPx: best.maxY - best.minY + 1,
    },
  };
}

function paintBoundary(canvas, width, height, component) {
  const componentMask = new Uint8Array(width * height);
  for (const index of component.pixels) componentMask[index] = 1;
  for (const index of component.pixels) {
    const x = index % width;
    const y = (index - x) / width;
    const edge =
      x === 0 || x === width - 1 || y === 0 || y === height - 1 ||
      !componentMask[index - 1] || !componentMask[index + 1] ||
      !componentMask[index - width] || !componentMask[index + width];
    if (!edge) continue;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const o = (ny * width + nx) * 4;
        canvas[o] = 0;
        canvas[o + 1] = 240;
        canvas[o + 2] = 255;
        canvas[o + 3] = 235;
      }
    }
  }
}

function neutralBBox(data, width, x0, x1, y0, y1, threshold = 75, spread = 45) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const p = (y * width + x) * 3;
      if (!isNeutralBright(data[p], data[p + 1], data[p + 2], threshold, spread)) continue;
      count += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return {
    x: minX,
    y: minY,
    maxX,
    maxY,
    widthPx: maxX - minX + 1,
    heightPx: maxY - minY + 1,
    count,
  };
}

// Self-contained 5x7 pixel font: sharp/librsvg in this image has no fontconfig,
// so SVG text renders as empty boxes. Drawing text into the raw RGBA overlay
// keeps every banner readable with no external font dependency.
const FONT = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  6: ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00110", "00100", "01000"],
  ":": ["00000", "00110", "00110", "00000", "00110", "00110", "00000"],
  ";": ["00000", "00110", "00110", "00000", "00110", "00100", "01000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  ">": ["01000", "00100", "00010", "00001", "00010", "00100", "01000"],
  "<": ["00010", "00100", "01000", "10000", "01000", "00100", "00010"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
};

function sanitizeText(value) {
  return String(value)
    .toUpperCase()
    .replaceAll("·", "-")
    .replaceAll("—", "-")
    .replaceAll("–", "-")
    .replaceAll("×", "X")
    .replaceAll("→", "->")
    .replaceAll("’", "'")
    .split("")
    .map((ch) => (ch in FONT ? ch : ch === "'" || ch === "&" || ch === "_" ? " " : "?"))
    .join("");
}

function wrapText(text, maxChars) {
  if (text.length <= maxChars) return [text];
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.flatMap((line) => {
    if (line.length <= maxChars) return [line];
    const chunks = [];
    for (let i = 0; i < line.length; i += maxChars) chunks.push(line.slice(i, i + maxChars));
    return chunks;
  });
}

function fillRect(canvas, width, height, x, y, w, h, color) {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(width, x + w);
  const y1 = Math.min(height, y + h);
  for (let py = y0; py < y1; py += 1) {
    for (let px = x0; px < x1; px += 1) {
      const o = (py * width + px) * 4;
      canvas[o] = color[0];
      canvas[o + 1] = color[1];
      canvas[o + 2] = color[2];
      canvas[o + 3] = color[3];
    }
  }
}

function strokeRect(canvas, width, height, x, y, w, h, thickness, color) {
  fillRect(canvas, width, height, x, y, w, thickness, color);
  fillRect(canvas, width, height, x, y + h - thickness, w, thickness, color);
  fillRect(canvas, width, height, x, y, thickness, h, color);
  fillRect(canvas, width, height, x + w - thickness, y, thickness, h, color);
}

function drawText(canvas, width, height, x, y, text, color, scale) {
  let cursor = x;
  for (const ch of sanitizeText(text)) {
    const glyph = FONT[ch] ?? FONT["?"];
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        if (glyph[row][col] !== "1") continue;
        fillRect(canvas, width, height, cursor + col * scale, y + row * scale, scale, scale, color);
      }
    }
    cursor += 6 * scale;
  }
}

function drawBanner(canvas, width, height, lines, opts = {}) {
  const x = opts.x ?? 8;
  const y = opts.y ?? 8;
  const w = opts.w ?? width - 16;
  const scale = 2;
  const pad = 10;
  const charWidth = 6 * scale;
  const lineHeight = 9 * scale;
  const maxChars = Math.max(20, Math.floor((w - pad * 2) / charWidth));
  const wrapped = lines.flatMap((line) => wrapText(sanitizeText(line), maxChars));
  const h = pad * 2 + wrapped.length * lineHeight - 3;
  const border = opts.border ?? [0, 240, 255];
  const textColor = opts.color ?? [232, 251, 255];
  fillRect(canvas, width, height, x, y, w, h, [5, 7, 10, 226]);
  strokeRect(canvas, width, height, x, y, w, h, 2, [border[0], border[1], border[2], 255]);
  wrapped.forEach((line, index) => {
    drawText(canvas, width, height, x + pad, y + pad + index * lineHeight, line, [textColor[0], textColor[1], textColor[2], 255], scale);
  });
  return h;
}

function bboxSvg(box, color, width = 3) {
  return `<rect x="${box.x}" y="${box.y}" width="${box.widthPx ?? box.width}" height="${box.heightPx ?? box.height}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
}

async function saveOverlay(sourcePath, outPath, width, height, svgParts, rawOverlay = null) {
  const composites = [];
  if (rawOverlay) {
    const png = await sharp(rawOverlay, { raw: { width, height, channels: 4 } }).png().toBuffer();
    composites.push({ input: png, top: 0, left: 0 });
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${svgParts.join("")}</svg>`;
  composites.push({ input: Buffer.from(svg), top: 0, left: 0 });
  await sharp(sourcePath).composite(composites).png().toFile(outPath);
}

function measurePage14(data, width, height) {
  const shoulderArrow = neutralBBox(data, width, 885, 970, 864, 880);
  const bottomArrow = neutralBBox(data, width, 885, 970, 982, 998);
  const verticalArrow = neutralBBox(data, width, 855, 875, 880, 980);
  const green = greenComponents(data, width, height);
  const panelGreen = neutralNotNeededGreenBBox(data, width, 860, 985, 870, 980);
  const shoulderSpanPx = shoulderArrow.maxX - shoulderArrow.x + 1;
  const bottomSpanPx = bottomArrow.maxX - bottomArrow.x + 1;
  const lengthSpanPx = verticalArrow.maxY - verticalArrow.y + 1;
  const shoulderMmPerPx = round(420 / shoulderSpanPx, 4);
  const lengthMmPerPx = round(500 / lengthSpanPx, 4);
  return {
    shoulderArrow,
    bottomArrow,
    verticalArrow,
    shoulderSpanPx,
    bottomSpanPx,
    lengthSpanPx,
    shoulderMmPerPx,
    lengthMmPerPx,
    scaleSpreadPercent: round(Math.abs(shoulderMmPerPx - lengthMmPerPx) / lengthMmPerPx * 100, 1),
    panelGreen,
    greenPixelCount: green.greenPixelCount,
    measurements: [
      {
        id: "shoulderArrowSpanPx",
        value: shoulderSpanPx,
        unit: "px",
        source: "page 14 refpack-14 panel 34 horizontal shoulder arrow",
        confidence: "medium",
        method: `neutral bright pixels (mean > 75, channel spread < 45) at rows y=${shoulderArrow.y}..${shoulderArrow.maxY}, x=${shoulderArrow.x}..${shoulderArrow.maxX} inclusive`,
        statedDimension: "shoulderWidthMm 420 mm (42 cm / 16.5 in)",
        impliedScaleMmPerPx: shoulderMmPerPx,
        note: `420 mm / ${shoulderSpanPx} px = ${round(420 / shoulderSpanPx, 7)} mm/px; the arrow ends are at x=${shoulderArrow.x} and x=${shoulderArrow.maxX}.`,
      },
      {
        id: "lengthArrowSpanPx",
        value: lengthSpanPx,
        unit: "px",
        source: "page 14 refpack-14 panel 34 vertical length arrow",
        confidence: "medium",
        method: `neutral bright pixels at x=${verticalArrow.x}..${verticalArrow.maxX}, y=${verticalArrow.y}..${verticalArrow.maxY} inclusive`,
        statedDimension: "lengthMm 500 mm (50 cm / 19.7 in)",
        impliedScaleMmPerPx: lengthMmPerPx,
        note: `500 mm / ${lengthSpanPx} px = ${round(500 / lengthSpanPx, 7)} mm/px; the arrow ends are at y=${verticalArrow.y} and y=${verticalArrow.maxY}. The two arrows differ by ${round(Math.abs(shoulderMmPerPx - lengthMmPerPx) / lengthMmPerPx * 100, 1)}%, so this panel does not give one uniform scale.`,
      },
      {
        id: "bottomArrowSpanPx",
        value: bottomSpanPx,
        unit: "px",
        source: "page 14 refpack-14 panel 34 bottom horizontal arrow",
        confidence: "medium",
        method: `neutral bright pixels at rows y=${bottomArrow.y}..${bottomArrow.maxY}, x=${bottomArrow.x}..${bottomArrow.maxX} inclusive`,
        note: "The bottom arrow is unlabelled and has the same span as the shoulder arrow; it is recorded in pixels only and is not given an independent millimetre scale.",
      },
      {
        id: "panel34VestBoundingBoxWidthPx",
        value: panelGreen.widthPx,
        unit: "px",
        source: "page 14 refpack-14 panel 34 green gel pixels",
        confidence: "medium",
        method: `green threshold g>55, g>r*1.18, g>b*1.08, g-b>18 inside x=860..985, y=870..980; bbox x=${panelGreen.x}..${panelGreen.maxX}`,
        note: "Includes side buckles/glow; shape reference only, not anchored to the shoulder arrow.",
      },
      {
        id: "panel34VestBoundingBoxHeightPx",
        value: panelGreen.heightPx,
        unit: "px",
        source: "page 14 refpack-14 panel 34 green gel pixels",
        confidence: "medium",
        method: `green threshold inside x=860..985, y=870..980; bbox y=${panelGreen.y}..${panelGreen.maxY}`,
        note: "Includes hem drips; shape reference only, not anchored to the length arrow.",
      },
    ],
  };
}

function neutralNotNeededGreenBBox(data, width, x0, x1, y0, y1) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  let count = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const p = (y * width + x) * 3;
      if (!isGreen(data[p], data[p + 1], data[p + 2])) continue;
      count += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { x: minX, y: minY, maxX, maxY, widthPx: maxX - minX + 1, heightPx: maxY - minY + 1, count };
}

function measurePage15(data, width, height) {
  const frontArrow = neutralBBox(data, width, 915, 1030, 958, 971);
  const backArrow = neutralBBox(data, width, 1042, 1150, 958, 971);
  const verticalArrow = neutralBBox(data, width, 1148, 1165, 828, 958);
  const frontDrawing = neutralBBox(data, width, 905, 1035, 832, 958);
  const backDrawing = neutralBBox(data, width, 1038, 1148, 832, 958);
  const frontSpanPx = frontArrow.maxX - frontArrow.x + 1;
  const backSpanPx = backArrow.maxX - backArrow.x + 1;
  const lengthSpanPx = verticalArrow.maxY - verticalArrow.y + 1;
  const frontMmPerPx = round(420 / frontSpanPx, 4);
  const backMmPerPx = round(420 / backSpanPx, 4);
  const lengthMmPerPx = round(500 / lengthSpanPx, 4);
  const scales = [frontMmPerPx, backMmPerPx, lengthMmPerPx];
  const scaleSpreadPercent = round((Math.max(...scales) - Math.min(...scales)) / Math.min(...scales) * 100, 1);
  const green = greenComponents(data, width, height);
  return {
    frontArrow,
    backArrow,
    verticalArrow,
    frontDrawing,
    backDrawing,
    frontSpanPx,
    backSpanPx,
    lengthSpanPx,
    frontMmPerPx,
    backMmPerPx,
    lengthMmPerPx,
    scaleSpreadPercent,
    greenPixelCount: green.greenPixelCount,
    measurements: [
      {
        id: "frontWidthArrowSpanPx",
        value: frontSpanPx,
        unit: "px",
        source: "page 15 refpack-15 DIMENSIONS panel horizontal arrow under front drawing",
        confidence: "medium",
        method: `neutral bright pixels at rows y=${frontArrow.y}..${frontArrow.maxY}, x=${frontArrow.x}..${frontArrow.maxX} inclusive`,
        statedDimension: "widthFrontMm 420 mm (42 cm / 16.5 in)",
        impliedScaleMmPerPx: frontMmPerPx,
        note: `420 mm / ${frontSpanPx} px = ${round(420 / frontSpanPx, 7)} mm/px; arrow ends x=${frontArrow.x} and x=${frontArrow.maxX}.`,
      },
      {
        id: "backWidthArrowSpanPx",
        value: backSpanPx,
        unit: "px",
        source: "page 15 refpack-15 DIMENSIONS panel horizontal arrow under back drawing",
        confidence: "medium",
        method: `neutral bright pixels at rows y=${backArrow.y}..${backArrow.maxY}, x=${backArrow.x}..${backArrow.maxX} inclusive`,
        statedDimension: "widthBackMm 420 mm (42 cm / 16.5 in)",
        impliedScaleMmPerPx: backMmPerPx,
        note: `420 mm / ${backSpanPx} px = ${round(420 / backSpanPx, 7)} mm/px; arrow ends x=${backArrow.x} and x=${backArrow.maxX}.`,
      },
      {
        id: "lengthArrowSpanPx",
        value: lengthSpanPx,
        unit: "px",
        source: "page 15 refpack-15 DIMENSIONS panel vertical length arrow at right",
        confidence: "medium",
        method: `neutral bright pixels at x=${verticalArrow.x}..${verticalArrow.maxX}, y=${verticalArrow.y}..${verticalArrow.maxY} inclusive`,
        statedDimension: "lengthMm 500 mm (50 cm / 19.7 in)",
        impliedScaleMmPerPx: lengthMmPerPx,
        note: `500 mm / ${lengthSpanPx} px = ${round(500 / lengthSpanPx, 7)} mm/px; arrow ends y=${verticalArrow.y} and y=${verticalArrow.maxY}. The three arrows differ by ${scaleSpreadPercent}%, so this board does not give one uniform scale.`,
      },
      {
        id: "frontLineDrawingWidthPx",
        value: frontDrawing.widthPx,
        unit: "px",
        source: "page 15 refpack-15 DIMENSIONS panel front line drawing",
        confidence: "medium",
        method: `neutral bright pixels inside x=905..1035, y=832..958; bbox x=${frontDrawing.x}..${frontDrawing.maxX}, y=${frontDrawing.y}..${frontDrawing.maxY}`,
        note: `Front line drawing bounding box is ${frontDrawing.widthPx}x${frontDrawing.heightPx} px; the 420 mm arrow is ${frontSpanPx} px, so the outline is wider than the arrow. Shape reference only.`,
      },
      {
        id: "frontLineDrawingHeightPx",
        value: frontDrawing.heightPx,
        unit: "px",
        source: "page 15 refpack-15 DIMENSIONS panel front line drawing",
        confidence: "medium",
        method: `same bbox y=${frontDrawing.y}..${frontDrawing.maxY}`,
        note: "Line drawing height includes hem drips; shape reference only.",
      },
      {
        id: "backLineDrawingWidthPx",
        value: backDrawing.widthPx,
        unit: "px",
        source: "page 15 refpack-15 DIMENSIONS panel back line drawing",
        confidence: "medium",
        method: `neutral bright pixels inside x=1038..1148, y=832..958; bbox x=${backDrawing.x}..${backDrawing.maxX}, y=${backDrawing.y}..${backDrawing.maxY}`,
        note: `Back line drawing bounding box is ${backDrawing.widthPx}x${backDrawing.heightPx} px; the front drawing is ${frontDrawing.widthPx} px wide though both arrows state 420 mm. Shape reference only.`,
      },
      {
        id: "backLineDrawingHeightPx",
        value: backDrawing.heightPx,
        unit: "px",
        source: "page 15 refpack-15 DIMENSIONS panel back line drawing",
        confidence: "medium",
        method: `same bbox y=${backDrawing.y}..${backDrawing.maxY}`,
        note: "Line drawing height includes hem drips; shape reference only.",
      },
    ],
  };
}

async function main() {
  if (!existsSync(CANONICAL_MANIFEST)) {
    throw new Error(`missing manifest; run python3 scripts/p4-extract-vest-refpack.py first: ${CANONICAL_MANIFEST}`);
  }
  mkdirSync(OVERLAY_DIR, { recursive: true });
  const manifest = JSON.parse(readFileSync(CANONICAL_MANIFEST, "utf8"));
  const metrics = {
    kind: "vest-ref-pack-overlay-metrics",
    date: "2026-12-16",
    sourceManifest: CANONICAL_MANIFEST,
    methods: {
      greenThreshold: "g > 55 && g > r * 1.18 && g > b * 1.08 && (g - b) > 18",
      neutralBright: "mean(r,g,b) > 75 && |r-g| < 45 && |g-b| < 45",
      largestGreenComponent: "4-connected component; bounding box and fill are plain pixel work",
      scalePolicy: "only pages 14 and 15 state numeric dimensions; all other pages shape-only with sizes unknown",
    },
    pages: {},
  };

  for (const entry of manifest.images) {
    const sourcePath = entry.path;
    const base = entry.filename.replace(/^refpack-/, "").replace(/\.jpg$/, "");
    const overlayName = `overlay-${base}.png`;
    const overlayPath = join(OVERLAY_DIR, overlayName);
    const { data, info } = await sharp(sourcePath).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const width = info.width;
    const height = info.height;
    if (width !== entry.widthPx || height !== entry.heightPx) {
      throw new Error(`${entry.filename}: decoded ${width}x${height} != manifest ${entry.widthPx}x${entry.heightPx}`);
    }
    const green = greenComponents(data, width, height);
    const excluded = NO_VEST_PAGES.has(entry.page);
    entry.excluded = excluded;
    if (excluded) entry.exclusionReason = EXCLUSION_REASON;
    else delete entry.exclusionReason;
    const pageMetrics = {
      page: entry.page,
      widthPx: width,
      heightPx: height,
      greenPixelCount: green.greenPixelCount,
      excluded,
      ...(excluded ? { exclusionReason: EXCLUSION_REASON } : {}),
      overlayPath: overlayPath.replaceAll("\\", "/"),
    };

    if (NO_VEST_PAGES.has(entry.page)) {
      if (green.greenPixelCount !== 0) {
        throw new Error(`page ${entry.page}: expected 0 green pixels in base-garment-only image, got ${green.greenPixelCount}`);
      }
      const canvas = new Uint8Array(width * height * 4);
      drawBanner(
        canvas,
        width,
        height,
        [
          `PDF page ${entry.page} - NO SLIME VEST VISIBLE`,
          "0 green gel pixels detected - black base bodysuit/top only",
          "not usable as a vest shape or size reference",
        ],
        { border: [255, 122, 26], color: [255, 231, 207], w: width - 16 },
      );
      const svg = [
        `<rect x="3" y="3" width="${width - 6}" height="${height - 6}" fill="none" stroke="#ff7a1a" stroke-width="6"/>`,
      ];
      await saveOverlay(sourcePath, overlayPath, width, height, svg, canvas);
      pageMetrics.vestVisible = false;
      pageMetrics.overlayNote = "orange frame and banner: 0 green gel pixels, no slime vest visible";
      entry.observedPixels = {
        greenPixelCount: 0,
        largestGreenComponent: null,
        vestVisible: false,
      };
    } else if (STANDALONE_PAGES.has(entry.page)) {
      if (!green.largestComponent) throw new Error(`page ${entry.page}: no green component found`);
      const c = green.largestComponent;
      const hOverW = round(c.heightPx / c.widthPx, 4);
      const fill = round(c.areaPx / (c.widthPx * c.heightPx), 4);
      const canvas = new Uint8Array(width * height * 4);
      paintBoundary(canvas, width, height, c);
      const box = { x: c.minX, y: c.minY, widthPx: c.widthPx, heightPx: c.heightPx };
      const extraLines = [];
      if (entry.page === 8) extraLines.push("PDF label says bottom/underside interior, but this is a front exterior view");
      if (entry.page === 7) extraLines.push("two buckles visible per side here; differs from pages 2, 3 and 9");
      drawBanner(
        canvas,
        width,
        height,
        [
          `PDF page ${entry.page} - ${entry.title}`,
          "shape only - NO READABLE SCALE - sizes unknown",
          `largest green gel component: ${c.widthPx}x${c.heightPx} px - h/w ${hOverW} - fill ${(fill * 100).toFixed(1)}% of bbox`,
          ...extraLines,
        ],
        { border: [0, 240, 255], w: width - 16 },
      );
      const svg = [
        bboxSvg(box, "#00f0ff", 3),
        `<line x1="${Math.round(c.minX + c.widthPx / 2)}" y1="${c.minY}" x2="${Math.round(c.minX + c.widthPx / 2)}" y2="${c.maxY}" stroke="#ffd400" stroke-width="1.5" stroke-dasharray="8 6"/>`,
        `<line x1="${c.minX}" y1="${Math.round(c.minY + c.heightPx / 2)}" x2="${c.maxX}" y2="${Math.round(c.minY + c.heightPx / 2)}" stroke="#ffd400" stroke-width="1.5" stroke-dasharray="8 6"/>`,
      ];
      await saveOverlay(sourcePath, overlayPath, width, height, svg, canvas);
      pageMetrics.vestVisible = true;
      pageMetrics.largestGreenComponent = {
        ...box,
        areaPx: c.areaPx,
        heightToWidthRatio: hOverW,
        fillFraction: fill,
      };
      pageMetrics.overlayNote = "cyan traced boundary of largest green gel component, cyan bbox, yellow dashed centre lines; no mm scale marked";
      entry.observedPixels = {
        greenPixelCount: green.greenPixelCount,
        largestGreenComponent: pageMetrics.largestGreenComponent,
        vestVisible: true,
      };
      entry.shapeObservation = {
        subject: "largest connected green gel component",
        bboxPx: { x: c.minX, y: c.minY, widthPx: c.widthPx, heightPx: c.heightPx },
        areaPx: c.areaPx,
        heightToWidthRatio: hOverW,
        fillFractionOfBBox: fill,
        sizes: "unknown",
        note: "Dimensionless shape ratios only; no readable scale on this image, so no millimetres are derived.",
      };
    } else if (entry.page === 1) {
      const c = green.largestComponent;
      const hOverW = c ? round(c.heightPx / c.widthPx, 4) : null;
      const canvas = new Uint8Array(width * height * 4);
      drawBanner(
        canvas,
        width,
        height,
        [
          "PDF page 1 - concept overview board",
          "shape/concept reference only - NO READABLE SCALE - sizes unknown",
          c
            ? `largest connected green region (vest on model): ${c.widthPx}x${c.heightPx} px - h/w ${hOverW}`
            : "no green component found",
          "board also carries copy, 6 state colour swatches, 8 capability icons and detail callouts",
        ],
        { border: [0, 240, 255], w: width - 16 },
      );
      const svg = [
        ...(c ? [bboxSvg({ x: c.minX, y: c.minY, widthPx: c.widthPx, heightPx: c.heightPx }, "#00f0ff", 3)] : []),
      ];
      await saveOverlay(sourcePath, overlayPath, width, height, svg, canvas);
      pageMetrics.vestVisible = true;
      pageMetrics.largestGreenComponent = c
        ? {
            x: c.minX,
            y: c.minY,
            widthPx: c.widthPx,
            heightPx: c.heightPx,
            areaPx: c.areaPx,
            heightToWidthRatio: hOverW,
            fillFraction: round(c.areaPx / (c.widthPx * c.heightPx), 4),
          }
        : null;
      pageMetrics.overlayNote = "cyan box around largest connected green region (vest on model) and banner; board is not a single scaled view";
      entry.observedPixels = {
        greenPixelCount: green.greenPixelCount,
        largestGreenComponent: pageMetrics.largestGreenComponent,
        vestVisible: true,
      };
      if (c) {
        entry.shapeObservation = {
          subject: "largest connected green region in the concept board (vest on model)",
          bboxPx: { x: c.minX, y: c.minY, widthPx: c.widthPx, heightPx: c.heightPx },
          areaPx: c.areaPx,
          heightToWidthRatio: hOverW,
          sizes: "unknown",
          note: "Not a standalone flat-lay; shape/concept reference only, no millimetres derived.",
        };
      }
    } else if (entry.page === 13) {
      const canvas = new Uint8Array(width * height * 4);
      drawBanner(
        canvas,
        width,
        height,
        [
          "PDF page 13 - 20-panel technical turnaround and geometry board",
          "multi-angle shape and component reference only - NO NUMERIC DIMENSIONS OR SCALE",
          "no millimetres derived; sizes stay unknown",
        ],
        { border: [0, 240, 255], w: width - 16 },
      );
      const svg = [
        `<rect x="6" y="6" width="${width - 12}" height="${height - 12}" fill="none" stroke="#00f0ff" stroke-width="4"/>`,
      ];
      await saveOverlay(sourcePath, overlayPath, width, height, svg, canvas);
      pageMetrics.vestVisible = true;
      pageMetrics.overlayNote = "cyan frame and banner: 20-panel board, no numeric dimensions or scale";
      entry.observedPixels = { greenPixelCount: green.greenPixelCount, largestGreenComponent: null, vestVisible: true };
    } else if (entry.page === 14) {
      const m = measurePage14(data, width, height);
      pageMetrics.measurements = m.measurements;
      pageMetrics.scaleSpreadPercent = m.scaleSpreadPercent;
      const panelBox = { x: 838, y: 816, width: 282, height: 186 };
      const canvas = new Uint8Array(width * height * 4);
      drawBanner(
        canvas,
        width,
        height,
        [
          "PDF PAGE 14 OVERLAY - PANEL 34 MEASURED SPECIFICATIONS (BASE SIZE - MEDIUM)",
          `SHOULDER ARROW ${m.shoulderSpanPx} PX = 420 MM -> ${m.shoulderMmPerPx} MM/PX`,
          `LENGTH ARROW ${m.lengthSpanPx} PX = 500 MM -> ${m.lengthMmPerPx} MM/PX`,
          `CHEST 88-112 CM IS STATED TEXT ONLY (YELLOW BOX); ARROWS DIFFER ${m.scaleSpreadPercent}% -> NOT ONE UNIFORM SCALE`,
        ],
        { border: [255, 212, 0], color: [255, 248, 214], w: width - 16 },
      );
      const svg = [
        bboxSvg(panelBox, "#ffd400", 3),
        bboxSvg({ x: m.shoulderArrow.x - 4, y: m.shoulderArrow.y - 4, width: m.shoulderArrow.widthPx + 8, height: m.shoulderArrow.heightPx + 8 }, "#ff4fd8", 2),
        bboxSvg({ x: m.verticalArrow.x - 4, y: m.verticalArrow.y - 4, width: m.verticalArrow.widthPx + 8, height: m.verticalArrow.heightPx + 8 }, "#ff4fd8", 2),
        bboxSvg({ x: m.bottomArrow.x - 4, y: m.bottomArrow.y - 4, width: m.bottomArrow.widthPx + 8, height: m.bottomArrow.heightPx + 8 }, "#ff4fd8", 2),
        `<rect x="1000" y="895" width="125" height="58" fill="none" stroke="#ffd400" stroke-width="2" stroke-dasharray="5 4"/>`,
      ];
      await saveOverlay(sourcePath, overlayPath, width, height, svg, canvas);
      pageMetrics.vestVisible = true;
      pageMetrics.overlayNote = "yellow panel box; magenta boxes on shoulder, length and bottom arrows; yellow dashed box around stated chest range text";
      entry.observedPixels = {
        greenPixelCount: green.greenPixelCount,
        largestGreenComponent: null,
        vestVisible: true,
        panel34VestGreenBBoxPx: {
          x: m.panelGreen.x,
          y: m.panelGreen.y,
          widthPx: m.panelGreen.widthPx,
          heightPx: m.panelGreen.heightPx,
        },
      };
      entry.measurements = m.measurements;
      entry.unmeasuredStatedDimensions = [
        {
          id: "chestAdjustableRangeMm",
          reason: "Stated as 88-112 cm adjustable range in panel 34 text; no arrow or pixel span is drawn for it, so no scale is derived from it.",
        },
      ];
    } else if (entry.page === 15) {
      const m = measurePage15(data, width, height);
      pageMetrics.measurements = m.measurements;
      pageMetrics.scaleSpreadPercent = m.scaleSpreadPercent;
      const canvas = new Uint8Array(width * height * 4);
      drawBanner(
        canvas,
        width,
        height,
        [
          "PDF PAGE 15 OVERLAY - DIMENSIONS (REFERENCE - SIZE M) PANEL AND 6 COLOUR VARIANTS (RIGHT DASHED BOX)",
          `FRONT 42 CM ARROW ${m.frontSpanPx} PX -> ${m.frontMmPerPx} MM/PX; BACK 42 CM ARROW ${m.backSpanPx} PX -> ${m.backMmPerPx} MM/PX`,
          `LENGTH 50 CM ARROW ${m.lengthSpanPx} PX -> ${m.lengthMmPerPx} MM/PX`,
          `DRAWING BOXES: FRONT ${m.frontDrawing.widthPx}X${m.frontDrawing.heightPx} PX, BACK ${m.backDrawing.widthPx}X${m.backDrawing.heightPx} PX; ARROWS DIFFER ${m.scaleSpreadPercent}% -> NOT ONE UNIFORM SCALE`,
          "CYAN = LINE-DRAWING BOXES; MAGENTA = MEASURED ARROWS; STATED REFERENCE SIZE M IS NOT A PHYSICAL MEASUREMENT",
        ],
        { border: [255, 212, 0], color: [255, 248, 214], w: width - 16 },
      );
      const svg = [
        `<rect x="886" y="817" width="316" height="184" fill="none" stroke="#ffd400" stroke-width="3"/>`,
        bboxSvg({ x: m.frontDrawing.x, y: m.frontDrawing.y, width: m.frontDrawing.widthPx, height: m.frontDrawing.heightPx }, "#00f0ff", 2),
        bboxSvg({ x: m.backDrawing.x, y: m.backDrawing.y, width: m.backDrawing.widthPx, height: m.backDrawing.heightPx }, "#00f0ff", 2),
        bboxSvg({ x: m.frontArrow.x - 4, y: m.frontArrow.y - 4, width: m.frontArrow.widthPx + 8, height: m.frontArrow.heightPx + 8 }, "#ff4fd8", 2),
        bboxSvg({ x: m.backArrow.x - 4, y: m.backArrow.y - 4, width: m.backArrow.widthPx + 8, height: m.backArrow.heightPx + 8 }, "#ff4fd8", 2),
        bboxSvg({ x: m.verticalArrow.x - 4, y: m.verticalArrow.y - 4, width: m.verticalArrow.widthPx + 8, height: m.verticalArrow.heightPx + 8 }, "#ff4fd8", 2),
        `<rect x="1205" y="817" width="323" height="184" fill="none" stroke="#ffd400" stroke-width="2" stroke-dasharray="8 5"/>`,
      ];
      await saveOverlay(sourcePath, overlayPath, width, height, svg, canvas);
      pageMetrics.vestVisible = true;
      pageMetrics.overlayNote = "yellow dimensions panel and colour variants boxes; cyan boxes around front/back line drawings; magenta boxes around the three measured arrows";
      entry.observedPixels = {
        greenPixelCount: green.greenPixelCount,
        largestGreenComponent: null,
        vestVisible: true,
      };
      entry.measurements = m.measurements;
      entry.unmeasuredStatedDimensions = [];
    } else {
      throw new Error(`unhandled page ${entry.page}`);
    }

    entry.overlayPath = overlayPath.replaceAll("\\", "/");
    entry.overlayRelativePath = overlayPath.replaceAll("\\", "/");
    metrics.pages[String(entry.page)] = pageMetrics;
    console.log(
      `page ${String(entry.page).padStart(2, "0")} overlay ${overlayName} green=${green.greenPixelCount}${pageMetrics.largestGreenComponent ? ` bbox=${pageMetrics.largestGreenComponent.widthPx}x${pageMetrics.largestGreenComponent.heightPx}` : ""}`
    );
  }

  const viewImages = manifest.images.filter((entry) => !entry.excluded);
  const excludedImages = manifest.images.filter((entry) => entry.excluded);
  manifest.imageCount = manifest.images.length;
  manifest.totalBytes = manifest.images.reduce((sum, entry) => sum + entry.bytes, 0);
  manifest.vestViewCount = viewImages.length;
  manifest.vestViewPages = viewImages.map((entry) => entry.page);
  manifest.viewBytes = viewImages.reduce((sum, entry) => sum + entry.bytes, 0);
  manifest.excludedCount = excludedImages.length;
  manifest.excludedPages = excludedImages.map((entry) => entry.page);
  manifest.exclusionPolicy =
    "Pages 4, 5, 10, 11 and 12 show the black base garment only and no vest. Their extracted JPEGs and overlays stay on disk and in this manifest as extracted evidence, but they are excluded from the registered vest reference views with reason 'base garment only, no vest'.";
  manifest.overlays = {
    directory: OVERLAY_DIR.replaceAll("\\", "/"),
    count: manifest.images.length,
    metricsFile: METRICS_PATH.replaceAll("\\", "/"),
    note: "One overlay PNG per extracted image; source pixel dimensions preserved. Overlays are evidence drawings, not measurements of a physical vest. Extracted images for excluded base-only pages also keep their overlay PNGs on disk.",
  };
  const overlayNotes = [
    "One overlay PNG per image is written under evidence/ref-pack/overlays; overlay-metrics.json records green pixel counts, shape bboxes and page 14/15 arrow measurements.",
    "Pages 14 and 15 arrow spans give different implied mm/px values; each is recorded separately and no single uniform scale is asserted.",
    `Excluded base-only pages ${excludedImages.map((entry) => entry.page).join(", ")}: kept as extracted evidence with overlay PNGs and sha256; not registered as vest reference views (reason: ${EXCLUSION_REASON}).`,
  ];
  manifest.notes = [
    ...(manifest.notes ?? []).filter((note) => !overlayNotes.includes(note)),
    ...overlayNotes,
  ];
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(CANONICAL_MANIFEST, manifestText);
  writeFileSync(EVIDENCE_MANIFEST, manifestText);
  writeFileSync(METRICS_PATH, `${JSON.stringify(metrics, null, 2)}\n`);
  console.log(`wrote ${manifest.images.length} overlays and ${METRICS_PATH}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
