/**
 * P5 source loader: turns the accepted P4 vest reference record,
 * vest-spec.json and the current-branch clean mask into VestBlockParams.
 *
 * Node-only (reads files and decodes the PNG). The Couture block itself
 * stays pure; this module is used by the proof script and tests.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { decodePng } from "../asre/image/png";
import { clamp, polygonArea, round, selfIntersects, signedArea, type Vec2 } from "./geometry";
import type { VestBlockParams, VestChoice, VestOpeningTrace } from "./vestBlock";

export const VEST_RECORD_PATH = "docs/missions/universal-creative-engineering-autonomy/evidence/p4/vest-reference-record.json";
export const VEST_SPEC_PATH = "docs/missions/universal-creative-engineering-autonomy/evidence/p4/vest-spec.json";
export const VEST_MASK_PATH = "docs/missions/h1-58/reference/lelu-vest-mask-clean.png";

const sha256 = (bytes: Uint8Array | string): string => createHash("sha256").update(bytes).digest("hex");
const positive = (value: unknown, name: string): number => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive finite number.`);
  return value;
};

interface ReferenceRecordLike {
  id: string;
  family: string;
  stated: Record<string, { value: number; unit: string; source?: string; confidence?: string; note?: string }>;
  measured: Record<string, { value: number; unit?: string; source?: string; method?: string; note?: string }>;
  unknown: Record<string, { value: null; unit?: string; source?: string; confidence?: string; reason?: string; onlyOnH159?: boolean; howToSettle?: string }>;
  supportFiles?: Array<{ path: string; widthPx?: number; heightPx?: number; sha256?: string; role?: string }>;
}

interface VestSpecLike {
  referenceId?: string;
  flagship: { hash: string; params: Record<string, number> };
  fields: Array<{ field: string; value: number; origin: string; referenceField?: string; note?: string }>;
}

function convexHull(points: Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (sorted.length <= 1) return sorted;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vec2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (const p of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

function rdp(points: Vec2[], eps: number): Vec2[] {
  if (points.length <= 2) return points;
  const a = points[0];
  const b = points[points.length - 1];
  let max = 0;
  let idx = 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i];
    const d = Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
    if (d > max) {
      max = d;
      idx = i;
    }
  }
  if (max > eps) {
    const left = rdp(points.slice(0, idx + 1), eps);
    const right = rdp(points.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

function simplifyClosed(points: Vec2[], eps: number): Vec2[] {
  if (points.length <= 4) return points;
  const half = Math.floor(points.length / 2);
  const a = rdp(points.slice(0, half + 1), eps);
  const b = rdp([...points.slice(half), points[0]], eps);
  const out = [...a.slice(0, -1), ...b.slice(0, -1)];
  const deduped: Vec2[] = [];
  for (const p of out) {
    const last = deduped[deduped.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-6) deduped.push({ x: Math.round(p.x), y: Math.round(p.y) });
  }
  if (deduped.length > 1 && deduped[0].x === deduped[deduped.length - 1].x && deduped[0].y === deduped[deduped.length - 1].y) deduped.pop();
  return deduped;
}

/** Moore-neighbour boundary trace of one connected component. */
function traceBoundary(comp: number[], W: number, H: number): Vec2[] {
  const mask = new Uint8Array(W * H);
  for (const i of comp) mask[i] = 1;
  let start = comp[0];
  for (const i of comp) if (i < start) start = i;
  const dirs: ReadonlyArray<readonly [number, number]> = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const isFg = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && mask[y * W + x] === 1;
  let cx = start % W;
  let cy = Math.floor(start / W);
  let bx = cx - 1;
  let by = cy;
  const pts: Vec2[] = [{ x: cx, y: cy }];
  const state0 = `${cx},${cy}|${bx},${by}`;
  let guard = 0;
  while (guard++ < 200000) {
    const bdx = bx - cx;
    const bdy = by - cy;
    const bdir = dirs.findIndex((d) => d[0] === bdx && d[1] === bdy);
    if (bdir < 0) break;
    let found = -1;
    for (let k = 1; k <= 8; k += 1) {
      const d = (bdir + k) % 8;
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (isFg(nx, ny)) {
        found = d;
        break;
      }
    }
    if (found < 0) break;
    const prev = (found + 7) % 8;
    bx = cx + dirs[prev][0];
    by = cy + dirs[prev][1];
    cx += dirs[found][0];
    cy += dirs[found][1];
    if (`${cx},${cy}|${bx},${by}` === state0) break;
    pts.push({ x: cx, y: cy });
  }
  return pts;
}

