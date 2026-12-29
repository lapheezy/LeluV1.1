/**
 * ==========================================================
 * LÉLU — P4 REFERENCE → SPEC ADAPTER
 *
 * Takes one ReferenceRecord and a product family and produces the
 * structures the existing product engines read:
 *
 *   - FlagshipSpec from flagship/Spec.ts (buildSpec + quantities/checks)
 *   - ProductSpecification from flagship/spec/VestSpecification.ts or
 *     PendantSpecification.ts
 *
 * Every adapted field carries provenance: either the reference field
 * it came from (stated or measured), or a chosen default with a note
 * that says it is a choice. The validator refuses any field that asks
 * for a value the reference marks unknown without a chosen default.
 * ==========================================================
 */

import { buildSpec, PENDANT_PARAMS, VEST_PARAMS, type FlagshipId, type FlagshipParams, type FlagshipSpec } from "../flagship/Spec";
import { PENDANT_SPECIFICATION } from "../flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../flagship/spec/VestSpecification";
import type { Dimension, ProductSpecification } from "../flagship/Specification";
import type {
  ReferenceConfidence,
  ReferenceFamily,
  ReferencePackMeasurement,
  ReferencePackStatedDimension,
  ReferenceRecord,
} from "./Reference";

export interface ChosenDefault {
  value: number;
  unit: string;
  source: string;
  /** Must say this is a choice, not a reference measurement. */
  note: string;
}

export interface SpecFieldBinding {
  field: string;
  value: number | null;
  unit: string;
  origin: "reference" | "chosen-default";
  referenceField?: string;
  referenceConfidence?: ReferenceConfidence | "unknown";
  referenceSource?: string;
  chosenDefault?: ChosenDefault;
  note: string;
}

export interface SpecValidationIssue {
  field: string;
  referenceField?: string;
  problem: string;
}

export interface SpecValidation {
  ok: boolean;
  refused: boolean;
  issues: SpecValidationIssue[];
}

export interface AdaptedPackView {
  page: number;
  path: string;
  evidencePath?: string;
  overlayPath?: string;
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
}

export interface AdaptedExcludedPackView {
  page: number;
  path: string;
  evidencePath?: string;
  overlayPath?: string;
  reason: string;
}

export interface AdaptedReferencePack {
  manifestPath: string;
  manifestSha256: string;
  /** Registered vest reference views (10 pages that show the vest). */
  imageCount: number;
  extractedImageCount: number;
  excludedImageCount: number;
  totalBytes: number;
  viewBytes: number;
  views: AdaptedPackView[];
  excludedViews: AdaptedExcludedPackView[];
  statedDimensions: Array<ReferencePackStatedDimension & { page: number; imagePath: string; evidencePath?: string }>;
  measurements: Array<ReferencePackMeasurement & { page: number; imagePath: string }>;
  note: string;
}

export interface AdaptedSpec {
  kind: "adapted-spec";
  family: ReferenceFamily;
  referenceId: string;
  flagship: FlagshipSpec;
  productSpecification: ProductSpecification;
  fields: SpecFieldBinding[];
  validation: SpecValidation;
  referencePack?: AdaptedReferencePack;
}

export class SpecRefusedError extends Error {
  readonly validation: SpecValidation;

  constructor(validation: SpecValidation) {
    const first = validation.issues[0];
    super(first ? `Spec refused: ${first.problem}` : "Spec refused: reference adapter validation failed");
    this.name = "SpecRefusedError";
    this.validation = validation;
  }
}

