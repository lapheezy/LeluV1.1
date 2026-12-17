/**
 * ==========================================================
 * LÉLU — P4 REFERENCE RECORD
 *
 * Reads a reference image already in the repo and writes one record.
 * The record keeps three things apart and never mixes them:
 *
 *   stated    numbers a person gave, with the source
 *   measured  plain pixel measurements from the image, anchored to one
 *             stated measure when a scale is needed
 *   unknown   what the reference does not show; it stays unknown
 *
 * Every stated or measured number carries a unit, a source and a
 * confidence. An unknown carries a unit, a source/reason and the
 * confidence "unknown"; it never holds a guessed value.
 *
 * Pixel work is intentionally plain: decode the PNG, threshold the
 * hand-cut mask or the copper pixels, count enclosed mask holes, and
 * take extents. No model is called here.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";
import { decodePng, encodePng, type RgbaImage } from "../../asre/image/png";

export type ReferenceFamily = "slime-vest" | "eeg-pendant";
export type ReferenceConfidence = "high" | "medium" | "low";

export interface StatedNumber {
  value: number;
  unit: string;
  source: string;
  confidence: ReferenceConfidence;
  note?: string;
}

export interface MeasuredNumber {
  value: number;
  unit: string;
  source: string;
  confidence: ReferenceConfidence;
  method: string;
  note?: string;
}

export interface UnknownValue {
  /** Unknown never carries a guessed value. */
  value: null;
  unit: string;
  source: string;
  confidence: "unknown";
  reason: string;
  howToSettle: string;
  /** True when the value exists only on the unmerged H1-59 branch. */
  onlyOnH159?: boolean;
}

export interface ReferencePackStatedDimension {
  id: string;
  label: string;
  value?: number;
  minValue?: number;
  maxValue?: number;
  unit: string;
  display: string;
  source: string;
}

export interface ReferencePackMeasurement {
  id: string;
  value: number;
  unit: string;
  source: string;
  confidence: ReferenceConfidence;
  method: string;
  statedDimension?: string;
  impliedScaleMmPerPx?: number;
  note?: string;
}

export interface ReferencePackShapeObservation {
  subject: string;
  bboxPx: { x: number; y: number; widthPx: number; heightPx: number };
  areaPx: number;
  heightToWidthRatio: number;
  fillFractionOfBBox?: number;
  sizes: string;
  note: string;
}

export interface ReferencePackImage {
  page: number;
  pageIndex: number;
  pdfPageObject?: number;
  pdfImageObject?: number;
  filename: string;
  path: string;
  evidencePath?: string;
  widthPx: number;
  heightPx: number;
  bytes: number;
  sha256: string;
  title: string;
  view: string;
  whatItShows: string;
  settles: string[];
  scaleStatus: string;
  vestVisible: boolean;
  /** True when the image shows the black base garment only and no vest. */
  excluded?: boolean;
  /** Present when excluded: "base garment only, no vest". */
  exclusionReason?: string;
  statedDimensions: ReferencePackStatedDimension[];
  measurements: ReferencePackMeasurement[];
  observedPixels?: {
    greenPixelCount: number;
    largestGreenComponent?: {
      x: number;
      y: number;
      widthPx: number;
      heightPx: number;
      areaPx: number;
      heightToWidthRatio: number;
      fillFraction?: number;
      fillFractionOfBBox?: number;
    } | null;
    vestVisible?: boolean;
    panel34VestGreenBBoxPx?: { x: number; y: number; widthPx: number; heightPx: number };
  };
  shapeObservation?: ReferencePackShapeObservation;
  overlayPath?: string;
  overlayRelativePath?: string;
  unmeasuredStatedDimensions?: Array<{ id: string; reason: string }>;
}

export interface ReferencePackRecord {
  manifestPath: string;
  manifestSha256: string;
  sourcePdf: {
    path: string;
    bytes: number;
    sha256: string;
    pageCount: number;
    note?: string;
  };
  /** Registered vest reference views (pages that show the vest). */
  imageCount: number;
  /** All extracted images in the manifest, including excluded base-only pages. */
  extractedImageCount: number;
  excludedImageCount: number;
  /** Bytes of all extracted images in the manifest. */
  totalBytes: number;
  /** Bytes of the registered vest views only. */
  viewBytes: number;
  measurementPolicy: string;
  notes: string[];
  /** The 10 registered vest reference views. */
  images: ReferencePackImage[];
  /** The 5 base-only extracted images kept as evidence and excluded from the vest set. */
  excludedImages: ReferencePackImage[];
}

export interface ReferenceRecord {
  kind: "reference-record";
  id: string;
  family: ReferenceFamily;
  createdAt: string;
  image: {
    path: string;
    widthPx: number;
    heightPx: number;
    sha256: string;
  };
  supportFiles: Array<{
    path: string;
    widthPx: number;
    heightPx: number;
    sha256: string;
    role: string;
  }>;
  referencePack?: ReferencePackRecord;
  stated: Record<string, StatedNumber>;
  measured: Record<string, MeasuredNumber>;
  unknown: Record<string, UnknownValue>;
  notes: string[];
}

export interface StatedMeasureInput {
  id: string;
  value: number;
  unit: string;
  source: string;
  confidence?: ReferenceConfidence;
  note?: string;
}

export interface VestMeasurementInput {
  /** Mask image already in the repo. `lelu-vest-mask-clean.png` has the mask in its right half. */
  maskPath: string;
  maskOffsetX?: number;
  maskWidth?: number;
  openingMinAreaPx?: number;
  /** Crop of the reference sheet that matches the mask (for the overlay PNG). */
  overlayCrop?: { x: number; y: number; width: number; height: number };
}

export interface PendantMeasurementInput {
  /** Copper body region; excludes the chain, bail, ring and text labels. */
  bodyRegion: { x0: number; x1: number; y0: number; y1: number };
  /** Row across the shoulder-free copper walls where bezel width is sampled. */
  bezelScanY: number;
  /** Crop of the reference image for the overlay PNG. */
  overlayCrop?: { x: number; y: number; width: number; height: number };
}

