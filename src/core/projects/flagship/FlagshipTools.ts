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

import ToolRegistry, { type ToolDefinition } from "../../tools/ToolRegistry";
import type { ToolExecutionResult, ToolExecutor } from "../../tools/ToolDispatcher";
import ProjectStore from "../ProjectStore";
import { startProductWorkflow, type ProductWorkflowTracker } from "../ProductWorkflow";
import CreativeObjects from "../../couture/objects";
import { variantFileIo, type VariantFileIo } from "../workflow/VariantFileIo";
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

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;

const OBJ = (properties: Record<string, unknown>, required: string[] = []): Record<string, unknown> => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
});

const PRODUCT_PARAMETERS = OBJ(
  {
    product: { type: "string", enum: ["eeg-pendant", "slime-vest"], description: "Existing flagship product id." },
    projectId: { type: "string", description: "Owning project id. Required: every saved design run and object belongs to a project." },
    outputRoot: { type: "string", description: "Directory that holds the package folder. Default artifacts/projects/<projectId>/product-variants." },
  },
  ["product", "projectId"],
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
    projectId: { type: "string", description: "Owning project id. Required: every saved design run and object belongs to a project." },
    outputRoot: { type: "string", description: "Directory that holds one folder per variant. Default artifacts/projects/<projectId>/product-variants." },
  },
  ["product", "axes", "projectId"],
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
  projectId: string;
  workflowId: string;
  creativeObjectId?: string;
  workflowItemId?: string | null;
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

async function readParentRecord(io: VariantFileIo, root: string, parentId: string): Promise<{ ok: true; record: FlagshipVariantRecord } | { ok: false; content: string }> {
  if (!ID_RE.test(parentId)) return { ok: false, content: `"${parentId}" is not a valid parent variant id. Nothing was written.` };
  const file = io.join(root, parentId, "variant.json");
  if (!(await io.exists(file))) {
    return { ok: false, content: `Parent variant "${parentId}" does not exist in ${io.relative(root)}. Nothing was written.` };
  }
  try {
    const parsed = JSON.parse(await io.readText(file)) as FlagshipVariantRecord;
    if (parsed.kind !== "flagship-variant" || !parsed.identity || !isRecord(parsed.axes)) {
      return { ok: false, content: `Parent variant "${parentId}" is not a flagship variant record. Nothing was written.` };
    }
    return { ok: true, record: parsed };
  } catch (error) {
    return { ok: false, content: `Parent variant "${parentId}" could not be read: ${error instanceof Error ? error.message : String(error)}. Nothing was written.` };
  }
}

function beginFlagshipRun(
  toolId: string,
  title: string,
  product: string | undefined,
  args: Record<string, unknown>,
): { ok: true; projectId: string; run: ProductWorkflowTracker } | { ok: false; content: string } {
  const projectId = strArg(args, "projectId").trim();
  if (!projectId) return { ok: false, content: "This tool belongs to a project: pass projectId. Nothing was written." };
  const project = ProjectStore.getInstance().get(projectId);
  if (!project) return { ok: false, content: `Project "${projectId}" does not exist. Nothing was written.` };
  const run = startProductWorkflow({ projectId, tool: toolId, title, ...(product ? { product } : {}) });
  run.addStep({ toolOrEngine: "ProjectStore", action: "validate project", result: { projectId, projectName: project.name } });
  return { ok: true, projectId, run };
}