export interface AdaptSpecOptions {
  /**
   * When true (default), existing engine defaults from Spec.ts and the
   * product packages fill reference-unknown fields as explicit chosen
   * defaults. Turn off to test that the validator refuses missing choices.
   */
  useEngineDefaults?: boolean;
  /** Extra or replacement chosen defaults, keyed by field name or unknown key. */
  chosenDefaults?: Record<string, ChosenDefault>;
  /** When true (default), an invalid adaptation throws SpecRefusedError. */
  strict?: boolean;
  /** Deterministic timestamp for EvidenceSpec; defaults to the record date. */
  createdAt?: number;
}

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function referenceBinding(
  record: ReferenceRecord,
  table: "stated" | "measured",
  key: string,
  field: string,
  unit: string,
  note: string,
): SpecFieldBinding {
  const entry = table === "stated" ? record.stated[key] : record.measured[key];
  if (!entry) throw new Error(`ReferenceRecord ${record.id} has no ${table}.${key} for ${field}`);
  return {
    field,
    value: entry.value,
    unit,
    origin: "reference",
    referenceField: `${table}.${key}`,
    referenceConfidence: entry.confidence,
    referenceSource: entry.source,
    note,
  };
}

function engineChoice(
  family: ReferenceFamily,
  paramKey: string,
  value: number,
  unit: string,
): ChosenDefault {
  const table = family === "slime-vest" ? "VEST_PARAMS" : "PENDANT_PARAMS";
  return {
    value,
    unit,
    source: `Spec.ts ${table}.${paramKey}`,
    note: `Chosen default: existing ${table} value ${value} ${unit}; the reference does not establish this value. This is a design choice, not a reference measurement.`,
  };
}

function productChoice(
  source: string,
  value: number,
  unit: string,
  detail: string,
): ChosenDefault {
  return {
    value,
    unit,
    source,
    note: `Chosen default: ${detail}. This is a design choice, not a reference measurement.`,
  };
}

function chosenOrInvalid(
  record: ReferenceRecord,
  unknownKey: string,
  field: string,
  unit: string,
  fallback: ChosenDefault | undefined,
  options: AdaptSpecOptions,
  note: string,
): SpecFieldBinding {
  const override = options.chosenDefaults?.[field] ?? options.chosenDefaults?.[unknownKey];
  const chosen = override ?? (options.useEngineDefaults === false ? undefined : fallback);
  if (!chosen) {
    return {
      field,
      value: null,
      unit,
      origin: "reference",
      referenceField: `unknown.${unknownKey}`,
      referenceConfidence: "unknown",
      referenceSource: record.unknown[unknownKey]?.source,
      note: `${note} No chosen default supplied; the reference marks ${unknownKey} unknown, so validation must refuse this field.`,
    };
  }
  return {
    field,
    value: chosen.value,
    unit: chosen.unit || unit,
    origin: "chosen-default",
    referenceField: `unknown.${unknownKey}`,
    referenceConfidence: "unknown",
    referenceSource: record.unknown[unknownKey]?.source,
    chosenDefault: chosen,
    note: `${note} Reference marks ${unknownKey} unknown; this field uses a chosen default, which is a choice, not a reference measurement.`,
  };
}