export interface ReferenceInput {
  id: string;
  family: ReferenceFamily;
  imagePath: string;
  statedMeasures: StatedMeasureInput[];
  notes?: string[];
  createdAt?: string;
  vestMeasurement?: VestMeasurementInput;
  pendantMeasurement?: PendantMeasurementInput;
  /** Optional manifest for received vest reference-pack images (path, size, sha256, what each settles). */
  referencePackManifestPath?: string;
}

const ZLIB = {
  inflate: (bytes: Uint8Array): Uint8Array => new Uint8Array(inflateSync(bytes)),
  deflate: (bytes: Uint8Array): Uint8Array => new Uint8Array(deflateSync(bytes)),
};

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

interface VestGeometry {
  maskWidth: number;
  maskHeight: number;
  foreground: Uint8Array;
  maskPath: string;
  maskSha256: string;
  anchorSpanPx: number;
  anchorRowY: number;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  openingCount: number;
  openingMinAreaPx: number;
}

function isForegroundMaskPixel(image: RgbaImage, index: number): boolean {
  const o = index * 4;
  return image.data[o] > 127 && image.data[o + 1] > 127 && image.data[o + 2] > 127;
}

function measureVestGeometry(input: VestMeasurementInput): VestGeometry {
  const bytes = new Uint8Array(readFileSync(input.maskPath));
  const maskImage = decodePng(bytes, ZLIB);
  const offsetX = input.maskOffsetX ?? 0;
  const width = input.maskWidth ?? maskImage.width - offsetX;
  const height = maskImage.height;
  const foreground = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceIndex = y * maskImage.width + x + offsetX;
      foreground[y * width + x] = isForegroundMaskPixel(maskImage, sourceIndex) ? 1 : 0;
    }
  }

  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let anchorSpanPx = 0;
  let anchorRowY = 0;
  for (let y = 0; y < height; y += 1) {
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x += 1) {
      if (!foreground[y * width + x]) continue;
      if (first < 0) first = x;
      last = x;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    if (first >= 0) {
      const span = last - first + 1;
      if (span > anchorSpanPx) {
        anchorSpanPx = span;
        anchorRowY = y;
      }
    }
  }
  if (anchorSpanPx <= 0) throw new Error(`vest mask has no foreground: ${input.maskPath}`);

  // Flood fill outside background from the mask border. Every zero region
  // that cannot be reached from the border is an enclosed opening.
  const outside = new Uint8Array(width * height);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const index = y * width + x;
    if (outside[index] || foreground[index]) return;
    outside[index] = 1;
    stack.push(index);
  };
  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }
  while (stack.length) {
    const index = stack.pop() as number;
    const x = index % width;
    const y = Math.floor(index / width);
    push(x - 1, y);
    push(x + 1, y);
    push(x, y - 1);
    push(x, y + 1);
  }

  const visited = new Uint8Array(width * height);
  const openingMinAreaPx = input.openingMinAreaPx ?? 200;
  let openingCount = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const start = y * width + x;
      if (foreground[start] || outside[start] || visited[start]) continue;
      let area = 0;
      const queue = [start];
      visited[start] = 1;
      while (queue.length) {
        const index = queue.pop() as number;
        area += 1;
        const cx = index % width;
        const cy = Math.floor(index / width);
        const next = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ] as const;
        for (const [nx, ny] of next) {
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nIndex = ny * width + nx;
          if (foreground[nIndex] || outside[nIndex] || visited[nIndex]) continue;
          visited[nIndex] = 1;
          queue.push(nIndex);
        }
      }
      if (area >= openingMinAreaPx) openingCount += 1;
    }
  }

  return {
    maskWidth: width,
    maskHeight: height,
    foreground,
    maskPath: input.maskPath,
    maskSha256: sha256(bytes),
    anchorSpanPx,
    anchorRowY,
    bbox: { minX, minY, maxX, maxY },
    openingCount,
    openingMinAreaPx,
  };
}

const isCopperPixel = (r: number, g: number, b: number): boolean => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max > 55 && r - b > 38 && r >= g - 5 && g >= b - 15 && max - min > 30;
};

function copperMaskForRegion(
  image: RgbaImage,
  region: { x0: number; x1: number; y0: number; y1: number },
): Uint8Array {
  const width = region.x1 - region.x0;
  const height = region.y1 - region.y0;
  const mask = new Uint8Array(width * height);
  for (let y = region.y0; y < region.y1; y += 1) {
    for (let x = region.x0; x < region.x1; x += 1) {
      const o = (y * image.width + x) * 4;
      if (isCopperPixel(image.data[o], image.data[o + 1], image.data[o + 2])) {
        mask[(y - region.y0) * width + (x - region.x0)] = 1;
      }
    }
  }
  return mask;
}

interface CopperSegment {
  start: number;
  end: number;
  width: number;
}

function copperSegmentsAtRow(
  image: RgbaImage,
  rowY: number,
  x0: number,
  x1: number,
): CopperSegment[] {
  const segments: CopperSegment[] = [];
  let start = -1;
  for (let x = x0; x < x1; x += 1) {
    const o = (rowY * image.width + x) * 4;
    const on = isCopperPixel(image.data[o], image.data[o + 1], image.data[o + 2]);
    if (on && start < 0) start = x;
    if (!on && start >= 0) {
      if (x - start >= 10) segments.push({ start, end: x - 1, width: x - start });
      start = -1;
    }
  }
  if (start >= 0 && x1 - start >= 10) {
    segments.push({ start, end: x1 - 1, width: x1 - start });
  }
  return segments;
}

interface PendantGeometry {
  region: { x0: number; x1: number; y0: number; y1: number };
  maskWidth: number;
  maskHeight: number;
  copperMask: Uint8Array;
  silhouetteMask: Uint8Array;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  bezelSegments: CopperSegment[];
}

