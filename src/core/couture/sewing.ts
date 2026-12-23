/**
 * ==========================================================
 * LÉLU — FROM PATTERN TO SEWING
 *
 * Everything a maker needs after the pattern is drafted:
 *
 *   patternSheetSvg   the pieces at TRUE SCALE (1 svg unit = 1 mm, sized in
 *                     mm), cut line with real seam allowance, stitch line,
 *                     grainline arrow, notches, labels and a 100 mm test
 *                     square to check the print scale
 *   cuttingLayout     every piece (× its cut count, fold pieces opened)
 *                     packed on the fabric width per fabric, grain kept
 *                     along the length; the length used is the yardage
 *   billOfMaterials   fabrics in metres (+10 % for matching and shrinkage)
 *                     and the trims the garments call for
 *   sewingOrder       the construction sequence per garment, naming the
 *                     pieces, seams, seam finishes and allowances
 *   techPack          all of it as one structure, plus markdown
 *
 * Pure: no DOM. Geometry is deterministic.
 * ==========================================================
 */

import { cutOutline, netOutline, notchPositions } from "./pattern";
import type { Fabric, FashionPattern, FashionPiece, GarmentId } from "./fashionBlocks";

type Vec2 = { x: number; y: number };
const bbox = (pts: Vec2[]) => {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A piece's cut outline, opened out if it is cut on a fold (mirrored across x = 0). */
export function openedCut(piece: FashionPiece): Vec2[] {
  const cut = cutOutline(piece);
  if (!piece.onFold) return cut;
  return [...cut, ...[...cut].reverse().map((p) => ({ x: -p.x, y: p.y }))];
}

/* ------------------------------------------------------------------ *
 * True-scale pattern sheet
 * ------------------------------------------------------------------ */

export function patternSheetSvg(pattern: FashionPattern, opts: { sheetWidthMm?: number; gapMm?: number } = {}): { svg: string; widthMm: number; heightMm: number } {
  const W = opts.sheetWidthMm ?? 1500, gap = opts.gapMm ?? 40, margin = 30;
  let x = margin, y = margin + 160, rowH = 0;
  const parts: string[] = [];
  for (const piece of pattern.pieces) {
    const cut = cutOutline(piece);
    const b = bbox(cut);
    const w = b.maxX - b.minX, h = b.maxY - b.minY;
    if (x + w > W - margin) {
      x = margin;
      y += rowH + gap + 40;
      rowH = 0;
    }
    // Draft space is y-up; the sheet is y-down: flip inside the piece box.
    const tx = (px: number) => (x + (px - b.minX)).toFixed(1);
    const ty = (py: number) => (y + (b.maxY - py)).toFixed(1);
    const path = (pts: Vec2[]) => `M${pts.map((p) => `${tx(p.x)},${ty(p.y)}`).join("L")}Z`;
    const net = netOutline(piece);
    const g = piece.grainline;
    parts.push(`<g data-piece="${esc(piece.id)}">`);
    parts.push(`<path d="${path(cut)}" fill="#fdf8f0" stroke="#111" stroke-width="1.2"/>`);
    parts.push(`<path d="${path(net)}" fill="none" stroke="#7a3b5c" stroke-width="0.8" stroke-dasharray="6 4"/>`);
    for (const opening of piece.cutouts ?? []) {
      if (opening.points.length < 3) continue;
      parts.push(`<path d="${path(opening.points)}" fill="#ffffff" stroke="#111" stroke-width="1" data-opening="${esc(opening.id)}"/>`);
    }
    parts.push(`<line x1="${tx(g.a.x)}" y1="${ty(g.a.y)}" x2="${tx(g.b.x)}" y2="${ty(g.b.y)}" stroke="#111" stroke-width="0.9" marker-start="url(#arrow)" marker-end="url(#arrow)"/>`);
    for (const n of notchPositions(piece)) parts.push(`<circle cx="${tx(n.x)}" cy="${ty(n.y)}" r="3" fill="#b45309"/><text x="${(+tx(n.x) + 5).toFixed(1)}" y="${ty(n.y)}" font-size="9" font-family="sans-serif" fill="#b45309">${esc(n.label)}</text>`);
    if (piece.onFold) {
      const foldX = tx(0);
      parts.push(`<line x1="${foldX}" y1="${ty(b.maxY)}" x2="${foldX}" y2="${ty(b.minY)}" stroke="#2563eb" stroke-width="2" stroke-dasharray="14 6"/><text x="${(+foldX + 6).toFixed(1)}" y="${(+ty(b.maxY) + 20).toFixed(1)}" font-size="12" fill="#2563eb" font-family="sans-serif">PLACE ON FOLD</text>`);
    }
    const cx = (x + w / 2).toFixed(1), cy = (y + h / 2).toFixed(1);
    const fs = Math.max(9, Math.min(22, w / 14));
    parts.push(`<text x="${cx}" y="${cy}" text-anchor="middle" font-size="${fs.toFixed(0)}" font-family="sans-serif" font-weight="700" fill="#111">${esc(piece.label)}</text>`);
    parts.push(`<text x="${cx}" y="${(+cy + fs + 4).toFixed(1)}" text-anchor="middle" font-size="${(fs * 0.62).toFixed(0)}" font-family="sans-serif" fill="#333">${esc(`${pattern.name} · size ${pattern.size} · cut ${piece.cut} · ${piece.fabric} · SA ${piece.seamAllowance} mm`)}</text>`);
    parts.push(`</g>`);
    x += w + gap;
    rowH = Math.max(rowH, h);
  }
  const H = y + rowH + margin + 20;
  const header = `<text x="${margin}" y="${margin + 26}" font-size="28" font-family="sans-serif" font-weight="700">${esc(pattern.title)}</text>
<text x="${margin}" y="${margin + 56}" font-size="16" font-family="sans-serif">Size ${esc(pattern.size)} · ${pattern.pieces.length} pieces · true scale: print at 100 %, check the square below measures 100 mm</text>
<rect x="${margin}" y="${margin + 70}" width="100" height="100" fill="none" stroke="#111" stroke-width="1"/><text x="${margin + 108}" y="${margin + 126}" font-size="13" font-family="sans-serif">100 mm test square</text>
<text x="${margin + 300}" y="${margin + 100}" font-size="13" font-family="sans-serif">— solid: cut line (seam allowance included) · dashed: stitch line · arrow: grainline · dots: notches</text>`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H.toFixed(0)}mm" viewBox="0 0 ${W} ${H.toFixed(0)}">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#111"/></marker></defs>
<rect width="100%" height="100%" fill="#ffffff"/>
${header}
${parts.join("\n")}
</svg>`;
  return { svg, widthMm: W, heightMm: Math.round(H) };
}

/* ------------------------------------------------------------------ *
 * Cutting layout and yardage
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * True-scale DXF sheet and measurement checks
 * ------------------------------------------------------------------ */

const dxfText = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?");
const dxfPieceId = (id: string) => id.toUpperCase().replace(/[^A-Z0-9_-]/g, "_");

/** DXF R12 pattern sheet in millimetres: 1 drawing unit = 1 mm, with a 100 mm test square. */
export function patternSheetDxf(pattern: FashionPattern, opts: { sheetWidthMm?: number; gapMm?: number } = {}): { dxf: string; widthMm: number; heightMm: number; scaleNote: string } {
  const W = opts.sheetWidthMm ?? 1500;
  const gap = opts.gapMm ?? 40;
  const margin = 30;
  let x = margin, y = margin + 160, rowH = 0;
  const placed: Array<{ piece: FashionPiece; x: number; y: number; w: number; h: number; cut: Vec2[]; net: Vec2[]; b: { minX: number; maxX: number; minY: number; maxY: number } }> = [];
  for (const piece of pattern.pieces) {
    const cut = cutOutline(piece);
    const b = bbox(cut);
    const w = b.maxX - b.minX, h = b.maxY - b.minY;
    if (x + w > W - margin) {
      x = margin;
      y += rowH + gap + 40;
      rowH = 0;
    }
    const net = netOutline(piece);
    placed.push({ piece, x, y, w, h, cut, net, b });
    x += w + gap;
    rowH = Math.max(rowH, h);
  }
  const H = Math.round(y + rowH + margin + 20);
  const layers = ["0"];
  for (const p of placed) {
    const id = dxfPieceId(p.piece.id);
    layers.push(`CUT_${id}`, `NET_${id}`, `OPEN_${id}`, `GRAIN_${id}`, `NOTCH_${id}`);
  }
  layers.push("ANNOTATION", "SCALE");
  const entities: string[] = [];
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number) => {
    entities.push("0", "LINE", "8", layer, "10", x1.toFixed(3), "20", y1.toFixed(3), "30", "0", "11", x2.toFixed(3), "21", y2.toFixed(3), "31", "0");
  };
  const text = (layer: string, x0: number, y0: number, height: number, value: string) => {
    entities.push("0", "TEXT", "8", layer, "10", x0.toFixed(3), "20", y0.toFixed(3), "30", "0", "40", height.toFixed(2), "1", dxfText(value));
  };
  const poly = (layer: string, pts: Vec2[], tx: (px: number) => number, ty: (py: number) => number) => {
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      line(layer, tx(a.x), ty(a.y), tx(b.x), ty(b.y));
    }
  };
  for (const item of placed) {
    const { piece, x: px0, y: py0, w, b, cut, net } = item;
    const id = dxfPieceId(piece.id);
    const tx = (px: number) => px0 + (px - b.minX);
    const ty = (py: number) => H - (py0 + (b.maxY - py));
    poly(`CUT_${id}`, cut, tx, ty);
    poly(`NET_${id}`, net, tx, ty);
    for (const opening of piece.cutouts ?? []) if (opening.points.length >= 3) poly(`OPEN_${id}`, opening.points, tx, ty);
    const g = piece.grainline;
    line(`GRAIN_${id}`, tx(g.a.x), ty(g.a.y), tx(g.b.x), ty(g.b.y));
    for (const n of notchPositions(piece)) {
      entities.push("0", "CIRCLE", "8", `NOTCH_${id}`, "10", tx(n.x).toFixed(3), "20", ty(n.y).toFixed(3), "30", "0", "40", "3");
    }
    const fs = Math.max(9, Math.min(22, w / 14));
    text("ANNOTATION", px0 + w / 2, ty(b.minY + (b.maxY - b.minY) / 2), fs, piece.label);
    text("ANNOTATION", px0 + w / 2, ty(b.minY + (b.maxY - b.minY) / 2) - fs * 1.4, Math.max(6, fs * 0.55), `${pattern.name} · size ${pattern.size} · cut ${piece.cut} · ${piece.fabric} · SA ${piece.seamAllowance} mm`);
  }
  // 100 mm test square and scale note in the header.
  const sx0 = margin, sy0 = margin + 70;
  const sqX1 = sx0, sqX2 = sx0 + 100, sqY1 = H - sy0, sqY2 = H - (sy0 + 100);
  line("SCALE", sqX1, sqY1, sqX2, sqY1);
  line("SCALE", sqX2, sqY1, sqX2, sqY2);
  line("SCALE", sqX2, sqY2, sqX1, sqY2);
  line("SCALE", sqX1, sqY2, sqX1, sqY1);
  text("ANNOTATION", margin, H - margin - 26, 18, pattern.title);
  text("ANNOTATION", margin, H - margin - 52, 10, `Size ${pattern.size} · ${pattern.pieces.length} pieces · TRUE SCALE 1:1 — 1 drawing unit = 1 mm; print at 100 %, check 100 mm test square`);
  const chestPiece = placed.find((p) => p.piece.id === "vest-back") ?? placed[0];
  const chestWidth = chestPiece ? bbox(chestPiece.net) : { minX: 0, maxX: 0 };
  const scaleNote = `TRUE SCALE 1:1 - 1 drawing unit = 1 mm. 100 mm test square on SCALE layer. ${chestPiece ? `${chestPiece.piece.id} net width ${(chestWidth.maxX - chestWidth.minX).toFixed(2)} mm.` : ""}`;
  text("ANNOTATION", margin + 108, H - (sy0 + 78), 9, scaleNote);
  const layerTable = layers.map((name) => ["0", "LAYER", "2", name, "70", "0"].join("\n")).join("\n");
  const dxf = [
    "0", "SECTION", "2", "HEADER",
    "9", "$ACADVER", "1", "AC1009",
    "9", "$INSUNITS", "70", "4",
    "9", "$MEASUREMENT", "70", "1",
    "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES",
    "0", "TABLE", "2", "LAYER", "70", String(layers.length),
    layerTable,
    "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
    ...entities,
    "0", "ENDSEC", "0", "EOF",
  ].join("\n");
  return { dxf, widthMm: W, heightMm: H, scaleNote };
}

export interface SvgPatternMeasurement {
  pieceId: string;
  sheetWidthMm: number;
  pieceCount: number;
  netWidthMm: number;
  netHeightMm: number;
  cutWidthMm: number;
  cutHeightMm: number;
  testSquareMm: number;
  scaleText: boolean;
  ok: boolean;
}

function parsePathExtent(d: string): { widthMm: number; heightMm: number; points: number } {
  const xs: number[] = [], ys: number[] = [];
  const re = /(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    xs.push(Number(m[1]));
    ys.push(Number(m[2]));
  }
  if (!xs.length) return { widthMm: 0, heightMm: 0, points: 0 };
  return { widthMm: Math.round((Math.max(...xs) - Math.min(...xs)) * 100) / 100, heightMm: Math.round((Math.max(...ys) - Math.min(...ys)) * 100) / 100, points: xs.length };
}

/** Parse the true-scale SVG and measure one piece's net and cut outlines in file units (mm). */
export function measureSvgPattern(svg: string, pieceId: string): SvgPatternMeasurement {
  const group = new RegExp(`<g data-piece="${pieceId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">([\\s\\S]*?)<\\/g>`).exec(svg);
  const body = group?.[1] ?? "";
  const netPath = /<path d="([^"]+)" fill="none" stroke="#7a3b5c"/.exec(body)?.[1] ?? "";
  const cutPath = /<path d="([^"]+)" fill="#fdf8f0"/.exec(body)?.[1] ?? "";
  const net = parsePathExtent(netPath);
  const cut = parsePathExtent(cutPath);
  const sheetWidthMm = Number(/<svg[^>]*width="([\d.]+)mm"/.exec(svg)?.[1] ?? NaN);
  const testSquareMm = /<rect x="[^"]+" y="[^"]+" width="100" height="100"/.test(svg) ? 100 : 0;
  const scaleText = /true scale: print at 100 %/.test(svg) && /100 mm test square/.test(svg);
  const pieceCount = (svg.match(/<g data-piece=/g) ?? []).length;
  const ok = scaleText && testSquareMm === 100 && Number.isFinite(sheetWidthMm) && sheetWidthMm > 0 && net.widthMm > 0;
  return { pieceId, sheetWidthMm, pieceCount, netWidthMm: net.widthMm, netHeightMm: net.heightMm, cutWidthMm: cut.widthMm, cutHeightMm: cut.heightMm, testSquareMm, scaleText, ok };
}

export interface DxfPatternMeasurement {
  pieceId: string;
  netWidthMm: number;
  netHeightMm: number;
  netLayer: string;
  scaleText: boolean;
  testSquareWidthMm: number;
  testSquareHeightMm: number;
  unitsMm: boolean;
  ok: boolean;
}

function parseDxfLines(dxf: string): Array<{ layer: string; x1: number; y1: number; x2: number; y2: number }> {
  const rows = dxf.split(/\r?\n/);
  const out: Array<{ layer: string; x1: number; y1: number; x2: number; y2: number }> = [];
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i] !== "0" || rows[i + 1] !== "LINE") continue;
    const values: Record<string, string> = {};
    let j = i + 2;
    while (j + 1 < rows.length && rows[j] !== "0") {
      values[rows[j]] = rows[j + 1];
      j += 2;
    }
    if (values["8"]) out.push({ layer: values["8"], x1: Number(values["10"]), y1: Number(values["20"]), x2: Number(values["11"]), y2: Number(values["21"]) });
    i = j - 1;
  }
  return out;
}

/** Parse the DXF and measure one piece's NET layer plus the 100 mm scale square. */
export function measureDxfPattern(dxf: string, pieceId: string): DxfPatternMeasurement {
  const netLayer = `NET_${dxfPieceId(pieceId)}`;
  const lines = parseDxfLines(dxf);
  const net = lines.filter((l) => l.layer === netLayer);
  const xs = net.flatMap((l) => [l.x1, l.x2]);
  const ys = net.flatMap((l) => [l.y1, l.y2]);
  const scaleLines = lines.filter((l) => l.layer === "SCALE");
  const sxs = scaleLines.flatMap((l) => [l.x1, l.x2]);
  const sys = scaleLines.flatMap((l) => [l.y1, l.y2]);
  const testSquareWidthMm = sxs.length ? Math.round((Math.max(...sxs) - Math.min(...sxs)) * 100) / 100 : 0;
  const testSquareHeightMm = sys.length ? Math.round((Math.max(...sys) - Math.min(...sys)) * 100) / 100 : 0;
  const netWidthMm = xs.length ? Math.round((Math.max(...xs) - Math.min(...xs)) * 100) / 100 : 0;
  const netHeightMm = ys.length ? Math.round((Math.max(...ys) - Math.min(...ys)) * 100) / 100 : 0;
  const scaleText = /TRUE SCALE 1:1/.test(dxf) && /100 mm test square/.test(dxf);
  const unitsMm = /\$INSUNITS\s*\n\s*70\s*\n\s*4/.test(dxf);
  const ok = scaleText && unitsMm && testSquareWidthMm === 100 && testSquareHeightMm === 100 && netWidthMm > 0;
  return { pieceId, netWidthMm, netHeightMm, netLayer, scaleText, testSquareWidthMm, testSquareHeightMm, unitsMm, ok };
}

export interface Placement {
  garment: GarmentId;
  piece: string;
  label: string;
  copy: number;
  x: number;
  y: number;
  w: number;
  h: number;
  mirrored: boolean;
}
export interface FabricLayout {
  fabric: Fabric;
  widthMm: number;
  lengthMm: number;
  utilisation: number;
  placements: Placement[];
}

const FABRIC_WIDTH: Record<Fabric, number> = { shell: 1500, lining: 1400, rib: 1000, mesh: 1500, gel: 1200, trim: 800 };

/** Shelf packing per fabric, tallest first, grain along the fabric length (no rotation). */
export function cuttingLayout(patterns: FashionPattern[], widths: Partial<Record<Fabric, number>> = {}): FabricLayout[] {
  const groups = new Map<Fabric, Array<{ p: FashionPattern; piece: FashionPiece; copy: number; w: number; h: number; area: number }>>();
  for (const p of patterns)
    for (const piece of p.pieces) {
      const b = bbox(openedCut(piece));
      for (let c = 1; c <= piece.cut; c++) {
        const list = groups.get(piece.fabric) ?? [];
        list.push({ p, piece, copy: c, w: Math.ceil(b.maxX - b.minX), h: Math.ceil(b.maxY - b.minY), area: piece.areaMm2 });
        groups.set(piece.fabric, list);
      }
    }
  const out: FabricLayout[] = [];
  for (const [fabric, items] of groups) {
    const W = widths[fabric] ?? FABRIC_WIDTH[fabric];
    const gap = 10;
    items.sort((a, b) => b.h - a.h);
    const placements: Placement[] = [];
    let x = 0, y = 0, rowH = 0;
    for (const it of items) {
      if (it.w > W) throw new Error(`${it.piece.label} (${it.w} mm) is wider than the ${fabric} (${W} mm)`);
      if (x + it.w > W) {
        x = 0;
        y += rowH + gap;
        rowH = 0;
      }
      placements.push({ garment: it.p.garment, piece: it.piece.id, label: it.piece.label, copy: it.copy, x, y, w: it.w, h: it.h, mirrored: it.copy % 2 === 0 && it.piece.cut === 2 });
      x += it.w + gap;
      rowH = Math.max(rowH, it.h);
    }
    const length = y + rowH;
    const used = items.reduce((s, i) => s + i.area, 0);
    out.push({ fabric, widthMm: W, lengthMm: length, utilisation: +(used / (W * length)).toFixed(3), placements });
  }
  return out;
}

export function cuttingLayoutSvg(layout: FabricLayout, scale = 0.25): string {
  const W = layout.widthMm * scale, H = layout.lengthMm * scale;
  const colors: Record<string, string> = { "wide-cargo-trousers": "#a16207", "oversized-bomber": "#7e22ce", "crossover-bralette": "#be185d", "slime-vest": "#0f766e" };
  const boxes = layout.placements
    .map((p) => `<g><rect x="${(p.x * scale).toFixed(1)}" y="${(p.y * scale).toFixed(1)}" width="${(p.w * scale).toFixed(1)}" height="${(p.h * scale).toFixed(1)}" fill="${colors[p.garment]}33" stroke="${colors[p.garment]}" stroke-width="1"/><text x="${((p.x + p.w / 2) * scale).toFixed(1)}" y="${((p.y + p.h / 2) * scale).toFixed(1)}" font-size="9" text-anchor="middle" font-family="sans-serif">${esc(p.label)}${p.mirrored ? " (flip)" : ""}</text></g>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${(W + 40).toFixed(0)}" height="${(H + 60).toFixed(0)}" viewBox="-20 -40 ${(W + 40).toFixed(0)} ${(H + 60).toFixed(0)}"><rect x="-20" y="-40" width="100%" height="100%" fill="#fff"/><text x="0" y="-20" font-size="13" font-family="sans-serif" font-weight="700">${layout.fabric}: ${layout.widthMm} mm wide · ${(layout.lengthMm / 1000).toFixed(2)} m used · ${(layout.utilisation * 100).toFixed(0)} % utilised</text><rect width="${W.toFixed(1)}" height="${H.toFixed(1)}" fill="none" stroke="#444" stroke-dasharray="4 3"/>${boxes}</svg>`;
}

