/**
 * ==========================================================
 * LÉLU — WORKSHOP PRODUCT TOOLS
 *
 * Thin tools over the existing workshop engines: Fashion.ts, Second.ts,
 * Copper.ts, Visual.ts and Workshop.ts. No engine logic is copied here.
 *
 * Two tools:
 *   workshop.fashion.variation     risk 1  run a fashion variant with
 *                                           structured axes and lineage
 *   workshop.jewellery.variation   risk 1  run a jewellery variant with
 *                                           structured axes and lineage
 *
 * A variant records its parent, its id, its inherited engine identity
 * (domain + title) and the axes that changed. The engine's own identity
 * must stay the same as the parent's; a request that would change it is
 * refused before anything is written. Every valid run writes five real
 * files into outputRoot/<variant-id>/: variant.json, spec.json,
 * bom.json, mass.json and drawing.svg.
 * ==========================================================
 */

import ToolRegistry, { type ToolDefinition } from "../../tools/ToolRegistry";
import type { ToolExecutionResult, ToolExecutor } from "../../tools/ToolDispatcher";
import ProjectStore from "../ProjectStore";
import { startProductWorkflow, ProductWorkflowTracker } from "../ProductWorkflow";
import CreativeObjects from "../../couture/objects";
import { variantFileIo, type VariantFileIo } from "../workflow/VariantFileIo";
import type { DesignAttempt } from "./WorkshopTypes";
import { designFashion, FASHION_DEFAULTS, type FashionStage } from "./Fashion";
import {
  COPPER_SECOND_DEFAULTS,
  designCopperSecond,
  designFashionSecond,
  FASHION_SECOND_DEFAULTS,
  type SecondStage,
} from "./Second";
import { COPPER_DEFAULTS, designCopper, type CopperStage } from "./Copper";
import { lessonFor } from "./Workshop";
import { renderDesign, type RenderOptions } from "./Visual";

const ID_RE = /^[a-z0-9][a-z0-9_-]{0,80}$/i;

const OBJ = (properties: Record<string, unknown>, required: string[] = []): Record<string, unknown> => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
});

