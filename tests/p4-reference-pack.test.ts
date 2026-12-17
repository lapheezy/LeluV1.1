/**
 * ==========================================================
 * LÉLU — P4 REFERENCE PACK REGISTRATION
 *
 * Real extracted JPEGs, real manifest and real overlay PNGs from the owner's
 * 15-page Slime Vest visual reference PDF. Pins:
 *
 *  · Reference.ts verifies manifest bytes, sha256, JPEG dimensions and the
 *    evidence copies for all 15 extracted images;
 *  · pages 4, 5, 10, 11 and 12 have 0 green gel pixels, no vest, and are
 *    excluded from the vest reference views with reason "base garment only,
 *    no vest" while staying in the manifest as extracted evidence;
 *  · the registered vest views are the 10 pages 1, 2, 3, 6, 7, 8, 9, 13, 14, 15;
 *  · pages 14 and 15 carry the stated dimensions and measured arrow spans;
 *  · the other 8 vest views are shape-only with sizes unknown;
 *  · Spec.ts surfaces the 10-view pack without changing the existing P4 field
 *    values or the four H1-59-only unknowns, and refuses a tampered manifest.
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

const ACTIVE_PAGES = [1, 2, 3, 6, 7, 8, 9, 13, 14, 15];
const EXCLUDED_PAGES = [4, 5, 10, 11, 12];
const EXCLUSION_REASON = "base garment only, no vest";

function assertPackRecord(pack: ReferencePackRecord | undefined): asserts pack is ReferencePackRecord {
  assert.ok(pack, "referencePack is attached to the vest record");
  assert.equal(pack.manifestPath, PACK_MANIFEST);
  assert.equal(pack.imageCount, 10, "10 pages show the vest and are registered views");
  assert.equal(pack.extractedImageCount, 15, "all 15 PDF images stay in the manifest as extracted evidence");
  assert.equal(pack.excludedImageCount, 5);
  assert.equal(pack.totalBytes, 2_041_914);
  assert.equal(pack.viewBytes, 1_729_758, "bytes of the 10 registered vest views");
  assert.equal(pack.sourcePdf.path, "docs/LELU_Slime_Vest_Visual_Reference_Pack_under25MB.pdf");
  assert.equal(pack.sourcePdf.pageCount, 15);
  assert.equal(pack.sourcePdf.bytes, 2_083_429);
  assert.equal(
    pack.sourcePdf.sha256,
    "bedce96eb92852480764ca14071c092480dad63c2782f98d9179373cc0726742",
  );
  assert.equal(pack.images.length, 10);
  assert.equal(pack.excludedImages.length, 5);
  assert.deepEqual(pack.images.map((image) => image.page), ACTIVE_PAGES);
  assert.deepEqual(pack.excludedImages.map((image) => image.page), EXCLUDED_PAGES);
  assert.match(pack.manifestSha256, /^[0-9a-f]{64}$/);
  assert.match(pack.measurementPolicy, /pages 14 and 15/i);
  assert.match(pack.measurementPolicy, /base garment only, no vest/i);
  assert.match(pack.measurementPolicy, /No H1-59 value is used/i);
}

test("P4 reference pack registers the 10 vest views and keeps the 5 base-only pages as excluded evidence", () => {
  const record = buildReferenceRecord(PACK_VEST_INPUT);
  const pack = record.referencePack;
  assertPackRecord(pack);

  assert.equal(record.supportFiles.length, 11, "mask plus 10 vest view images are listed as support files");
  assert.equal(record.supportFiles[0].path, "docs/missions/h1-58/reference/lelu-vest-mask-clean.png");
  const supportByPath = new Map(record.supportFiles.map((file) => [file.path, file]));

  const manifest = JSON.parse(readFileSync(PACK_MANIFEST, "utf8")) as {
    imageCount: number;
    totalBytes: number;
    vestViewCount: number;
    vestViewPages: number[];
    viewBytes: number;
    excludedCount: number;
    excludedPages: number[];
    exclusionPolicy: string;
    images: Array<{ page: number; excluded: boolean; exclusionReason?: string; vestVisible: boolean }>;
  };
  assert.equal(manifest.imageCount, 15);
  assert.equal(manifest.vestViewCount, 10);
  assert.equal(manifest.excludedCount, 5);
  assert.deepEqual(manifest.vestViewPages, ACTIVE_PAGES);
  assert.deepEqual(manifest.excludedPages, EXCLUDED_PAGES);
  assert.equal(manifest.viewBytes, 1_729_758);
  assert.match(manifest.exclusionPolicy, /base garment only, no vest/i);
  assert.equal(manifest.images.length, 15, "the manifest keeps all 15 extracted images");
  assert.deepEqual(manifest.images.map((image) => image.page), Array.from({ length: 15 }, (_, index) => index + 1));
  for (const image of manifest.images) {
    if (EXCLUDED_PAGES.includes(image.page)) {
      assert.equal(image.excluded, true, `page ${image.page} is marked excluded`);
      assert.equal(image.exclusionReason, EXCLUSION_REASON);
      assert.equal(image.vestVisible, false);
    } else {
      assert.equal(image.excluded, false, `page ${image.page} is not excluded`);
      assert.equal(image.exclusionReason, undefined);
      assert.equal(image.vestVisible, true);
    }
  }

  const pages = pack.images.map((image) => image.page);
  assert.deepEqual(pages, ACTIVE_PAGES);
  for (const page of EXCLUDED_PAGES) {
    assert.equal(pages.includes(page), false, `excluded page ${page} is not a registered vest view`);
  }
  const hashes = new Set<string>();
  for (const image of pack.images) {
    assert.equal(image.pageIndex, image.page - 1);
    assert.equal(image.excluded, false);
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
  for (const page of EXCLUDED_PAGES) {
    const image = pack.excludedImages.find((entry) => entry.page === page)!;
    assert.ok(image, `excluded page ${page} stays in referencePack.excludedImages`);
    assert.equal(image.excluded, true);
    assert.equal(image.exclusionReason, EXCLUSION_REASON);
    assert.equal(image.vestVisible, false);
    assert.equal(image.pageIndex, page - 1);
    assert.ok(image.overlayPath?.startsWith(`${EVIDENCE_REF_PACK}/overlays/`), image.overlayPath);
    assert.ok(existsSync(image.overlayPath!), `overlay exists for excluded page ${page}`);
    assert.ok(existsSync(image.path), `canonical JPEG exists for excluded page ${page}`);
    assert.ok(existsSync(image.evidencePath!), `evidence JPEG exists for excluded page ${page}`);
    assert.equal(sha256(new Uint8Array(readFileSync(image.path))), image.sha256);
    assert.equal(sha256(new Uint8Array(readFileSync(image.evidencePath!))), image.sha256);
    assert.equal(supportByPath.has(image.path), false, `excluded page ${page} is not in supportFiles`);
    assert.equal(hashes.has(image.sha256), false, `excluded page ${page} keeps its own extracted file`);
  }
  assert.equal(hashes.size, 10);

  const byPage = new Map(pack.images.map((image) => [image.page, image]));
  const byExcludedPage = new Map(pack.excludedImages.map((image) => [image.page, image]));
  assert.equal(byPage.get(1)?.widthPx, 710);
  assert.equal(byPage.get(1)?.heightPx, 1536);
  assert.equal(byPage.get(2)?.widthPx, 1312);
  assert.equal(byPage.get(2)?.heightPx, 1199);
  assert.equal(byPage.get(14)?.widthPx, 1536);
  assert.equal(byPage.get(15)?.heightPx, 1024);

  for (const page of EXCLUDED_PAGES) {
    const image = byExcludedPage.get(page)!;
    assert.equal(byPage.has(page), false, `page ${page} is not a registered view`);
    assert.equal(image.vestVisible, false, `page ${page} has no vest visible`);
    assert.equal(image.excluded, true);
    assert.equal(image.exclusionReason, EXCLUSION_REASON);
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

test("P4 Spec.ts surfaces the 10 vest views, stated dimensions and measurements without changing the spec", () => {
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
  assert.equal(adaptedPack.imageCount, 10, "Spec view count is the 10 pages that show the vest");
  assert.equal(adaptedPack.extractedImageCount, 15);
  assert.equal(adaptedPack.excludedImageCount, 5);
  assert.equal(adaptedPack.totalBytes, 2_041_914);
  assert.equal(adaptedPack.viewBytes, 1_729_758);
  assert.equal(adaptedPack.views.length, 10);
  assert.deepEqual(adaptedPack.views.map((view) => view.page), ACTIVE_PAGES);
  assert.equal(adaptedPack.excludedViews.length, 5);
  assert.deepEqual(adaptedPack.excludedViews.map((view) => view.page), EXCLUDED_PAGES);
  for (const view of adaptedPack.excludedViews) {
    assert.equal(view.reason, EXCLUSION_REASON);
    assert.ok(view.path.endsWith(".jpg"));
    assert.ok(existsSync(view.path));
    assert.ok(existsSync(view.overlayPath!), `overlay of excluded page ${view.page} stays on disk`);
  }
  assert.equal(adaptedPack.statedDimensions.length, 6, "three stated dimensions on pages 14 and 15");
  assert.equal(adaptedPack.measurements.length, 12, "5 measurements on page 14 and 7 on page 15");
  assert.deepEqual(
    adaptedPack.statedDimensions.map((d) => d.page).sort((a, b) => a - b),
    [14, 14, 14, 15, 15, 15],
  );
  assert.match(adaptedPack.note, /10 vest views registered from 15 images verified/i);
  assert.match(adaptedPack.note, /base garment only, no vest/i);
  assert.match(adaptedPack.note, /No H1-59 value is used/i);
  assert.equal(baseAdapted.referencePack, undefined);
  assert.equal(
    baseAdapted.productSpecification.references.some((line) => /Received vest reference pack/.test(line)),
    false,
  );
  assert.equal(
    packAdapted.productSpecification.references.some((line) => /Received vest reference pack \(10 vest views/.test(line)),
    true,
  );
  const viewsByPage = new Map(adaptedPack.views.map((view) => [view.page, view]));
  for (const page of ACTIVE_PAGES) {
    const view = viewsByPage.get(page)!;
    assert.ok(view.path.endsWith(".jpg"));
    assert.match(view.sha256, /^[0-9a-f]{64}$/);
    assert.ok(view.widthPx > 0 && view.heightPx > 0);
    assert.ok(view.bytes > 0);
    assert.ok(view.settles.length > 0);
  }
  for (const page of EXCLUDED_PAGES) {
    assert.equal(viewsByPage.has(page), false, `excluded page ${page} is not a Spec view`);
  }
  const findings = validateSpecification(packAdapted.productSpecification);
  assert.equal(findings.filter((finding) => finding.severity === "blocker" || finding.severity === "major").length, 0);
});

test("P4 Reference.ts refuses a tampered reference pack manifest and bad exclusion marks", () => {
  const manifest = JSON.parse(readFileSync(PACK_MANIFEST, "utf8")) as {
    images: Array<{ page: number; sha256: string; excluded: boolean; exclusionReason?: string; vestVisible: boolean }>;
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

    const baseManifest = JSON.parse(readFileSync(PACK_MANIFEST, "utf8")) as typeof manifest & {
      excludedCount: number;
      vestViewCount: number;
      images: Array<{ page: number; excluded?: boolean; exclusionReason?: string; vestVisible: boolean }>;
    };
    const page4 = baseManifest.images.find((image) => image.page === 4)!;

    const wrongReason = JSON.parse(JSON.stringify(baseManifest)) as typeof baseManifest;
    wrongReason.images.find((image) => image.page === 4)!.exclusionReason = "other";
    const wrongReasonPath = join(tempDir, "wrong-reason.json");
    writeFileSync(wrongReasonPath, `${JSON.stringify(wrongReason, null, 2)}\n`);
    assert.throws(
      () => buildReferenceRecord({ ...BASE_VEST_INPUT, referencePackManifestPath: wrongReasonPath }),
      /excluded without reason/i,
    );

    const missingFlag = JSON.parse(JSON.stringify(baseManifest)) as typeof baseManifest;
    delete missingFlag.images.find((image) => image.page === 4)!.excluded;
    const missingFlagPath = join(tempDir, "missing-flag.json");
    writeFileSync(missingFlagPath, `${JSON.stringify(missingFlag, null, 2)}\n`);
    assert.throws(
      () => buildReferenceRecord({ ...BASE_VEST_INPUT, referencePackManifestPath: missingFlagPath }),
      /has no excluded flag/i,
    );

    const badVestPage = JSON.parse(JSON.stringify(baseManifest)) as typeof baseManifest;
    const page10 = badVestPage.images.find((image) => image.page === 10)!;
    page10.excluded = false;
    delete page10.exclusionReason;
    page10.vestVisible = true;
    const badVestPagePath = join(tempDir, "bad-vest-page.json");
    writeFileSync(badVestPagePath, `${JSON.stringify(badVestPage, null, 2)}\n`);
    assert.throws(
      () => buildReferenceRecord({ ...BASE_VEST_INPUT, referencePackManifestPath: badVestPagePath }),
      /vestViewCount|active views|vestVisible/i,
    );
    assert.equal(page4.excluded, true);
    assert.equal(page4.exclusionReason, EXCLUSION_REASON);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