function traceOpenings(mask: Uint8Array, W: number, H: number, minAreaPx: number): VestOpeningTrace[] {
  // Flood the outside background from the mask border.
  const outside = new Uint8Array(W * H);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const i = y * W + x;
    if (outside[i] || mask[i]) return;
    outside[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < W; x += 1) {
    push(x, 0);
    push(x, H - 1);
  }
  for (let y = 0; y < H; y += 1) {
    push(0, y);
    push(W - 1, y);
  }
  while (stack.length) {
    const i = stack.pop() as number;
    const x = i % W;
    const y = Math.floor(i / W);
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }
  const enclosed = mask.slice();
  for (let i = 0; i < enclosed.length; i += 1) if (outside[i]) enclosed[i] = 1;
  const seen = new Uint8Array(W * H);
  const raw: Array<{ areaPx: number; centroidPx: Vec2; minX: number; minY: number; pointsPx: Vec2[] }> = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const start = y * W + x;
      if (enclosed[start] || seen[start]) continue;
      const q = [start];
      seen[start] = 1;
      let sx = 0;
      let sy = 0;
      let minX = x;
      let minY = y;
      while (q.length) {
        const i = q.pop() as number;
        const cx = i % W;
        const cy = Math.floor(i / W);
        sx += cx;
        sy += cy;
        if (cx < minX) minX = cx;
        if (cy < minY) minY = cy;
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]] as const) {
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const ni = ny * W + nx;
          if (!enclosed[ni] && !seen[ni]) {
            seen[ni] = 1;
            q.push(ni);
          }
        }
      }
      const comp = [start];
      const seen2 = new Uint8Array(W * H);
      seen2[start] = 1;
      for (let k = 0; k < comp.length; k += 1) {
        const i = comp[k];
        const cx = i % W;
        const cy = Math.floor(i / W);
        for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]] as const) {
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const ni = ny * W + nx;
          if (!enclosed[ni] && !seen2[ni]) {
            seen2[ni] = 1;
            comp.push(ni);
          }
        }
      }
      if (comp.length < minAreaPx) continue;
      let rawPts = traceBoundary(comp, W, H);
      if (rawPts.length < 3) continue;
      let simplified = simplifyClosed(rawPts, 1.2);
      if (simplified.length < 3 || selfIntersects(simplified) || polygonArea(simplified) < minAreaPx * 0.3) {
        simplified = simplifyClosed(rawPts, 2.5);
      }
      if (simplified.length < 3 || selfIntersects(simplified) || polygonArea(simplified) < minAreaPx * 0.2) {
        // Last resort: axis-aligned bounding polygon of the component. Still traced pixels, never invented.
        const xs = rawPts.map((p) => p.x);
        const ys = rawPts.map((p) => p.y);
        simplified = [
          { x: Math.min(...xs), y: Math.min(...ys) },
          { x: Math.max(...xs), y: Math.min(...ys) },
          { x: Math.max(...xs), y: Math.max(...ys) },
          { x: Math.min(...xs), y: Math.max(...ys) },
        ];
      }
      raw.push({
        areaPx: comp.length,
        centroidPx: { x: round(sx / Math.max(1, comp.length), 1), y: round(sy / Math.max(1, comp.length), 1) },
        minX,
        minY,
        pointsPx: simplified.map((p) => ({ x: round(p.x, 2), y: round(p.y, 2) })),
      });
    }
  }
  raw.sort((a, b) => a.minY - b.minY || a.minX - b.minX);
  return raw.map((o, i) => {
    const n = String(i + 1).padStart(2, "0");
    return { id: `opening-${n}`, label: `Opening ${n}`, areaPx: o.areaPx, pointsPx: o.pointsPx, centroidPx: o.centroidPx };
  });
}