function measurePendantGeometry(image: RgbaImage, input: PendantMeasurementInput): PendantGeometry {
  const region = input.bodyRegion;
  const width = region.x1 - region.x0;
  const height = region.y1 - region.y0;
  const copperMask = copperMaskForRegion(image, region);
  let minX = image.width;
  let maxX = -1;
  let minY = image.height;
  let maxY = -1;
  const silhouetteMask = new Uint8Array(width * height);
  for (let y = region.y0; y < region.y1; y += 1) {
    let first = -1;
    let last = -1;
    for (let x = region.x0; x < region.x1; x += 1) {
      if (!copperMask[(y - region.y0) * width + (x - region.x0)]) continue;
      if (first < 0) first = x;
      last = x;
    }
    if (first < 0) continue;
    if (first < minX) minX = first;
    if (last > maxX) maxX = last;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    // Fill between the left and right copper walls so the silhouette
    // includes the dark inset and the side pad/module bumps.
    for (let x = first; x <= last; x += 1) {
      silhouetteMask[(y - region.y0) * width + (x - region.x0)] = 1;
    }
  }
  if (maxX < 0) throw new Error("pendant image has no copper pixels in the configured body region");
  const bezelSegments = copperSegmentsAtRow(image, input.bezelScanY, region.x0, region.x1);
  if (bezelSegments.length < 2) {
    throw new Error(`pendant bezel scan row ${input.bezelScanY} does not cross two copper walls`);
  }
  return {
    region,
    maskWidth: width,
    maskHeight: height,
    copperMask,
    silhouetteMask,
    bbox: { minX, minY, maxX, maxY },
    bezelSegments,
  };
}

function unknownEntry(
  unit: string,
  reason: string,
  howToSettle: string,
  source: string,
  onlyOnH159?: boolean,
): UnknownValue {
  return {
    value: null,
    unit,
    source,
    confidence: "unknown",
    reason,
    howToSettle,
    ...(onlyOnH159 ? { onlyOnH159: true } : {}),
  };
}

function statedToRecord(measures: StatedMeasureInput[]): Record<string, StatedNumber> {
  const stated: Record<string, StatedNumber> = {};
  for (const measure of measures) {
    if (!measure.unit.trim()) throw new Error(`stated measure ${measure.id} has no unit`);
    if (!measure.source.trim()) throw new Error(`stated measure ${measure.id} has no source`);
    if (!Number.isFinite(measure.value)) throw new Error(`stated measure ${measure.id} is not a finite number`);
    stated[measure.id] = {
      value: measure.value,
      unit: measure.unit,
      source: measure.source,
      confidence: measure.confidence ?? "high",
      ...(measure.note ? { note: measure.note } : {}),
    };
  }
  return stated;
}

function jpegDimensions(bytes: Uint8Array): { widthPx: number; heightPx: number } {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("not a JPEG: missing SOI marker");
  }
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) {
    throw new Error("not a complete JPEG: missing EOI marker");
  }
  const sofMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue;
    if (offset + 1 >= bytes.length) break;
    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      throw new Error(`bad JPEG segment length at marker 0x${marker.toString(16)}`);
    }
    if (sofMarkers.has(marker)) {
      if (segmentLength < 7) throw new Error("short JPEG SOF segment");
      const heightPx = (bytes[offset + 3] << 8) | bytes[offset + 4];
      const widthPx = (bytes[offset + 5] << 8) | bytes[offset + 6];
      return { widthPx, heightPx };
    }
    offset += segmentLength;
  }
  throw new Error("JPEG has no SOF marker");
}

interface ReferencePackManifestFile {
  kind?: string;
  family?: string;
  sourcePdf?: {
    path: string;
    bytes: number;
    sha256: string;
    pageCount: number;
    note?: string;
  };
  imageCount?: number;
  totalBytes?: number;
  vestViewCount?: number;
  vestViewPages?: number[];
  viewBytes?: number;
  excludedCount?: number;
  excludedPages?: number[];
  exclusionPolicy?: string;
  measurementPolicy?: string;
  notes?: string[];
  images?: ReferencePackImage[];
}

