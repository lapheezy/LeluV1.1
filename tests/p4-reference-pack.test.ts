/**
 * ==========================================================
 * LÉLU — P4 REFERENCE PACK REGISTRATION
 *
 * Real extracted JPEGs, real manifest and real overlay PNGs from the owner's
 * 15-page Slime Vest visual reference PDF. Pins:
 *
 *  · Reference.ts verifies manifest bytes, sha256, JPEG dimensions and the
 *    evidence copies for all 15 pages;
 *  · pages 4, 5, 10, 11 and 12 have 0 green gel pixels and no vest;
 *  · pages 14 and 15 carry the stated dimensions and measured arrow spans;
 *  · all other pages are shape-only with sizes unknown;
 *  · Spec.ts surfaces the pack without changing the existing P4 field values
 *    or the four H1-59-only unknowns, and refuses a tampered manifest.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildReferenceRecord,
  type ReferenceInput,
  type ReferencePackRecord,
} from "../src/core/projects/reference/Reference";
import { adaptReferenceToSpec } from "../src/core/projects/reference/Spec";
import { validateSpecification } from "../src/core/projects/flagship/Specification";

const PACK_MANIFEST = "docs/missions/h1-58/reference/vest-reference-pack/ref-pack-manifest.json";
const EVIDENCE_REF_PACK = "docs/missions/universal-creative-engineering-autonomy/evidence/ref-pack";

const BASE_VEST_INPUT: ReferenceInput = {
  id: "reference-vest-h1-58",
  family: "slime-vest",
  imagePath: "docs/missions/h1-58/reference/lelu-vest-sheet.png",
  statedMeasures: [
    {
      id: "chestWidthMm",
      value: 405,
      unit: "mm",
      source: "P4 brief (owner-stated measure): vest chest width 405 mm",
      confidence: "high",
      note: "Stated anchor for scale.",
    },
  ],
  notes: ["Existing P4 reference input."],
  createdAt: "2026-12-16T00:00:00.000Z",
  vestMeasurement: {
    maskPath: "docs/missions/h1-58/reference/lelu-vest-mask-clean.png",
    maskOffsetX: 640,
    maskWidth: 624,
    openingMinAreaPx: 200,
    overlayCrop: { x: 618, y: 1296, width: 624, height: 825 },
  },
};

const PACK_VEST_INPUT: ReferenceInput = {
  ...BASE_VEST_INPUT,
  referencePackManifestPath: PACK_MANIFEST,
};

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

function assertPackRecord(pack: ReferencePackRecord | undefined): asserts pack is ReferencePackRecord {
  assert.ok(pack, "referencePack is attached to the vest record");
  assert.equal(pack.manifestPath, PACK_MANIFEST);
  assert.equal(pack.imageCount, 15);
  assert.equal(pack.totalBytes, 2_041_914);
  assert.equal(pack.sourcePdf.path, "docs/LELU_Slime_Vest_Visual_Reference_Pack_under25MB.pdf");
  assert.equal(pack.sourcePdf.pageCount, 15);
  assert.equal(pack.sourcePdf.bytes, 2_083_429);
  assert.equal(
    pack.sourcePdf.sha256,
    "bedce96eb92852480764ca14071c092480dad63c2782f98d9179373cc0726742",
  );
  assert.equal(pack.images.length, 15);
  assert.match(pack.manifestSha256, /^[0-9a-f]{64}$/);
  assert.match(pack.measurementPolicy, /pages 14 and 15/i);
  assert.match(pack.measurementPolicy, /No H1-59 value is used/i);
}

test("P4 reference pack registers all 15 images with path, size, hash and what each settles", () => {
  const record = buildReferenceRecord(PACK_VEST_INPUT);
  const pack = record.referencePack;
  assertPackRecord(pack);

  assert.equal(record.supportFiles.length, 16, "mask plus 15 pack images are listed as support files");
  assert.equal(record.supportFiles[0].path, "docs/missions/h1-58/reference/lelu-vest-mask-clean.png");
  const supportByPath = new Map(record.supportFiles.map((file) => [file.path, file]));

  const pages = pack.images.map((image) => image.page);
  assert.deepEqual(pages, Array.from({ length: 15 }, (_, index) => index + 1));
  const hashes = new Set<string>();
  for (const [index, image] of pack.images.entries()) {
    assert.equal(image.pageIndex, index);
    assert.ok(image.path.startsWith("docs/missions/h1-58/reference/vest-reference-pack/"), image.path);
    assert.equal(image.filename, image.path.split("/").at(-1));
    assert.ok(image.path.endsWith(".jpg"));
    assert.ok(image.evidencePath?.startsWith(`${EVIDENCE_REF_PACK}/images/`), image.evidencePath);
    assert.equal(image.evidencePath?.split("/").at(-1), image.filename);
    assert.ok(image.widthPx > 0 && image.heightPx > 0);
    assert.ok(image.bytes > 0);
    assert.match(image.sha256, /^[0-9a-f]{64}$/);
    assert.ok(!hashes.has(image.sha256), `page ${image.page} hash is unique`);
    hashes.add(image.sha256);
    assert.ok(image.whatItShows.length > 20, `page ${image.page} has one plain sentence`);
    assert.ok(image.settles.length > 0, `page ${image.page} says what it settles`);
    assert.ok(image.overlayPath?.startsWith(`${EVIDENCE_REF_PACK}/overlays/`), image.overlayPath);
    assert.ok(existsSync(image.overlayPath!), `overlay exists for page ${image.page}`);
    assert.ok(existsSync(image.evidencePath!), `evidence image exists for page ${image.page}`);

    const canonicalBytes = new Uint8Array(readFileSync(image.path));
    const evidenceBytes = new Uint8Array(readFileSync(image.evidencePath!));
    assert.equal(canonicalBytes.length, image.bytes);
    assert.equal(sha256(canonicalBytes), image.sha256);
    assert.deepEqual(evidenceBytes, canonicalBytes, "evidence copy is byte-identical");

    const support = supportByPath.get(image.path);
    assert.ok(support, `page ${image.page} is listed in supportFiles`);
    assert.equal(support?.widthPx, image.widthPx);
    assert.equal(support?.heightPx, image.heightPx);
    assert.equal(support?.sha256, image.sha256);
    assert.match(support?.role ?? "", new RegExp(`reference pack page ${image.page}`));
    assert.match(support?.role ?? "", /settles|shape|scale|no slime vest|view/i);

    // Overlay PNGs keep the source pixel dimensions (PNG IHDR width/height).
    const overlay = readFileSync(image.overlayPath!);
    assert.equal(overlay.subarray(1, 4).toString("ascii"), "PNG");
    assert.equal(overlay.readUInt32BE(16), image.widthPx);
    assert.equal(overlay.readUInt32BE(20), image.heightPx);
  }

  const byPage = new Map(pack.images.map((image) => [image.page, image]));
  assert.equal(byPage.get(1)?.widthPx, 710);
  assert.equal(byPage.get(1)?.heightPx, 1536);
  assert.equal(byPage.get(2)?.widthPx, 1312);
  assert.equal(byPage.get(2)?.heightPx, 1199);
  assert.equal(byPage.get(14)?.widthPx, 1536);
  assert.equal(byPage.get(15)?.heightPx, 1024);

  for (const page of [4, 5, 10, 11, 12]) {
    const image = byPage.get(page)!;
    assert.equal(image.vestVisible, false, `page ${page} has no vest visible`);
    assert.equal(image.scaleStatus, "no-vest-visible");
    assert.equal(image.observedPixels?.greenPixelCount, 0, `page ${page} has 0 green gel pixels`);
    assert.equal(image.shapeObservation, undefined);
    assert.match(image.whatItShows, /no slime vest visible/i);
  }
  assert.match(byPage.get(8)?.whatItShows ?? "", /PDF label 'bottom underside interior'/);
  assert.match(byPage.get(8)?.whatItShows ?? "", /front exterior view/i);
  assert.equal(byPage.get(8)?.vestVisible, true);

  for (const page of [1, 2, 3, 6, 7, 8, 9]) {
    const image = byPage.get(page)!;
    assert.equal(image.scaleStatus, "no-scale-shape-only", `page ${page} is shape only`);
    assert.equal(image.statedDimensions.length, 0);
    assert.ok(image.shapeObservation, `page ${page} has a dimensionless shape observation`);
    assert.equal(image.shapeObservation?.sizes, "unknown");
    assert.equal(image.shapeObservation?.bboxPx.widthPx, image.observedPixels?.largestGreenComponent?.widthPx);
    assert.ok((image.shapeObservation?.heightToWidthRatio ?? 0) > 0);
  }
  assert.equal(byPage.get(13)?.scaleStatus, "no-scale-shape-only");
  assert.equal(byPage.get(13)?.shapeObservation, undefined);
  assert.match(byPage.get(13)?.whatItShows ?? "", /20-panel technical turnaround board/i);

  // Pages 14 and 15 are the only pages with stated dimensions.
  for (const page of [14, 15]) {
    const image = byPage.get(page)!;
    assert.equal(image.scaleStatus, "stated-dimensions");
    assert.ok(image.statedDimensions.length >= 3);
    assert.ok(image.measurements.length > 0);
    assert.ok(image.observedPixels?.greenPixelCount && image.observedPixels.greenPixelCount > 0);
  }
  const p14Stated = new Map(byPage.get(14)!.statedDimensions.map((d) => [d.id, d]));
  assert.equal(p14Stated.get("shoulderWidthMm")?.value, 420);
  assert.equal(p14Stated.get("lengthMm")?.value, 500);
  assert.equal(p14Stated.get("chestAdjustableRangeMm")?.minValue, 880);
  assert.equal(p14Stated.get("chestAdjustableRangeMm")?.maxValue, 1120);
  assert.match(p14Stated.get("shoulderWidthMm")?.display ?? "", /42 cm \(16\.5 in\)/);

  const p14Meas = new Map(byPage.get(14)!.measurements.map((m) => [m.id, m]));
  assert.equal(p14Meas.get("shoulderArrowSpanPx")?.value, 69);
  assert.equal(p14Meas.get("shoulderArrowSpanPx")?.impliedScaleMmPerPx, 6.087);
  assert.equal(p14Meas.get("lengthArrowSpanPx")?.value, 91);
  assert.equal(p14Meas.get("lengthArrowSpanPx")?.impliedScaleMmPerPx, 5.4945);
  assert.equal(p14Meas.get("bottomArrowSpanPx")?.value, 69);
  assert.equal(p14Meas.get("bottomArrowSpanPx")?.impliedScaleMmPerPx, undefined);
  assert.equal(byPage.get(14)?.unmeasuredStatedDimensions?.[0].id, "chestAdjustableRangeMm");

  const p15Stated = new Map(byPage.get(15)!.statedDimensions.map((d) => [d.id, d]));
  assert.equal(p15Stated.get("widthFrontMm")?.value, 420);
  assert.equal(p15Stated.get("widthBackMm")?.value, 420);
  assert.equal(p15Stated.get("lengthMm")?.value, 500);
  const p15Meas = new Map(byPage.get(15)!.measurements.map((m) => [m.id, m]));
  assert.equal(p15Meas.get("frontWidthArrowSpanPx")?.value, 95);
  assert.equal(p15Meas.get("frontWidthArrowSpanPx")?.impliedScaleMmPerPx, 4.4211);
  assert.equal(p15Meas.get("backWidthArrowSpanPx")?.value, 91);
  assert.equal(p15Meas.get("backWidthArrowSpanPx")?.impliedScaleMmPerPx, 4.6154);
  assert.equal(p15Meas.get("lengthArrowSpanPx")?.value, 116);
  assert.equal(p15Meas.get("lengthArrowSpanPx")?.impliedScaleMmPerPx, 4.3103);
  assert.equal(p15Meas.get("frontLineDrawingWidthPx")?.value, 107);
  assert.equal(p15Meas.get("frontLineDrawingHeightPx")?.value, 124);
  assert.equal(p15Meas.get("backLineDrawingWidthPx")?.value, 99);
  assert.equal(p15Meas.get("backLineDrawingHeightPx")?.value, 124);

  // Existing P4 anchors and the four H1-59-only unknowns are unchanged.
  assert.equal(record.stated.chestWidthMm.value, 405);
  assert.equal(record.measured.silhouetteHeightMm.value, 571.15);
  assert.equal(record.measured.openingCount.value, 18);
  for (const key of ["vestDepthMm", "wallThicknessMm", "backOpeningCount", "backArcMm"]) {
    assert.equal(record.unknown[key].value, null);
    assert.equal(record.unknown[key].onlyOnH159, true);
  }
  assert.equal(JSON.stringify(pack).includes("202.5"), false, "no H1-59 depth value in the pack");
});

test("P4 Spec.ts surfaces the 15 pack views, stated dimensions and measurements without changing the spec", () => {
  const baseRecord = buildReferenceRecord(BASE_VEST_INPUT);
  const packRecord = buildReferenceRecord(PACK_VEST_INPUT);
  const baseAdapted = adaptReferenceToSpec(baseRecord, "slime-vest");
  const packAdapted = adaptReferenceToSpec(packRecord, "slime-vest");

  assert.equal(packAdapted.validation.ok, true);
  assert.equal(packAdapted.flagship.hash, baseAdapted.flagship.hash, "flagship spec and hash are unchanged");
  assert.equal(packAdapted.flagship.params.vestLengthMm, 571.15);
  assert.equal(packAdapted.fields.length, baseAdapted.fields.length);
  assert.equal(packAdapted.productSpecification.id, "slime-vest");
  assert.equal(packAdapted.productSpecification.dimensions.find((d) => d.id === "d-v-101")?.value, 980);
  assert.equal(packAdapted.productSpecification.dimensions.find((d) => d.id === "d-v-102")?.value, 330);
  assert.equal(JSON.stringify(packAdapted.productSpecification).includes("202.5"), false);

  const adaptedPack = packAdapted.referencePack;
  assert.ok(adaptedPack, "AdaptedSpec exposes the reference pack");
  assert.equal(adaptedPack.manifestPath, PACK_MANIFEST);
  assert.equal(adaptedPack.imageCount, 15);
  assert.equal(adaptedPack.views.length, 15);
  assert.equal(adaptedPack.statedDimensions.length, 6, "three stated dimensions on pages 14 and 15");
  assert.equal(adaptedPack.measurements.length, 12, "5 measurements on page 14 and 7 on page 15");
  assert.deepEqual(
    adaptedPack.statedDimensions.map((d) => d.page).sort((a, b) => a - b),
    [14, 14, 14, 15, 15, 15],
  );
  assert.match(adaptedPack.note, /15 images verified/i);
  assert.match(adaptedPack.note, /No H1-59 value is used/i);
  assert.equal(baseAdapted.referencePack, undefined);
  assert.equal(
    baseAdapted.productSpecification.references.some((line) => /Received vest reference pack/.test(line)),
    false,
  );
  assert.equal(
    packAdapted.productSpecification.references.some((line) => /Received vest reference pack \(15 images/.test(line)),
    true,
  );
  const viewsByPage = new Map(adaptedPack.views.map((view) => [view.page, view]));
  for (const page of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
    const view = viewsByPage.get(page)!;
    assert.ok(view.path.endsWith(".jpg"));
    assert.match(view.sha256, /^[0-9a-f]{64}$/);
    assert.ok(view.widthPx > 0 && view.heightPx > 0);
    assert.ok(view.bytes > 0);
    assert.ok(view.settles.length > 0);
  }
  const findings = validateSpecification(packAdapted.productSpecification);
  assert.equal(findings.filter((finding) => finding.severity === "blocker" || finding.severity === "major").length, 0);
});

test("P4 Reference.ts refuses a tampered reference pack manifest", () => {
  const manifest = JSON.parse(readFileSync(PACK_MANIFEST, "utf8")) as {
    images: Array<{ sha256: string }>;
  };
  manifest.images[0].sha256 = "0".repeat(64);
  const tempDir = mkdtempSync(join(process.cwd(), ".p4-pack-test-"));
  try {
    mkdirSync(tempDir, { recursive: true });
    const tamperedPath = join(tempDir, "ref-pack-manifest.json");
    writeFileSync(tamperedPath, `${JSON.stringify(manifest, null, 2)}\n`);
    assert.throws(
      () => buildReferenceRecord({ ...BASE_VEST_INPUT, referencePackManifestPath: tamperedPath }),
      /sha256 mismatch/i,
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