function vestFields(record: ReferenceRecord, options: AdaptSpecOptions): SpecFieldBinding[] {
  const fields: SpecFieldBinding[] = [
    referenceBinding(
      record,
      "measured",
      "silhouetteHeightMm",
      "params.vestLengthMm",
      "mm",
      "Points to measured.silhouetteHeightMm from the front mask (includes shoulder straps and hem drips).",
    ),
  ];
  const defaults: Array<[string, string, number, string, string]> = [
    ["torsoCircumferenceMm", "params.torsoCircumferenceMm", VEST_PARAMS.torsoCircumferenceMm, "mm", "reference front view does not show torso circumference"],
    ["nodeCountTotal", "params.nodeCount", VEST_PARAMS.nodeCount, "nodes", "total node count is not a plain pixel measurement"],
    ["nodeDiameterMm", "params.nodeDiaMm", VEST_PARAMS.nodeDiaMm, "mm", "node diameter is not measured from this worn view"],
    ["coreNodeDiameterMm", "params.coreNodeDiaMm", VEST_PARAMS.coreNodeDiaMm, "mm", "core dock diameter is not measured from this worn view"],
    ["webPitchMm", "params.webPitchMm", VEST_PARAMS.webPitchMm, "mm", "irregular web has no plain single pitch measurement"],
    ["strandWidthMm", "params.strandWidthMm", VEST_PARAMS.strandWidthMm, "mm", "strand width varies across the worn web"],
    ["gelThicknessMm", "params.gelThicknessMm", VEST_PARAMS.gelThicknessMm, "mm", "front view does not show thickness; H1-59 wall values are not adopted"],
    ["closureCount", "params.closureCount", VEST_PARAMS.closureCount, "closures", "total closure count is not a plain pixel measurement"],
    ["ledZones", "params.ledZones", VEST_PARAMS.ledZones, "zones", "LED zone count is not visible by plain pixel measurement"],
    ["hapticCount", "params.hapticCount", VEST_PARAMS.hapticCount, "actuators", "haptic actuators are not visible in the image"],
    ["batteryMah", "params.batteryMah", VEST_PARAMS.batteryMah, "mAh", "battery capacity is not visible in the image"],
  ];
  for (const [unknownKey, field, value, unit, detail] of defaults) {
    fields.push(
      chosenOrInvalid(
        record,
        unknownKey,
        field,
        unit,
        engineChoice("slime-vest", field.replace("params.", ""), value, unit),
        options,
        `Vest ${field}: ${detail}.`,
      ),
    );
  }
  fields.push(
    chosenOrInvalid(
      record,
      "torsoCircumferenceMm",
      "productSpecification.dimensions.d-v-101.value",
      "mm",
      productChoice("VestSpecification.ts d-v-101 (proposed)", 980, "mm", "existing proposed size M chest circumference 980 mm"),
      options,
      "Vest product specification d-v-101 chest circumference.",
    ),
  );
  fields.push(
    chosenOrInvalid(
      record,
      "centreFrontLengthMm",
      "productSpecification.dimensions.d-v-102.value",
      "mm",
      productChoice("VestSpecification.ts d-v-102 (proposed)", 330, "mm", "existing proposed centre-front length 330 mm; the measured 571.15 mm silhouette includes shoulders and drips"),
      options,
      "Vest product specification d-v-102 centre-front length.",
    ),
  );
  return fields;
}

function pendantFields(record: ReferenceRecord, options: AdaptSpecOptions): SpecFieldBinding[] {
  const fields: SpecFieldBinding[] = [];
  const defaults: Array<[string, string, number, string, string]> = [
    ["teardropHeightMm", "params.teardropHeightMm", PENDANT_PARAMS.teardropHeightMm, "mm", "absolute height is unknown without a scale"],
    ["teardropWidthMm", "params.teardropWidthMm", PENDANT_PARAMS.teardropWidthMm, "mm", "absolute width is unknown without a scale"],
    ["shellDepthMm", "params.shellDepthMm", PENDANT_PARAMS.shellDepthMm, "mm", "single front view does not show depth"],
    ["wallMm", "params.wallMm", PENDANT_PARAMS.wallMm, "mm", "wall thickness is not visible in a front view"],
    ["displayDiaMm", "params.displayDiaMm", PENDANT_PARAMS.displayDiaMm, "mm", "display diameter in mm is unknown without a scale"],
    ["sensorCount", "params.sensorCount", PENDANT_PARAMS.sensorCount, "sensors", "back sensor pads are not shown"],
    ["sensorPadDiaMm", "params.sensorPadDiaMm", PENDANT_PARAMS.sensorPadDiaMm, "mm", "back sensor pad diameter is not shown"],
    ["sensorSpacingMm", "params.sensorSpacingMm", PENDANT_PARAMS.sensorSpacingMm, "mm", "back sensor spacing is not shown"],
    ["bailBoreMm", "params.bailBoreMm", PENDANT_PARAMS.bailBoreMm, "mm", "bail bore in mm is unknown without a scale"],
    ["chainLengthMm", "params.chainLengthMm", PENDANT_PARAMS.chainLengthMm, "mm", "chain length is not shown in the frame"],
    ["chainWireMm", "params.chainWireMm", PENDANT_PARAMS.chainWireMm, "mm", "chain wire gauge in mm is unknown without a scale"],
    ["batteryMah", "params.batteryMah", PENDANT_PARAMS.batteryMah, "mAh", "battery capacity is not visible"],
    ["ledCount", "params.ledCount", PENDANT_PARAMS.ledCount, "LEDs", "LED count is not visible"],
  ];
  for (const [unknownKey, field, value, unit, detail] of defaults) {
    fields.push(
      chosenOrInvalid(
        record,
        unknownKey,
        field,
        unit,
        engineChoice("eeg-pendant", field.replace("params.", ""), value, unit),
        options,
        `Pendant ${field}: ${detail}.`,
      ),
    );
  }
  fields.push(
    chosenOrInvalid(
      record,
      "bezelWidthMm",
      "productSpecification.dimensions.dim-bezel-width.value",
      "mm",
      productChoice(
        "PendantSpecification.ts dim-proposed-bezel",
        1.6,
        "mm",
        "existing PendantSpecification copper bezel width 1.6 mm (dim-proposed-bezel); the reference shows the copper bezel but has no scale",
      ),
      options,
      "Pendant product specification dim-bezel-width: use the pendant's copper bezel width from the existing PendantSpecification as the chosen default.",
    ),
  );
  return fields;
}