/* ------------------------------------------------------------------ *
 * Bill of materials and sewing order
 * ------------------------------------------------------------------ */

export interface BomLine {
  item: string;
  quantity: string;
  for: string;
  note?: string;
}

const FABRIC_DESC: Record<Fabric, string> = {
  shell: "Shell: brushed cotton twill, 280–320 g/m², patchwork camo print (mauve / olive / black) with copper metallic thread",
  lining: "Lining: satin-back viscose, blush",
  rib: "Rib knit 2×2, black, with ≥ 40 % stretch",
  mesh: "Power mesh, nude (cup lining)",
  gel: "Gel body: platinum-cured silicone gel sheet, translucent green",
  trim: "Trim: gel edge binding / strap stock, translucent green",
};

const VEST_FABRIC_DESC: Partial<Record<Fabric, string>> = {
  gel: "Gel body: platinum-cured silicone gel sheet, translucent green (thickness from the P4 vest-spec choice)",
  lining: "Lining: stretch liner fabric for the gel body, slate",
  trim: "Trim: gel edge binding / strap stock, translucent green",
};

export function billOfMaterials(patterns: FashionPattern[], layouts: FabricLayout[]): BomLine[] {
  const has = (g: GarmentId) => patterns.some((p) => p.garment === g);
  const lines: BomLine[] = layouts.map((l) => {
    const garments = [...new Set(l.placements.map((p) => p.garment))];
    const vestOnly = garments.length === 1 && garments[0] === "slime-vest";
    const description = vestOnly ? VEST_FABRIC_DESC[l.fabric] ?? FABRIC_DESC[l.fabric] : FABRIC_DESC[l.fabric];
    return {
      item: description,
      quantity: `${((l.lengthMm * 1.1) / 1000).toFixed(2)} m at ${l.widthMm} mm wide`,
      for: garments.join(", "),
      note: vestOnly ? "includes 10 % for cutting and shrinkage; gel sheet and lining laid on the standard roll width" : "includes 10 % for matching and shrinkage; pre-wash",
    };
  });
  const bomber = patterns.find((p) => p.garment === "oversized-bomber");
  const trousers = patterns.find((p) => p.garment === "wide-cargo-trousers");
  if (bomber) {
    const zip = Math.round((bomber.derived.bodyLength - 85 + 60) / 10) * 10;
    lines.push({ item: "Separating zip, metal, copper finish", quantity: `1 × ${zip} mm`, for: "oversized-bomber" });
    lines.push({ item: "Fusible interfacing, light", quantity: "0.30 m", for: "oversized-bomber", note: "zip facings" });
  }
  if (trousers) {
    lines.push({ item: "Drawstring cord, 8 mm", quantity: `${((trousers.measurements.waist + 900) / 1000).toFixed(2)} m`, for: "wide-cargo-trousers" });
    lines.push({ item: "Metal eyelets 12 mm, copper", quantity: "2", for: "wide-cargo-trousers" });
    lines.push({ item: "Snaps or copper hooks", quantity: "4", for: "wide-cargo-trousers", note: "pocket flaps" });
  }
  if (has("crossover-bralette")) {
    lines.push({ item: "Plush-back elastic 40 mm", quantity: "0.80 m", for: "crossover-bralette" });
    lines.push({ item: "Hook-and-eye tape, 2 rows", quantity: "1", for: "crossover-bralette" });
  }
  const vest = patterns.find((p) => p.garment === "slime-vest");
  if (vest) {
    for (const h of vest.hardware ?? []) {
      lines.push({ item: h.item, quantity: `${h.quantity}${h.unit ? ` ${h.unit}` : ""}`, for: "slime-vest", note: [h.placement, h.note].filter(Boolean).join("; ") });
    }
  }
  const outfitOnly = patterns.some((p) => p.garment !== "slime-vest");
  if (outfitOnly) {
    lines.push({ item: "Copper curb chain, 4–6 mm", quantity: "≈ 6 m", for: "all", note: "cut to the reference's drapes; jump rings to attach" });
    lines.push({ item: "Fabric rose appliqués, dusty rose", quantity: "≈ 6", for: "all", note: "jacket sleeves, chest, trouser pocket" });
    lines.push({ item: "Crystal point charms, blush quartz look", quantity: "≈ 24", for: "all" });
    lines.push({ item: "Star and crescent charms, copper", quantity: "≈ 8", for: "all" });
    lines.push({ item: "Polyester thread, colour-matched + topstitch thread", quantity: "4 + 1 spools", for: "all" });
  } else if (vest) {
    lines.push({ item: "Silicone adhesive and translucent gel-welding thread", quantity: "1 kit", for: "slime-vest", note: "gel seams, trim binding and hardware seating" });
  }
  return lines;
}