const VARIATION_PARAMETERS = OBJ(
  {
    axes: OBJ({
      generation: { type: "number", enum: [1, 2], description: "Engine generation: 1 is the base engine, 2 is the second-generation engine. Default 2." },
      stage: { type: "string", enum: ["attempt", "corrected", "retained"], description: "Engine pass stage. Jewellery generation 1 supports attempt and corrected only." },
      temperatureC: { type: "number", description: "Fashion weather target in °C; changes body length and mass." },
      interfaceMm: { type: "number", description: "Fashion generation 1 interface width in mm." },
      revision: { type: "number", enum: [1, 2], description: "Fashion generation 2 engine revision." },
      version: { type: "number", description: "Mk number passed to the engine." },
      colorway: { type: "string", enum: ["midnight", "moss", "sand"], description: "Fashion drawing colourway." },
      finish: { type: "string", enum: ["copper", "oxidised", "brass"], description: "Jewellery drawing finish." },
      configuration: { type: "string", description: "Drawing configuration: fashion shell/capelet/gilet/full/gilet-alone; jewellery oval/round." },
    }, ["generation"]),
    parent: { type: "string", description: "Parent variant id in the same outputRoot. Omit for a base variant." },
    id: { type: "string", description: "Optional variant id (letters, digits, hyphens, underscores). Generated from identity and axes when omitted." },
    projectId: { type: "string", description: "Owning project id. Required: every saved design run and object belongs to a project." },
    outputRoot: { type: "string", description: "Directory that holds one folder per variant. Default artifacts/projects/<projectId>/product-variants." },
  },
  ["axes", "projectId"],
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const strArg = (args: Record<string, unknown>, key: string): string =>
  typeof args[key] === "string" ? args[key] : "";

const numArg = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function idHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

type AxisValue = string | number | boolean;
type AxisMap = Record<string, AxisValue>;

export interface WorkshopVariantIdentity {
  domain: DesignAttempt["domain"];
  title: string;
}

export interface WorkshopVariantRecord {
  kind: "workshop-fashion-variant" | "workshop-jewellery-variant";
  id: string;
  projectId: string;
  workflowId: string;
  creativeObjectId?: string;
  workflowItemId?: string | null;
  parent: string | null;
  identity: WorkshopVariantIdentity;
  axes: AxisMap;
  changedAxes: string[];
  axisChanges: Record<string, { from: AxisValue | null; to: AxisValue }>;
  classification: DesignAttempt["classification"];
  stage: number;
  version: number;
  generation: number;
  accepted: boolean;
  checks: { total: number; pass: number; fail: number; failures: string[]; blockingFailures: string[] };
  mass: { totalMassG: number | null; limitG: number; withinLimit: boolean | null };
  lessons: Array<{ checkId: string; id: string; title: string; principle: string }>;
  drawing: {
    view: string;
    viewLabel: string;
    variant: string;
    configuration: string;
    hash: string;
    width: number;
    height: number;
    geometry: Array<{ id: string; label: string; value: number; unit: string; source: string }>;
  };
  artifacts: { variant: string; spec: string; bom: string; mass: string; drawing: string };
  createdAt: number;
}

const FASHION_COLORWAYS = ["midnight", "moss", "sand"];
const FASHION_CONFIGURATIONS = ["shell", "capelet", "gilet", "full", "gilet-alone"];
const JEWELLERY_FINISHES = ["copper", "oxidised", "brass"];
const JEWELLERY_CONFIGURATIONS = ["oval", "round"];

function fashionDefaults(generation: 1 | 2): AxisMap {
  if (generation === 1) {
    return {
      generation: 1,
      stage: "attempt",
      version: 1,
      temperatureC: FASHION_DEFAULTS.temperatureC,
      interfaceMm: FASHION_DEFAULTS.interfaceMm,
      colorway: "midnight",
      configuration: "shell",
    };
  }
  return {
    generation: 2,
    stage: "attempt",
    version: 2,
    temperatureC: FASHION_SECOND_DEFAULTS.temperatureC,
    revision: 2,
    colorway: "midnight",
    configuration: "shell",
  };
}

function jewelleryDefaults(generation: 1 | 2): AxisMap {
  return {
    generation,
    stage: "attempt",
    version: generation,
    finish: "copper",
    configuration: "oval",
  };
}

function diffAxes(previous: AxisMap, next: AxisMap): { changedAxes: string[]; axisChanges: Record<string, { from: AxisValue | null; to: AxisValue }> } {
  const keys = [...new Set([...Object.keys(previous), ...Object.keys(next)])].sort();
  const changedAxes: string[] = [];
  const axisChanges: Record<string, { from: AxisValue | null; to: AxisValue }> = {};
  for (const key of keys) {
    if (previous[key] === next[key]) continue;
    changedAxes.push(key);
    axisChanges[key] = { from: previous[key] ?? null, to: next[key] };
  }
  return { changedAxes, axisChanges };
}

async function readParentRecord(
  io: VariantFileIo,
  root: string,
  parentId: string,
  expectedKind: WorkshopVariantRecord["kind"],
): Promise<{ ok: true; record: WorkshopVariantRecord } | { ok: false; content: string }> {
  if (!ID_RE.test(parentId)) return { ok: false, content: `"${parentId}" is not a valid parent variant id. Nothing was written.` };
  const file = io.join(root, parentId, "variant.json");
  if (!(await io.exists(file))) {
    return { ok: false, content: `Parent variant "${parentId}" does not exist in ${io.relative(root)}. Nothing was written.` };
  }
  try {
    const parsed = JSON.parse(await io.readText(file)) as WorkshopVariantRecord;
    if (parsed.kind !== expectedKind || !parsed.identity || !isRecord(parsed.axes)) {
      return { ok: false, content: `Parent variant "${parentId}" is not a ${expectedKind} record. Nothing was written.` };
    }
    return { ok: true, record: parsed };
  } catch (error) {
    return { ok: false, content: `Parent variant "${parentId}" could not be read: ${error instanceof Error ? error.message : String(error)}. Nothing was written.` };
  }
}

type ParsedAxes =
  | { ok: true; axes: AxisMap; previous: AxisMap }
  | { ok: false; content: string };

function parseFashionAxes(raw: Record<string, unknown>, parent: WorkshopVariantRecord | null): ParsedAxes {
  let generation: 1 | 2;
  if (parent) {
    generation = Number(parent.axes.generation) === 1 ? 1 : 2;
    if (raw.generation !== undefined && numArg(raw.generation) !== generation) {
      return { ok: false, content: `A child variant cannot change generation: parent is generation ${generation}. Product identity must stay the same. Nothing was written.` };
    }
  } else if (raw.generation === undefined) {
    generation = 2;
  } else {
    const parsed = numArg(raw.generation);
    if (parsed !== 1 && parsed !== 2) return { ok: false, content: "Fashion variation axis generation must be 1 or 2. Nothing was written." };
    generation = parsed;
  }

  const allowed = generation === 1
    ? new Set(["generation", "stage", "version", "temperatureC", "interfaceMm", "colorway", "configuration"])
    : new Set(["generation", "stage", "version", "temperatureC", "revision", "colorway", "configuration"]);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      return { ok: false, content: `Axis "${key}" is not available for fashion generation ${generation}. Available axes: ${[...allowed].join(", ")}. Nothing was written.` };
    }
  }

  const defaults = fashionDefaults(generation);
  const base: AxisMap = parent ? { ...(parent.axes as AxisMap) } : defaults;
  const axes: AxisMap = { ...base };
  for (const [key, value] of Object.entries(raw)) {
    if (key === "generation") continue;
    if (key === "stage") {
      if (value !== "attempt" && value !== "corrected" && value !== "retained") {
        return { ok: false, content: "Fashion variation axis stage must be attempt, corrected or retained. Nothing was written." };
      }
      axes.stage = value;
    } else if (key === "version") {
      const n = numArg(value);
      if (n === null || !Number.isInteger(n) || n < 1) return { ok: false, content: "Fashion variation axis version must be a positive integer. Nothing was written." };
      axes.version = n;
    } else if (key === "temperatureC") {
      const n = numArg(value);
      if (n === null) return { ok: false, content: "Fashion variation axis temperatureC must be a finite number. Nothing was written." };
      axes.temperatureC = n;
    } else if (key === "interfaceMm") {
      const n = numArg(value);
      if (n === null || n <= 0) return { ok: false, content: "Fashion variation axis interfaceMm must be a positive number. Nothing was written." };
      axes.interfaceMm = n;
    } else if (key === "revision") {
      const n = numArg(value);
      if (n !== 1 && n !== 2) return { ok: false, content: "Fashion variation axis revision must be 1 or 2. Nothing was written." };
      axes.revision = n;
    } else if (key === "colorway") {
      if (typeof value !== "string" || !FASHION_COLORWAYS.includes(value)) {
        return { ok: false, content: `Fashion variation axis colorway must be one of ${FASHION_COLORWAYS.join(", ")}. Nothing was written.` };
      }
      axes.colorway = value;
    } else if (key === "configuration") {
      if (typeof value !== "string" || !FASHION_CONFIGURATIONS.includes(value)) {
        return { ok: false, content: `Fashion variation axis configuration must be one of ${FASHION_CONFIGURATIONS.join(", ")}. Nothing was written.` };
      }
      axes.configuration = value;
    }
  }
  return { ok: true, axes, previous: parent ? (parent.axes as AxisMap) : defaults };
}