export function validateAdaptedSpec(
  adapted: Pick<AdaptedSpec, "fields">,
  record: ReferenceRecord,
): SpecValidation {
  const issues: SpecValidationIssue[] = [];
  for (const field of adapted.fields) {
    if (!field.note.trim()) {
      issues.push({ field: field.field, referenceField: field.referenceField, problem: "Spec field has no note." });
    }
    if (field.referenceField) {
      const dot = field.referenceField.indexOf(".");
      const table = dot >= 0 ? field.referenceField.slice(0, dot) : "";
      const key = dot >= 0 ? field.referenceField.slice(dot + 1) : "";
      if (!table || !key || !["stated", "measured", "unknown"].includes(table)) {
        issues.push({ field: field.field, referenceField: field.referenceField, problem: "referenceField must be stated.<key>, measured.<key> or unknown.<key>." });
        continue;
      }
      if (table === "unknown") {
        if (!(key in record.unknown)) {
          issues.push({ field: field.field, referenceField: field.referenceField, problem: `ReferenceRecord ${record.id} does not mark ${key} unknown.` });
          continue;
        }
        const chosen = field.chosenDefault;
        const complete =
          field.origin === "chosen-default" &&
          chosen !== undefined &&
          typeof chosen.value === "number" &&
          Number.isFinite(chosen.value) &&
          chosen.unit.trim().length > 0 &&
          chosen.source.trim().length > 0 &&
          chosen.note.trim().length > 0;
        if (!complete) {
          issues.push({
            field: field.field,
            referenceField: field.referenceField,
            problem: `Spec asks for ${field.field}, which the reference marks unknown (${field.referenceField}), without a chosen default.`,
          });
          continue;
        }
        if (field.value !== chosen.value) {
          issues.push({
            field: field.field,
            referenceField: field.referenceField,
            problem: `Spec field value ${String(field.value)} does not match its chosen default ${chosen.value}.`,
          });
        }
        if (chosen.unit !== record.unknown[key].unit) {
          issues.push({
            field: field.field,
            referenceField: field.referenceField,
            problem: `Chosen default unit ${chosen.unit} does not match unknown unit ${record.unknown[key].unit}.`,
          });
        }
        if (!/\b(choice|chosen)\b/i.test(chosen.note)) {
          issues.push({
            field: field.field,
            referenceField: field.referenceField,
            problem: "Chosen default note must say it is a choice.",
          });
        }
        continue;
      }
      const entry = table === "stated" ? record.stated[key] : record.measured[key];
      if (!entry) {
        issues.push({ field: field.field, referenceField: field.referenceField, problem: `ReferenceRecord ${record.id} has no ${table}.${key}.` });
        continue;
      }
      if (field.origin !== "reference") {
        issues.push({ field: field.field, referenceField: field.referenceField, problem: "A field pointing to stated or measured data must use origin reference." });
      }
      if (field.value !== entry.value) {
        issues.push({
          field: field.field,
          referenceField: field.referenceField,
          problem: `Spec field value ${String(field.value)} does not match reference value ${entry.value}.`,
        });
      }
      if (field.unit !== entry.unit) {
        issues.push({
          field: field.field,
          referenceField: field.referenceField,
          problem: `Spec field unit ${field.unit} does not match reference unit ${entry.unit}.`,
        });
      }
      continue;
    }
    if (field.origin === "reference") {
      issues.push({ field: field.field, problem: "A reference-origin field needs a referenceField." });
    } else if (field.origin === "chosen-default") {
      const chosen = field.chosenDefault;
      if (
        !chosen ||
        typeof chosen.value !== "number" ||
        !Number.isFinite(chosen.value) ||
        !chosen.unit.trim() ||
        !chosen.source.trim() ||
        !/\b(choice|chosen)\b/i.test(chosen.note)
      ) {
        issues.push({ field: field.field, problem: "Chosen default needs value, unit, source and a note that says it is a choice." });
      }
    }
  }
  return { ok: issues.length === 0, refused: issues.length > 0, issues };
}

