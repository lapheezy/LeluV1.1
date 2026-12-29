/**
 * ==========================================================
 * LÉLU — SLIME VEST BLOCK (P5, data-driven)
 *
 * The block reads a VestBlockParams object derived from the P4 vest
 * reference record, vest-spec.json and the traced front mask. Nothing
 * about the chest width, vest length, openings or chosen defaults is
 * fixed inside the draft: every dimension comes from the params.
 *
 * Front left and front right are the traced front silhouette split at
 * the centre front from the anchor chest row. The 18 front openings
 * traced from the mask are cut out of the front pieces (an opening that
 * crosses the centre line is split into the two seam allowances).
 * Back, linings, shoulder straps, neckline and armhole trims, side
 * closures, hem drips and hardware placement use the same Pattern /
 * PatternPiece model as the other fashion blocks.
 *
 * Unknowns from P4 (vest depth, wall thickness, back opening count,
 * back arc) arrive only as explicit chosen defaults with notes. H1-59
 * values are not read or used.
 * ==========================================================
 */
import {
  BASE_SIZE,
  DEFAULT_MEASUREMENTS,
  SIZES,
  edgeLength,
  netOutline,
  type BodyMeasurements,
  type PatternCheck,
  type PatternCutout,
  type PatternPiece,
  type PatternPoint,
  type Seam,
  type SeamType,
} from "./pattern";
import { clamp, pointInPolygon, polygonArea, round, selfIntersects, signedArea, type Vec2 } from "./geometry";
import type { Fabric, FashionHardware, FashionPattern, FashionPiece } from "./fashionBlocks";

export interface VestChoice {
  value: number;
  unit: string;
  source: "chosen-default";
  note: string;
}

export interface VestOpeningTrace {
  id: string;
  label: string;
  areaPx: number;
  pointsPx: Vec2[];
  centroidPx: Vec2;
}

export interface VestBlockParams {
  schema: "p5-slime-vest-block-params";
  chestWidthMm: number;
  vestLengthMm: number;
  openingCount: number;
  openingMinAreaPx: number;
  mask: {
    path: string;
    sha256: string;
    offsetX: number;
    widthPx: number;
    heightPx: number;
    anchorSpanPx: number;
    anchorRowY: number;
    centerPx: number;
    silhouetteWidthPx: number;
    silhouetteHeightPx: number;
  };
  trace: {
    silhouettePx: Vec2[];
    openings: VestOpeningTrace[];
    hemDripsPx: { count: number; avgWidthPx: number; lengthPx: number; thresholdY: number };
  };
  shoulderStraps: { count: number; widthMm: number; lengthMm: number; note: string };
  neckline: { widthMm: number; depthMm: number; trimWidthMm: number; note: string };
  armhole: { depthMm: number; trimWidthMm: number; note: string };
  hemDrips: { count: number; widthMm: number; lengthMm: number; note: string };
  sideClosures: { count: number; widthMm: number; lengthMm: number; note: string };
  backPanel: { openingWidthMm: number; openingHeightMm: number; note: string };
  lining: { seamAllowanceMm: number; note: string };
  hardware: {
    gelThicknessMm: number;
    nodeCount: number;
    nodeDiaMm: number;
    coreNodeDiaMm: number;
    webPitchMm: number;
    strandWidthMm: number;
    closureCount: number;
    ledZones: number;
    hapticCount: number;
    batteryMah: number;
  };
  choices: {
    vestDepthMm: VestChoice;
    wallThicknessMm: VestChoice;
    backOpeningCount: VestChoice;
    backArcMm: VestChoice;
  };
  provenance: {
    referenceRecordPath: string;
    referenceRecordId: string;
    specPath: string;
    specHash: string;
    maskPath: string;
    maskSha256: string;
    notes: string[];
  };
}