export interface VestMaskTrace {
  maskPath: string;
  maskSha256: string;
  offsetX: number;
  widthPx: number;
  heightPx: number;
  anchorSpanPx: number;
  anchorRowY: number;
  centerPx: number;
  silhouetteWidthPx: number;
  silhouetteHeightPx: number;
  silhouettePx: Vec2[];
  openings: VestOpeningTrace[];
  openingMinAreaPx: number;
  hemDripsPx: { count: number; avgWidthPx: number; lengthPx: number; thresholdY: number };
  shoulderClusterCount: number;
  topBandY: number;
}

export function traceVestMask(maskPath: string, opts: { offsetX?: number; widthPx?: number; heightPx?: number; openingMinAreaPx?: number; expectedSha256?: string } = {}): VestMaskTrace {
  const bytes = new Uint8Array(readFileSync(maskPath));
  const digest = sha256(bytes);
  if (opts.expectedSha256 && digest !== opts.expectedSha256) throw new Error(`vest mask sha256 ${digest} does not match the P4 record ${opts.expectedSha256}.`);
  const image = decodePng(bytes, { inflate: inflateSync });
  const offsetX = opts.offsetX ?? 0;
  const W = opts.widthPx ?? image.width - offsetX;
  const H = opts.heightPx ?? image.height;
  const fg = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const o = (y * image.width + x + offsetX) * 4;
      fg[y * W + x] = image.data[o] > 127 && image.data[o + 1] > 127 && image.data[o + 2] > 127 ? 1 : 0;
    }
  }
  let minX = W, maxX = -1, minY = H, maxY = -1;
  let anchorSpanPx = 0;
  let anchorRowY = 0;
  let anchorFirst = 0;
  let anchorLast = 0;
  const boundaryPixels: Vec2[] = [];
  const topProfile = new Int32Array(W).fill(H);
  const bottomProfile = new Int32Array(W).fill(-1);
  for (let y = 0; y < H; y += 1) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < W; x += 1) {
      if (!fg[y * W + x]) continue;
      if (first < 0) first = x;
      last = x;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (y < topProfile[x]) topProfile[x] = y;
      if (y > bottomProfile[x]) bottomProfile[x] = y;
      const neighbours = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const;
      let edge = x === 0 || x === W - 1 || y === 0 || y === H - 1;
      if (!edge) {
        for (const [nx, ny] of neighbours) {
          if (!fg[ny * W + nx]) {
            edge = true;
            break;
          }
        }
      }
      if (edge) boundaryPixels.push({ x, y });
    }
    if (first >= 0) {
      const span = last - first + 1;
      if (span > anchorSpanPx) {
        anchorSpanPx = span;
        anchorRowY = y;
        anchorFirst = first;
        anchorLast = last;
      }
    }
  }
  if (anchorSpanPx <= 0) throw new Error(`vest mask has no foreground: ${maskPath}`);
  const centerPx = round((anchorFirst + anchorLast) / 2, 1);
  const silhouettePx = convexHull(boundaryPixels).map((p) => ({ x: p.x, y: p.y }));
  const openingMinAreaPx = opts.openingMinAreaPx ?? 200;
  const openings = traceOpenings(fg, W, H, openingMinAreaPx);

  // Hem drips: columns whose traced bottom falls in the bottom 10% band.
  const thresholdY = Math.floor(H * 0.9);
  const runs: Array<{ start: number; end: number }> = [];
  for (let x = 0; x < W; x += 1) {
    const active = bottomProfile[x] >= thresholdY;
    if (active) {
      const last = runs[runs.length - 1];
      if (last && last.end === x - 1) last.end = x;
      else runs.push({ start: x, end: x });
    }
  }
  const avgWidthPx = runs.length ? runs.reduce((sum, r) => sum + (r.end - r.start + 1), 0) / runs.length : 0;
  const maxBottom = Math.max(...bottomProfile);

  // Shoulder clusters: foreground columns that reach the top 6% band.
  const topBandY = Math.floor(H * 0.06);
  const topRuns: Array<{ start: number; end: number }> = [];
  for (let x = 0; x < W; x += 1) {
    const active = topProfile[x] <= topBandY;
    if (active) {
      const last = topRuns[topRuns.length - 1];
      if (last && last.end === x - 1) last.end = x;
      else topRuns.push({ start: x, end: x });
    }
  }

  return {
    maskPath,
    maskSha256: digest,
    offsetX,
    widthPx: W,
    heightPx: H,
    anchorSpanPx,
    anchorRowY,
    centerPx,
    silhouetteWidthPx: maxX - minX + 1,
    silhouetteHeightPx: maxY - minY + 1,
    silhouettePx,
    openings,
    openingMinAreaPx,
    hemDripsPx: {
      count: runs.length,
      avgWidthPx: round(avgWidthPx, 2),
      lengthPx: Math.max(0, maxBottom - thresholdY),
      thresholdY,
    },
    shoulderClusterCount: topRuns.length,
    topBandY,
  };
}