export function sewingOrder(p: FashionPattern): string[] {
  switch (p.garment) {
    case "wide-cargo-trousers":
      return [
        "Pre-wash the twill. Cut: front ×2, back ×2, casing ×1, cargo pocket ×2, flap ×4, chain-loop strip ×1. Transfer the knee and crotch notches.",
        "Cargo pockets: press the 30 mm box pleat, hem the top edge (double-turn 20 mm), press the other edges under 10 mm.",
        "Flaps: sew pairs right sides together (10 mm), trim, turn, topstitch 6 mm; set the snaps.",
        "Sew the side seams front to back (10 mm), flat-felled; topstitch.",
        "Place the pockets on the side seam at the knee notch; edge-stitch; sew each flap 15 mm above its pocket and topstitch down.",
        "Sew the inseams (flat-felled), easing the back over the thigh.",
        "Turn one leg right side out, slip it inside the other and sew the crotch seam in one pass (10 mm); stitch again 3 mm away and overlock.",
        "Chain loops: fold the strip in quarters, edge-stitch both sides, cut 8 loops of 80 mm; baste them at the waist edge (front pocket line, side seams, back).",
        "Casing: set two 12 mm eyelets at centre front, 30 mm apart; join the casing ends; fold lengthwise; sew to the waist (10 mm), catching the loops; overlock; thread the drawstring.",
        "Hem: double-turn 25 mm. The 180 mm stacking length is kept, so the hem bunches over the shoe.",
        "Hardware: clip the copper chains through the loops; hand-stitch roses and charms.",
      ];
    case "oversized-bomber":
      return [
        "Cut shell: front ×2, back ×1 on the fold, sleeve ×2. Rib: cuff ×2, hem band ×1, collar ×1. Lining: front ×2, back ×1, sleeve ×2. Fuse the interfacing on the front zip edges.",
        "Shell: sew the shoulders (10 mm, taped), set the sleeves easing the low cap into the dropped armhole, then sew the side and underarm seams in one pass.",
        "Gather the sleeve ends; fold the cuffs, stretch them on and sew (10 mm, overlock).",
        "Fold the hem band, stretch it to the body hem, sew; fold the collar and sew it to the neckline.",
        "Zip: sew each zip half to the centre fronts right sides together, the rib ends folded in.",
        "Lining: assemble the same way, leaving a 200 mm opening in one sleeve seam.",
        "Bag the lining: sew lining to the shell along the fronts (over the zip tape), the inside of the collar and the hem band; then the cuffs. Turn through the sleeve opening and close it by machine.",
        "Topstitch 6 mm along the zip; press with a cloth.",
        "Embellish: hand-stitch the rose appliqués (shoulder, chest), then the copper chains, crystal points and charms following the reference.",
      ];
    case "crossover-bralette":
      return [
        "Cut: cup ×2 shell and ×2 mesh, under-band ×1, straps ×2.",
        "Baste each mesh cup to its shell cup, wrong sides together; bind the neckline edge with a 10 mm self binding.",
        "Gather 15 mm across each cup's base; sew the cups to the under-band (6 mm), centre front meeting.",
        "Enclose the 40 mm plush elastic in the band; overlock; set the hook-and-eye at centre back.",
        "Straps: sew, turn and press; attach at the cup points, cross them at the back and attach to the band.",
        "Finish: copper chain along the necklines, rose and crystal pendant at centre front.",
      ];
    case "slime-vest": {
      const d = p.derived;
      const cutCount = (id: string) => p.pieces.find((pc) => pc.id === id)?.cut ?? 0;
      const hardware = p.hardware ?? [];
      const hwText = hardware.map((h) => `${h.quantity} × ${h.item}`).join(", ");
      const sa = d.seamAllowanceMm ?? 10;
      return [
        `Cut gel: front left ×${cutCount("vest-front-left")}, front right ×${cutCount("vest-front-right")}, back ×${cutCount("vest-back")}, hem drips ×${cutCount("vest-hem-drip")}. Cut each traced front opening from the gel fronts (opening fragments at centre front join when the fronts are closed). Cut lining: front left/right and back ×1, matching every opening. Cut trim: shoulder straps ×${cutCount("vest-shoulder-strap")}, neckline trim ×${cutCount("vest-neckline-trim")}, armhole trims left/right ×${cutCount("vest-armhole-trim-left")}, side closures ×${cutCount("vest-side-closure")}. Do not cut the hardware placement template.`,
        `Lay the gel fronts right sides together at centre front; close the centre-front seam with the ${sa} mm seam allowance, matching the traced opening edges where an opening crosses centre front. Weld or sew the seam and press flat.`,
        "Sew the lining fronts at centre front the same way, leaving the traced openings clear. Lay each lining front to its gel front wrong sides together and baste around the opening edges and outer edges, keeping every opening cut open.",
        `Attach the shoulder straps to the front shoulder edges (${sa} mm), notch to notch. Join the back panel to the straps at the back shoulders, then close the side seams of the shell (${sa} mm) and lining (${sa} mm).`,
        `Bind the back neckline with the neckline trim (right sides together, ${sa} mm), turn the trim to the inside and topstitch. Bind each front armhole with its matching armhole trim the same way, matching the armhole notch.`,
        `Sew the ${cutCount("vest-side-closure")} side-closure straps: fold each ${p.pieces.find((pc) => pc.id === "vest-side-closure")?.outline ? Math.max(...(p.pieces.find((pc) => pc.id === "vest-side-closure")?.outline ?? []).map((q) => q.x)) : 38} mm strap lengthwise, topstitch both long edges, then set a side buckle at each end through the marked buckle holes. Attach two straps to each side of the vest at the side seam notches.`,
        `Sew the ${cutCount("vest-hem-drip")} hem drips to the lower gel hem, centred on their traced drip positions, welding or sewing ${sa} mm and blending the seam edge.`,
        "Bind the bagged lining to the shell around the neckline, armholes and side openings; turn through one side opening and close it. Keep all front openings and back panel slots open.",
        `Hardware: drill the front node holes and the back core-dock hole using the placement template. Fit: ${hwText}. Connect the lumbar battery and conductor ribbon on the back panel.`,
        `Final check: measure the ${d.chestWidthMm ?? "stated"} mm chest width across the finished front and back, verify the 100 mm test square on the true-scale sheet, check every seam and opening edge, and clean the gel.`,
      ];
    }
  }
}