function parseJewelleryAxes(raw: Record<string, unknown>, parent: WorkshopVariantRecord | null): ParsedAxes {
  let generation: 1 | 2;
  if (parent) {
    generation = Number(parent.axes.generation) === 1 ? 1 : 2;
    if (raw.generation !== undefined && numArg(raw.generation) !== generation) {
      return { ok: false, content: `A child variant cannot change generation: parent is generation ${generation}. Product identity must stay the same. Nothing was written.` };
    }
  } else if (raw.generation === undefined) {
    generation = 2;
  } else {
    const parsed = numArg(raw.generation);
    if (parsed !== 1 && parsed !== 2) return { ok: false, content: "Jewellery variation axis generation must be 1 or 2. Nothing was written." };
    generation = parsed;
  }

  const allowed = new Set(["generation", "stage", "version", "finish", "configuration"]);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      return { ok: false, content: `Axis "${key}" is not available for jewellery variation. Available axes: ${[...allowed].join(", ")}. Nothing was written.` };
    }
  }

  const defaults = jewelleryDefaults(generation);
  const axes: AxisMap = { ...(parent ? (parent.axes as AxisMap) : defaults) };
  for (const [key, value] of Object.entries(raw)) {
    if (key === "generation") continue;
    if (key === "stage") {
      if (value !== "attempt" && value !== "corrected" && value !== "retained") {
        return { ok: false, content: "Jewellery variation axis stage must be attempt, corrected or retained. Nothing was written." };
      }
      if (generation === 1 && value === "retained") {
        return { ok: false, content: "Jewellery generation 1 supports attempt and corrected only; use generation 2 for retained. Nothing was written." };
      }
      axes.stage = value;
    } else if (key === "version") {
      const n = numArg(value);
      if (n === null || !Number.isInteger(n) || n < 1) return { ok: false, content: "Jewellery variation axis version must be a positive integer. Nothing was written." };
      axes.version = n;
    } else if (key === "finish") {
      if (typeof value !== "string" || !JEWELLERY_FINISHES.includes(value)) {
        return { ok: false, content: `Jewellery variation axis finish must be one of ${JEWELLERY_FINISHES.join(", ")}. Nothing was written.` };
      }
      axes.finish = value;
    } else if (key === "configuration") {
      if (typeof value !== "string" || !JEWELLERY_CONFIGURATIONS.includes(value)) {
        return { ok: false, content: `Jewellery variation axis configuration must be one of ${JEWELLERY_CONFIGURATIONS.join(", ")}. Nothing was written.` };
      }
      axes.configuration = value;
    }
  }
  return { ok: true, axes, previous: parent ? (parent.axes as AxisMap) : defaults };
}