export function assertSpecValid(adapted: Pick<AdaptedSpec, "fields">, record: ReferenceRecord): SpecValidation {
  const validation = validateAdaptedSpec(adapted, record);
  if (!validation.ok) throw new SpecRefusedError(validation);
  return validation;
}

function adaptProductDimensions(
  family: ReferenceFamily,
  base: ProductSpecification,
  fields: SpecFieldBinding[],
): ProductSpecification {
  const byField = new Map(fields.map((field) => [field.field, field]));
  const dimensions: Dimension[] = base.dimensions.map((dimension): Dimension => {
    if (family === "slime-vest" && dimension.id === "d-v-101") {
      const field = byField.get("productSpecification.dimensions.d-v-101.value");
      if (field && typeof field.value === "number") {
        return {
          ...dimension,
          value: field.value,
          note: `${dimension.note} P4 binding: ${field.note}`,
        };
      }
    }
    if (family === "slime-vest" && dimension.id === "d-v-102") {
      const field = byField.get("productSpecification.dimensions.d-v-102.value");
      if (field && typeof field.value === "number") {
        return {
          ...dimension,
          value: field.value,
          note: `${dimension.note} P4 binding: ${field.note}`,
        };
      }
    }
    if (family === "eeg-pendant" && dimension.id === "dim-bezel-width") {
      const field = byField.get("productSpecification.dimensions.dim-bezel-width.value");
      if (field && typeof field.value === "number" && field.chosenDefault) {
        return {
          ...dimension,
          value: field.value,
          tolerance: "±0.1",
          basis: "proposed",
          measurement: undefined,
          note: `Chosen default from PendantSpecification.ts dim-proposed-bezel: ${field.value} ${field.unit} copper bezel width. ${field.chosenDefault.note} The reference record marks bezelWidthMm unknown because the photograph has no scale.`,
        };
      }
    }
    return dimension;
  });
  return {
    ...base,
    references: [...base.references, "P4 ReferenceRecord (structured reference; stated, measured and unknown kept separate)."],
    dimensions,
  };
}

