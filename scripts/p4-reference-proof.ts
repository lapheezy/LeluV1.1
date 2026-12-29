/**
 * P4 proof run: builds both ReferenceRecords, adapts both specs through
 * the real adapter and renders both overlay PNGs into evidence/p4.
 *
 * Run: npx tsx scripts/p4-reference-proof.ts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  buildReferenceRecord,
  renderReferenceOverlay,
  type ReferenceInput,
} from "../src/core/projects/reference/Reference";
import { adaptReferenceToSpec } from "../src/core/projects/reference/Spec";
import { validateSpecification } from "../src/core/projects/flagship/Specification";

export const VEST_REFERENCE_INPUT: ReferenceInput = {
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
      note: "Stated anchor for scale. The widest solid row of the clean mask is 585 px, giving 0.6923 mm per pixel.",
    },
  ],
  notes: [
    "Reference image is the existing LÉLU Slime Vest product sheet in docs/missions/h1-58/reference/; no new image was fetched.",
    "All vest values in this proof come from the reference files held in this branch plus the stated 405 mm anchor.",
    "The received 15-page visual reference pack is registered through its verified manifest; the 10 pages that show the vest are reference views, the 5 base-garment-only pages are excluded from the vest set and kept as extracted evidence. Its stated dimensions and shape-only views do not replace the P4 anchor or its four H1-59-only unknowns.",
  ],
  createdAt: "2026-12-16T00:00:00.000Z",
  vestMeasurement: {
    maskPath: "docs/missions/h1-58/reference/lelu-vest-mask-clean.png",
    maskOffsetX: 640,
    maskWidth: 624,
    openingMinAreaPx: 200,
    overlayCrop: { x: 618, y: 1296, width: 624, height: 825 },
  },
  referencePackManifestPath: "docs/missions/h1-58/reference/vest-reference-pack/ref-pack-manifest.json",
};

export const PENDANT_REFERENCE_INPUT: ReferenceInput = {
  id: "reference-pendant-h1-58",
  family: "eeg-pendant",
  imagePath: "docs/missions/h1-58/reference/lelu-pendant-front.png",
  statedMeasures: [],
  notes: [
    "Reference image is the existing LÉLU EEG pendant front view in docs/missions/h1-58/reference/; no new image was fetched.",
    "Use the pendant's copper bezel: the copper bezel is visible around the black inset. The photograph has no scale, so the mm width stays unknown and the adapter uses the existing PendantSpecification copper bezel chosen default 1.6 mm as an explicit choice.",
  ],
  createdAt: "2026-12-16T00:00:00.000Z",
  pendantMeasurement: {
    bodyRegion: { x0: 300, x1: 1600, y0: 1375, y1: 3090 },
    bezelScanY: 1900,
    overlayCrop: { x: 300, y: 1340, width: 1300, height: 1780 },
  },
};

export function runP4Proof(outputDir: string) {
  mkdirSync(outputDir, { recursive: true });
  const vestRecord = buildReferenceRecord(VEST_REFERENCE_INPUT);
  const pendantRecord = buildReferenceRecord(PENDANT_REFERENCE_INPUT);
  const vestSpec = adaptReferenceToSpec(vestRecord, "slime-vest");
  const pendantSpec = adaptReferenceToSpec(pendantRecord, "eeg-pendant");

  const vestRecordPath = join(outputDir, "vest-reference-record.json");
  const pendantRecordPath = join(outputDir, "pendant-reference-record.json");
  const vestSpecPath = join(outputDir, "vest-spec.json");
  const pendantSpecPath = join(outputDir, "pendant-spec.json");
  writeFileSync(vestRecordPath, `${JSON.stringify(vestRecord, null, 2)}\n`);
  writeFileSync(pendantRecordPath, `${JSON.stringify(pendantRecord, null, 2)}\n`);
  writeFileSync(vestSpecPath, `${JSON.stringify(vestSpec, null, 2)}\n`);
  writeFileSync(pendantSpecPath, `${JSON.stringify(pendantSpec, null, 2)}\n`);

  const vestOverlay = renderReferenceOverlay(VEST_REFERENCE_INPUT, join(outputDir, "vest-overlay.png"));
  const pendantOverlay = renderReferenceOverlay(PENDANT_REFERENCE_INPUT, join(outputDir, "pendant-overlay.png"));

  const vestFindings = validateSpecification(vestSpec.productSpecification);
  const pendantFindings = validateSpecification(pendantSpec.productSpecification);
  const summary = {
    kind: "p4-proof-run",
    date: "2026-12-16",
    files: {
      vestRecord: vestRecordPath,
      pendantRecord: pendantRecordPath,
      vestSpec: vestSpecPath,
      pendantSpec: pendantSpecPath,
      vestOverlay: vestOverlay.path,
      pendantOverlay: pendantOverlay.path,
    },
    overlays: {
      vest: vestOverlay,
      pendant: pendantOverlay,
    },
    records: {
      vest: {
        stated: Object.keys(vestRecord.stated),
        measured: Object.keys(vestRecord.measured),
        unknown: Object.keys(vestRecord.unknown),
        h159OnlyUnknown: Object.entries(vestRecord.unknown)
          .filter(([, value]) => value.onlyOnH159)
          .map(([key]) => key),
        referencePack: vestRecord.referencePack
          ? {
              manifestPath: vestRecord.referencePack.manifestPath,
              manifestSha256: vestRecord.referencePack.manifestSha256,
              imageCount: vestRecord.referencePack.imageCount,
              extractedImageCount: vestRecord.referencePack.extractedImageCount,
              excludedImageCount: vestRecord.referencePack.excludedImageCount,
              totalBytes: vestRecord.referencePack.totalBytes,
              viewBytes: vestRecord.referencePack.viewBytes,
              pages: vestRecord.referencePack.images.map((image) => image.page),
              extractedPages: [
                ...vestRecord.referencePack.excludedImages,
                ...vestRecord.referencePack.images,
              ]
                .sort((a, b) => a.page - b.page)
                .map((image) => image.page),
              excludedPages: vestRecord.referencePack.excludedImages.map((image) => image.page),
              excludedViews: vestRecord.referencePack.excludedImages.map((image) => ({
                page: image.page,
                path: image.path,
                evidencePath: image.evidencePath,
                overlayPath: image.overlayPath,
                sha256: image.sha256,
                bytes: image.bytes,
                exclusionReason: image.exclusionReason,
              })),
              shapeOnlyPages: vestRecord.referencePack.images
                .filter((image) => image.shapeObservation)
                .map((image) => image.page),
              statedDimensionPages: vestRecord.referencePack.images
                .filter((image) => image.statedDimensions.length > 0)
                .map((image) => image.page),
              measurementCount: vestRecord.referencePack.images.reduce(
                (sum, image) => sum + image.measurements.length,
                0,
              ),
              supportFileCount: vestRecord.supportFiles.length,
            }
          : null,
      },
      pendant: {
        stated: Object.keys(pendantRecord.stated),
        measured: Object.keys(pendantRecord.measured),
        unknown: Object.keys(pendantRecord.unknown),
      },
    },
    specs: {
      vest: {
        flagshipId: vestSpec.flagship.id,
        hash: vestSpec.flagship.hash,
        validation: vestSpec.validation,
        fieldCount: vestSpec.fields.length,
        referenceFields: vestSpec.fields.filter((field) => field.origin === "reference").length,
        chosenDefaults: vestSpec.fields.filter((field) => field.origin === "chosen-default").length,
        referencePackViews: vestSpec.referencePack?.views.length ?? 0,
        referencePackImageCount: vestSpec.referencePack?.imageCount ?? 0,
        referencePackExtractedImageCount: vestSpec.referencePack?.extractedImageCount ?? 0,
        referencePackExcludedImageCount: vestSpec.referencePack?.excludedImageCount ?? 0,
        referencePackExcludedPages: vestSpec.referencePack?.excludedViews.map((view) => view.page) ?? [],
        referencePackViewBytes: vestSpec.referencePack?.viewBytes ?? 0,
        referencePackStatedDimensions: vestSpec.referencePack?.statedDimensions.length ?? 0,
        referencePackMeasurements: vestSpec.referencePack?.measurements.length ?? 0,
        productFindings: vestFindings.map((finding) => ({ severity: finding.severity, where: finding.where })),
      },
      pendant: {
        flagshipId: pendantSpec.flagship.id,
        hash: pendantSpec.flagship.hash,
        validation: pendantSpec.validation,
        fieldCount: pendantSpec.fields.length,
        referenceFields: pendantSpec.fields.filter((field) => field.origin === "reference").length,
        chosenDefaults: pendantSpec.fields.filter((field) => field.origin === "chosen-default").length,
        productFindings: pendantFindings.map((finding) => ({ severity: finding.severity, where: finding.where })),
      },
    },
  };
  writeFileSync(join(outputDir, "run-summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/p4-reference-proof.ts");
if (isDirectRun) {
  const outputDir = "docs/missions/universal-creative-engineering-autonomy/evidence/p4";
  const summary = runP4Proof(outputDir);
  console.log(JSON.stringify(summary, null, 2));
}