function loadReferencePack(manifestPath: string): ReferencePackRecord {
  if (!existsSync(manifestPath)) throw new Error(`vest reference pack manifest not found: ${manifestPath}`);
  const manifestBytes = new Uint8Array(readFileSync(manifestPath));
  let manifest: ReferencePackManifestFile;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as ReferencePackManifestFile;
  } catch (error) {
    throw new Error(`vest reference pack manifest is not valid JSON: ${manifestPath}: ${String(error)}`);
  }
  if (manifest.kind !== "vest-reference-pack-manifest") {
    throw new Error(`unexpected vest reference pack kind in ${manifestPath}: ${String(manifest.kind)}`);
  }
  if (manifest.family !== "slime-vest") {
    throw new Error(`unexpected vest reference pack family in ${manifestPath}: ${String(manifest.family)}`);
  }
  if (!Array.isArray(manifest.images) || manifest.images.length === 0) {
    throw new Error(`vest reference pack has no images: ${manifestPath}`);
  }
  if (manifest.imageCount !== manifest.images.length) {
    throw new Error(`vest reference pack imageCount ${String(manifest.imageCount)} != ${manifest.images.length} images`);
  }
  if (!manifest.sourcePdf || !manifest.sourcePdf.path || !existsSync(manifest.sourcePdf.path)) {
    throw new Error(`vest reference pack source PDF is missing: ${String(manifest.sourcePdf?.path)}`);
  }
  const pdfBytes = new Uint8Array(readFileSync(manifest.sourcePdf.path));
  if (pdfBytes.length !== manifest.sourcePdf.bytes) {
    throw new Error(`vest reference pack source PDF byte count mismatch: ${manifest.sourcePdf.path}`);
  }
  if (sha256(pdfBytes) !== manifest.sourcePdf.sha256) {
    throw new Error(`vest reference pack source PDF sha256 mismatch: ${manifest.sourcePdf.path}`);
  }
  if (manifest.sourcePdf.pageCount !== manifest.images.length) {
    throw new Error(`vest reference pack source PDF page count mismatch: ${manifest.sourcePdf.pageCount}`);
  }

  let totalBytes = 0;
  let viewBytes = 0;
  const pages = new Set<number>();
  const viewImages: ReferencePackImage[] = [];
  const excludedImages: ReferencePackImage[] = [];
  const EXCLUSION_REASON = "base garment only, no vest";
  for (const [index, entry] of manifest.images.entries()) {
    if (!entry || typeof entry !== "object") throw new Error(`reference pack image ${index} is not an object`);
    if (entry.page !== index + 1 || entry.pageIndex !== index) {
      throw new Error(`reference pack image ${index} has non-sequential page/pageIndex ${entry.page}/${entry.pageIndex}`);
    }
    if (pages.has(entry.page)) throw new Error(`reference pack page ${entry.page} is duplicated`);
    pages.add(entry.page);
    if (typeof entry.path !== "string" || !existsSync(entry.path)) {
      throw new Error(`reference pack page ${entry.page} image is missing: ${String(entry.path)}`);
    }
    const bytes = new Uint8Array(readFileSync(entry.path));
    if (bytes.length !== entry.bytes) {
      throw new Error(`reference pack page ${entry.page} byte count mismatch: ${entry.path}`);
    }
    if (sha256(bytes) !== entry.sha256) {
      throw new Error(`reference pack page ${entry.page} sha256 mismatch: ${entry.path}`);
    }
    const dims = jpegDimensions(bytes);
    if (dims.widthPx !== entry.widthPx || dims.heightPx !== entry.heightPx) {
      throw new Error(
        `reference pack page ${entry.page} JPEG dimensions ${dims.widthPx}x${dims.heightPx} != manifest ${entry.widthPx}x${entry.heightPx}`,
      );
    }
    if (entry.evidencePath) {
      if (!existsSync(entry.evidencePath)) {
        throw new Error(`reference pack page ${entry.page} evidence copy is missing: ${entry.evidencePath}`);
      }
      const evidenceBytes = new Uint8Array(readFileSync(entry.evidencePath));
      if (evidenceBytes.length !== entry.bytes || sha256(evidenceBytes) !== entry.sha256) {
        throw new Error(`reference pack page ${entry.page} evidence copy differs from canonical image: ${entry.evidencePath}`);
      }
    }
    if (entry.overlayPath && !existsSync(entry.overlayPath)) {
      throw new Error(`reference pack page ${entry.page} overlay is missing: ${entry.overlayPath}`);
    }
    if (typeof entry.excluded !== "boolean") {
      throw new Error(`reference pack page ${entry.page} has no excluded flag`);
    }
    if (entry.excluded) {
      if (entry.vestVisible !== false) {
        throw new Error(`reference pack page ${entry.page} is excluded but is marked vestVisible`);
      }
      if (entry.exclusionReason !== EXCLUSION_REASON) {
        throw new Error(
          `reference pack page ${entry.page} is excluded without reason "${EXCLUSION_REASON}": ${String(entry.exclusionReason)}`,
        );
      }
      excludedImages.push(entry);
    } else {
      if (entry.vestVisible !== true) {
        throw new Error(`reference pack page ${entry.page} is registered as a vest view but vestVisible is not true`);
      }
      if (entry.exclusionReason) {
        throw new Error(`reference pack page ${entry.page} has an exclusionReason but is not excluded`);
      }
      viewImages.push(entry);
      viewBytes += bytes.length;
    }
    if (typeof entry.whatItShows !== "string" || !entry.whatItShows.trim()) {
      throw new Error(`reference pack page ${entry.page} has no whatItShows sentence`);
    }
    if (!Array.isArray(entry.settles) || entry.settles.length === 0 || entry.settles.some((line) => !line.trim())) {
      throw new Error(`reference pack page ${entry.page} has no settles records`);
    }
    if (!Array.isArray(entry.statedDimensions)) {
      throw new Error(`reference pack page ${entry.page} has no statedDimensions array`);
    }
    if (!Array.isArray(entry.measurements)) {
      throw new Error(`reference pack page ${entry.page} has no measurements array`);
    }
    if (entry.scaleStatus === "stated-dimensions" && entry.statedDimensions.length === 0) {
      throw new Error(`reference pack page ${entry.page} says stated-dimensions but has no statedDimensions`);
    }
    if (entry.scaleStatus !== "stated-dimensions" && entry.statedDimensions.length > 0) {
      throw new Error(`reference pack page ${entry.page} lists statedDimensions without stated-dimensions status`);
    }
    for (const dimension of entry.statedDimensions) {
      const numeric =
        typeof dimension.value === "number"
          ? dimension.value
          : typeof dimension.minValue === "number" && typeof dimension.maxValue === "number"
            ? dimension.minValue
            : NaN;
      if (!dimension.id || !dimension.unit || !dimension.source || !Number.isFinite(numeric)) {
        throw new Error(`reference pack page ${entry.page} has an incomplete stated dimension`);
      }
    }
    for (const measurement of entry.measurements) {
      if (
        !measurement.id ||
        !Number.isFinite(measurement.value) ||
        !measurement.unit ||
        !measurement.source ||
        !measurement.method ||
        !["high", "medium", "low"].includes(measurement.confidence)
      ) {
        throw new Error(`reference pack page ${entry.page} has an incomplete measurement ${String(measurement.id)}`);
      }
    }
    totalBytes += bytes.length;
  }
  if (manifest.totalBytes !== totalBytes) {
    throw new Error(`vest reference pack totalBytes ${String(manifest.totalBytes)} != ${totalBytes}`);
  }
  if (manifest.vestViewCount !== viewImages.length) {
    throw new Error(`vest reference pack vestViewCount ${String(manifest.vestViewCount)} != ${viewImages.length} active views`);
  }
  if (manifest.excludedCount !== excludedImages.length) {
    throw new Error(`vest reference pack excludedCount ${String(manifest.excludedCount)} != ${excludedImages.length} excluded images`);
  }
  if (viewImages.length + excludedImages.length !== manifest.images.length) {
    throw new Error("vest reference pack view and excluded counts do not add up to imageCount");
  }
  if (manifest.viewBytes !== viewBytes) {
    throw new Error(`vest reference pack viewBytes ${String(manifest.viewBytes)} != ${viewBytes} view bytes`);
  }
  const viewPages = viewImages.map((entry) => entry.page).join(",");
  const excludedPages = excludedImages.map((entry) => entry.page).join(",");
  if ((manifest.vestViewPages ?? []).join(",") !== viewPages) {
    throw new Error("vest reference pack vestViewPages does not match the active images");
  }
  if ((manifest.excludedPages ?? []).join(",") !== excludedPages) {
    throw new Error("vest reference pack excludedPages does not match the excluded images");
  }
  if (!manifest.exclusionPolicy) {
    throw new Error("vest reference pack has no exclusionPolicy");
  }
  return {
    manifestPath,
    manifestSha256: sha256(manifestBytes),
    sourcePdf: manifest.sourcePdf,
    imageCount: viewImages.length,
    extractedImageCount: manifest.images.length,
    excludedImageCount: excludedImages.length,
    totalBytes,
    viewBytes,
    measurementPolicy: manifest.measurementPolicy ?? "",
    notes: manifest.notes ?? [],
    images: viewImages,
    excludedImages,
  };
}