/* ------------------------------------------------------------------ *
 * The tech pack
 * ------------------------------------------------------------------ */

export interface TechPack {
  title: string;
  size: string;
  reference?: string;
  patterns: FashionPattern[];
  layouts: FabricLayout[];
  bom: BomLine[];
  sewing: Record<string, string[]>;
  checks: { ok: number; total: number; failed: string[] };
}

export function techPack(patterns: FashionPattern[], opts: { title?: string; reference?: string } = {}): TechPack {
  const layouts = cuttingLayout(patterns);
  const all = patterns.flatMap((p) => p.checks);
  return {
    title: opts.title ?? "LÉLU outfit",
    size: patterns[0]?.size ?? "M",
    reference: opts.reference,
    patterns,
    layouts,
    bom: billOfMaterials(patterns, layouts),
    sewing: Object.fromEntries(patterns.map((p) => [p.garment, sewingOrder(p)])),
    checks: { ok: all.filter((c) => c.ok).length, total: all.length, failed: all.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`) },
  };
}

export function techPackMarkdown(t: TechPack): string {
  const m = t.patterns[0]?.measurements;
  const lines = [`# ${t.title} — tech pack (size ${t.size})`, ""];
  if (t.reference) lines.push(`Reference: ${t.reference}`, "");
  if (m) lines.push("## Body measurements (mm)", "", "| measurement | mm |", "|---|---|", ...Object.entries(m).map(([k, v]) => `| ${k} | ${v} |`), "");
  for (const p of t.patterns) {
    lines.push(`## ${p.title}`, "", `Derived (measure to confirm): ${Object.entries(p.derived).map(([k, v]) => `${k} ${v} mm`).join(", ")}`, "", "| piece | cut | fabric | seam allowance | area per cut |", "|---|---|---|---|---|");
    for (const pc of p.pieces) lines.push(`| ${pc.label} | ${pc.cut}${pc.onFold ? " on fold" : ""} | ${pc.fabric} | ${pc.seamAllowance} mm | ${(pc.areaMm2 / 1e6).toFixed(3)} m² |`);
    lines.push("", "Sewing order:", "", ...t.sewing[p.garment].map((s, i) => `${i + 1}. ${s}`), "", ...p.details.map((d) => `- ${d}`), "");
  }
  lines.push("## Cutting", "", ...t.layouts.map((l) => `- ${l.fabric}: ${(l.lengthMm / 1000).toFixed(2)} m of ${l.widthMm} mm wide, ${(l.utilisation * 100).toFixed(0)} % utilised, ${l.placements.length} pieces`), "");
  lines.push("## Bill of materials", "", "| item | quantity | for | note |", "|---|---|---|---|", ...t.bom.map((b) => `| ${b.item} | ${b.quantity} | ${b.for} | ${b.note ?? ""} |`), "");
  lines.push(`## Checks: ${t.checks.ok}/${t.checks.total} pass`, ...t.checks.failed.map((f) => `- FAILED ${f}`), "");
  return lines.join("\n");
}