export function adaptReferenceToSpec(
  record: ReferenceRecord,
  family: ReferenceFamily,
  options: AdaptSpecOptions = {},
): AdaptedSpec {
  if (record.family !== family) {
    throw new Error(`ReferenceRecord family ${record.family} does not match requested spec family ${family}`);
  }
  const fields = family === "slime-vest" ? vestFields(record, options) : pendantFields(record, options);
  const validation = validateAdaptedSpec({ fields }, record);
  if (!validation.ok && options.strict !== false) throw new SpecRefusedError(validation);

  const flagshipParams: FlagshipParams = {};
  for (const field of fields) {
    if (field.field.startsWith("params.") && typeof field.value === "number") {
      flagshipParams[field.field.slice("params.".length)] = field.value;
    }
  }
  const flagship = buildSpec(family as FlagshipId, flagshipParams, {
    version: 1,
    reason: `P4 reference adapter for ${record.id}: fields point to reference data or to chosen defaults; validation ${validation.ok ? "passed" : "refused"}.`,
    interpretedBy: "reference",
    createdAt: options.createdAt ?? Date.parse(record.createdAt),
  });

  const baseProduct = family === "slime-vest" ? VEST_SPECIFICATION : PENDANT_SPECIFICATION;
  const productSpecification = adaptProductDimensions(family, baseProduct, fields);
  const packRecord = record.referencePack;
  const referencePack: AdaptedReferencePack | undefined = packRecord
    ? {
        manifestPath: packRecord.manifestPath,
        manifestSha256: packRecord.manifestSha256,
        imageCount: packRecord.imageCount,
        extractedImageCount: packRecord.extractedImageCount,
        excludedImageCount: packRecord.excludedImageCount,
        totalBytes: packRecord.totalBytes,
        viewBytes: packRecord.viewBytes,
        views: packRecord.images.map((image) => ({
          page: image.page,
          path: image.path,
          ...(image.evidencePath ? { evidencePath: image.evidencePath } : {}),
          ...(image.overlayPath ? { overlayPath: image.overlayPath } : {}),
          widthPx: image.widthPx,
          heightPx: image.heightPx,
          bytes: image.bytes,
          sha256: image.sha256,
          title: image.title,
          view: image.view,
          whatItShows: image.whatItShows,
          settles: image.settles,
          scaleStatus: image.scaleStatus,
          vestVisible: image.vestVisible,
        })),
        excludedViews: packRecord.excludedImages.map((image) => ({
          page: image.page,
          path: image.path,
          ...(image.evidencePath ? { evidencePath: image.evidencePath } : {}),
          ...(image.overlayPath ? { overlayPath: image.overlayPath } : {}),
          reason: image.exclusionReason ?? "base garment only, no vest",
        })),
        statedDimensions: packRecord.images.flatMap((image) =>
          image.statedDimensions.map((dimension) => ({
            ...dimension,
            page: image.page,
            imagePath: image.path,
            ...(image.evidencePath ? { evidencePath: image.evidencePath } : {}),
          })),
        ),
        measurements: packRecord.images.flatMap((image) =>
          image.measurements.map((measurement) => ({
            ...measurement,
            page: image.page,
            imagePath: image.path,
          })),
        ),
        note: `Received vest reference pack: ${packRecord.imageCount} vest views registered from ${packRecord.extractedImageCount} images verified from ${packRecord.sourcePdf.path}; ${packRecord.excludedImageCount} base-only pages excluded (base garment only, no vest) and kept as extracted evidence; shape-only views keep sizes unknown; pages 14 and 15 carry stated dimensions and separately recorded arrow spans. No H1-59 value is used.`,
      }
    : undefined;
  const productSpecificationWithPack = referencePack
    ? {
        ...productSpecification,
        references: [
          ...productSpecification.references,
          `Received vest reference pack (${referencePack.imageCount} vest views, ${referencePack.viewBytes} bytes; ${referencePack.extractedImageCount} images extracted and ${referencePack.excludedImageCount} base-only pages excluded from the vest set; manifest ${referencePack.manifestPath}): shape-only views keep sizes unknown; pages 14-15 state reference dimensions (420 mm width, 500 mm length, 880-1120 mm adjustable chest) and their arrows do not give one uniform scale.`,
        ],
      }
    : productSpecification;

  return {
    kind: "adapted-spec",
    family,
    referenceId: record.id,
    flagship,
    productSpecification: productSpecificationWithPack,
    fields,
    validation,
    ...(referencePack ? { referencePack } : {}),
  };
}

/** Convenience for evidence JSON: round every measured value to 4 decimals at most. */
export function formatSpecNumber(value: number): number {
  return round(value, 4);
}