function buildVestRecord(input: ReferenceInput): ReferenceRecord {
  if (!input.vestMeasurement) throw new Error("vest reference input needs vestMeasurement");
  const stated = statedToRecord(input.statedMeasures);
  const anchor = stated.chestWidthMm;
  if (!anchor) throw new Error("vest reference input needs a stated chestWidthMm anchor");
  if (anchor.unit !== "mm") throw new Error(`vest chest anchor must be in mm, got ${anchor.unit}`);

  const imageBytes = new Uint8Array(readFileSync(input.imagePath));
  const image = decodePng(imageBytes, ZLIB);
  const geometry = measureVestGeometry(input.vestMeasurement);
  const referencePack = input.referencePackManifestPath ? loadReferencePack(input.referencePackManifestPath) : undefined;
  const bboxWidthPx = geometry.bbox.maxX - geometry.bbox.minX + 1;
  const bboxHeightPx = geometry.bbox.maxY - geometry.bbox.minY + 1;
  const scaleMmPerPx = anchor.value / geometry.anchorSpanPx;
  const scaleStored = round(scaleMmPerPx, 4);
  const sourceMask = input.vestMeasurement.maskPath;

  const measured: Record<string, MeasuredNumber> = {
    anchorSpanPx: {
      value: geometry.anchorSpanPx,
      unit: "px",
      source: sourceMask,
      confidence: "high",
      method: `widest foreground span across mask rows; row ${geometry.anchorRowY} of ${geometry.maskHeight}`,
      note: "The stated 405 mm chest width is anchored to this pixel span.",
    },
    scaleMmPerPx: {
      value: scaleStored,
      unit: "mm/px",
      source: `stated.chestWidthMm ${anchor.value} mm / measured.anchorSpanPx ${geometry.anchorSpanPx} px`,
      confidence: "high",
      method: `${anchor.value} / ${geometry.anchorSpanPx} = ${scaleMmPerPx}; rounded to 4 decimals`,
      note: "Scale comes only from the stated anchor and the measured pixel span.",
    },
    silhouetteWidthPx: {
      value: bboxWidthPx,
      unit: "px",
      source: sourceMask,
      confidence: "high",
      method: `foreground bounding box x=${geometry.bbox.minX}..${geometry.bbox.maxX}`,
    },
    silhouetteHeightPx: {
      value: bboxHeightPx,
      unit: "px",
      source: sourceMask,
      confidence: "high",
      method: `foreground bounding box y=${geometry.bbox.minY}..${geometry.bbox.maxY}`,
    },
    silhouetteWidthMm: {
      value: round(bboxWidthPx * scaleStored, 2),
      unit: "mm",
      source: `${sourceMask} + measured.scaleMmPerPx`,
      confidence: "medium",
      method: `${bboxWidthPx} px x ${scaleStored} mm/px`,
      note: "Includes the side buckles and edge of the cropped garment; not a flat-lay measurement.",
    },
    silhouetteHeightMm: {
      value: round(bboxHeightPx * scaleStored, 2),
      unit: "mm",
      source: `${sourceMask} + measured.scaleMmPerPx`,
      confidence: "medium",
      method: `${bboxHeightPx} px x ${scaleStored} mm/px`,
      note: "Includes shoulder straps and hem drips. The image is a worn front view, not a flat-lay.",
    },
    openingCount: {
      value: geometry.openingCount,
      unit: "openings",
      source: sourceMask,
      confidence: "medium",
      method: `enclosed background regions in the foreground mask with area >= ${geometry.openingMinAreaPx} px`,
      note: "Front view only. Counted from the clean mask; it does not include the back.",
    },
  };

  const h159 = "Only on the H1-59 branch; current branch reference evidence does not hold it.";
  const unknown: Record<string, UnknownValue> = {
    torsoCircumferenceMm: unknownEntry(
      "mm",
      "The front view gives a chest width, not a full torso circumference.",
      "Measure the chest circumference on the physical vest or model.",
      "reference front view",
    ),
    vestDepthMm: unknownEntry(
      "mm",
      `${h159} H1-59 PHASE-5B-SOLID.md gives 202.5 mm (0.5 x chest width); marked unknown for now.`,
      "Measure the physical vest depth or take a side photograph with a scale.",
      "reference front view",
      true,
    ),
    wallThicknessMm: unknownEntry(
      "mm",
      `${h159} H1-59 PHASE-5B-SOLID.md and PHASE-8A-WRAPPED-BACK.md give 3.5 mm and 1.5 mm wall variants; marked unknown for now.`,
      "Section a sample or measure the wall with a caliper.",
      "reference front view",
      true,
    ),
    backOpeningCount: unknownEntry(
      "openings",
      `${h159} H1-59 PHASE-8A-WRAPPED-BACK.md gives 14 back openings; the current branch mask is front-only; marked unknown for now.`,
      "Count openings on a back-view mask or the physical back panel.",
      "reference front mask",
      true,
    ),
    backArcMm: unknownEntry(
      "mm",
      `${h159} H1-59 PHASE-8A-WRAPPED-BACK.md gives a 490 mm wrapped back arc; marked unknown for now.`,
      "Measure the back arc on the physical vest or an accepted 3D model.",
      "reference front view",
      true,
    ),
    centreFrontLengthMm: unknownEntry(
      "mm",
      "The front silhouette height includes shoulder straps and hem drips; the centre-front hem length is not separated by plain pixel measurement.",
      "Measure centre front from shoulder neck point to hem on a flat-lay.",
      "reference front mask",
    ),
    nodeCountTotal: unknownEntry(
      "nodes",
      "The sheet shows front nodes and a back panel, but total node count needs visual interpretation, not plain pixel measurement.",
      "Count the physical nodes or use an accepted reference reading.",
      "reference sheet",
    ),
    nodeDiameterMm: unknownEntry(
      "mm",
      "Node diameter is not a plain pixel extent from this worn front view.",
      "Measure one node with calipers on the physical vest.",
      "reference front view",
    ),
    coreNodeDiameterMm: unknownEntry(
      "mm",
      "The core dock is a vertical lozenge; one diameter does not describe it and is not measured here.",
      "Measure the core dock width and height on the physical vest.",
      "reference front view",
    ),
    webPitchMm: unknownEntry(
      "mm",
      "The web is irregular, so a single pitch is not a plain pixel measurement.",
      "Trace the web openings on a flat-lay and derive pitch from the traced cells.",
      "reference front mask",
    ),
    strandWidthMm: unknownEntry(
      "mm",
      "Strand width varies across the worn, curved web; it is not a plain pixel measurement.",
      "Measure strand widths on a flat-lay photograph with a scale bar.",
      "reference front view",
    ),
    gelThicknessMm: unknownEntry(
      "mm",
      "Front view does not show gel thickness; H1-59 wall values are not adopted here.",
      "Measure a cut strand section or a flat-lay edge with a caliper.",
      "reference front view",
    ),
    closureCount: unknownEntry(
      "closures",
      "One buckle is visible per side in the front view, but the total closure count is not a plain pixel measurement.",
      "Count the closures on the physical vest.",
      "reference front view",
    ),
    ledZones: unknownEntry(
      "zones",
      "The sheet shows six state colour names, but visible LED zones on the garment are not a plain pixel count.",
      "Inspect the physical garment or an accepted electronics specification.",
      "reference sheet",
    ),
    hapticCount: unknownEntry(
      "actuators",
      "Haptic actuators are not visible in the reference image.",
      "Inspect the physical garment or an accepted electronics specification.",
      "reference sheet",
    ),
    batteryMah: unknownEntry(
      "mAh",
      "Battery capacity is not visible in the reference image.",
      "Read the physical battery label or an accepted electronics specification.",
      "reference sheet",
    ),
  };

  const supportFiles: ReferenceRecord["supportFiles"] = [
    {
      path: input.vestMeasurement.maskPath,
      widthPx: geometry.maskWidth,
      heightPx: geometry.maskHeight,
      sha256: geometry.maskSha256,
      role: "clean binary vest mask (right half of lelu-vest-mask-clean.png, offset x=640)",
    },
  ];
  if (referencePack) {
    for (const view of referencePack.images) {
      supportFiles.push({
        path: view.path,
        widthPx: view.widthPx,
        heightPx: view.heightPx,
        sha256: view.sha256,
        role: `reference pack page ${view.page} (${view.view}, vest view): ${view.settles.join("; ")}`,
      });
    }
  }

  return {
    kind: "reference-record",
    id: input.id,
    family: input.family,
    createdAt: input.createdAt ?? "2026-12-16",
    image: {
      path: input.imagePath,
      widthPx: image.width,
      heightPx: image.height,
      sha256: sha256(imageBytes),
    },
    supportFiles,
    ...(referencePack ? { referencePack } : {}),
    stated,
    measured,
    unknown,
    notes: [
      ...(input.notes ?? []),
      "Stated chest width is the only stated measure and is the scale anchor.",
      "Measured values come from plain pixel work on the current-branch mask; no vision model or H1-59 value is used.",
      "H1-59-only values (depth 202.5 mm, wall 1.5/3.5 mm, 14 back openings, 490 mm back arc) stay unknown in this record.",
      ...(referencePack
        ? [
            `Reference pack: ${referencePack.extractedImageCount} images extracted (${referencePack.totalBytes} bytes) from ${referencePack.sourcePdf.path}; manifest ${referencePack.manifestPath} verified by bytes, sha256 and JPEG dimensions. ${referencePack.imageCount} pages that show the vest are registered as reference views (${referencePack.viewBytes} bytes) and ${referencePack.excludedImageCount} base-only pages are excluded from the vest set but kept as extracted evidence.`,
            "Reference pack stated dimensions live under referencePack.statedDimensions and page 14/15 arrow measurements under referencePack.images[].measurements; they do not replace the P4 stated chestWidthMm 405 mm anchor, measured mask values or the four H1-59-only unknowns.",
            "Reference pack pages 4, 5, 10, 11 and 12 show the black base garment only with no slime vest (0 green gel pixels). They are excluded from the vest reference views with reason 'base garment only, no vest'; their extracted images and overlays stay on disk and in referencePack.excludedImages. Page 8 is labelled bottom/underside interior but shows a front exterior; pages 14 and 15 state numeric dimensions.",
          ]
        : []),
    ],
  };
}