async function readProductPackage(args: Record<string, unknown>): Promise<ToolExecutionResult> {
  const product = productOf(args);
  const begun = beginFlagshipRun("flagship.product", "Product workflow · flagship product package", product ?? undefined, args);
  if (!begun.ok) return begun;
  const { projectId, run } = begun;
  const fail = (
    content: string,
    status: "failed" | "stopped" = "stopped",
    toolOrEngine = "flagship/validate",
    action = "validate flagship product package",
  ): ToolExecutionResult => {
    run.addStep({ toolOrEngine, action, status, reason: content });
    run.finish(status, content);
    return { ok: false, content };
  };
  if (!product) return fail("product must be eeg-pendant or slime-vest. Nothing was written.");

  let io: VariantFileIo;
  try {
    io = await variantFileIo();
  } catch (error) {
    return fail(
      `Could not open the variant file writer: ${error instanceof Error ? error.message : String(error)}. Nothing was written.`,
      "failed",
      "filesystem",
      "open variant file writer",
    );
  }
  const root = io.resolveRoot(args, projectId);
  const packageSpec = product === "eeg-pendant" ? PENDANT_SPECIFICATION : VEST_SPECIFICATION;
  const built = buildSpec(product, {}, { version: 1, reason: "reference", interpretedBy: "reference" });
  const pkg = engineeringPackage(built);
  run.addStep({
    toolOrEngine: "flagship/Spec.ts",
    action: "build product specification",
    result: { id: built.id, title: built.title, version: built.version },
  });
  run.addStep({
    toolOrEngine: "flagship/Engineering.ts",
    action: "build engineering package",
    result: { bomLines: pkg.bom.length, massG: pkg.mass.sumG, feasibility: pkg.feasibility.verdict },
  });
  const render = flagshipDrawings(built, ["front"])[0];
  if (!render) return fail(`The existing drawing engine produced no drawing for ${product}. Nothing was written.`, "failed", "flagship/Drawings.ts", "render drawing");
  run.addStep({
    toolOrEngine: "flagship/Drawings.ts",
    action: "render drawing",
    result: { view: render.view, configuration: render.configuration, hash: render.hash },
  });

  const id = `flagship-${product}-package`;
  const directory = io.join(root, id);
  const files = {
    spec: io.join(directory, "spec.json"),
    bom: io.join(directory, "bom.json"),
    mass: io.join(directory, "mass.json"),
    drawing: io.join(directory, "drawing.svg"),
  };
  const artifacts = {
    spec: io.relative(files.spec),
    bom: io.relative(files.bom),
    mass: io.relative(files.mass),
    drawing: io.relative(files.drawing),
  };
  const bomDocument = {
    projectId,
    workflowId: run.record.id,
    id: packageSpec.id,
    title: packageSpec.title,
    source: "H1.38 product specification",
    lineCount: packageSpec.bom.length,
    lines: packageSpec.bom,
    totalCostAud: packageSpec.costAud,
  };
  const massDocument = {
    projectId,
    workflowId: run.record.id,
    id: packageSpec.id,
    title: packageSpec.title,
    massG: packageSpec.massG,
    wornMassG: packageSpec.wornMassG,
    massUnknownMaxG: packageSpec.massUnknownMaxG,
    requiredMassGroups: packageSpec.requiredMassGroups,
    engineeringMass: pkg.mass,
  };
  try {
    await io.writeFiles(root, [
      { path: files.spec, content: `${JSON.stringify({ ...packageSpec, projectId, workflowId: run.record.id }, null, 2)}\n` },
      { path: files.bom, content: `${JSON.stringify(bomDocument, null, 2)}\n` },
      { path: files.mass, content: `${JSON.stringify(massDocument, null, 2)}\n` },
      { path: files.drawing, content: render.svg },
    ]);
  } catch (error) {
    return fail(
      `Could not write product package files: ${error instanceof Error ? error.message : String(error)}.`,
      "failed",
      "filesystem",
      "write product package files",
    );
  }
  run.addStep({
    toolOrEngine: "filesystem",
    action: "write product package files",
    result: { count: 4, root: io.relative(root) },
    artifacts: Object.values(artifacts),
  });

  let objectId: string;
  try {
    const object = CreativeObjects.getInstance().create({
      projectId,
      kind: "product",
      name: `${packageSpec.title} · ${id}`,
      parts: [],
      data: { projectId, workflowId: run.record.id, packageId: id, identity: { id: packageSpec.id, title: packageSpec.title }, artifacts },
      source: { tool: "flagship.product", artifactId: id, artifactRevision: 1 },
      provenance: { method: "flagship.product (flagship engines)", derivedFrom: [] },
      checks: [{ name: "engineering feasibility", ok: pkg.feasibility.verdict !== "not-buildable", detail: pkg.feasibility.verdict }],
    });
    objectId = object.id;
    run.addStep({ toolOrEngine: "CreativeObjects", action: "save project design object", result: { objectId: object.id, projectId: object.projectId, kind: object.kind } });
  } catch (error) {
    return fail(
      `Could not save the project design object: ${error instanceof Error ? error.message : String(error)}.`,
      "failed",
      "CreativeObjects",
      "save project design object",
    );
  }
  const finished = run.finish("succeeded");

  return {
    ok: true,
    content:
      `Flagship product ${packageSpec.id} — ${packageSpec.title}: ${packageSpec.bom.length} BOM lines, ` +
      `${packageSpec.massG} g (${packageSpec.wornMassG} g worn), ${packageSpec.dimensions.length} dimensions. ` +
      `Files: ${artifacts.spec}, ${artifacts.bom}, ${artifacts.mass}, ${artifacts.drawing}. ` +
      `Project ${projectId}; saved object ${objectId}; workflow ${finished.record.id}.`,
    data: {
      id: packageSpec.id,
      title: packageSpec.title,
      identity: { id: packageSpec.id, title: packageSpec.title },
      projectId,
      workflowId: finished.record.id,
      workflowItemId: finished.item?.id ?? null,
      creativeObjectId: objectId,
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

async function runFlagshipVariant(args: Record<string, unknown>): Promise<ToolExecutionResult> {
  const product = productOf(args);
  const begun = beginFlagshipRun("flagship.variant", "Product workflow · flagship product variant", product ?? undefined, args);
  if (!begun.ok) return begun;
  const { projectId, run } = begun;
  const fail = (
    content: string,
    status: "failed" | "stopped" = "stopped",
    toolOrEngine = "flagship/validate",
    action = "validate flagship variant",
  ): ToolExecutionResult => {
    run.addStep({ toolOrEngine, action, status, reason: content });
    run.finish(status, content);
    return { ok: false, content };
  };
  if (!product) return fail("product must be eeg-pendant or slime-vest. Nothing was written.");
  if (!isRecord(args.axes)) return fail("flagship.variant needs a structured axes object. Nothing was written.");

  let io: VariantFileIo;
  try {
    io = await variantFileIo();
  } catch (error) {
    return fail(
      `Could not open the variant file writer: ${error instanceof Error ? error.message : String(error)}. Nothing was written.`,
      "failed",
      "filesystem",
      "open variant file writer",
    );
  }
  const root = io.resolveRoot(args, projectId);
  const parentId = strArg(args, "parent").trim() || null;
  const requestedId = strArg(args, "id").trim();
  if (requestedId && !ID_RE.test(requestedId)) {
    return fail(`"${requestedId}" is not a valid variant id (letters, digits, hyphens, underscores). Nothing was written.`);
  }

  let parent: FlagshipVariantRecord | null = null;
  if (parentId) {
    const found = await readParentRecord(io, root, parentId);
    if (!found.ok) return fail(found.content, "stopped", "filesystem", "read parent variant");
    parent = found.record;
    if (parent.identity.id !== product) {
      return fail(
        `Variant would change product identity from "${parent.identity.id}" to "${product}". ` +
          "A flagship variant must keep its parent's product id. Nothing was written.",
        "stopped",
        "flagship/validate",
        "verify product identity",
      );
    }
  }

  const ranges = rangesFor(product);
  const base = parent ? { ...parent.axes } : { ...productParams(product) };
  const axes: FlagshipParams = { ...base };
  const axisChanges: Record<string, { from: number; to: number }> = {};
  for (const [key, value] of Object.entries(args.axes)) {
    const range = ranges[key];
    if (!range) {
      return fail(`Axis "${key}" is not in ${product}'s existing ranges. Nothing was written.`, "stopped", "flagship/validate", "validate axes");
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return fail(`Axis "${key}" must be a finite number. Nothing was written.`, "stopped", "flagship/validate", "validate axes");
    }
    if (value < range[0] || value > range[1]) {
      return fail(`Axis "${key}" value ${value} is outside [${range[0]}, ${range[1]}]. Nothing was written.`, "stopped", "flagship/validate", "validate axes");
    }
    if (axes[key] !== value) axisChanges[key] = { from: axes[key], to: value };
    axes[key] = value;
  }

  const id = requestedId || `${product}-v${parent ? Number(parent.version) + 1 : 1}-${idHash(`${product}|${JSON.stringify(axes)}|${parentId ?? "root"}`)}`;
  if (id === parentId) return fail("A variant cannot be its own parent. Nothing was written.", "stopped", "flagship/validate", "check lineage");

  const spec: FlagshipSpec = buildSpec(product, axes, {
    version: parent ? Number(parent.version) + 1 : 1,
    reason: "variation",
    interpretedBy: "reference",
  });
  if (spec.id !== product) {
    return fail(`The specification engine changed the product id from ${product} to ${spec.id}. Nothing was written.`, "failed", "flagship/Spec.ts", "build variant spec");
  }
  run.addStep({ toolOrEngine: "flagship/Spec.ts", action: "build variant spec", result: { id: spec.id, title: spec.title, version: spec.version, hash: spec.hash } });
  const pkg = engineeringPackage(spec);
  run.addStep({ toolOrEngine: "flagship/Engineering.ts", action: "build engineering package", result: { bomLines: pkg.bom.length, massG: pkg.mass.sumG, feasibility: pkg.feasibility.verdict } });
  const render = flagshipDrawings(spec, ["front"])[0];
  if (!render) return fail("The existing drawing engine produced no drawing for this variant. Nothing was written.", "failed", "flagship/Drawings.ts", "render drawing");
  run.addStep({ toolOrEngine: "flagship/Drawings.ts", action: "render drawing", result: { view: render.view, configuration: render.configuration, hash: render.hash } });

  const directory = io.join(root, id);
  const files = {
    variant: io.join(directory, "variant.json"),
    spec: io.join(directory, "spec.json"),
    bom: io.join(directory, "bom.json"),
    mass: io.join(directory, "mass.json"),
    drawing: io.join(directory, "drawing.svg"),
  };
  const artifacts: FlagshipVariantRecord["artifacts"] = {
    variant: io.relative(files.variant),
    spec: io.relative(files.spec),
    bom: io.relative(files.bom),
    mass: io.relative(files.mass),
    drawing: io.relative(files.drawing),
  };
  const failures = specFailures(spec);
  const bomDocument = {
    projectId,
    workflowId: run.record.id,
    id: spec.id,
    variantId: id,
    specHash: spec.hash,
    lineCount: pkg.bom.length,
    lines: pkg.bom,
    totalCostAud: pkg.bomCostAud,
  };
  const massDocument = {
    projectId,
    workflowId: run.record.id,
    id: spec.id,
    variantId: id,
    specHash: spec.hash,
    mass: pkg.mass,
    specQuantities: spec.quantities.filter((quantity) => quantity.unit === "g"),
  };
  const record: FlagshipVariantRecord = {
    kind: "flagship-variant",
    id,
    projectId,
    workflowId: run.record.id,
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

  const fileWrites = [
    { path: files.spec, content: `${JSON.stringify({ ...spec, projectId, workflowId: run.record.id }, null, 2)}\n` },
    { path: files.bom, content: `${JSON.stringify(bomDocument, null, 2)}\n` },
    { path: files.mass, content: `${JSON.stringify(massDocument, null, 2)}\n` },
    { path: files.drawing, content: render.svg },
    { path: files.variant, content: `${JSON.stringify(record, null, 2)}\n` },
  ];
  try {
    await io.writeFiles(root, fileWrites);
  } catch (error) {
    return fail(
      `Could not write variant files: ${error instanceof Error ? error.message : String(error)}.`,
      "failed",
      "filesystem",
      "write variant artifacts",
    );
  }
  run.addStep({
    toolOrEngine: "filesystem",
    action: "write variant artifacts",
    result: { count: fileWrites.length, root: io.relative(root) },
    artifacts: Object.values(artifacts),
  });

  let objectId: string;
  try {
    const object = CreativeObjects.getInstance().create({
      projectId,
      kind: "product",
      name: `${spec.title} · ${id}`,
      parts: [],
      data: {
        projectId,
        workflowId: run.record.id,
        variantId: id,
        identity: record.identity,
        axes,
        artifacts,
        checks: record.checks,
        mass: record.mass,
      },
      source: { tool: "flagship.variant", artifactId: id, artifactRevision: 1 },
      provenance: { method: "flagship.variant (flagship engines)", derivedFrom: parentId ? [parentId] : [] },
      checks: [{ name: "specification checks", ok: record.checks.fail === 0, detail: `${record.checks.pass}/${record.checks.total} checks pass` }],
    });
    objectId = object.id;
    run.addStep({ toolOrEngine: "CreativeObjects", action: "save project design object", result: { objectId: object.id, projectId: object.projectId, kind: object.kind } });
  } catch (error) {
    return fail(
      `Could not save the project design object: ${error instanceof Error ? error.message : String(error)}.`,
      "failed",
      "CreativeObjects",
      "save project design object",
    );
  }
  const finished = run.finish("succeeded");
  const saved: FlagshipVariantRecord = { ...record, creativeObjectId: objectId, workflowItemId: finished.item?.id ?? null };

  return {
    ok: true,
    content:
      `Flagship variant ${id} (${spec.id} — ${spec.title}), parent ${parentId ?? "none"}. ` +
      `Changed axes: ${record.changedAxes.length ? record.changedAxes.join(", ") : "none"}. ` +
      `${record.checks.pass}/${record.checks.total} checks pass; roll-up mass ${pkg.mass.sumG} g ` +
      `(${pkg.mass.reconciled ? "reconciled" : `delta ${pkg.mass.deltaG} g`}). ` +
      `Files: ${artifacts.spec}, ${artifacts.bom}, ${artifacts.mass}, ${artifacts.drawing}, ${artifacts.variant}. ` +
      `Project ${projectId}; saved object ${objectId}; workflow ${finished.record.id}.`,
    data: saved,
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
    run: async (args) => readProductPackage(args),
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
