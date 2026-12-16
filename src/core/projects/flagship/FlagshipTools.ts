/**
 * ==========================================================
 * LÉLU — FLAGSHIP PRODUCT TOOLS
 *
 * Thin tools over the existing flagship engines as they are:
 * PendantSpecification.ts, VestSpecification.ts, Spec.ts, Engineering.ts
 * and Drawings.ts. No engine logic is copied here.
 *
 * Two tools:
 *   flagship.product   risk 1  read an existing H1.38 product package
 *                              and write its spec/BOM/mass plus a drawing
 *   flagship.variant   risk 1  run the flagship specification engine with
 *                              structured axes and lineage; the existing
 *                              product id is kept by buildSpec/specHash
 *
 * A flagship variant records its parent, its id, its existing product
 * identity (the FlagshipSpec id and title), its axes and the axes that
 * changed. Every valid run writes real files into outputRoot/<id>/:
 * spec.json, bom.json, mass.json and drawing.svg (plus variant.json for
 * a variant).
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import ToolRegistry, { type ToolDefinition } from "../../tools/ToolRegistry";
import type { ToolExecutionResult, ToolExecutor } from "../../tools/ToolDispatcher";
import { PENDANT_SPECIFICATION } from "./spec/PendantSpecification";
import { VEST_SPECIFICATION } from "./spec/VestSpecification";
import {
  buildSpec,
  PENDANT_PARAMS,
  rangesFor,
  specFailures,
  VEST_PARAMS,
  type FlagshipId,
  type FlagshipParams,
  type FlagshipSpec,
} from "./Spec";
import { engineeringPackage } from "./Engineering";
import { flagshipDrawings } from "./Drawings";

const DEFAULT_OUTPUT_ROOT = "artifacts/product-variants";
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;

const OBJ = (properties: Record<string, unknown>, required: string[] = []): Record<string, unknown> => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
});

const PRODUCT_PARAMETERS = OBJ(
  {
    product: { type: "string", enum: ["eeg-pendant", "slime-vest"], description: "Existing flagship product id." },
    outputRoot: { type: "string", description: `Directory that holds the package folder. Default ${DEFAULT_OUTPUT_ROOT}.` },
  },
  ["product"],
);

const VARIANT_PARAMETERS = OBJ(
  {
    product: { type: "string", enum: ["eeg-pendant", "slime-vest"], description: "Existing flagship product id; this identity is preserved in every variant." },
    axes: OBJ(
      {
        teardropHeightMm: { type: "number" },
        teardropWidthMm: { type: "number" },
        shellDepthMm: { type: "number" },
        wallMm: { type: "number" },
        displayDiaMm: { type: "number" },
        sensorCount: { type: "number" },
        sensorPadDiaMm: { type: "number" },
        sensorSpacingMm: { type: "number" },
        bailBoreMm: { type: "number" },
        chainLengthMm: { type: "number" },
        chainWireMm: { type: "number" },
        batteryMah: { type: "number" },
        ledCount: { type: "number" },
        vestLengthMm: { type: "number" },
        torsoCircumferenceMm: { type: "number" },
        nodeCount: { type: "number" },
        nodeDiaMm: { type: "number" },
        coreNodeDiaMm: { type: "number" },
        webPitchMm: { type: "number" },
        strandWidthMm: { type: "number" },
        gelThicknessMm: { type: "number" },
        closureCount: { type: "number" },
        ledZones: { type: "number" },
        hapticCount: { type: "number" },
      },
      [],
    ),
    parent: { type: "string", description: "Parent variant id in the same outputRoot; its product identity must match." },
    id: { type: "string", description: "Optional variant id; generated from product, axes and parent when omitted." },
    outputRoot: { type: "string", description: `Directory that holds one folder per variant. Default ${DEFAULT_OUTPUT_ROOT}.` },
  },
  ["product", "axes"],
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const strArg = (args: Record<string, unknown>, key: string): string =>
  typeof args[key] === "string" ? args[key] : "";

function idHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function relativePath(absolute: string): string {
  const rel = relative(process.cwd(), absolute);
  return rel && !rel.startsWith("..") ? rel : absolute;
}

function outputRootOf(args: Record<string, unknown>): string {
  const raw = strArg(args, "outputRoot").trim();
  return resolve(process.cwd(), raw || DEFAULT_OUTPUT_ROOT);
}

function productOf(args: Record<string, unknown>): FlagshipId | null {
  const product = strArg(args, "product");
  return product === "eeg-pendant" || product === "slime-vest" ? product : null;
}

function productParams(product: FlagshipId): FlagshipParams {
  return product === "eeg-pendant" ? PENDANT_PARAMS : VEST_PARAMS;
}

export interface FlagshipVariantRecord {
  kind: "flagship-variant";
  id: string;
  parent: string | null;
  identity: { id: FlagshipId; title: string };
  axes: FlagshipParams;
  changedAxes: string[];
  axisChanges: Record<string, { from: number; to: number }>;
  version: number;
  hash: string;
  accepted: boolean;
  checks: { total: number; pass: number; fail: number; failures: string[] };
  mass: { totalG: number; deltaG: number; reconciled: boolean };
  artifacts: { variant: string; spec: string; bom: string; mass: string; drawing: string };
  drawing: { view: string; viewLabel: string; variant: string; configuration: string; hash: string; width: number; height: number };
  createdAt: number;
}

function readParentRecord(root: string, parentId: string): { ok: true; record: FlagshipVariantRecord } | { ok: false; content: string } {
  if (!ID_RE.test(parentId)) return { ok: false, content: `"${parentId}" is not a valid parent variant id. Nothing was written.` };
  const file = join(root, parentId, "variant.json");
  if (!existsSync(file)) {
    return { ok: false, content: `Parent variant "${parentId}" does not exist in ${relativePath(root)}. Nothing was written.` };
  }
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as FlagshipVariantRecord;
    if (parsed.kind !== "flagship-variant" || !parsed.identity || !isRecord(parsed.axes)) {
      return { ok: false, content: `Parent variant "${parentId}" is not a flagship variant record. Nothing was written.` };
    }
    return { ok: true, record: parsed };
  } catch (error) {
    return { ok: false, content: `Parent variant "${parentId}" could not be read: ${error instanceof Error ? error.message : String(error)}. Nothing was written.` };
  }
}

function readProductPackage(product: FlagshipId, root: string): ToolExecutionResult {
  const packageSpec = product === "eeg-pendant" ? PENDANT_SPECIFICATION : VEST_SPECIFICATION;
  const built = buildSpec(product, {}, { version: 1, reason: "reference", interpretedBy: "reference" });
  const pkg = engineeringPackage(built);
  const render = flagshipDrawings(built, ["front"])[0];
  if (!render) return { ok: false, content: `The existing drawing engine produced no drawing for ${product}. Nothing was written.` };

  const id = `flagship-${product}-package`;
  const directory = join(root, id);
  const files = {
    spec: join(directory, "spec.json"),
    bom: join(directory, "bom.json"),
    mass: join(directory, "mass.json"),
    drawing: join(directory, "drawing.svg"),
  };
  const artifacts = {
    spec: relativePath(files.spec),
    bom: relativePath(files.bom),
    mass: relativePath(files.mass),
    drawing: relativePath(files.drawing),
  };
  const bomDocument = {
    id: packageSpec.id,
    title: packageSpec.title,
    source: "H1.38 product specification",
    lineCount: packageSpec.bom.length,
    lines: packageSpec.bom,
    totalCostAud: packageSpec.costAud,
  };
  const massDocument = {
    id: packageSpec.id,
    title: packageSpec.title,
    massG: packageSpec.massG,
    wornMassG: packageSpec.wornMassG,
    massUnknownMaxG: packageSpec.massUnknownMaxG,
    requiredMassGroups: packageSpec.requiredMassGroups,
    engineeringMass: pkg.mass,
  };
  try {
    mkdirSync(directory, { recursive: true });
    writeFileSync(files.spec, `${JSON.stringify(packageSpec, null, 2)}\n`, "utf8");
    writeFileSync(files.bom, `${JSON.stringify(bomDocument, null, 2)}\n`, "utf8");
    writeFileSync(files.mass, `${JSON.stringify(massDocument, null, 2)}\n`, "utf8");
    writeFileSync(files.drawing, render.svg, "utf8");
  } catch (error) {
    return { ok: false, content: `Could not write product package files: ${error instanceof Error ? error.message : String(error)}.` };
  }

  return {
    ok: true,
    content:
      `Flagship product ${packageSpec.id} — ${packageSpec.title}: ${packageSpec.bom.length} BOM lines, ` +
      `${packageSpec.massG} g (${packageSpec.wornMassG} g worn), ${packageSpec.dimensions.length} dimensions. ` +
      `Files: ${artifacts.spec}, ${artifacts.bom}, ${artifacts.mass}, ${artifacts.drawing}.`,
    data: {
      id: packageSpec.id,
      title: packageSpec.title,
      identity: { id: packageSpec.id, title: packageSpec.title },
      artifacts,
      bomLines: packageSpec.bom.length,
      massG: packageSpec.massG,
      wornMassG: packageSpec.wornMassG,
      dimensions: packageSpec.dimensions.length,
      components: packageSpec.components.length,
      drawing: {
        view: render.view,
        viewLabel: render.viewLabel,
        variant: render.variant,
        configuration: render.configuration,
        hash: render.hash,
        width: render.width,
        height: render.height,
      },
      engineering: {
        bomLines: pkg.bom.length,
        massG: pkg.mass.sumG,
        reconciled: pkg.mass.reconciled,
        feasibility: pkg.feasibility.verdict,
        checks: pkg.checks.map((check) => ({ id: check.id, status: check.status })),
      },
    },
  };
}

function runFlagshipVariant(args: Record<string, unknown>): ToolExecutionResult {
  const product = productOf(args);
  if (!product) return { ok: false, content: "product must be eeg-pendant or slime-vest. Nothing was written." };
  if (!isRecord(args.axes)) return { ok: false, content: "flagship.variant needs a structured axes object. Nothing was written." };

  const root = outputRootOf(args);
  const parentId = strArg(args, "parent").trim() || null;
  const requestedId = strArg(args, "id").trim();
  if (requestedId && !ID_RE.test(requestedId)) {
    return { ok: false, content: `"${requestedId}" is not a valid variant id (letters, digits, hyphens, underscores). Nothing was written.` };
  }

  let parent: FlagshipVariantRecord | null = null;
  if (parentId) {
    const found = readParentRecord(root, parentId);
    if (!found.ok) return found;
    parent = found.record;
    if (parent.identity.id !== product) {
      return {
        ok: false,
        content:
          `Variant would change product identity from "${parent.identity.id}" to "${product}". ` +
          "A flagship variant must keep its parent's product id. Nothing was written.",
      };
    }
  }

  const ranges = rangesFor(product);
  const base = parent ? { ...parent.axes } : { ...productParams(product) };
  const axes: FlagshipParams = { ...base };
  const axisChanges: Record<string, { from: number; to: number }> = {};
  for (const [key, value] of Object.entries(args.axes)) {
    const range = ranges[key];
    if (!range) {
      return { ok: false, content: `Axis "${key}" is not in ${product}'s existing ranges. Nothing was written.` };
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return { ok: false, content: `Axis "${key}" must be a finite number. Nothing was written.` };
    }
    if (value < range[0] || value > range[1]) {
      return { ok: false, content: `Axis "${key}" value ${value} is outside [${range[0]}, ${range[1]}]. Nothing was written.` };
    }
    if (axes[key] !== value) axisChanges[key] = { from: axes[key], to: value };
    axes[key] = value;
  }

  const id = requestedId || `${product}-v${parent ? Number(parent.version) + 1 : 1}-${idHash(`${product}|${JSON.stringify(axes)}|${parentId ?? "root"}`)}`;
  if (id === parentId) return { ok: false, content: "A variant cannot be its own parent. Nothing was written." };

  const spec: FlagshipSpec = buildSpec(product, axes, {
    version: parent ? Number(parent.version) + 1 : 1,
    reason: "variation",
    interpretedBy: "reference",
  });
  if (spec.id !== product) {
    return { ok: false, content: `The specification engine changed the product id from ${product} to ${spec.id}. Nothing was written.` };
  }
  const pkg = engineeringPackage(spec);
  const render = flagshipDrawings(spec, ["front"])[0];
  if (!render) return { ok: false, content: "The existing drawing engine produced no drawing for this variant. Nothing was written." };

  const directory = join(root, id);
  const files = {
    variant: join(directory, "variant.json"),
    spec: join(directory, "spec.json"),
    bom: join(directory, "bom.json"),
    mass: join(directory, "mass.json"),
    drawing: join(directory, "drawing.svg"),
  };
  const artifacts: FlagshipVariantRecord["artifacts"] = {
    variant: relativePath(files.variant),
    spec: relativePath(files.spec),
    bom: relativePath(files.bom),
    mass: relativePath(files.mass),
    drawing: relativePath(files.drawing),
  };
  const failures = specFailures(spec);
  const bomDocument = {
    id: spec.id,
    variantId: id,
    specHash: spec.hash,
    lineCount: pkg.bom.length,
    lines: pkg.bom,
    totalCostAud: pkg.bomCostAud,
  };
  const massDocument = {
    id: spec.id,
    variantId: id,
    specHash: spec.hash,
    mass: pkg.mass,
    specQuantities: spec.quantities.filter((quantity) => quantity.unit === "g"),
  };
  const record: FlagshipVariantRecord = {
    kind: "flagship-variant",
    id,
    parent: parentId,
    identity: { id: spec.id, title: spec.title },
    axes,
    changedAxes: Object.keys(axisChanges).sort(),
    axisChanges,
    version: spec.version,
    hash: spec.hash,
    accepted: failures.length === 0,
    checks: {
      total: spec.checks.length,
      pass: spec.checks.filter((check) => check.status === "pass").length,
      fail: failures.length,
      failures: failures.map((check) => check.id),
    },
    mass: { totalG: pkg.mass.sumG, deltaG: pkg.mass.deltaG, reconciled: pkg.mass.reconciled },
    drawing: {
      view: render.view,
      viewLabel: render.viewLabel,
      variant: render.variant,
      configuration: render.configuration,
      hash: render.hash,
      width: render.width,
      height: render.height,
    },
    artifacts,
    createdAt: Date.now(),
  };

  try {
    mkdirSync(directory, { recursive: true });
    writeFileSync(files.spec, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
    writeFileSync(files.bom, `${JSON.stringify(bomDocument, null, 2)}\n`, "utf8");
    writeFileSync(files.mass, `${JSON.stringify(massDocument, null, 2)}\n`, "utf8");
    writeFileSync(files.drawing, render.svg, "utf8");
    writeFileSync(files.variant, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  } catch (error) {
    return {
      ok: false,
      content: `Could not write variant files: ${error instanceof Error ? error.message : String(error)}.`,
    };
  }

  return {
    ok: true,
    content:
      `Flagship variant ${id} (${spec.id} — ${spec.title}), parent ${parentId ?? "none"}. ` +
      `Changed axes: ${record.changedAxes.length ? record.changedAxes.join(", ") : "none"}. ` +
      `${record.checks.pass}/${record.checks.total} checks pass; roll-up mass ${pkg.mass.sumG} g ` +
      `(${pkg.mass.reconciled ? "reconciled" : `delta ${pkg.mass.deltaG} g`}). ` +
      `Files: ${artifacts.spec}, ${artifacts.bom}, ${artifacts.mass}, ${artifacts.drawing}, ${artifacts.variant}.`,
    data: record,
  };
}

const tool = (id: string, name: string, description: string, parameters: Record<string, unknown>): ToolDefinition => ({
  id,
  name,
  description,
  category: "Flagship",
  inputSchema: parameters,
  permissions: ["WRITE"],
  riskLevel: 1,
  available: true,
  executionRoute: "local:flagship-engine",
  verificationMethod: "flagship.files",
});

export const FLAGSHIP_TOOLS: ToolDefinition[] = [
  tool(
    "flagship.product",
    "Flagship Product Package",
    "Read an existing flagship product package through PendantSpecification.ts / VestSpecification.ts, and write its spec, bill of materials, mass and drawing files using the existing Spec, Engineering and Drawings engines. Use for the EEG pendant or slime vest product specification and package inspection.",
    PRODUCT_PARAMETERS,
  ),
  tool(
    "flagship.variant",
    "Flagship Product Variant",
    "Run the existing flagship specification engine with structured axes and lineage. Records parent, variant id, preserved product identity (FlagshipSpec id and title), and changed axes. Validates axes against the existing ranges and writes real spec, bill of materials, mass, drawing SVG and variant record files. Use for product design and flagship variants.",
    VARIANT_PARAMETERS,
  ),
];

export const FLAGSHIP_EXECUTORS: ToolExecutor[] = [
  {
    id: "flagship.product",
    parameters: PRODUCT_PARAMETERS,
    run: async (args) => {
      const product = productOf(args);
      if (!product) return { ok: false, content: "product must be eeg-pendant or slime-vest. Nothing was written." };
      return readProductPackage(product, outputRootOf(args));
    },
  },
  {
    id: "flagship.variant",
    parameters: VARIANT_PARAMETERS,
    run: async (args) => runFlagshipVariant(args),
  },
];

export function registerFlagshipTools(): void {
  const registry = ToolRegistry.getInstance();
  for (const definition of FLAGSHIP_TOOLS) registry.register(definition);
}