function buildPendantRecord(input: ReferenceInput): ReferenceRecord {
  if (!input.pendantMeasurement) throw new Error("pendant reference input needs pendantMeasurement");
  const stated = statedToRecord(input.statedMeasures);
  const imageBytes = new Uint8Array(readFileSync(input.imagePath));
  const image = decodePng(imageBytes, ZLIB);
  const geometry = measurePendantGeometry(image, input.pendantMeasurement);
  const bodyWidthPx = geometry.bbox.maxX - geometry.bbox.minX + 1;
  const bodyHeightPx = geometry.bbox.maxY - geometry.bbox.minY + 1;
  const scanSegments = geometry.bezelSegments;
  const left = scanSegments[0];
  const right = scanSegments[scanSegments.length - 1];
  const bezelWidthPx = (left.width + right.width) / 2;
  const bodyWidthAtScanPx = right.end - left.start + 1;
  const scanY = input.pendantMeasurement.bezelScanY;
  const source = input.imagePath;

  const measured: Record<string, MeasuredNumber> = {
    bodyWidthPx: {
      value: bodyWidthPx,
      unit: "px",
      source,
      confidence: "medium",
      method: `copper bounding box x=${geometry.bbox.minX}..${geometry.bbox.maxX} in body region y=${geometry.region.y0}..${geometry.region.y1}`,
      note: "Includes the left sensor pad and right micro-controller module bumps. Chain, bail and labels are outside the region.",
    },
    bodyHeightPx: {
      value: bodyHeightPx,
      unit: "px",
      source,
      confidence: "medium",
      method: `copper bounding box y=${geometry.bbox.minY}..${geometry.bbox.maxY} in body region x=${geometry.region.x0}..${geometry.region.x1}`,
      note: "Body only: below the bail ring and above the point at the bottom.",
    },
    heightToWidthRatio: {
      value: round(bodyHeightPx / bodyWidthPx, 4),
      unit: "ratio",
      source,
      confidence: "medium",
      method: `${bodyHeightPx} px / ${bodyWidthPx} px`,
      note: "Including the side pad and module bumps; shell-only width is narrower.",
    },
    bodyWidthToHeightRatio: {
      value: round(bodyWidthPx / bodyHeightPx, 4),
      unit: "ratio",
      source,
      confidence: "medium",
      method: `${bodyWidthPx} px / ${bodyHeightPx} px`,
    },
    bezelLeftWidthPx: {
      value: left.width,
      unit: "px",
      source,
      confidence: "medium",
      method: `left copper wall run at row y=${scanY}: x=${left.start}..${left.end}`,
    },
    bezelRightWidthPx: {
      value: right.width,
      unit: "px",
      source,
      confidence: "medium",
      method: `right copper wall run at row y=${scanY}: x=${right.start}..${right.end}`,
    },
    bezelWidthAtShoulderPx: {
      value: bezelWidthPx,
      unit: "px",
      source,
      confidence: "medium",
      method: `mean of left and right copper wall runs at row y=${scanY}`,
      note: "Copper bezel width in pixels; depends on the colour threshold and lighting.",
    },
    bodyWidthAtBezelScanPx: {
      value: bodyWidthAtScanPx,
      unit: "px",
      source,
      confidence: "medium",
      method: `outer copper span at row y=${scanY}: x=${left.start}..${right.end}`,
    },
    bezelWidthToBodyWidthRatio: {
      value: round(bezelWidthPx / bodyWidthAtScanPx, 4),
      unit: "ratio",
      source,
      confidence: "medium",
      method: `bezelWidthAtShoulderPx ${round(bezelWidthPx, 2)} / bodyWidthAtBezelScanPx ${bodyWidthAtScanPx}`,
    },
  };

  const noScale = "Single front photograph has no scale, so absolute millimetres are unknown.";
  const unknown: Record<string, UnknownValue> = {
    heightMm: unknownEntry("mm", noScale, "Measure the physical body height or photograph it with a ruler.", "reference front image"),
    widthMm: unknownEntry("mm", noScale, "Measure the physical body width or photograph it with a ruler.", "reference front image"),
    depthMm: unknownEntry("mm", "A single front view does not show depth.", "Caliper the body depth on the physical pendant.", "reference front image"),
    wallThicknessMm: unknownEntry("mm", "Wall thickness is not visible in a front view.", "Section a sample or use an ultrasonic gauge.", "reference front image"),
    bezelWidthMm: unknownEntry(
      "mm",
      "No scale in the photograph. Copper bezel width is visible in pixels, but mm is unknown; the adapter uses the existing PendantSpecification copper bezel chosen default 1.6 mm.",
      "Measure the copper bezel width on the physical pendant or a scaled photograph.",
      "reference front image",
    ),
    insetThicknessMm: unknownEntry("mm", "Inset thickness is not visible in a front view.", "Use an ultrasonic gauge from the front face.", "reference front image"),
    teardropHeightMm: unknownEntry("mm", noScale, "Measure the physical pendant height.", "reference front image"),
    teardropWidthMm: unknownEntry("mm", noScale, "Measure the physical pendant width.", "reference front image"),
    shellDepthMm: unknownEntry("mm", "A single front view does not show shell depth.", "Caliper the shell depth on the physical pendant.", "reference front image"),
    wallMm: unknownEntry("mm", noScale, "Measure the frame wall thickness on a sample.", "reference front image"),
    displayDiaMm: unknownEntry("mm", noScale, "Measure the black inset or display diameter on the physical pendant.", "reference front image"),
    sensorCount: unknownEntry("sensors", "The front view shows no back sensor pads; count is not shown.", "Inspect the back of the physical pendant.", "reference front image"),
    sensorPadDiaMm: unknownEntry("mm", "Back sensor pads are not visible in the front view.", "Measure the pads on the physical pendant.", "reference front image"),
    sensorSpacingMm: unknownEntry("mm", "Back sensor spacing is not visible in the front view.", "Measure pad spacing on the physical pendant.", "reference front image"),
    bailBoreMm: unknownEntry("mm", "No scale in the photograph; bore size in mm is unknown.", "Measure the bail bore with a caliper.", "reference front image"),
    chainLengthMm: unknownEntry("mm", "The chain leaves the frame and its length is not shown.", "Measure the chain on the physical piece.", "reference front image"),
    chainWireMm: unknownEntry("mm", "No scale in the photograph; wire gauge in mm is unknown.", "Measure a link wire with a caliper.", "reference front image"),
    batteryMah: unknownEntry("mAh", "No battery or label is visible in the front view.", "Read the battery label on the physical piece or accepted specification.", "reference front image"),
    ledCount: unknownEntry("LEDs", "LED count inside the assembly is not visible in the front view.", "Inspect the physical electronics or accepted specification.", "reference front image"),
    massG: unknownEntry("g", "Mass cannot be read from a photograph.", "Weigh the physical piece on a scale.", "reference front image"),
  };

  return {
    kind: "reference-record",
    id: input.id,
    family: input.family,
    createdAt: input.createdAt ?? "2026-12-16",
    image: {
      path: input.imagePath,
      widthPx: image.width,
      heightPx: image.height,
      sha256: sha256(imageBytes),
    },
    supportFiles: [],
    stated,
    measured,
    unknown,
    notes: [
      ...(input.notes ?? []),
      "The image shows a copper teardrop body, black inset under a black dome, a copper bezel around the inset, a left EEG SENSOR pad, a right micro-controller module, a bail and oval chain links.",
      "No scale is stated for the pendant. Pixel extents and ratios are measured; absolute millimetres stay unknown.",
      "Copper bezel width is measured in pixels at the shoulder scan row. The adapter uses the existing PendantSpecification copper bezel chosen default 1.6 mm as an explicit choice.",
    ],
  };
}