const P = (x: number, y: number, edge: string, curve?: { cx: number; cy: number }): PatternPoint => ({ x, y, edge, ...(curve ? { curve } : {}) });
const positive = (value: unknown, name: string): number => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive finite number.`);
  return value;
};

/** Refuse a params object that hides an unknown behind a missing or unmarked value. */
export function validateVestParams(params: VestBlockParams): void {
  if (!params || params.schema !== "p5-slime-vest-block-params") throw new Error("vest params: schema must be p5-slime-vest-block-params.");
  positive(params.chestWidthMm, "chestWidthMm");
  positive(params.vestLengthMm, "vestLengthMm");
  positive(params.openingCount, "openingCount");
  positive(params.openingMinAreaPx, "openingMinAreaPx");
  positive(params.mask.widthPx, "mask.widthPx");
  positive(params.mask.heightPx, "mask.heightPx");
  positive(params.mask.centerPx, "mask.centerPx");
  positive(params.mask.anchorSpanPx, "mask.anchorSpanPx");
  if (!Array.isArray(params.trace?.silhouettePx) || params.trace.silhouettePx.length < 3) throw new Error("vest params: traced silhouette is missing.");
  if (!Array.isArray(params.trace.openings)) throw new Error("vest params: traced openings are missing.");
  if (params.trace.openings.length !== params.openingCount) {
    throw new Error(`vest params: openingCount ${params.openingCount} does not match the ${params.trace.openings.length} traced openings.`);
  }
  for (const opening of params.trace.openings) {
    if (!opening.id || !Array.isArray(opening.pointsPx) || opening.pointsPx.length < 3) throw new Error("vest params: every traced opening needs a polygon.");
    if (!(opening.areaPx >= params.openingMinAreaPx)) throw new Error(`vest params: ${opening.id} is below the ${params.openingMinAreaPx} px census floor.`);
  }
  const choiceNames: Array<keyof VestBlockParams["choices"]> = ["vestDepthMm", "wallThicknessMm", "backOpeningCount", "backArcMm"];
  for (const name of choiceNames) {
    const choice = params.choices?.[name];
    if (!choice) throw new Error(`vest params: missing chosen default ${name}.`);
    if (choice.source !== "chosen-default") throw new Error(`vest params: ${name} must be marked chosen-default, not ${String(choice.source)}.`);
    if (typeof choice.value !== "number" || !Number.isFinite(choice.value) || choice.value <= 0) {
      throw new Error(`vest params: ${name} is unknown and has no valid chosen default.`);
    }
    if (!choice.note || !/choice|chosen/i.test(choice.note)) throw new Error(`vest params: ${name} note must say it is a choice.`);
  }
  positive(params.shoulderStraps?.count, "shoulderStraps.count");
  positive(params.shoulderStraps?.widthMm, "shoulderStraps.widthMm");
  positive(params.shoulderStraps?.lengthMm, "shoulderStraps.lengthMm");
  positive(params.neckline?.widthMm, "neckline.widthMm");
  positive(params.neckline?.depthMm, "neckline.depthMm");
  positive(params.neckline?.trimWidthMm, "neckline.trimWidthMm");
  positive(params.armhole?.depthMm, "armhole.depthMm");
  positive(params.armhole?.trimWidthMm, "armhole.trimWidthMm");
  positive(params.hemDrips?.widthMm, "hemDrips.widthMm");
  positive(params.hemDrips?.lengthMm, "hemDrips.lengthMm");
  positive(params.sideClosures?.count, "sideClosures.count");
  positive(params.sideClosures?.widthMm, "sideClosures.widthMm");
  positive(params.backPanel?.openingWidthMm, "backPanel.openingWidthMm");
  positive(params.backPanel?.openingHeightMm, "backPanel.openingHeightMm");
  positive(params.lining?.seamAllowanceMm, "lining.seamAllowanceMm");
  for (const [key, value] of Object.entries(params.hardware ?? {})) positive(value, `hardware.${key}`);
}

/** Chest grading step for the vest block: S = base - 20 mm, M = base, L = base + 20 mm. */
export const VEST_CHEST_STEP_MM = 20;

export function vestParamsForSize(params: VestBlockParams, size?: string): VestBlockParams {
  if (!size || size === BASE_SIZE) return params;
  const index = SIZES.indexOf(size as (typeof SIZES)[number]);
  const base = SIZES.indexOf(BASE_SIZE);
  if (index < 0) return params;
  const steps = index - base;
  if (steps === 0) return params;
  return { ...params, chestWidthMm: round(params.chestWidthMm + steps * VEST_CHEST_STEP_MM, 2) };
}

/** A seam of the slime vest, with the same shape as the other blocks. */
const seam = (id: string, a: [string, string], b: [string, string], type: SeamType, description: string, allowanceMm: number): Seam => ({
  id,
  a: { piece: a[0], edge: a[1] },
  b: { piece: b[0], edge: b[1] },
  type,
  description,
  allowanceMm,
});

function clipHalfPlaneX(points: Vec2[], xc: number, side: "left" | "right"): Vec2[] {
  const inside = (p: Vec2) => (side === "left" ? p.x <= xc + 1e-9 : p.x >= xc - 1e-9);
  const out: Vec2[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const ina = inside(a);
    const inb = inside(b);
    if (ina) out.push(a);
    if (ina !== inb) {
      const dx = b.x - a.x;
      const t = Math.abs(dx) < 1e-12 ? 0 : (xc - a.x) / dx;
      out.push({ x: xc, y: a.y + t * (b.y - a.y) });
    }
  }
  const deduped: Vec2[] = [];
  for (const p of out) {
    const last = deduped[deduped.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-5) deduped.push({ ...p });
  }
  if (deduped.length > 1 && Math.hypot(deduped[0].x - deduped[deduped.length - 1].x, deduped[0].y - deduped[deduped.length - 1].y) < 1e-5) deduped.pop();
  return deduped;
}

function insertYBreaks(points: Vec2[], ys: number[]): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    out.push({ ...a });
    const cuts: Array<{ t: number; p: Vec2 }> = [];
    for (const y of ys) {
      if ((a.y - y) * (b.y - y) < -1e-9) {
        const t = (y - a.y) / (b.y - a.y);
        cuts.push({ t, p: { x: a.x + t * (b.x - a.x), y } });
      }
    }
    cuts.sort((u, v) => u.t - v.t);
    for (const cut of cuts) {
      const last = out[out.length - 1];
      if (Math.hypot(cut.p.x - last.x, cut.p.y - last.y) > 1e-5) out.push({ x: round(cut.p.x, 2), y: round(cut.p.y, 2) });
    }
  }
  return out;
}

function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

function distanceToPolygon(p: Vec2, poly: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) best = Math.min(best, distanceToSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return best;
}

function insideOrBoundary(p: Vec2, poly: Vec2[]): boolean {
  return pointInPolygon(p, poly) || distanceToPolygon(p, poly) <= 0.05;
}

function piece(input: {
  id: string;
  name: string;
  label: string;
  outline: PatternPoint[];
  fabric: Fabric;
  cut: number;
  sa: number;
  onFold?: boolean;
  grain: [Vec2, Vec2];
  notches?: PatternPiece["notches"];
  cutouts?: PatternCutout[];
  drillHoles?: Vec2[];
  notes?: string[];
}): FashionPiece {
  const net = netOutline({ outline: input.outline });
  const outerArea = Math.abs(signedArea(net)) * (input.onFold ? 2 : 1);
  const cutArea = (input.cutouts ?? []).reduce((sum, c) => sum + polygonArea(c.points), 0);
  return {
    id: input.id,
    name: input.name,
    label: input.label,
    outline: input.outline,
    ...(input.cutouts && input.cutouts.length ? { cutouts: input.cutouts } : {}),
    cut: input.cut,
    onFold: !!input.onFold,
    seamAllowance: input.sa,
    grainline: { a: input.grain[0], b: input.grain[1] },
    notches: input.notches ?? [],
    drillHoles: input.drillHoles ?? [],
    notes: input.notes ?? [],
    areaMm2: Math.max(0, Math.round(outerArea - cutArea)),
    fabric: input.fabric,
  };
}

function rectOutline(w: number, h: number, edges: [string, string, string, string] = ["bottom", "right", "top", "left"]): PatternPoint[] {
  return [P(0, 0, edges[0]), P(w, 0, edges[1]), P(w, h, edges[2]), P(0, h, edges[3])];
}

function chooseSpread(candidates: Vec2[], count: number, center: Vec2): Vec2[] {
  if (candidates.length <= count) return candidates.slice(0, count);
  const chosen: Vec2[] = [];
  const dist2 = (a: Vec2, b: Vec2) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  let first = 0;
  for (let i = 1; i < candidates.length; i += 1) if (dist2(candidates[i], center) < dist2(candidates[first], center)) first = i;
  chosen.push(candidates[first]);
  const pool = candidates.filter((_, i) => i !== first);
  while (chosen.length < count && pool.length) {
    let best = 0;
    let bestDist = -1;
    for (let i = 0; i < pool.length; i += 1) {
      const d = Math.min(...chosen.map((c) => dist2(pool[i], c)));
      if (d > bestDist) {
        bestDist = d;
        best = i;
      }
    }
    chosen.push(pool[best]);
    pool.splice(best, 1);
  }
  return chosen;
}

function pickNodePoints(outline: Vec2[], cutouts: Vec2[][], count: number, nodeDiaMm: number): Vec2[] {
  if (count <= 0) return [];
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const attempts: Array<{ boundary: number; cut: number }> = [
    { boundary: nodeDiaMm / 2 + 12, cut: nodeDiaMm / 2 + 8 },
    { boundary: nodeDiaMm / 2 + 6, cut: nodeDiaMm / 2 + 3 },
    { boundary: 12, cut: 4 },
  ];
  for (const attempt of attempts) {
    const candidates: Vec2[] = [];
    for (let iy = 2; iy <= 16; iy += 1) {
      for (let ix = 1; ix <= 14; ix += 1) {
        const p = { x: minX + ((maxX - minX) * ix) / 15, y: minY + ((maxY - minY) * iy) / 17 };
        if (!pointInPolygon(p, outline)) continue;
        if (distanceToPolygon(p, outline) < attempt.boundary) continue;
        if (cutouts.some((c) => pointInPolygon(p, c) || distanceToPolygon(p, c) < attempt.cut)) continue;
        candidates.push({ x: round(p.x, 1), y: round(p.y, 1) });
      }
    }
    const picked = chooseSpread(candidates, count, center);
    if (picked.length >= count) return picked;
    if (picked.length) return picked;
  }
  return [];
}

function cutoutLines(outline: Vec2[], cutouts: PatternCutout[]): PatternCheck[] {
  const checks: PatternCheck[] = [];
  const outerArea = polygonArea(outline);
  let cutArea = 0;
  for (const cut of cutouts) {
    const closed = cut.points.length >= 3;
    const simple = closed && !selfIntersects(cut.points);
    const contained = closed && cut.points.every((p) => insideOrBoundary(p, outline));
    const area = closed ? polygonArea(cut.points) : 0;
    cutArea += area;
    checks.push({
      name: `${cut.id}: opening cut`,
      ok: closed && simple && contained && area > 0,
      detail: `${cut.points.length} points, ${round(area / 100, 1)} cm², ${contained ? "inside the piece" : "outside the piece"}${simple ? "" : ", self-intersecting"}`,
    });
  }
  checks.push({
    name: "openings: total removed area",
    ok: cutouts.length === 0 || cutArea < outerArea,
    detail: `${cutouts.length} opening cut(s), ${round(cutArea / 100, 1)} cm² removed from ${round(outerArea / 100, 1)} cm²`,
  });
  return checks;
}

function vestChecks(pieces: FashionPiece[], seams: Seam[]): PatternCheck[] {
  const out: PatternCheck[] = [];
  const byId = new Map(pieces.map((p) => [p.id, p]));
  for (const p of pieces) {
    const net = netOutline(p);
    const netVec = net.map((v) => ({ x: v.x, y: v.y }));
    const grainMid = { x: (p.grainline.a.x + p.grainline.b.x) / 2, y: (p.grainline.a.y + p.grainline.b.y) / 2 };
    const cutoutPolys = (p.cutouts ?? []).map((c) => c.points);
    const grainInSolid = insideOrBoundary(grainMid, netVec) && !cutoutPolys.some((c) => pointInPolygon(grainMid, c));
    out.push({ name: `${p.label}: closed outline with area`, ok: p.outline.length >= 3 && p.areaMm2 > 1000, detail: `${(p.areaMm2 / 1e6).toFixed(3)} m² per cut, cut ${p.cut}${p.cutouts?.length ? `, ${p.cutouts.length} opening cuts` : ""}` });
    out.push({ name: `${p.label}: simple outline`, ok: !selfIntersects(netVec), detail: selfIntersects(netVec) ? "outline crosses itself" : "no self-intersection detected" });
    out.push({ name: `${p.label}: grainline inside`, ok: grainInSolid, detail: grainInSolid ? "grainline runs through solid cloth" : "grainline midpoint is outside solid cloth" });
    out.push({ name: `${p.label}: seam allowance`, ok: p.seamAllowance >= 5 && p.seamAllowance <= 20, detail: `${p.seamAllowance} mm` });
    if (p.cutouts?.length) out.push(...cutoutLines(netVec, p.cutouts));
  }
  for (const s of seams) {
    const a = byId.get(s.a.piece);
    const b = byId.get(s.b.piece);
    if (!a || !b) {
      out.push({ name: `seam ${s.id}`, ok: false, detail: "joins a piece that does not exist" });
      continue;
    }
    const la = edgeLength(a, s.a.edge);
    const lb = edgeLength(b, s.b.edge);
    const ok = la > 0 && lb > 0 && Math.abs(la - lb) <= 6;
    out.push({ name: `seam ${s.id}: lengths`, ok, detail: `${round(la, 1)} mm against ${round(lb, 1)} mm — difference ${round(Math.abs(la - lb), 1)} mm (allowed 6 mm)` });
  }
  return out;
}

/** Draft the slime vest block from parameters derived from P4. */
export function slimeVest(params: VestBlockParams, opts: { size?: string; measurements?: BodyMeasurements } = {}): FashionPattern {
  validateVestParams(params);
  const size = opts.size ?? BASE_SIZE;
  const measurements = opts.measurements ?? DEFAULT_MEASUREMENTS;
  const chestW = params.chestWidthMm;
  const vestL = params.vestLengthMm;
  const wallThicknessMm = params.choices.wallThicknessMm.value;
  const vestDepthMm = params.choices.vestDepthMm.value;
  const backOpeningCount = Math.round(params.choices.backOpeningCount.value);
  const backArcMm = params.choices.backArcMm.value;
  const sa = clamp(round(wallThicknessMm + 4, 1), 5, 20);
  const sideClosureLengthMm = clamp(round(vestDepthMm * 0.5 + 30, 1), 70, 160);
  const strapLengthMm = params.shoulderStraps.lengthMm;
  const backH = round(vestL - strapLengthMm, 2);

  // Normalize the traced pixels to the stated chest width and vest length.
  const hullPx = params.trace.silhouettePx;
  const minPxX = Math.min(...hullPx.map((p) => p.x));
  const maxPxX = Math.max(...hullPx.map((p) => p.x));
  const minPxY = Math.min(...hullPx.map((p) => p.y));
  const maxPxY = Math.max(...hullPx.map((p) => p.y));
  const sx = chestW / Math.max(1, maxPxX - minPxX);
  const sy = vestL / Math.max(1, maxPxY - minPxY);
  const centerPx = params.mask.centerPx;
  const map = (p: Vec2): Vec2 => ({ x: round((p.x - centerPx) * sx, 2), y: round((maxPxY - p.y) * sy, 2) });

  const armholeTopY = vestL - 0.1 * vestL;
  const armholeBottomY = Math.max(0.5 * vestL, armholeTopY - params.armhole.depthMm);

  const makeFront = (side: "left" | "right"): { piece: FashionPiece; cutouts: PatternCutout[] } => {
    const clipped = clipHalfPlaneX(hullPx, centerPx, side).map(map);
    const broken = insertYBreaks(clipped, [armholeTopY, armholeBottomY]);
    // Recompute edges after inserting the armhole breaks; map() rounded points so detect the centre seam numerically.
    const outline: PatternPoint[] = broken.map((p, i) => {
      const q = broken[(i + 1) % broken.length];
      const mx = (p.x + q.x) / 2;
      const my = (p.y + q.y) / 2;
      let edge = "side";
      if (Math.abs(p.x) < 0.02 && Math.abs(q.x) < 0.02) edge = "centre-front";
      else if (my >= armholeBottomY && my <= armholeTopY && Math.abs(mx) >= 0.25 * chestW) edge = "armhole";
      else if (my >= armholeTopY) edge = "neckline";
      else if (my <= 0.12 * vestL) edge = "hem";
      return P(p.x, p.y, edge);
    });
    const cutouts: PatternCutout[] = [];
    for (const opening of params.trace.openings) {
      const fragmentPx = clipHalfPlaneX(opening.pointsPx, centerPx, side);
      if (fragmentPx.length < 3) continue;
      const mapped = fragmentPx.map(map);
      const deduped: Vec2[] = [];
      for (const p of mapped) {
        const last = deduped[deduped.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.01) deduped.push(p);
      }
      if (deduped.length > 1 && Math.hypot(deduped[0].x - deduped[deduped.length - 1].x, deduped[0].y - deduped[deduped.length - 1].y) < 0.01) deduped.pop();
      if (deduped.length < 3) continue;
      const area = polygonArea(deduped);
      if (area < 20) continue;
      cutouts.push({
        id: `${opening.id}-${side}`,
        label: `${opening.label.toUpperCase()} ${side.toUpperCase()}`,
        points: deduped,
        areaMm2: round(area, 1),
        openingId: opening.id,
        source: `P4 mask enclosed opening ${opening.id} (${opening.areaPx} px${opening.areaPx >= params.openingMinAreaPx ? "" : ", below census"})`,
      });
    }
    const b = {
      minX: Math.min(...clipped.map((p) => p.x)),
      maxX: Math.max(...clipped.map((p) => p.x)),
      minY: Math.min(...clipped.map((p) => p.y)),
      maxY: Math.max(...clipped.map((p) => p.y)),
    };
    const grainX = round((b.minX + b.maxX) / 2, 2);
    const grainA = { x: grainX, y: round(b.minY + (b.maxY - b.minY) * 0.18, 2) };
    const grainB = { x: grainX, y: round(b.maxY - (b.maxY - b.minY) * 0.18, 2) };
    const edges = new Set(outline.map((p) => p.edge));
    const notches: PatternPiece["notches"] = [];
    if (edges.has("centre-front")) notches.push({ edge: "centre-front", t: 0.5, label: "centre front" });
    if (edges.has("hem")) notches.push({ edge: "hem", t: 0.5, label: "hem" });
    if (edges.has("armhole")) notches.push({ edge: "armhole", t: 0.5, label: "armhole" });
    if (edges.has("side")) notches.push({ edge: "side", t: 0.5, label: "side waist" });
    const label = side === "left" ? "VEST FRONT LEFT" : "VEST FRONT RIGHT";
    const p = piece({
      id: `vest-front-${side}`,
      name: `vest-front-${side}`,
      label,
      outline,
      fabric: "gel",
      cut: 1,
      sa,
      grain: [grainA, grainB],
      notches,
      cutouts,
      notes: [
        `Traced front silhouette (${side}) from ${params.mask.path}, split at centre front ${centerPx} px from the anchor chest row.`,
        `${new Set(cutouts.map((c) => c.openingId).filter(Boolean)).size} traced mask opening(s) cut from this piece; openings crossing centre front are split at the seam.`,
        `Chest anchor ${chestW} mm; vest length ${vestL} mm; seam allowance ${sa} mm (chosen wall thickness ${wallThicknessMm} mm + 4 mm).`,
      ],
    });
    return { piece: p, cutouts };
  };

  const left = makeFront("left");
  const right = makeFront("right");
  const frontLeft = left.piece;
  const frontRight = right.piece;

  // Hardware bridge holes on the gel fronts.
  const nodeDiaMm = params.hardware.nodeDiaMm;
  const totalNodes = Math.round(params.hardware.nodeCount);
  const leftNodes = Math.min(totalNodes, Math.ceil(totalNodes / 2));
  const rightNodes = Math.max(0, totalNodes - leftNodes);
  const leftHoles = pickNodePoints(
    netOutline(frontLeft).map((v) => ({ x: v.x, y: v.y })),
    left.cutouts.map((c) => c.points),
    leftNodes,
    nodeDiaMm,
  );
  const rightHoles = pickNodePoints(
    netOutline(frontRight).map((v) => ({ x: v.x, y: v.y })),
    right.cutouts.map((c) => c.points),
    rightNodes,
    nodeDiaMm,
  );
  frontLeft.drillHoles = leftHoles;
  frontRight.drillHoles = rightHoles;

  // Back panel: full chest width at the upper sides, chosen back arc at the hem.
  const hemW = clamp(backArcMm, chestW * 0.4, chestW - 10);
  const inset = round((chestW - hemW) / 2, 2);
  const sideStartY = round(backH * 0.16, 2);
  const topInsetY = round(backH * 0.09, 2);
  const shoulderSlopeX = round(chestW * 0.1, 2);
  const neckDepth = Math.min(params.neckline.depthMm, backH * 0.15);
  const backOutline: PatternPoint[] = [
    P(inset, 0, "hem"),
    P(round(inset + hemW, 2), 0, "side-lower"),
    P(chestW, sideStartY, "side"),
    P(chestW, round(backH - topInsetY, 2), "shoulder"),
    P(round(chestW - shoulderSlopeX, 2), backH, "neckline", { cx: round(chestW * 0.48, 2), cy: round(backH - neckDepth, 2) }),
    P(shoulderSlopeX, backH, "shoulder-left"),
    P(0, round(backH - topInsetY, 2), "side-left"),
    P(0, sideStartY, "hem-left"),
  ];
  const backCutouts: PatternCutout[] = [];
  const backOpeningW = params.backPanel.openingWidthMm;
  const backOpeningH = params.backPanel.openingHeightMm;
  const cols = backOpeningCount <= 1 ? 1 : 2;
  const rows = Math.ceil(backOpeningCount / cols);
  const yStart = backH * 0.27;
  const yEnd = backH * 0.70;
  for (let i = 0; i < backOpeningCount; i += 1) {
    const col = cols === 1 ? 0 : i % cols;
    const row = Math.floor(i / cols);
    const cx = cols === 1 ? chestW * 0.42 : chestW * (col === 0 ? 0.3 : 0.7);
    const cy = backOpeningCount === 1 ? backH * 0.45 : rows <= 1 ? (yStart + yEnd) / 2 : yStart + (row / (rows - 1)) * (yEnd - yStart);
    const pts: Vec2[] = [];
    for (let k = 0; k < 12; k += 1) {
      const a = (Math.PI * 2 * k) / 12;
      pts.push({ x: round(cx + Math.cos(a) * (backOpeningW / 2), 2), y: round(cy + Math.sin(a) * (backOpeningH / 2), 2) });
    }
    backCutouts.push({
      id: `back-opening-${String(i + 1).padStart(2, "0")}`,
      label: `BACK OPENING ${String(i + 1).padStart(2, "0")}`,
      points: pts,
      areaMm2: round(polygonArea(pts), 1),
      source: "Chosen P5 back-panel slot layout (back opening count is unknown in P4; explicit chosen default).",
    });
  }
  const coreDockX = round(chestW * 0.42, 2);
  const coreDockY = round(backH * 0.86, 2);
  const backPiece = piece({
    id: "vest-back",
    name: "vest-back",
    label: "VEST BACK",
    outline: backOutline,
    fabric: "gel",
    cut: 1,
    sa,
    grain: [
      { x: round(chestW * 0.55, 2), y: round(backH * 0.18, 2) },
      { x: round(chestW * 0.55, 2), y: round(backH * 0.8, 2) },
    ],
    notches: [
      { edge: "hem", t: 0.5, label: "centre back hem" },
      { edge: "neckline", t: 0.5, label: "neck centre" },
      { edge: "side", t: 0.5, label: "side waist" },
    ],
    cutouts: backCutouts,
    drillHoles: [{ x: coreDockX, y: coreDockY }],
    notes: [
      `Chest width ${chestW} mm (net, side to side); hem width ${round(hemW, 2)} mm from chosen back arc ${backArcMm} mm.`,
      `Back panel height ${backH} mm = vest length ${vestL} mm minus shoulder strap ${strapLengthMm} mm; straps bridge to the shoulder line.`,
      `${backOpeningCount} back openings, ${backOpeningW} × ${backOpeningH} mm: count and size are explicit chosen P5 defaults because P4 marks the back unknown.`,
      `Core dock drill hole at (${coreDockX}, ${coreDockY}) mm; Ø ${params.hardware.coreNodeDiaMm} mm.`,
    ],
  });

  const copyToLining = (shell: FashionPiece, id: string, label: string): FashionPiece => ({
    ...shell,
    id,
    name: id,
    label,
    fabric: "lining",
    notes: [`Lining cut for ${shell.label}; cut the same openings and transfer all notches.`, ...shell.notes.slice(0, 1)],
  });
  const frontLeftLining = copyToLining(frontLeft, "vest-front-left-lining", "VEST FRONT LEFT LINING");
  const frontRightLining = copyToLining(frontRight, "vest-front-right-lining", "VEST FRONT RIGHT LINING");
  const backLining = copyToLining(backPiece, "vest-back-lining", "VEST BACK LINING");

  const strapW = params.shoulderStraps.widthMm;
  const strap = piece({
    id: "vest-shoulder-strap",
    name: "vest-shoulder-strap",
    label: "SHOULDER STRAP",
    outline: rectOutline(strapW, strapLengthMm),
    fabric: "trim",
    cut: Math.round(params.shoulderStraps.count),
    sa,
    grain: [{ x: round(strapW / 2, 2), y: round(strapLengthMm * 0.12, 2) }, { x: round(strapW / 2, 2), y: round(strapLengthMm * 0.88, 2) }],
    notches: [{ edge: "bottom", t: 0.5, label: "front shoulder" }, { edge: "top", t: 0.5, label: "back shoulder" }],
    notes: [`Shoulder straps ×${Math.round(params.shoulderStraps.count)}; width ${strapW} mm, length ${strapLengthMm} mm.`, params.shoulderStraps.note],
  });

  const neckTrimW = params.neckline.trimWidthMm;
  const neckTrimLen = Math.max(20, round(edgeLength(backPiece, "neckline"), 2));
  const neckTrim = piece({
    id: "vest-neckline-trim",
    name: "vest-neckline-trim",
    label: "NECKLINE TRIM",
    outline: rectOutline(neckTrimLen, neckTrimW, ["attach", "end", "free", "end-back"]),
    fabric: "trim",
    cut: 1,
    sa,
    grain: [{ x: round(neckTrimLen * 0.12, 2), y: round(neckTrimW / 2, 2) }, { x: round(neckTrimLen * 0.88, 2), y: round(neckTrimW / 2, 2) }],
    notches: [{ edge: "attach", t: 0.5, label: "neck centre" }],
    notes: [`Neckline trim matches the back neckline edge length (${neckTrimLen} mm); width ${neckTrimW} mm.`, params.neckline.note],
  });

  const armTrimW = params.armhole.trimWidthMm;
  const armLenLeft = Math.max(20, round(edgeLength(frontLeft, "armhole"), 2));
  const armLenRight = Math.max(20, round(edgeLength(frontRight, "armhole"), 2));
  const armTrimLeft = piece({
    id: "vest-armhole-trim-left",
    name: "vest-armhole-trim-left",
    label: "ARMHOLE TRIM LEFT",
    outline: rectOutline(armLenLeft, armTrimW, ["attach", "end", "free", "end-back"]),
    fabric: "trim",
    cut: 1,
    sa,
    grain: [{ x: round(armLenLeft * 0.12, 2), y: round(armTrimW / 2, 2) }, { x: round(armLenLeft * 0.88, 2), y: round(armTrimW / 2, 2) }],
    notches: [{ edge: "attach", t: 0.5, label: "armhole pitch" }],
    notes: [`Left armhole trim matches front-left armhole (${armLenLeft} mm); width ${armTrimW} mm.`],
  });
  const armTrimRight = piece({
    id: "vest-armhole-trim-right",
    name: "vest-armhole-trim-right",
    label: "ARMHOLE TRIM RIGHT",
    outline: rectOutline(armLenRight, armTrimW, ["attach", "end", "free", "end-back"]),
    fabric: "trim",
    cut: 1,
    sa,
    grain: [{ x: round(armLenRight * 0.12, 2), y: round(armTrimW / 2, 2) }, { x: round(armLenRight * 0.88, 2), y: round(armTrimW / 2, 2) }],
    notches: [{ edge: "attach", t: 0.5, label: "armhole pitch" }],
    notes: [`Right armhole trim matches front-right armhole (${armLenRight} mm); width ${armTrimW} mm.`],
  });

  const closureW = params.sideClosures.widthMm;
  const closure = piece({
    id: "vest-side-closure",
    name: "vest-side-closure",
    label: "SIDE CLOSURE",
    outline: rectOutline(closureW, sideClosureLengthMm),
    fabric: "trim",
    cut: Math.round(params.sideClosures.count),
    sa,
    grain: [{ x: round(closureW / 2, 2), y: round(sideClosureLengthMm * 0.12, 2) }, { x: round(closureW / 2, 2), y: round(sideClosureLengthMm * 0.88, 2) }],
    notches: [{ edge: "bottom", t: 0.5, label: "front buckle" }, { edge: "top", t: 0.5, label: "back buckle" }],
    drillHoles: [{ x: round(closureW / 2, 2), y: round(sideClosureLengthMm * 0.2, 2) }, { x: round(closureW / 2, 2), y: round(sideClosureLengthMm * 0.8, 2) }],
    notes: [`Side closures ×${Math.round(params.sideClosures.count)}; ${closureW} × ${sideClosureLengthMm} mm (length from chosen vest depth ${vestDepthMm} mm).`, params.sideClosures.note],
  });

  const dripW = params.hemDrips.widthMm;
  const dripL = params.hemDrips.lengthMm;
  const drip = piece({
    id: "vest-hem-drip",
    name: "vest-hem-drip",
    label: "HEM DRIP",
    outline: rectOutline(dripW, dripL),
    fabric: "gel",
    cut: Math.max(1, Math.round(params.hemDrips.count)),
    sa,
    grain: [{ x: round(dripW / 2, 2), y: round(dripL * 0.12, 2) }, { x: round(dripW / 2, 2), y: round(dripL * 0.88, 2) }],
    notches: [{ edge: "top", t: 0.5, label: "hem attach" }],
    notes: [`Hem drips ×${Math.max(1, Math.round(params.hemDrips.count))}; ${dripW} × ${dripL} mm from the traced mask bottom profile.`, params.hemDrips.note],
  });

  const templateSize = round(Math.max(params.hardware.coreNodeDiaMm, params.hardware.nodeDiaMm) + 20, 2);
  const hardwareTemplate = piece({
    id: "vest-hardware-placement",
    name: "vest-hardware-placement",
    label: "HARDWARE PLACEMENT TEMPLATE",
    outline: rectOutline(templateSize, templateSize),
    fabric: "trim",
    cut: 0,
    sa,
    grain: [{ x: round(templateSize / 2, 2), y: round(templateSize * 0.15, 2) }, { x: round(templateSize / 2, 2), y: round(templateSize * 0.85, 2) }],
    notches: [],
    drillHoles: [{ x: round(templateSize / 2, 2), y: round(templateSize / 2, 2) }],
    notes: [
      "Placement template only (cut 0): align to back core dock and front node drill holes; do not cut from cloth.",
      `Core dock Ø ${params.hardware.coreNodeDiaMm} mm; nodes Ø ${params.hardware.nodeDiaMm} mm.`,
    ],
  });

  const pieces: FashionPiece[] = [
    frontLeft,
    frontRight,
    backPiece,
    frontLeftLining,
    frontRightLining,
    backLining,
    strap,
    neckTrim,
    armTrimLeft,
    armTrimRight,
    closure,
    drip,
    hardwareTemplate,
  ];

  const seams: Seam[] = [
    seam("neckline-trim", ["vest-neckline-trim", "attach"], ["vest-back", "neckline"], "plain", "Neckline trim sewn to the back neckline, right sides together, notch matched.", sa),
    seam("armhole-trim-left", ["vest-armhole-trim-left", "attach"], ["vest-front-left", "armhole"], "plain", "Left armhole trim sewn to the front-left armhole edge.", sa),
    seam("armhole-trim-right", ["vest-armhole-trim-right", "attach"], ["vest-front-right", "armhole"], "plain", "Right armhole trim sewn to the front-right armhole edge.", sa),
  ];

  const hardware: FashionHardware[] = [
    {
      id: "core-dock",
      item: `Core dock (polycarbonate shell + pogo dock), Ø ${params.hardware.coreNodeDiaMm} mm`,
      quantity: 1,
      diameterMm: params.hardware.coreNodeDiaMm,
      placement: `vest-back at (${coreDockX}, ${coreDockY}) mm drill hole`,
      note: "Hardware item; diameter and position are construction choices from vest-spec values.",
    },
    {
      id: "nodes",
      item: `Biofeedback node modules, Ø ${params.hardware.nodeDiaMm} mm`,
      quantity: totalNodes,
      diameterMm: params.hardware.nodeDiaMm,
      placement: `vest-front-left (${leftHoles.length}) and vest-front-right (${rightHoles.length}) drill holes`,
      note: "Hardware items; placements marked as drill holes on the front panels.",
    },
    {
      id: "side-buckles",
      item: "Side buckle / side closure, anodised aluminium with magnetic guide",
      quantity: Math.round(params.hardware.closureCount),
      placement: "vest-side-closure pieces, two buckle holes per strap",
      note: "Hardware items; one buckle at each end of each side-closure strap.",
    },
    {
      id: "haptic-actuators",
      item: "Haptic actuator, Ø 10 mm linear resonant",
      quantity: Math.round(params.hardware.hapticCount),
      placement: "under node modules on front panels",
    },
    {
      id: "led-zones",
      item: "LED state zone, diffused light guide",
      quantity: Math.round(params.hardware.ledZones),
      placement: "traced gel strands, six zones",
    },
    {
      id: "lumbar-battery",
      item: `Lumbar battery cell, 3.7 V LiPo ${Math.round(params.hardware.batteryMah)} mAh`,
      quantity: 1,
      placement: "back panel lower channel",
    },
  ];

  const frontLeftWidth = round(Math.max(...frontLeft.outline.map((p) => p.x)) - Math.min(...frontLeft.outline.map((p) => p.x)), 2);
  const frontRightWidth = round(Math.max(...frontRight.outline.map((p) => p.x)) - Math.min(...frontRight.outline.map((p) => p.x)), 2);
  const backWidth = round(Math.max(...backPiece.outline.map((p) => p.x)) - Math.min(...backPiece.outline.map((p) => p.x)), 2);
  const frontIds = new Set([
    ...(frontLeft.cutouts ?? []).map((c) => c.openingId).filter(Boolean),
    ...(frontRight.cutouts ?? []).map((c) => c.openingId).filter(Boolean),
  ]);
  const pattern: FashionPattern = {
    id: `pattern-slime-vest-${size}`,
    name: "Slime vest",
    title: "Slime Vest — gel web body with traced front openings, backing, trims and lining",
    garment: "slime-vest",
    size,
    unit: "mm",
    measurements,
    pieces,
    seams,
    checks: [],
    eases: { bust: 0, waist: 0, hip: 0 },
    fabricWidthMm: 1200,
    derived: {
      chestWidthMm: chestW,
      vestLengthMm: vestL,
      frontLeftWidthMm: frontLeftWidth,
      frontRightWidthMm: frontRightWidth,
      frontCombinedWidthMm: round(frontLeftWidth + frontRightWidth, 2),
      backWidthMm: backWidth,
      backPanelHeightMm: backH,
      backHemWidthMm: round(hemW, 2),
      seamAllowanceMm: sa,
      shoulderStrapLengthMm: strapLengthMm,
      hemDripLengthMm: dripL,
      sideClosureLengthMm,
      necklineTrimLengthMm: neckTrimLen,
    },
    details: [
      `P4 reference record ${params.provenance.referenceRecordId}, vest-spec hash ${params.provenance.specHash}; mask ${params.mask.path}.`,
      `Front openings: ${params.openingCount} enclosed openings >= ${params.openingMinAreaPx} px traced from the mask; ${frontIds.size} unique opening ids cut across front left/right (${(frontLeft.cutouts ?? []).length + (frontRight.cutouts ?? []).length} cut fragments).`,
      `Chest width ${chestW} mm across the traced front (split ${frontLeftWidth} + ${frontRightWidth} mm) and the back panel; overall vest length ${vestL} mm.`,
      `Chosen defaults where P4 is unknown: vest depth ${vestDepthMm} mm — ${params.choices.vestDepthMm.note}`,
      `Chosen default wall thickness ${wallThicknessMm} mm — ${params.choices.wallThicknessMm.note}; seam allowance ${sa} mm follows the chosen wall + 4 mm.`,
      `Chosen default back opening count ${backOpeningCount} — ${params.choices.backOpeningCount.note}`,
      `Chosen default back arc ${backArcMm} mm — ${params.choices.backArcMm.note}`,
      "Hardware: core dock on the back, node drill holes on the fronts, buckle holes on side closures, haptic/LED/battery hardware listed in the BOM.",
      "True scale: use vest-pattern-true-scale.svg / .dxf, 1 unit = 1 mm, check the 100 mm test square.",
    ],
    hardware,
  };
  pattern.checks = vestChecks(pieces, seams);
  return pattern;
}

export interface VestGradeRow {
  size: string;
  chestWidthMm: number;
  pattern: FashionPattern;
  ok: boolean;
  failed: string[];
  frontCombinedWidthMm: number;
  backWidthMm: number;
  areaMm2: number;
}

/** Grade the vest by re-drafting at chest 385 / 405 / 425 mm (relative to the params chest). */
export function gradeSlimeVest(params: VestBlockParams): { baseChestWidthMm: number; rows: VestGradeRow[]; labels: string[]; note: string } {
  const base = params.chestWidthMm;
  const rows: VestGradeRow[] = [];
  const labels = ["S", "M", "L"];
  const chests = [round(base - VEST_CHEST_STEP_MM, 2), base, round(base + VEST_CHEST_STEP_MM, 2)];
  for (let i = 0; i < chests.length; i += 1) {
    const chest = chests[i];
    const draftParams: VestBlockParams = { ...params, chestWidthMm: chest };
    const pattern = slimeVest(draftParams, { size: labels[i], measurements: DEFAULT_MEASUREMENTS });
    const failed = pattern.checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`);
    rows.push({
      size: labels[i],
      chestWidthMm: chest,
      pattern,
      ok: failed.length === 0,
      failed,
      frontCombinedWidthMm: pattern.derived.frontCombinedWidthMm,
      backWidthMm: pattern.derived.backWidthMm,
      areaMm2: pattern.pieces.reduce((sum, p) => sum + p.areaMm2 * p.cut, 0),
    });
  }
  return {
    baseChestWidthMm: base,
    rows,
    labels,
    note: `Chest grade ${chests[0]} / ${chests[1]} / ${chests[2]} mm by re-drafting each chest width; front trace, back panel, trim lengths and opening placement follow the chest width.`,
  };
}
