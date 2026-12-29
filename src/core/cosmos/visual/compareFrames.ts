// src/core/cosmos/visual/compareFrames.ts

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Frame {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface FrameDifference {
  same: boolean;
  changed: number;
  compared: number;
  ratio: number;
  box: Box | null;
  regions: Box[];
  largest: number;
  reason: string;
}

const DEFAULT_TOLERANCE = 12;
const CELL_SIZE = 16;

export function compareFrames(
  before: Frame,
  after: Frame,
  options?: { tolerance?: number; ignore?: Box[] }
): FrameDifference {
  const tolerance = options?.tolerance ?? DEFAULT_TOLERANCE;
  const ignore = options?.ignore ?? [];

  if (before.width !== after.width || before.height !== after.height) {
    return {
      same: false,
      changed: 0,
      compared: 0,
      ratio: 0,
      box: null,
      regions: [],
      largest: 0,
      reason: 'size mismatch',
    };
  }
  const width = before.width;
  const height = before.height;
  const pixelCount = width * height;
  const expectedLength = pixelCount * 4;
  if (
    before.data.length < expectedLength || after.data.length < expectedLength
  ) {
    return {
      same: false,
      changed: 0,
      compared: 0,
      ratio: 0,
      box: null,
      regions: [],
      largest: 0,
      reason: 'data length mismatch',
    };
  }

  const beforeData = before.data;
  const afterData = after.data;

  let changed = 0;
  let compared = 0;
  let largest = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  const changedPixels = new Uint8Array(pixelCount); // 0/1

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      // check ignore
      let ignored = false;
      for (const b of ignore) {
        if (
          x >= b.x &&
          x < b.x + b.width &&
          y >= b.y &&
          y < b.y + b.height
        ) {
          ignored = true;
          break;
        }
      }
      if (ignored) continue;
      compared++;
const r1 = beforeData[idx];
const g1 = beforeData[idx + 1];
const b1 = beforeData[idx + 2];
// ignore alpha
const r2 = afterData[idx];
const g2 = afterData[idx + 1];
const b2 = afterData[idx + 2];
      const dr = r1 > r2 ? r1 - r2 : r2 - r1;
      const dg = g1 > g2 ? g1 - g2 : g2 - g1;
      const db = b1 > b2 ? b1 - b2 : b2 - b1;
      const maxDiff = dr > dg ? (dr > db ? dr : db) : (dg > db ? dg : db);
      if (maxDiff > largest) largest = maxDiff;
      if (maxDiff > tolerance) {
        changed++;
        changedPixels[y * width + x] = 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const same = changed === 0;
  const ratio = compared === 0 ? 0 : changed / compared;
  const box: Box | null = same
    ? null
    : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };

  // regions
  const cellsX = Math.ceil(width / CELL_SIZE);
  const cellsY = Math.ceil(height / CELL_SIZE);
  const cellChanged = new Uint8Array(cellsX * cellsY);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (changedPixels[y * width + x]) {
        const cx = Math.floor(x / CELL_SIZE);
        const cy = Math.floor(y / CELL_SIZE);
        cellChanged[cy * cellsX + cx] = 1;
      }
    }
  }
  const visited = new Uint8Array(cellsX * cellsY);
  const regions: Box[] = [];
  const stack: number[] = [];
  for (let cy = 0; cy < cellsY; cy++) {
    for (let cx = 0; cx < cellsX; cx++) {
      const startIdx = cy * cellsX + cx;
      if (!cellChanged[startIdx] || visited[startIdx]) continue;
      visited[startIdx] = 1;
      stack.length = 0;
      stack.push(startIdx);
      let rMinX = width;
      let rMinY = height;
      let rMaxX = -1;
      let rMaxY = -1;
      while (stack.length > 0) {
        const cell = stack.pop()!;
        const c0x = cell % cellsX;
        const c0y = (cell - c0x) / cellsX;
        const px0 = c0x * CELL_SIZE;
        const py0 = c0y * CELL_SIZE;
        const px1 = px0 + CELL_SIZE < width ? px0 + CELL_SIZE : width;
        const py1 = py0 + CELL_SIZE < height ? py0 + CELL_SIZE : height;
        for (let yy = py0; yy < py1; yy++) {
          const row = yy * width;
          for (let xx = px0; xx < px1; xx++) {
            if (changedPixels[row + xx]) {
              if (xx < rMinX) rMinX = xx;
              if (xx > rMaxX) rMaxX = xx;
              if (yy < rMinY) rMinY = yy;
              if (yy > rMaxY) rMaxY = yy;
            }
          }
        }
        for (let dy = -1; dy <= 1; dy++) {
          const ny = c0y + dy;
          if (ny < 0 || ny >= cellsY) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = c0x + dx;
            if (nx < 0 || nx >= cellsX) continue;
            const nIdx = ny * cellsX + nx;
            if (cellChanged[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              stack.push(nIdx);
            }
          }
        }
      }
      regions.push({
        x: rMinX,
        y: rMinY,
        width: rMaxX - rMinX + 1,
        height: rMaxY - rMinY + 1,
      });
    }
  }
  regions.sort((a, b) => b.width * b.height - a.width * a.height);

  return {
    same,
    changed,
    compared,
    ratio,
    box,
    regions,
    largest,
    reason: same ? 'no differences' : 'differences found',
  };
}

export function verdict(difference: FrameDifference, allowed = 0.001):
  | 'unchanged'
  | 'small change'
  | 'changed' {
  if (!difference.same) {
    if (difference.compared === 0) return 'changed';
    if (difference.ratio <= allowed) return 'small change';
    return 'changed';
  }
  return 'unchanged';
}