export function buildReferenceRecord(input: ReferenceInput): ReferenceRecord {
  return input.family === "slime-vest" ? buildVestRecord(input) : buildPendantRecord(input);
}

function cropImage(image: RgbaImage, crop: { x: number; y: number; width: number; height: number }): RgbaImage {
  const data = new Uint8Array(crop.width * crop.height * 4);
  for (let y = 0; y < crop.height; y += 1) {
    for (let x = 0; x < crop.width; x += 1) {
      const sx = crop.x + x;
      const sy = crop.y + y;
      const source = (sy * image.width + sx) * 4;
      const target = (y * crop.width + x) * 4;
      if (sx < 0 || sx >= image.width || sy < 0 || sy >= image.height) {
        data[target] = 0;
        data[target + 1] = 0;
        data[target + 2] = 0;
        data[target + 3] = 255;
      } else {
        data[target] = image.data[source];
        data[target + 1] = image.data[source + 1];
        data[target + 2] = image.data[source + 2];
        data[target + 3] = 255;
      }
    }
  }
  return { width: crop.width, height: crop.height, data };
}

function paintBoundary(
  target: RgbaImage,
  mask: Uint8Array,
  maskWidth: number,
  maskHeight: number,
  maskOffsetX: number,
  maskOffsetY: number,
  color: [number, number, number, number],
  radius: number,
): void {
  const inside = (x: number, y: number): boolean => {
    const mx = x - maskOffsetX;
    const my = y - maskOffsetY;
    return mx >= 0 && mx < maskWidth && my >= 0 && my < maskHeight && mask[my * maskWidth + mx] === 1;
  };
  const edges: Array<[number, number]> = [];
  for (let y = 0; y < target.height; y += 1) {
    for (let x = 0; x < target.width; x += 1) {
      if (!inside(x, y)) continue;
      if (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)) {
        edges.push([x, y]);
      }
    }
  }
  for (const [ex, ey] of edges) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const x = ex + dx;
        const y = ey + dy;
        if (x < 0 || x >= target.width || y < 0 || y >= target.height) continue;
        const o = (y * target.width + x) * 4;
        target.data[o] = color[0];
        target.data[o + 1] = color[1];
        target.data[o + 2] = color[2];
        target.data[o + 3] = color[3];
      }
    }
  }
}