async function runVariation(product: "fashion" | "jewellery", args: Record<string, unknown>): Promise<ToolExecutionResult> {
  const toolId = `workshop.${product}.variation`;
  const projectId = strArg(args, "projectId").trim();
  if (!projectId) {
    return { ok: false, content: "This tool belongs to a project: pass projectId. Nothing was written." };
  }
  const project = ProjectStore.getInstance().get(projectId);
  if (!project) {
    return { ok: false, content: `Project "${projectId}" does not exist. Nothing was written.` };
  }

  const kind: WorkshopVariantRecord["kind"] = product === "fashion" ? "workshop-fashion-variant" : "workshop-jewellery-variant";
  const run: ProductWorkflowTracker = startProductWorkflow({
    projectId,
    tool: toolId,
    title: `Product workflow · ${product} variation`,
    product,
  });
  run.addStep({ toolOrEngine: "ProjectStore", action: "validate project", result: { projectId, projectName: project.name } });

  const fail = (
    content: string,
    status: "failed" | "stopped" = "stopped",
    toolOrEngine = "workshop/validate",
    action = "validate variation request",
  ): ToolExecutionResult => {
    run.addStep({ toolOrEngine, action, status, reason: content });
    run.finish(status, content);
    return { ok: false, content };
  };

  if (!isRecord(args.axes)) return fail("This tool needs a structured axes object. Nothing was written.");
  const rawAxes = args.axes;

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

  let parent: WorkshopVariantRecord | null = null;
  if (parentId) {
    const found = await readParentRecord(io, root, parentId, kind);
    if (!found.ok) return fail(found.content, "stopped", "filesystem", "read parent variant");
    parent = found.record;
  }

  const parsed = product === "fashion" ? parseFashionAxes(rawAxes, parent) : parseJewelleryAxes(rawAxes, parent);
  if (!parsed.ok) return fail(parsed.content, "stopped", "workshop/validate", "parse variation axes");
  const { axes, previous } = parsed;
  const generation = axes.generation === 1 ? 1 : 2;
  const engineName =
    product === "fashion"
      ? generation === 1 ? "workshop/Fashion.ts" : "workshop/Second.ts"
      : generation === 1 ? "workshop/Copper.ts" : "workshop/Second.ts";

  let design: DesignAttempt;
  if (product === "fashion") {
    const stage = axes.stage as FashionStage | SecondStage;
    if (generation === 1) {
      design = designFashion({
        stage: stage as FashionStage,
        version: Number(axes.version),
        temperatureC: Number(axes.temperatureC),
        interfaceMm: Number(axes.interfaceMm),
      });
    } else {
      design = designFashionSecond({
        stage: stage as SecondStage,
        version: Number(axes.version),
        revision: axes.revision === 1 ? 1 : 2,
        temperatureC: Number(axes.temperatureC),
      });
    }
  } else if (generation === 1) {
    design = designCopper({
      stage: axes.stage as CopperStage,
      version: Number(axes.version),
    });
  } else {
    design = designCopperSecond({
      stage: axes.stage as SecondStage,
      version: Number(axes.version),
    });
  }
  run.addStep({
    toolOrEngine: engineName,
    action: "design variant",
    result: {
      domain: design.domain,
      title: design.title,
      generation,
      version: design.version,
      checks: { total: design.checks.length, pass: design.checks.filter((check) => check.status === "pass").length },
    },
  });

  const identity: WorkshopVariantIdentity = { domain: design.domain, title: design.title };
  if (parent) {
    if (parent.identity.domain !== identity.domain || parent.identity.title !== identity.title) {
      return fail(
        `Variant would change product identity from "${parent.identity.domain} — ${parent.identity.title}" ` +
          `to "${identity.domain} — ${identity.title}". Nothing was written.`,
        "stopped",
        engineName,
        "verify product identity",
      );
    }
  }

  const id = requestedId || `${product}-g${generation}-${idHash(`${identity.domain}|${identity.title}|${JSON.stringify(axes)}|${parentId ?? "root"}`)}`;
  if (id === parentId) return fail("A variant cannot be its own parent. Nothing was written.", "stopped", "workshop/validate", "check lineage");

  const renderOptions: RenderOptions = product === "fashion"
    ? { variant: String(axes.colorway), configuration: String(axes.configuration) }
    : { variant: String(axes.finish), configuration: String(axes.configuration) };
  const renders = renderDesign(design, renderOptions);
  const render = renders.find((entry) => entry.view === "front") ?? renders[0];
  if (!render) {
    return fail(
      "The existing drawing engine produced no drawing for this design. Nothing was written.",
      "failed",
      "workshop/Visual.ts",
      "render drawing",
    );
  }
  run.addStep({
    toolOrEngine: "workshop/Visual.ts",
    action: "render drawing",
    result: {
      view: render.view,
      configuration: render.configuration,
      hash: render.hash,
      width: render.width,
      height: render.height,
    },
  });

  const diff = diffAxes(previous, axes);
  const failures = design.checks.filter((check) => check.status === "fail");
  const totalMass = design.quantities.find((quantity) => quantity.unit === "g" && /total/i.test(quantity.id)) ?? null;
  const limitG = product === "fashion"
    ? (generation === 1 ? FASHION_DEFAULTS.maxWeightG : FASHION_SECOND_DEFAULTS.maxWeightG)
    : (generation === 1 ? COPPER_DEFAULTS.maxMassG : COPPER_SECOND_DEFAULTS.maxMassG);

  const lessons: WorkshopVariantRecord["lessons"] = [];
  const seenLessons = new Set<string>();
  for (const flaw of design.flaws) {
    const lesson = lessonFor(flaw.checkId);
    if (!lesson || seenLessons.has(lesson.id)) continue;
    seenLessons.add(lesson.id);
    lessons.push({ checkId: flaw.checkId, id: lesson.id, title: lesson.title, principle: lesson.principle });
  }

  const directory = io.join(root, id);
  const files = {
    variant: io.join(directory, "variant.json"),
    spec: io.join(directory, "spec.json"),
    bom: io.join(directory, "bom.json"),
    mass: io.join(directory, "mass.json"),
    drawing: io.join(directory, "drawing.svg"),
  };
  const artifacts: WorkshopVariantRecord["artifacts"] = {
    variant: io.relative(files.variant),
    spec: io.relative(files.spec),
    bom: io.relative(files.bom),
    mass: io.relative(files.mass),
    drawing: io.relative(files.drawing),
  };

  const bom = {
    projectId,
    workflowId: run.record.id,
    variantId: id,
    parent: parentId,
    identity,
    components: design.components.map((component) => ({
      ref: component.id,
      name: component.name,
      role: component.role,
      material: component.material,
      size: component.size,
    })),
    quantities: design.quantities,
  };
  const massDocument = {
    projectId,
    workflowId: run.record.id,
    variantId: id,
    parent: parentId,
    identity,
    totalMassG: totalMass?.value ?? null,
    limitG,
    withinLimit: totalMass ? totalMass.value <= limitG : null,
    totalQuantity: totalMass,
    massQuantities: design.quantities.filter((quantity) => quantity.unit === "g"),
  };
  const record: WorkshopVariantRecord = {
    kind,
    id,
    projectId,
    workflowId: run.record.id,
    parent: parentId,
    identity,
    axes,
    changedAxes: diff.changedAxes,
    axisChanges: diff.axisChanges,
    classification: design.classification,
    stage: design.stage,
    version: design.version,
    generation,
    accepted: design.accepted,
    checks: {
      total: design.checks.length,
      pass: design.checks.filter((check) => check.status === "pass").length,
      fail: failures.length,
      failures: failures.map((check) => check.id),
      blockingFailures: failures.filter((check) => check.blocks).map((check) => check.id),
    },
    mass: {
      totalMassG: totalMass?.value ?? null,
      limitG,
      withinLimit: totalMass ? totalMass.value <= limitG : null,
    },
    lessons,
    drawing: {
      view: render.view,
      viewLabel: render.viewLabel,
      variant: render.variant,
      configuration: render.configuration,
      hash: render.hash,
      width: render.width,
      height: render.height,
      geometry: render.geometry.map((entry) => ({ ...entry })),
    },
    artifacts,
    createdAt: Date.now(),
  };

  const fileWrites = [
    { path: files.spec, content: `${JSON.stringify({ projectId, workflowId: run.record.id, ...design }, null, 2)}\n` },
    { path: files.bom, content: `${JSON.stringify(bom, null, 2)}\n` },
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
      kind: product === "fashion" ? "garment" : "jewelry",
      name: `${identity.title} · ${id}`,
      parts: [],
      data: {
        projectId,
        workflowId: run.record.id,
        variantId: id,
        domain: identity.domain,
        parent: parentId,
        axes,
        artifacts,
        checks: record.checks,
        mass: record.mass,
      },
      source: { tool: toolId, artifactId: id, artifactRevision: 1 },
      provenance: {
        method: `${toolId} (${engineName})`,
        derivedFrom: parentId ? [parentId] : [],
      },
      checks: [
        {
          name: "design engine checks",
          ok: record.checks.fail === 0,
          detail: `${record.checks.pass}/${record.checks.total} checks pass`,
        },
      ],
    });
    objectId = object.id;
    run.addStep({
      toolOrEngine: "CreativeObjects",
      action: "save project design object",
      result: { objectId: object.id, projectId: object.projectId, kind: object.kind },
    });
  } catch (error) {
    return fail(
      `Could not save the project design object: ${error instanceof Error ? error.message : String(error)}.`,
      "failed",
      "CreativeObjects",
      "save project design object",
    );
  }

  const finished = run.finish("succeeded");
  const saved: WorkshopVariantRecord = {
    ...record,
    creativeObjectId: objectId,
    workflowItemId: finished.item?.id ?? null,
  };

  return {
    ok: true,
    content:
      `Variant ${id} (${identity.domain} — ${identity.title}), parent ${parentId ?? "none"}. ` +
      `Changed axes: ${diff.changedAxes.length ? diff.changedAxes.join(", ") : "none"}. ` +
      `${design.checks.filter((check) => check.status === "pass").length}/${design.checks.length} checks pass; ` +
      `mass ${totalMass?.value ?? "unknown"} g. Files: ${artifacts.spec}, ${artifacts.bom}, ${artifacts.mass}, ${artifacts.drawing}, ${artifacts.variant}. ` +
      `Project ${projectId}; saved object ${objectId}; workflow ${finished.record.id}.`,
    data: saved,
  };
}

