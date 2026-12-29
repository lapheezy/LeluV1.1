/**
 * ==========================================================
 * LÉLU — P4 REFERENCE RECORD AND SPEC ADAPTER
 *
 * Real PNG files in the repo, real Reference.ts functions, real Spec.ts
 * adapter built on flagship/Spec.ts and the two product specification
 * packages. The negative test pins the unknown rule: a spec field that
 * asks for a value the reference marks unknown without a chosen default
 * is refused.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { decodePng } from "../src/core/asre/image/png";
import {
  buildReferenceRecord,
  renderReferenceOverlay,
  type ReferenceInput,
} from "../src/core/projects/reference/Reference";
import {
  adaptReferenceToSpec,
  assertSpecValid,
  SpecRefusedError,
  validateAdaptedSpec,
  type SpecFieldBinding,
} from "../src/core/projects/reference/Spec";
import { validateSpecification } from "../src/core/projects/flagship/Specification";

const VEST_INPUT: ReferenceInput = {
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
  notes: ["Test uses the existing current-branch reference files; no new image fetched."],
  createdAt: "2026-12-16T00:00:00.000Z",
  vestMeasurement: {
    maskPath: "docs/missions/h1-58/reference/lelu-vest-mask-clean.png",
    maskOffsetX: 640,
    maskWidth: 624,
    openingMinAreaPx: 200,
    overlayCrop: { x: 618, y: 1296, width: 624, height: 825 },
  },
};

const PENDANT_INPUT: ReferenceInput = {
  id: "reference-pendant-h1-58",
  family: "eeg-pendant",
  imagePath: "docs/missions/h1-58/reference/lelu-pendant-front.png",
  statedMeasures: [],
  notes: ["Use the pendant's copper bezel; no scale in the photograph."],
  createdAt: "2026-12-16T00:00:00.000Z",
  pendantMeasurement: {
    bodyRegion: { x0: 300, x1: 1600, y0: 1375, y1: 3090 },
    bezelScanY: 1900,
    overlayCrop: { x: 300, y: 1340, width: 1300, height: 1780 },
  },
};

test("P4 Reference.ts builds the vest record with stated, measured and unknown kept apart", () => {
  const record = buildReferenceRecord(VEST_INPUT);
  assert.equal(record.kind, "reference-record");
  assert.equal(record.family, "slime-vest");
  assert.equal(record.image.widthPx, 1894);
  assert.equal(record.image.heightPx, 3904);
  assert.equal(record.stated.chestWidthMm.value, 405);
  assert.equal(record.stated.chestWidthMm.unit, "mm");
  assert.match(record.stated.chestWidthMm.source, /P4 brief/);

  assert.equal(record.measured.anchorSpanPx.value, 585);
  assert.equal(record.measured.anchorSpanPx.unit, "px");
  assert.equal(record.measured.scaleMmPerPx.value, 0.6923);
  assert.equal(record.measured.scaleMmPerPx.unit, "mm/px");
  assert.equal(record.measured.silhouetteWidthPx.value, 624);
  assert.equal(record.measured.silhouetteHeightPx.value, 825);
  assert.equal(record.measured.silhouetteWidthMm.value, 432);
  assert.equal(record.measured.silhouetteHeightMm.value, 571.15);
  assert.equal(record.measured.openingCount.value, 18);

  for (const [key, entry] of Object.entries(record.measured)) {
    assert.ok(entry.unit.length > 0, `measured.${key} has a unit`);
    assert.ok(entry.source.length > 0, `measured.${key} has a source`);
    assert.ok(["high", "medium", "low"].includes(entry.confidence), `measured.${key} has confidence`);
    assert.ok(Number.isFinite(entry.value), `measured.${key} is a number`);
  }
  for (const [key, entry] of Object.entries(record.stated)) {
    assert.ok(entry.unit.length > 0, `stated.${key} has a unit`);
    assert.ok(entry.source.length > 0, `stated.${key} has a source`);
    assert.ok(["high", "medium", "low"].includes(entry.confidence), `stated.${key} has confidence`);
  }

  for (const key of ["vestDepthMm", "wallThicknessMm", "backOpeningCount", "backArcMm"]) {
    const entry = record.unknown[key];
    assert.equal(entry.value, null, `unknown.${key} is not filled`);
    assert.equal(entry.confidence, "unknown");
    assert.equal(entry.onlyOnH159, true);
    assert.match(entry.reason, /H1-59/);
    assert.match(entry.reason, /unknown/i);
  }
  assert.equal(record.unknown.bezelWidthMm, undefined);
  for (const [key, entry] of Object.entries(record.unknown)) {
    assert.ok(entry.unit.length > 0, `unknown.${key} has a unit`);
    assert.ok(entry.source.length > 0, `unknown.${key} has a source`);
    assert.ok(entry.reason.length > 0, `unknown.${key} has a reason`);
    assert.ok(entry.howToSettle.length > 0, `unknown.${key} says how to settle it`);
  }

  const statedKeys = new Set(Object.keys(record.stated));
  const measuredKeys = new Set(Object.keys(record.measured));
  const unknownKeys = new Set(Object.keys(record.unknown));
  for (const key of statedKeys) assert.ok(!measuredKeys.has(key) && !unknownKeys.has(key), `${key} appears once`);
  for (const key of measuredKeys) assert.ok(!unknownKeys.has(key), `${key} appears once`);
});

test("P4 Reference.ts builds the pendant record with copper bezel pixels and absolute millimetres unknown", () => {
  const record = buildReferenceRecord(PENDANT_INPUT);
  assert.equal(record.family, "eeg-pendant");
  assert.deepEqual(record.stated, {});
  assert.equal(record.image.widthPx, 1894);
  assert.equal(record.image.heightPx, 3904);

  assert.equal(record.measured.bodyWidthPx.value, 1150);
  assert.equal(record.measured.bodyHeightPx.value, 1701);
  assert.equal(record.measured.heightToWidthRatio.value, 1.4791);
  assert.equal(record.measured.bezelLeftWidthPx.value, 71);
  assert.equal(record.measured.bezelRightWidthPx.value, 69);
  assert.equal(record.measured.bezelWidthAtShoulderPx.value, 70);
  assert.equal(record.measured.bodyWidthAtBezelScanPx.value, 595);
  assert.equal(record.measured.bezelWidthToBodyWidthRatio.value, 0.1176);
  for (const [key, entry] of Object.entries(record.measured)) {
    assert.ok(entry.unit.length > 0, `measured.${key} has a unit`);
    assert.ok(entry.source.length > 0, `measured.${key} has a source`);
    assert.ok(["high", "medium", "low"].includes(entry.confidence), `measured.${key} has confidence`);
  }
  for (const key of ["heightMm", "widthMm", "depthMm", "bezelWidthMm", "massG", "teardropHeightMm"]) {
    assert.equal(record.unknown[key].value, null, `unknown.${key} stays null`);
    assert.equal(record.unknown[key].confidence, "unknown");
  }
  assert.match(record.unknown.bezelWidthMm.reason, /copper bezel/i);
  assert.match(record.unknown.bezelWidthMm.reason, /1\.6 mm/);
  assert.match(record.notes.join(" "), /copper bezel/i);
});

test("P4 Reference.ts renders real overlay PNGs for vest and pendant", () => {
  const tempDir = mkdtempSync(join(process.cwd(), ".p4-overlay-"));
  try {
    const vestPath = join(tempDir, "vest-overlay.png");
    const pendantPath = join(tempDir, "pendant-overlay.png");
    const vest = renderReferenceOverlay(VEST_INPUT, vestPath);
    const pendant = renderReferenceOverlay(PENDANT_INPUT, pendantPath);
    assert.equal(vest.source, "traced vest mask outline");
    assert.equal(pendant.source, "traced pendant copper silhouette");
    assert.ok(existsSync(vestPath));
    assert.ok(existsSync(pendantPath));
    const zlib = { inflate: (bytes: Uint8Array) => new Uint8Array(inflateSync(bytes)) };
    const vestImg = decodePng(new Uint8Array(readFileSync(vestPath)), zlib);
    const pendantImg = decodePng(new Uint8Array(readFileSync(pendantPath)), zlib);
    assert.equal(vestImg.width, 624);
    assert.equal(vestImg.height, 825);
    assert.equal(pendantImg.width, 1300);
    assert.equal(pendantImg.height, 1780);
    const cyan = (img: { data: Uint8Array }) => {
      let count = 0;
      for (let i = 0; i < img.data.length; i += 4) {
        if (img.data[i] === 0 && img.data[i + 1] === 240 && img.data[i + 2] === 255) count += 1;
      }
      return count;
    };
    assert.ok(cyan(vestImg) > 100, "vest overlay has a drawn cyan outline");
    assert.ok(cyan(pendantImg) > 100, "pendant overlay has a drawn cyan outline");
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("P4 Spec.ts adapts the vest record through Spec.ts and VestSpecification.ts with provenance", () => {
  const record = buildReferenceRecord(VEST_INPUT);
  const adapted = adaptReferenceToSpec(record, "slime-vest");
  assert.equal(adapted.kind, "adapted-spec");
  assert.equal(adapted.validation.ok, true);
  assert.equal(adapted.validation.refused, false);
  assert.equal(adapted.flagship.id, "slime-vest");
  assert.equal(adapted.flagship.params.vestLengthMm, 571.15);
  assert.equal(adapted.flagship.hash.length, 8);
  assert.ok(adapted.flagship.quantities.length > 0);
  assert.equal(adapted.productSpecification.id, "slime-vest");
  assert.equal(adapted.productSpecification.dimensions.find((d) => d.id === "d-v-101")?.value, 980);
  assert.equal(adapted.productSpecification.dimensions.find((d) => d.id === "d-v-102")?.value, 330);
  assert.equal(JSON.stringify(adapted.productSpecification).includes("202.5"), false);

  const lengthField = adapted.fields.find((field) => field.field === "params.vestLengthMm");
  assert.equal(lengthField?.origin, "reference");
  assert.equal(lengthField?.referenceField, "measured.silhouetteHeightMm");
  assert.equal(lengthField?.value, 571.15);
  for (const key of Object.keys(adapted.flagship.params)) {
    assert.ok(adapted.fields.some((field) => field.field === `params.${key}`), `fields cover params.${key}`);
  }
  for (const field of adapted.fields) {
    assert.ok(field.note.length > 0, `${field.field} has a note`);
    if (field.origin === "chosen-default") {
      assert.ok(field.chosenDefault, `${field.field} has a chosen default`);
      assert.match(field.chosenDefault!.note, /choice|chosen/i, `${field.field} default note says it is a choice`);
      assert.ok(field.referenceField?.startsWith("unknown."), `${field.field} points to the unknown field it overrides`);
    } else {
      assert.ok(field.referenceField?.startsWith("measured.") || field.referenceField?.startsWith("stated."));
    }
  }
  const findings = validateSpecification(adapted.productSpecification);
  assert.equal(findings.filter((finding) => finding.severity === "blocker" || finding.severity === "major").length, 0);
});

test("P4 Spec.ts adapts the pendant record and uses the copper bezel chosen default", () => {
  const record = buildReferenceRecord(PENDANT_INPUT);
  const adapted = adaptReferenceToSpec(record, "eeg-pendant");
  assert.equal(adapted.validation.ok, true);
  assert.equal(adapted.flagship.id, "eeg-pendant");
  assert.equal(adapted.flagship.params.teardropHeightMm, 34);
  assert.equal(adapted.flagship.hash.length, 8);
  assert.equal(adapted.productSpecification.id, "eeg-pendant");

  const bezelDimension = adapted.productSpecification.dimensions.find((d) => d.id === "dim-bezel-width");
  assert.ok(bezelDimension, "dim-bezel-width exists");
  assert.equal(bezelDimension?.value, 1.6);
  assert.equal(bezelDimension?.unit, "mm");
  assert.equal(bezelDimension?.basis, "proposed");
  assert.equal(bezelDimension?.tolerance, "±0.1");
  assert.match(bezelDimension?.note ?? "", /copper bezel/i);
  assert.match(bezelDimension?.note ?? "", /choice/i);

  const bezelField = adapted.fields.find(
    (field) => field.field === "productSpecification.dimensions.dim-bezel-width.value",
  );
  assert.equal(bezelField?.origin, "chosen-default");
  assert.equal(bezelField?.referenceField, "unknown.bezelWidthMm");
  assert.equal(bezelField?.chosenDefault?.value, 1.6);
  assert.match(bezelField?.chosenDefault?.source ?? "", /PendantSpecification/);
  assert.match(bezelField?.chosenDefault?.note ?? "", /choice/i);
  for (const key of Object.keys(adapted.flagship.params)) {
    assert.ok(adapted.fields.some((field) => field.field === `params.${key}`), `fields cover params.${key}`);
  }
  assert.equal(adapted.fields.filter((field) => field.origin === "reference").length, 0);
  const findings = validateSpecification(adapted.productSpecification);
  assert.equal(findings.filter((finding) => finding.severity === "blocker" || finding.severity === "major").length, 0);
});

test("P4 Spec.ts refuses a spec that asks for a value the reference marks unknown without a chosen default", () => {
  const record = buildReferenceRecord(PENDANT_INPUT);
  const adapted = adaptReferenceToSpec(record, "eeg-pendant");
  const badFields: SpecFieldBinding[] = adapted.fields.map((field) => {
    if (field.field !== "productSpecification.dimensions.dim-bezel-width.value") return field;
    return {
      field: field.field,
      value: field.value,
      unit: field.unit,
      origin: "reference",
      referenceField: "unknown.bezelWidthMm",
      referenceConfidence: "unknown",
      note: "Negative test: asks for the unknown bezel width without a chosen default.",
    };
  });

  const validation = validateAdaptedSpec({ fields: badFields }, record);
  assert.equal(validation.ok, false);
  assert.equal(validation.refused, true);
  const issue = validation.issues.find((item) => item.field === "productSpecification.dimensions.dim-bezel-width.value");
  assert.ok(issue, "unknown bezel field is reported");
  assert.match(issue!.problem, /unknown/);
  assert.match(issue!.problem, /without a chosen default/);

  assert.throws(
    () => assertSpecValid({ fields: badFields }, record),
    (error: unknown) => {
      assert.ok(error instanceof SpecRefusedError);
      assert.equal(error.validation.refused, true);
      return true;
    },
  );

  assert.throws(
    () => adaptReferenceToSpec(record, "eeg-pendant", { useEngineDefaults: false }),
    (error: unknown) => {
      assert.ok(error instanceof SpecRefusedError);
      assert.ok(error.validation.issues.some((item) => /unknown/.test(item.problem) && /chosen default/.test(item.problem)));
      return true;
    },
  );

  const nonStrict = adaptReferenceToSpec(record, "eeg-pendant", { useEngineDefaults: false, strict: false });
  assert.equal(nonStrict.validation.ok, false);
  assert.equal(nonStrict.validation.refused, true);
  assert.equal(
    nonStrict.productSpecification.dimensions.find((d) => d.id === "dim-bezel-width")?.value,
    null,
    "no silent default fills the copper bezel when choices are disabled",
  );
});