export interface OverlayResult {
  path: string;
  widthPx: number;
  heightPx: number;
  source: "traced vest mask outline" | "traced pendant copper silhouette";
}

/**
 * Draws the traced outline over the reference image and writes a PNG.
 * Vest: mask outline over the front crop (outer edge and opening edges).
 * Pendant: copper silhouette outline over the body crop.
 */
export function renderReferenceOverlay(input: ReferenceInput, outputPath: string): OverlayResult {
  if (input.family === "slime-vest") {
    if (!input.vestMeasurement) throw new Error("vest reference input needs vestMeasurement");
    const image = decodePng(new Uint8Array(readFileSync(input.imagePath)), ZLIB);
    const geometry = measureVestGeometry(input.vestMeasurement);
    const crop = input.vestMeasurement.overlayCrop ?? {
      x: 618,
      y: 1296,
      width: geometry.maskWidth,
      height: geometry.maskHeight,
    };
    const target = cropImage(image, crop);
    paintBoundary(target, geometry.foreground, geometry.maskWidth, geometry.maskHeight, 0, 0, [0, 240, 255, 255], 1);
    const encoded = encodePng(target, ZLIB);
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, encoded);
    return { path: outputPath, widthPx: target.width, heightPx: target.height, source: "traced vest mask outline" };
  }

  if (!input.pendantMeasurement) throw new Error("pendant reference input needs pendantMeasurement");
  const image = decodePng(new Uint8Array(readFileSync(input.imagePath)), ZLIB);
  const geometry = measurePendantGeometry(image, input.pendantMeasurement);
  const crop = input.pendantMeasurement.overlayCrop ?? {
    x: 300,
    y: 1340,
    width: 1300,
    height: 1780,
  };
  const target = cropImage(image, crop);
  paintBoundary(
    target,
    geometry.silhouetteMask,
    geometry.maskWidth,
    geometry.maskHeight,
    geometry.region.x0 - crop.x,
    geometry.region.y0 - crop.y,
    [0, 240, 255, 255],
    1,
  );
  const encoded = encodePng(target, ZLIB);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, encoded);
  return { path: outputPath, widthPx: target.width, heightPx: target.height, source: "traced pendant copper silhouette" };
}