const tool = (id: string, name: string, description: string, parameters: Record<string, unknown>): ToolDefinition => ({
  id,
  name,
  description,
  category: "Workshop",
  inputSchema: parameters,
  permissions: ["WRITE"],
  riskLevel: 1,
  available: true,
  executionRoute: "local:workshop-engine",
  verificationMethod: "workshop.files",
});

export const WORKSHOP_TOOLS: ToolDefinition[] = [
  tool(
    "workshop.fashion.variation",
    "Fashion Variation",
    "Run the existing fashion design engine (Fashion.ts / Second.ts) with structured variation axes and lineage. Records parent, variant id, preserved product identity (domain and title), and changed axes. Writes real spec, bill of materials, mass, drawing SVG and variant record files. Use for fashion product variants, temperature/weather changes, stage corrections, colourways and lineage.",
    VARIATION_PARAMETERS,
  ),
  tool(
    "workshop.jewellery.variation",
    "Jewellery Variation",
    "Run the existing jewellery design engine (Copper.ts / Second.ts) with structured variation axes and lineage. Records parent, variant id, preserved product identity (domain and title), and changed axes. Writes real spec, bill of materials, mass, drawing SVG and variant record files. Use for jewellery product variants, cuff/pendant stages, finishes and lineage.",
    VARIATION_PARAMETERS,
  ),
];

export const WORKSHOP_EXECUTORS: ToolExecutor[] = [
  {
    id: "workshop.fashion.variation",
    parameters: VARIATION_PARAMETERS,
    run: async (args) => runVariation("fashion", args),
  },
  {
    id: "workshop.jewellery.variation",
    parameters: VARIATION_PARAMETERS,
    run: async (args) => runVariation("jewellery", args),
  },
];

export function registerWorkshopTools(): void {
  const registry = ToolRegistry.getInstance();
  for (const definition of WORKSHOP_TOOLS) registry.register(definition);
}