function chosenDefault(value: number, unit: string, what: string): VestChoice {
  return {
    value,
    unit,
    source: "chosen-default",
    note: `Chosen default for P5 construction: the P4 reference marks ${what} unknown. This is an explicit design choice, not a measurement, and is not taken from H1-59.`,
  };
}

/** Chosen P5 defaults for the four P4 unknowns. None copies an H1-59 value. */
export const VEST_UNKNOWN_CHOICES = {
  vestDepthMm: 160,
  wallThicknessMm: 6,
  backOpeningCount: 6,
  backArcMm: 360,
} as const;

export function loadVestBlockParams(
  recordPath: string = VEST_RECORD_PATH,
  specPath: string = VEST_SPEC_PATH,
  maskPathOverride?: string,
): VestBlockParams {
  const record = JSON.parse(readFileSync(recordPath, "utf8")) as ReferenceRecordLike;
  const spec = JSON.parse(readFileSync(specPath, "utf8")) as VestSpecLike;
  if (record.family !== "slime-vest") throw new Error(`vest record family is ${record.family}, expected slime-vest.`);
  const unknownNames = ["vestDepthMm", "wallThicknessMm", "backOpeningCount", "backArcMm"] as const;
  for (const name of unknownNames) {
    const entry = record.unknown[name];
    if (!entry) throw new Error(`P4 vest record is missing unknown.${name}.`);
    if (entry.value !== null) throw new Error(`P4 vest record unknown.${name} must stay null; got ${String(entry.value)}.`);
  }
  const chestWidthMm = positive(record.stated.chestWidthMm?.value, "record.stated.chestWidthMm");
  const specParams = spec.flagship.params;
  const vestLengthMm = positive(specParams.vestLengthMm ?? record.measured.silhouetteHeightMm?.value, "vestLengthMm");
  const support = record.supportFiles?.find((f) => /mask/i.test(f.role ?? "") || /mask/i.test(f.path)) ?? record.supportFiles?.[0];
  const maskPath = maskPathOverride ?? support?.path ?? VEST_MASK_PATH;
  const offsetMatch = /offset x\s*=\s*(\d+)/i.exec(support?.role ?? "");
  const offsetX = offsetMatch ? Number(offsetMatch[1]) : 0;
  const trace = traceVestMask(maskPath, {
    offsetX,
    widthPx: support?.widthPx,
    heightPx: support?.heightPx,
    openingMinAreaPx: 200,
    expectedSha256: support?.sha256,
  });
  const recordedSpan = record.measured.anchorSpanPx?.value;
  if (recordedSpan !== undefined && recordedSpan !== trace.anchorSpanPx) {
    throw new Error(`mask anchor span ${trace.anchorSpanPx} px does not match P4 record ${recordedSpan} px.`);
  }
  const recordedOpenings = record.measured.openingCount?.value;
  if (recordedOpenings !== undefined && recordedOpenings !== trace.openings.length) {
    throw new Error(`mask opening census ${trace.openings.length} does not match P4 record ${recordedOpenings}.`);
  }

  const minX = Math.min(...trace.silhouettePx.map((p) => p.x));
  const maxX = Math.max(...trace.silhouettePx.map((p) => p.x));
  const minY = Math.min(...trace.silhouettePx.map((p) => p.y));
  const maxY = Math.max(...trace.silhouettePx.map((p) => p.y));
  const sx = chestWidthMm / Math.max(1, maxX - minX);
  const sy = vestLengthMm / Math.max(1, maxY - minY);

  const choices = {
    vestDepthMm: chosenDefault(VEST_UNKNOWN_CHOICES.vestDepthMm, "mm", "vest depth"),
    wallThicknessMm: chosenDefault(VEST_UNKNOWN_CHOICES.wallThicknessMm, "mm", "wall thickness"),
    backOpeningCount: chosenDefault(VEST_UNKNOWN_CHOICES.backOpeningCount, "openings", "back opening count"),
    backArcMm: chosenDefault(VEST_UNKNOWN_CHOICES.backArcMm, "mm", "back arc"),
  };

  const strandWidthMm = positive(specParams.strandWidthMm, "vest-spec strandWidthMm");
  const closureCount = Math.round(positive(specParams.closureCount, "vest-spec closureCount"));
  const hardware = {
    gelThicknessMm: positive(specParams.gelThicknessMm, "vest-spec gelThicknessMm"),
    nodeCount: Math.round(positive(specParams.nodeCount, "vest-spec nodeCount")),
    nodeDiaMm: positive(specParams.nodeDiaMm, "vest-spec nodeDiaMm"),
    coreNodeDiaMm: positive(specParams.coreNodeDiaMm, "vest-spec coreNodeDiaMm"),
    webPitchMm: positive(specParams.webPitchMm, "vest-spec webPitchMm"),
    strandWidthMm,
    closureCount,
    ledZones: Math.round(positive(specParams.ledZones, "vest-spec ledZones")),
    hapticCount: Math.round(positive(specParams.hapticCount, "vest-spec hapticCount")),
    batteryMah: positive(specParams.batteryMah, "vest-spec batteryMah"),
  };

  const strapCount = Math.max(2, trace.shoulderClusterCount);
  const strapLengthMm = round(vestLengthMm * 0.14, 1);
  const necklineWidthMm = round(chestWidthMm * 0.34, 1);
  const necklineDepthMm = round(vestLengthMm * 0.1, 1);
  const armholeDepthMm = round(vestLengthMm * 0.18, 1);
  const hemDripWidthMm = round(trace.hemDripsPx.avgWidthPx * sx, 1);
  const hemDripLengthMm = round(trace.hemDripsPx.lengthPx * sy, 1);
  const sideClosureWidthMm = round(chestWidthMm * 0.094, 1);
  const sideClosureLengthMm = clamp(round(choices.vestDepthMm.value * 0.5 + 30, 1), 70, 160);
  const seamAllowanceMm = clamp(round(choices.wallThicknessMm.value + 4, 1), 5, 20);

  return {
    schema: "p5-slime-vest-block-params",
    chestWidthMm,
    vestLengthMm,
    openingCount: trace.openings.length,
    openingMinAreaPx: trace.openingMinAreaPx,
    mask: {
      path: trace.maskPath,
      sha256: trace.maskSha256,
      offsetX: trace.offsetX,
      widthPx: trace.widthPx,
      heightPx: trace.heightPx,
      anchorSpanPx: trace.anchorSpanPx,
      anchorRowY: trace.anchorRowY,
      centerPx: trace.centerPx,
      silhouetteWidthPx: trace.silhouetteWidthPx,
      silhouetteHeightPx: trace.silhouetteHeightPx,
    },
    trace: {
      silhouettePx: trace.silhouettePx,
      openings: trace.openings,
      hemDripsPx: trace.hemDripsPx,
    },
    shoulderStraps: {
      count: strapCount,
      widthMm: strandWidthMm,
      lengthMm: strapLengthMm,
      note: `Shoulder strap width = vest-spec strand width ${strandWidthMm} mm; length ${strapLengthMm} mm = 14% of vest length (construction choice); count ${strapCount} from top-band trace clusters.`,
    },
    neckline: {
      widthMm: necklineWidthMm,
      depthMm: necklineDepthMm,
      trimWidthMm: round(strandWidthMm + 9, 1),
      note: `Neckline width ${necklineWidthMm} mm = 34% of chest width; depth ${necklineDepthMm} mm = 10% of vest length; trim width ${round(strandWidthMm + 9, 1)} mm. Construction choices from P4 parameters.`,
    },
    armhole: {
      depthMm: armholeDepthMm,
      trimWidthMm: round(strandWidthMm + 7, 1),
      note: `Armhole depth ${armholeDepthMm} mm = 18% of vest length; trim width ${round(strandWidthMm + 7, 1)} mm. Construction choices from P4 parameters.`,
    },
    hemDrips: {
      count: Math.max(1, trace.hemDripsPx.count),
      widthMm: hemDripWidthMm,
      lengthMm: hemDripLengthMm,
      note: `Traced from the mask bottom profile: ${trace.hemDripsPx.count} column run(s) in the bottom 10% band (threshold y=${trace.hemDripsPx.thresholdY} px), average width ${trace.hemDripsPx.avgWidthPx} px = ${hemDripWidthMm} mm, depth ${trace.hemDripsPx.lengthPx} px = ${hemDripLengthMm} mm.`,
    },
    sideClosures: {
      count: closureCount,
      widthMm: sideClosureWidthMm,
      lengthMm: sideClosureLengthMm,
      note: `Count ${closureCount} from vest-spec closureCount; strap width ${sideClosureWidthMm} mm = 9.4% of chest width; length ${sideClosureLengthMm} mm derived from chosen vest depth ${choices.vestDepthMm.value} mm.`,
    },
    backPanel: {
      openingWidthMm: round(strandWidthMm * 1.05, 1),
      openingHeightMm: round(vestLengthMm * 0.1, 1),
      note: `Chosen back slot size ${round(strandWidthMm * 1.05, 1)} × ${round(vestLengthMm * 0.1, 1)} mm; the back opening count is unknown in P4, so the explicit chosen default ${choices.backOpeningCount.value} is used.`,
    },
    lining: {
      seamAllowanceMm,
      note: `Lining uses the same cut openings as the gel fronts and back; seam allowance ${seamAllowanceMm} mm derived from chosen wall thickness ${choices.wallThicknessMm.value} mm + 4 mm, clamped 5–20 mm.`,
    },
    hardware,
    choices,
    provenance: {
      referenceRecordPath: recordPath,
      referenceRecordId: record.id,
      specPath,
      specHash: spec.flagship.hash,
      maskPath: trace.maskPath,
      maskSha256: trace.maskSha256,
      notes: [
        `P4 record ${record.id} provides stated chest width ${chestWidthMm} mm, anchor span ${trace.anchorSpanPx} px and opening census ${trace.openings.length} >= ${trace.openingMinAreaPx} px.`,
        `vest-spec.json flagship hash ${spec.flagship.hash} provides vest length ${vestLengthMm} mm and hardware counts/diameters.`,
        `Trace pixels are mapped with chest width ${chestWidthMm} mm across silhouette x=${minX}..${maxX} px and vest length ${vestLengthMm} mm across y=${minY}..${maxY} px; centre front x=${trace.centerPx} px comes from the midpoint of the anchor chest row (y=${trace.anchorRowY}).`,
        `Unknowns stay unknown in the P4 record; construction uses explicit chosen defaults (depth ${choices.vestDepthMm.value} mm, wall ${choices.wallThicknessMm.value} mm, back openings ${choices.backOpeningCount.value}, back arc ${choices.backArcMm.value} mm). H1-59 was not merged or used.`,
      ],
    },
  };
}

/** Validate that the traced opening count still matches and that all openings are simple polygons. */
export function verifyVestTrace(params: VestBlockParams): { ok: boolean; details: string[] } {
  const details: string[] = [];
  let ok = true;
  if (params.trace.openings.length !== params.openingCount) {
    ok = false;
    details.push(`openings ${params.trace.openings.length} != openingCount ${params.openingCount}`);
  }
  for (const opening of params.trace.openings) {
    if (opening.areaPx < params.openingMinAreaPx) {
      ok = false;
      details.push(`${opening.id} area ${opening.areaPx} px below ${params.openingMinAreaPx} px`);
    }
    if (selfIntersects(opening.pointsPx)) {
      ok = false;
      details.push(`${opening.id} traced polygon self-intersects`);
    }
    const area = Math.abs(signedArea(opening.pointsPx));
    if (area <= 0) {
      ok = false;
      details.push(`${opening.id} has zero polygon area`);
    }
  }
  details.push(`${params.trace.openings.length} openings traced, minimum area ${Math.min(...params.trace.openings.map((o) => o.areaPx))} px, minimum polygon area ${Math.round(Math.min(...params.trace.openings.map((o) => polygonArea(o.pointsPx))))} px²`);
  return { ok, details };
}
