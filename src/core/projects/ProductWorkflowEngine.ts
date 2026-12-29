/**
 * ==========================================================
 * LÉLU — UNIFIED PRODUCT WORKFLOW (single entry point)
 * ==========================================================
 *
 * P7: one coordinated workflow runs the whole vest product job through the
 * EXISTING systems and records every stage in one ProductWorkflow record:
 *
 *   reference input -> interpretation -> requirements -> decomposition ->
 *   design variations -> component construction -> 3D modeling ->
 *   technical documentation -> validation -> revision -> delivery
 *
 * Real inputs and engines only:
 *   • P4 reference record/spec adapter (Reference.ts, Spec.ts, vestReference.ts)
 *   • P5 Couture block/pattern/BOM/grading/sewing/tech-pack (vestBlock.ts, sewing.ts)
 *   • P6 local engineering runtime (scripts/p6-vest-export.py with the pinned
 *     .lelu-engineering Python, output redirected with P6_OUT_DIR)
 *   • ToolDispatcher `couture.design` tech-pack + StudioStore PDF/DOCX export
 *   • ToolDispatcher `studio.revise` for the validated revision
 *
 * No silent failures: every stage records input, selected capability/tool,
 * arguments, execution status, outputs, validation, errors, retry attempts,
 * corrective action and final status. A draft is set as soon as construction
 * produces one and is NEVER cleared when delivery did not happen.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import ProjectStore from "./ProjectStore";
import {
  adoptProductWorkflowRecord,
  startProductWorkflow,
  type ProductWorkflowDeliveredArtifact,
  type ProductWorkflowFinalStatus,
  type ProductWorkflowRecord,
  type ProductWorkflowValidationCheck,
  type ProductWorkflowValidationResult,
  type ProductWorkflowTracker,
} from "./ProductWorkflow";
import { adaptReferenceToSpec, validateAdaptedSpec, type AdaptedSpec } from "./reference/Spec";
import type { ReferenceRecord } from "./reference/Reference";
import { loadVestBlockParams, verifyVestTrace } from "../couture/vestReference";
import { gradeSlimeVest, slimeVest, type VestBlockParams } from "../couture/vestBlock";
import {
  billOfMaterials,
  cuttingLayout,
  cuttingLayoutSvg,
  measureDxfPattern,
  measureSvgPattern,
  patternSheetDxf,
  patternSheetSvg,
  sewingOrder,
  techPack,
  techPackMarkdown,
} from "../couture/sewing";
import { registerCoutureTools } from "../couture/CoutureTools";
import { registerStudioTools } from "../studio/StudioTools";
import { registerWorkshopTools } from "./workshop/WorkshopTools";
import { registerFlagshipTools } from "./flagship/FlagshipTools";
import { dispatchToolCall, toolNameForModel } from "../tools/ToolDispatcher";
import StudioStore from "../studio/StudioStore";

export const P7_STAGE_ORDER = [
  "reference-input",
  "interpretation",
  "requirements",
  "decomposition",
  "design-variations",
  "component-construction",
  "3d-modeling",
  "technical-documentation",
  "validation",
  "revision",
  "delivery",
] as const;

export type P7StageId = (typeof P7_STAGE_ORDER)[number];

export const DEFAULT_VEST_RECORD_PATH = "docs/missions/universal-creative-engineering-autonomy/evidence/p4/vest-reference-record.json";
export const DEFAULT_VEST_SPEC_PATH = "docs/missions/universal-creative-engineering-autonomy/evidence/p4/vest-spec.json";
export const DEFAULT_VEST_MASK_PATH = "docs/missions/h1-58/reference/lelu-vest-mask-clean.png";
export const DEFAULT_VEST_OUTPUT_ROOT = "docs/missions/universal-creative-engineering-autonomy/evidence/p7/workflow";
export const DEFAULT_PENDANT_RECORD_PATH = "docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-reference-record.json";
export const DEFAULT_PENDANT_SPEC_PATH = "docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-spec.json";
export const DEFAULT_PENDANT_OUTPUT_ROOT = "docs/missions/universal-creative-engineering-autonomy/evidence/p8/pendant";
export const DEFAULT_PYTHON_PATH = ".lelu-engineering/shared/venv/bin/python";
export const DEFAULT_P6_SCRIPT_PATH = "scripts/p6-vest-export.py";
export const DEFAULT_PENDANT_SCRIPT_PATH = "scripts/p8-pendant-export.py";
export const DEFAULT_PENDANT_PDF_SCRIPT_PATH = "scripts/p8-pendant-pdf.py";

export type ProductWorkflowProductId = "vest" | "pendant";

export interface ProductWorkflowEngineOptions {
  /** Product id: "vest" (slime-vest) or "pendant" (eeg-pendant). Default "vest" for P7 compatibility. */
  product?: ProductWorkflowProductId;
  projectId?: string;
  projectName?: string;
  workspaceRoot?: string;
  outputRoot?: string;
  referenceRecordPath?: string;
  specPath?: string;
  maskPath?: string;
  pythonPath?: string;
  p6ScriptPath?: string;
  pendantScriptPath?: string;
  title?: string;
}

/** @deprecated P7 name kept as an alias of the product-agnostic options. */
export type VestWorkflowEngineOptions = ProductWorkflowEngineOptions;
export type VestWorkflowEngineResult = ProductWorkflowEngineResult;

export interface ProductWorkflowEngineResult {
  ok: boolean;
  record: ProductWorkflowRecord;
  runDir: string;
  manifestPath: string | null;
  recordPath: string;
  files: ProductWorkflowDeliveredArtifact[];
}

const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");

function inside(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** Minimal storage shims for running the existing browser stores in Node. */
function ensureNodeShims(): void {
  const g = globalThis as Record<string, unknown>;
  if (typeof g.window === "undefined") g.window = globalThis;
  if (typeof g.localStorage === "undefined") {
    const values: Record<string, string> = {};
    g.localStorage = {
      getItem: (key: string) => values[key] ?? null,
      setItem: (key: string, value: string) => {
        values[key] = String(value);
      },
      removeItem: (key: string) => {
        delete values[key];
      },
      clear: () => {
        for (const key of Object.keys(values)) delete values[key];
      },
      get length() {
        return Object.keys(values).length;
      },
      key: (index: number) => Object.keys(values)[index] ?? null,
    };
  }
}

let toolsRegistered = false;
function ensureTools(): void {
  ensureNodeShims();
  if (toolsRegistered) return;
  registerCoutureTools();
  registerStudioTools();
  registerWorkshopTools();
  registerFlagshipTools();
  toolsRegistered = true;
}

interface StageContext {
  product: ProductWorkflowProductId;
  workspaceRoot: string;
  runDir: string;
  projectId: string;
  recordId: string;
  record: ProductWorkflowRecord;
  tracker: ProductWorkflowTracker;
  referenceAbs: string;
  specAbs: string;
  maskAbs: string;
  pythonAbs: string;
  p6Abs: string;
  pendantScriptAbs?: string;
  reference: ReferenceRecord;
  specJson: { family?: string; flagship?: { id?: string; title?: string; params?: Record<string, unknown> }; fields?: Array<Record<string, unknown>>; productSpecification?: Record<string, any>; validation?: Record<string, unknown>; referenceId?: string };
  maskFromInput: boolean;
}

interface WorkflowState {
  params?: VestBlockParams;
  pendant?: Record<string, any>;
  traceCheck?: { ok: boolean; details: string[] };
  adapted?: AdaptedSpec;
  pattern?: ReturnType<typeof slimeVest>;
  documentId?: string;
  documentRev?: number;
  revision?: number;
  exports: Array<{ format: string; file: string; bytes: number; sha256: string; verificationOk: boolean; checks?: unknown }>;
  p6Summary?: Record<string, unknown>;
  validationChecksums?: Array<{ path: string; sha256: string; bytes: number }>;
  validationPassed?: number;
  validationTotal?: number;
  draftArtifacts: string[];
  deliveryFailed: boolean;
  failureReason?: string;
  skipped: boolean;
}

interface StageAttemptResult {
  outputs?: unknown;
  artifacts?: string[];
  validation: ProductWorkflowValidationResult;
  errors?: string[];
}

interface StageDefinition {
  id: P7StageId;
  name: string;
  title: string;
  maxAttempts?: number;
  begin: (ctx: StageContext, state: WorkflowState) => { input: unknown; capability: string; tool: string; arguments: unknown };
  run: (ctx: StageContext, state: WorkflowState, attempt: number) => Promise<StageAttemptResult>;
}

const checks = (items: Array<{ name: string; ok: boolean; detail?: string }>): ProductWorkflowValidationResult => {
  const list: ProductWorkflowValidationCheck[] = items;
  const failed = list.filter((item) => !item.ok);
  return {
    ok: failed.length === 0,
    checks: list,
    ...(failed.length ? { reason: failed.map((item) => `${item.name}: ${item.detail ?? "failed"}`).join("; ") } : {}),
  };
};

function toRecordPath(ctx: { workspaceRoot: string }, abs: string): string {
  if (inside(ctx.workspaceRoot, abs)) return path.relative(ctx.workspaceRoot, abs).split(path.sep).join("/");
  return abs;
}

function writeRunArtifact(
  ctx: StageContext,
  state: WorkflowState,
  relName: string,
  content: string | Uint8Array,
): string {
  const abs = path.join(ctx.runDir, relName);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content);
  const recordPath = toRecordPath(ctx, abs);
  if (!state.draftArtifacts.includes(recordPath) && relName.startsWith("deliverables/")) state.draftArtifacts.push(recordPath);
  if (!ctx.tracker.record.artifacts.includes(recordPath)) ctx.tracker.addArtifact(recordPath);
  return recordPath;
}

function runJson(ctx: StageContext, runId: string, name: string, body: Record<string, unknown>): string {
  const kind = ctx.product === "pendant" ? `p8-pendant-${name}` : `p7-vest-${name}`;
  const payload = ctx.product === "pendant"
    ? { kind, runId, projectId: ctx.projectId, product: "eeg-pendant", ...body }
    : { kind, runId, projectId: ctx.projectId, ...body };
  return JSON.stringify(payload, null, 2) + "\n";
}

function stageOfArtifact(record: ProductWorkflowRecord, artifactPath: string): string | undefined {
  return record.stages?.find((stage) => stage.artifacts?.includes(artifactPath))?.id;
}

const STAGES: StageDefinition[] = [
  {
    id: "reference-input",
    name: "reference_input",
    title: "Reference input — read the P4 vest record and spec",
    begin: (ctx) => ({
      input: { recordPath: ctx.referenceAbs, specPath: ctx.specAbs, maskPath: ctx.maskAbs, family: "slime-vest" },
      capability: "P4 reference adapter (Reference.ts, Spec.ts)",
      tool: "reference.read",
      arguments: { recordPath: toRecordPath(ctx, ctx.referenceAbs), specPath: toRecordPath(ctx, ctx.specAbs) },
    }),
    run: async (ctx, state) => {
      const recordBytes = readFileSync(ctx.referenceAbs);
      const specBytes = readFileSync(ctx.specAbs);
      const record = JSON.parse(recordBytes.toString("utf8")) as ReferenceRecord;
      const spec = JSON.parse(specBytes.toString("utf8")) as StageContext["specJson"];
      const recordCopy = writeRunArtifact(ctx, state, "inputs/vest-reference-record.json", recordBytes);
      const specCopy = writeRunArtifact(ctx, state, "inputs/vest-spec.json", specBytes);
      const pack = record.referencePack;
      const validation = checks([
        { name: "record kind is reference-record", ok: record.kind === "reference-record", detail: String(record.kind) },
        { name: "record family is slime-vest", ok: record.family === "slime-vest", detail: String(record.family) },
        { name: "reference pack has 10 vest views", ok: pack?.imageCount === 10 && pack.images?.length === 10, detail: `imageCount=${String(pack?.imageCount)} images=${String(pack?.images?.length)}` },
        { name: "reference pack keeps 5 base pages excluded", ok: pack?.excludedImageCount === 5 && pack?.excludedImages?.length === 5, detail: `excluded=${String(pack?.excludedImageCount)} excludedImages=${String(pack?.excludedImages?.length)}` },
        { name: "support files count is 11", ok: record.supportFiles?.length === 11, detail: String(record.supportFiles?.length) },
        { name: "record chest width is stated", ok: typeof record.stated?.chestWidthMm?.value === "number", detail: String(record.stated?.chestWidthMm?.value) },
        { name: "spec family is slime-vest", ok: spec.family === "slime-vest", detail: String(spec.family) },
        { name: "spec referenceId matches record", ok: (spec as { referenceId?: string }).referenceId === record.id, detail: `${String((spec as { referenceId?: string }).referenceId)} vs ${record.id}` },
      ]);
      const detail = `read record ${record.id} (${record.referencePack?.imageCount ?? 0} views, ${record.referencePack?.excludedImageCount ?? 0} excluded base pages), spec ${spec.flagship?.id ?? "?"} v1.`;
      return {
        outputs: {
          summary: detail,
          record: {
            id: record.id,
            family: record.family,
            createdAt: record.createdAt,
            statedChestWidthMm: record.stated?.chestWidthMm?.value ?? null,
            measuredSilhouetteHeightMm: record.measured?.silhouetteHeightMm?.value ?? null,
            openingCount: record.measured?.openingCount?.value ?? null,
            supportFiles: record.supportFiles?.length ?? 0,
            referencePack: { imageCount: pack?.imageCount ?? 0, excludedImageCount: pack?.excludedImageCount ?? 0 },
            sha256: sha256(recordBytes),
            copy: recordCopy,
          },
          spec: {
            family: spec.family,
            flagshipId: spec.flagship?.id,
            title: spec.flagship?.title,
            sha256: sha256(specBytes),
            copy: specCopy,
          },
        },
        artifacts: [recordCopy, specCopy],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "reference input validation failed"],
      };
    },
  },
  {
    id: "interpretation",
    name: "interpretation",
    title: "Interpretation — trace the mask and derive the vest block parameters",
    begin: () => ({
      input: { referenceRecord: "inputs/vest-reference-record.json", spec: "inputs/vest-spec.json", mask: "resolved from record support files" },
      capability: "P4 vest reference interpretation (vestReference.ts: loadVestBlockParams / verifyVestTrace)",
      tool: "vestBlock.loadParams",
      arguments: { recordPath: "inputs/vest-reference-record.json", specPath: "inputs/vest-spec.json" },
    }),
    run: async (ctx, state) => {
      const params = loadVestBlockParams(ctx.referenceAbs, ctx.specAbs, ctx.maskAbs);
      const traceCheck = verifyVestTrace(params);
      state.params = params;
      state.traceCheck = traceCheck;
      const file = writeRunArtifact(ctx, state, "vest-block-params.json", runJson(ctx, ctx.recordId, "vest-block-params", { params, traceCheck }));
      const validation = checks([
        { name: "mask trace verified", ok: traceCheck.ok, detail: traceCheck.details.join("; ") || "all trace checks passed" },
        { name: "record unknown fields stay unknown", ok: ["vestDepthMm", "wallThicknessMm", "backOpeningCount", "backArcMm"].every((name) => (ctx.reference.unknown as Record<string, { value: unknown }>)[name]?.value === null), detail: "unknowns remain null and use explicit chosen defaults in the block params" },
        { name: "chest width interpreted", ok: params.chestWidthMm === 405, detail: `${params.chestWidthMm} mm` },
        { name: "opening count traced", ok: params.openingCount === params.trace.openings.length && params.openingCount > 0, detail: `${params.openingCount} openings` },
      ]);
      return {
        outputs: {
          chestWidthMm: params.chestWidthMm,
          vestLengthMm: params.vestLengthMm,
          openingCount: params.openingCount,
          openingMinAreaPx: params.openingMinAreaPx,
          trace: { openings: params.trace.openings.length, anchorSpanPx: params.mask.anchorSpanPx, anchorRowY: params.mask.anchorRowY, silhouetteWidthPx: params.mask.silhouetteWidthPx, silhouetteHeightPx: params.mask.silhouetteHeightPx },
          unknownChoices: params.choices ?? null,
          traceCheck,
          provenance: params.provenance ?? null,
        },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "interpretation validation failed"],
      };
    },
  },
  {
    id: "requirements",
    name: "requirements",
    title: "Requirements — adapt the reference record to the product spec",
    begin: (ctx) => ({
      input: { record: "inputs/vest-reference-record.json", family: "slime-vest", recordId: ctx.reference.id },
      capability: "P4 Spec adapter (Spec.ts: adaptReferenceToSpec / validateAdaptedSpec)",
      tool: "reference.adapt-spec",
      arguments: { recordId: ctx.reference.id, family: "slime-vest", strict: true },
    }),
    run: async (ctx, state) => {
      const adapted = adaptReferenceToSpec(ctx.reference, "slime-vest");
      const validationResults = validateAdaptedSpec(adapted, ctx.reference);
      state.adapted = adapted;
      const fieldLines = adapted.fields.map((field) => ({ field: field.field, value: field.value, referenceField: field.referenceField ?? null, note: field.note }));
      const summary =
        `Spec ${adapted.flagship.id} v${adapted.flagship.version}: ${adapted.fields.length} fields adapted from ${ctx.reference.id}; ` +
        `${adapted.validation.ok && validationResults.ok ? "validation passed" : "validation refused"}.`;
      const file = writeRunArtifact(
        ctx,
        state,
        "requirements.json",
        runJson(ctx, ctx.recordId, "requirements", {
          summary,
          referenceId: ctx.reference.id,
          flagship: { id: adapted.flagship.id, title: adapted.flagship.title, version: adapted.flagship.version, params: adapted.flagship.params },
          fields: fieldLines,
          validation: validationResults,
        }),
      );
      const validation = checks([
        { name: "adapted spec validation passed", ok: adapted.validation.ok && validationResults.ok, detail: validationResults.issues.map((issue) => issue.problem).join("; ") || "no issues" },
        { name: "requirements carry explicit field notes", ok: adapted.fields.length > 0 && adapted.fields.every((field) => field.note.trim().length > 0), detail: `${adapted.fields.length} fields` },
        { name: "flagship product is LÉLU Slime Vest", ok: adapted.flagship.id === "slime-vest", detail: `${adapted.flagship.id} — ${adapted.flagship.title}` },
      ]);
      return {
        outputs: {
          summary,
          flagshipId: adapted.flagship.id,
          title: adapted.flagship.title,
          version: adapted.flagship.version,
          fields: fieldLines.length,
          chosenDefaults: fieldLines.filter((line) => line.note.toLowerCase().includes("default") || line.note.toLowerCase().includes("chosen")).length,
          requirementsFile: file,
        },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "requirements validation failed"],
      };
    },
  },
  {
    id: "decomposition",
    name: "decomposition",
    title: "Decomposition — plan stages, components and tools",
    begin: (ctx) => ({
      input: { requirements: "requirements.json", stageOrder: [...P7_STAGE_ORDER], projectId: ctx.projectId },
      capability: "ProductWorkflow decomposition plan (same ProductWorkflow record, no second orchestrator)",
      tool: "workflow.decompose",
      arguments: { stages: [...P7_STAGE_ORDER] },
    }),
    run: async (ctx, state) => {
      const plan = {
        stages: [...P7_STAGE_ORDER],
        components: [
          "front panels (left + right with traced openings)",
          "back panel (single cut with back openings)",
          "trim and binding pieces",
          "hardware and closures",
          "material system (gel, lining, trim)",
        ],
        transitions: [
          { from: "component-construction", to: "3d-modeling", passes: "pattern + vestParams -> P6 local runtime D58 source model" },
          { from: "3d-modeling", to: "technical-documentation", passes: "exports + validation summary -> couture.design tech-pack" },
          { from: "technical-documentation", to: "validation", passes: "PDF/DOCX/document id -> disk read-back" },
          { from: "validation", to: "revision", passes: "validation checks -> studio.revise validation block" },
        ],
        tools: [
          { stage: "component-construction", tool: "P5 Couture slimeVest + patternSheetSvg/Dxf + billOfMaterials + sewingOrder + techPack", capability: "fashion/couture" },
          { stage: "3d-modeling", tool: "P6 local engineering runtime (scripts/p6-vest-export.py)", capability: "engineering/local-runtime" },
          { stage: "technical-documentation", tool: "couture.design action=tech-pack -> StudioStore PDF/DOCX exports", capability: "fashion/couture+studio" },
          { stage: "revision", tool: "studio.revise action=addBlock -> StudioStore PDF/DOCX exports", capability: "studio/creative" },
        ],
      };
      const summary = `Decomposed the vest job into ${plan.stages.length} stages and ${plan.components.length} component groups across Couture, engineering and Studio tools.`;
      const file = writeRunArtifact(ctx, state, "decomposition.json", runJson(ctx, ctx.recordId, "decomposition", { summary, plan }));
      const validation = checks([
        { name: "all workflow stages planned", ok: plan.stages.length === P7_STAGE_ORDER.length, detail: `${plan.stages.length} stages` },
        { name: "stage order starts with reference input and ends with delivery", ok: plan.stages[0] === "reference-input" && plan.stages[plan.stages.length - 1] === "delivery", detail: `${plan.stages[0]} -> ${plan.stages[plan.stages.length - 1]}` },
        { name: "tool plan covers P5, P6 and Studio", ok: plan.tools.length >= 3, detail: plan.tools.map((tool) => tool.tool).join(" | ") },
        { name: "component groups listed", ok: plan.components.length >= 4, detail: `${plan.components.length} groups` },
      ]);
      return {
        outputs: { summary, stages: plan.stages, components: plan.components, tools: plan.tools, planFile: file },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "decomposition validation failed"],
      };
    },
  },
  {
    id: "design-variations",
    name: "design_variations",
    title: "Design variations — grade the vest block S/M/L",
    begin: () => ({
      input: { blockParams: "vest-block-params.json", variants: ["S", "M", "L"] },
      capability: "P5 Couture grading (vestBlock.ts: gradeSlimeVest)",
      tool: "vestBlock.grade",
      arguments: { sizes: ["S", "M", "L"], chestStepMm: 20 },
    }),
    run: async (ctx, state) => {
      if (!state.params) throw new Error("block params are missing: interpretation stage did not complete");
      const graded = gradeSlimeVest(state.params);
      const rows = graded.rows.map((row) => ({
        size: row.size,
        chestWidthMm: row.chestWidthMm,
        frontCombinedWidthMm: row.frontCombinedWidthMm,
        backWidthMm: row.backWidthMm,
        pieces: row.pattern.pieces.length,
        checksPass: row.pattern.checks.filter((check) => check.ok).length,
        checksTotal: row.pattern.checks.length,
        ok: row.ok,
        failed: row.failed,
      }));
      const chosen = rows.find((row) => Math.abs(row.chestWidthMm - (state.params as VestBlockParams).chestWidthMm) < 0.001) ?? rows[1];
      const file = writeRunArtifact(
        ctx,
        state,
        "design-variations.json",
        runJson(ctx, ctx.recordId, "design-variations", {
          note: graded.note,
          baseChestWidthMm: graded.baseChestWidthMm,
          selected: chosen.size,
          variants: rows,
        }),
      );
      const validation = checks([
        { name: "three graded variations drafted", ok: rows.length === 3, detail: rows.map((row) => row.size).join("/") },
        { name: "every graded variation passes its checks", ok: rows.every((row) => row.ok && row.failed.length === 0), detail: rows.map((row) => `${row.size}: ${row.checksPass}/${row.checksTotal}`).join(", ") },
        { name: "selected size is M at the accepted chest width", ok: chosen.size === "M" && chosen.chestWidthMm === 405, detail: `${chosen.size} @ ${chosen.chestWidthMm} mm` },
        { name: "chest grade step is 20 mm", ok: rows[1].chestWidthMm - rows[0].chestWidthMm === 20 && rows[2].chestWidthMm - rows[1].chestWidthMm === 20, detail: rows.map((row) => row.chestWidthMm).join(" / ") },
      ]);
      return {
        outputs: { selected: chosen.size, selectedChestWidthMm: chosen.chestWidthMm, variants: rows, note: graded.note },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "design variations validation failed"],
      };
    },
  },
  {
    id: "component-construction",
    name: "component_construction",
    title: "Component construction — pattern, BOM, layouts, sewing order and tech pack source",
    begin: () => ({
      input: { blockParams: "vest-block-params.json", selectedSize: "M" },
      capability: "P5 Couture construction (slimeVest, patternSheetSvg/Dxf, billOfMaterials, cuttingLayout, sewingOrder, techPack)",
      tool: "couture.slimeVest",
      arguments: { size: "M", garment: "slime-vest" },
    }),
    run: async (ctx, state) => {
      if (!state.params) throw new Error("block params are missing: interpretation stage did not complete");
      const params = state.params;
      const pattern = slimeVest(params, { size: "M" });
      state.pattern = pattern;
      const sheet = patternSheetSvg(pattern);
      const dxf = patternSheetDxf(pattern);
      const svgPath = writeRunArtifact(ctx, state, "deliverables/vest-pattern-true-scale.svg", sheet.svg);
      const dxfPath = writeRunArtifact(ctx, state, "deliverables/vest-pattern-true-scale.dxf", dxf.dxf);

      const pieces = pattern.pieces.map((piece) => ({
        id: piece.id,
        name: piece.name,
        label: piece.label,
        fabric: piece.fabric,
        cut: piece.cut,
        onFold: piece.onFold,
        seamAllowanceMm: piece.seamAllowance,
        areaMm2: piece.areaMm2,
        openingCuts: (piece.cutouts ?? []).map((cutout) => ({ id: cutout.id, openingId: cutout.openingId, areaMm2: cutout.areaMm2, points: cutout.points.length })),
      }));
      const layouts = cuttingLayout([pattern]);
      const bom = billOfMaterials([pattern], layouts);
      const steps = sewingOrder(pattern);
      const graded = gradeSlimeVest(params);
      const tp = techPack([pattern], { title: "Slime Vest", reference: "reference-vest-h1-58" });

      const pieceFile = writeRunArtifact(ctx, state, "deliverables/pieces.json", runJson(ctx, ctx.recordId, "pieces", { count: pieces.length, pieces }));
      const layoutFile = writeRunArtifact(
        ctx,
        state,
        "deliverables/cutting-layout.json",
        runJson(ctx, ctx.recordId, "cutting-layout", {
          layouts: layouts.map((layout) => ({ fabric: layout.fabric, widthMm: layout.widthMm, lengthMm: layout.lengthMm, utilisation: layout.utilisation, placements: layout.placements.length })),
        }),
      );
      const layoutSvgPaths: string[] = [];
      for (const layout of layouts) {
        layoutSvgPaths.push(writeRunArtifact(ctx, state, `deliverables/cutting-layout-${layout.fabric}.svg`, cuttingLayoutSvg(layout)));
      }
      const bomFile = writeRunArtifact(ctx, state, "deliverables/bom.json", runJson(ctx, ctx.recordId, "bom", { count: bom.length, lines: bom }));
      const sewingFile = writeRunArtifact(ctx, state, "deliverables/sewing-order.json", runJson(ctx, ctx.recordId, "sewing-order", { count: steps.length, steps }));
      const seamDetails = pattern.checks.map((check) => ({ name: check.name, ok: check.ok, detail: check.detail }));
      const seamFile = writeRunArtifact(
        ctx,
        state,
        "deliverables/seam-checks.json",
        runJson(ctx, ctx.recordId, "seam-checks", {
          checksPass: pattern.checks.filter((check) => check.ok).length,
          checksTotal: pattern.checks.length,
          failed: pattern.checks.filter((check) => !check.ok),
          checks: seamDetails,
          seams: pattern.seams.map((seam) => ({ id: seam.id, type: seam.type, allowanceMm: seam.allowanceMm, description: seam.description })),
        }),
      );
      const gradingRows = graded.rows.map((row) => ({
        size: row.size,
        chestWidthMm: row.chestWidthMm,
        frontCombinedWidthMm: row.frontCombinedWidthMm,
        backWidthMm: row.backWidthMm,
        ok: row.ok,
        checksPass: row.pattern.checks.filter((check) => check.ok).length,
        checksTotal: row.pattern.checks.length,
      }));
      const gradingFile = writeRunArtifact(ctx, state, "deliverables/grading.json", runJson(ctx, ctx.recordId, "grading", { note: graded.note, rows: gradingRows }));
      const techPackMd = `${techPackMarkdown(tp)}\n\n---\nP7 unified workflow run ${ctx.recordId} · project ${ctx.projectId}\nSize M · ${pattern.pieces.length} pattern pieces · ${bom.length} BOM lines · ${steps.length} sewing steps\n`;
      const techPackFile = writeRunArtifact(ctx, state, "deliverables/tech-pack.md", techPackMd);

      const artifacts = [svgPath, dxfPath, pieceFile, layoutFile, ...layoutSvgPaths, bomFile, sewingFile, seamFile, gradingFile, techPackFile];
      const validation = checks([
        { name: "pattern checks all pass", ok: pattern.checks.every((check) => check.ok), detail: `${pattern.checks.filter((check) => check.ok).length}/${pattern.checks.length}` },
        { name: "pattern pieces constructed", ok: pattern.pieces.length > 0 && pieces.length === pattern.pieces.length, detail: `${pieces.length} pieces` },
        { name: "bill of materials built", ok: bom.length > 0, detail: `${bom.length} lines` },
        { name: "sewing order built", ok: steps.length > 0, detail: `${steps.length} steps` },
        { name: "cutting layouts written for every fabric", ok: layouts.length > 0 && layoutSvgPaths.length === layouts.length, detail: layouts.map((layout) => `${layout.fabric}: ${layout.widthMm}×${layout.lengthMm} mm`).join(", ") },
        { name: "grading rows all pass", ok: gradingRows.length === 3 && graded.rows.every((row) => row.ok), detail: gradingRows.map((row) => `${row.size} ${row.chestWidthMm} mm`).join(", ") },
        { name: "true-scale pattern sheet written", ok: sheet.svg.length > 0 && dxf.dxf.length > 0, detail: `SVG ${sheet.svg.length} bytes, DXF ${dxf.dxf.length} bytes` },
      ]);

      ctx.tracker.setDraft({
        createdAt: Date.now(),
        version: 1,
        summary: {
          stage: "component-construction",
          pieces: pieces.length,
          bomLines: bom.length,
          sewingSteps: steps.length,
          techPackReady: false,
          checksPass: pattern.checks.filter((check) => check.ok).length,
          checksTotal: pattern.checks.length,
        },
        artifacts: [...artifacts],
        status: "draft",
        retained: true,
      });

      return {
        outputs: {
          pieces: pieces.length,
          bomLines: bom.length,
          sewingSteps: steps.length,
          layouts: layouts.map((layout) => ({ fabric: layout.fabric, widthMm: layout.widthMm, lengthMm: layout.lengthMm, utilisation: layout.utilisation })),
          checksPass: pattern.checks.filter((check) => check.ok).length,
          checksTotal: pattern.checks.length,
          grading: gradingRows,
          files: artifacts,
        },
        artifacts,
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "component construction validation failed"],
      };
    },
  },
  {
    id: "3d-modeling",
    name: "3d_modeling",
    title: "3D modeling — run the P6 local engineering runtime",
    begin: (ctx) => ({
      input: { sourceModel: "docs/missions/h1-59/evidence/step8d58/vest-body-d58.stl", pattern: "deliverables/vest-pattern-true-scale.svg", runtime: ".lelu-engineering/shared/venv/bin/python" },
      capability: "P6 local engineering runtime (engineering/bin/lelu-eng + scripts/p6-vest-export.py)",
      tool: "p6.vest-export",
      arguments: { script: toRecordPath(ctx, ctx.p6Abs), python: toRecordPath(ctx, ctx.pythonAbs), env: { P6_OUT_DIR: toRecordPath(ctx, ctx.runDir) } },
    }),
    maxAttempts: 2,
    run: async (ctx, state, attempt) => {
      mkdirSync(path.join(ctx.runDir, "run-logs"), { recursive: true });
      const logName = `run-logs/p6-export-attempt-${attempt}.txt`;
      const args = [ctx.p6Abs];
      const env = { ...process.env, P6_OUT_DIR: ctx.runDir };
      const started = Date.now();
      const result = spawnSync(ctx.pythonAbs, args, {
        cwd: ctx.workspaceRoot,
        env,
        encoding: "utf8",
        timeout: 240_000,
        maxBuffer: 32 * 1024 * 1024,
      });
      const durationMs = Date.now() - started;
      const exitCode = typeof result.status === "number" ? result.status : -1;
      const logText = [
        `# P7 unified workflow run ${ctx.recordId} · project ${ctx.projectId} · attempt ${attempt}`,
        `# command: ${toRecordPath(ctx, ctx.pythonAbs)} ${toRecordPath(ctx, ctx.p6Abs)}`,
        `# env: P6_OUT_DIR=${ctx.runDir}`,
        `# exitCode=${exitCode} signal=${String(result.signal ?? "")} durationMs=${durationMs}`,
        result.error ? `# spawn error: ${result.error.message}` : "",
        "--- stdout ---",
        result.stdout ?? "",
        "--- stderr ---",
        result.stderr ?? "",
        "",
      ].filter(Boolean).join("\n");
      const logPath = writeRunArtifact(ctx, state, logName, logText);

      const summaryAbs = path.join(ctx.runDir, "exports-summary.json");
      let summary: Record<string, any> | null = null;
      if (existsSync(summaryAbs)) {
        try {
          summary = JSON.parse(readFileSync(summaryAbs, "utf8")) as Record<string, any>;
          state.p6Summary = summary;
        } catch {
          summary = null;
        }
      }
      const expectedFiles = ["vest-d58.stl", "vest-d58.glb", "vest-d58.step", "vest-pattern-true-scale.svg", "vest-pattern-true-scale.dxf", "vest-pattern-true-scale.pdf", "exports-summary.json"];
      const present = expectedFiles.filter((file) => existsSync(path.join(ctx.runDir, file)));
      const missing = expectedFiles.filter((file) => !present.includes(file));
      const artifactPaths: string[] = [];
      for (const file of present) {
        const recordPath = toRecordPath(ctx, path.join(ctx.runDir, file));
        if (!ctx.tracker.record.artifacts.includes(recordPath)) ctx.tracker.addArtifact(recordPath);
        artifactPaths.push(recordPath);
      }
      artifactPaths.push(logPath);

      const stl = summary?.stl;
      const glb = summary?.glb;
      const step = summary?.step;
      const patternPdf = summary?.pattern?.pdf;
      const pageMm = Array.isArray(patternPdf?.page_mm) ? patternPdf.page_mm as number[] : [];
      const validation = checks([
        { name: "P6 runtime exited 0", ok: exitCode === 0 && !result.error, detail: result.error?.message ?? `exitCode=${exitCode} in ${durationMs} ms` },
        { name: "all P6 export files exist", ok: missing.length === 0, detail: missing.length ? `missing: ${missing.join(", ")}` : expectedFiles.join(", ") },
        { name: "exports-summary kind is p6-vest-exports", ok: summary?.kind === "p6-vest-exports", detail: String(summary?.kind) },
        { name: "STL matches H1-59 D58 byte-for-byte", ok: stl?.matches_h1_59_d58 === true && stl?.health?.triangles === 347_246, detail: `${String(stl?.health?.triangles)} triangles, matches=${String(stl?.matches_h1_59_d58)}` },
        { name: "STL mesh is manifold genus 30", ok: stl?.health?.manifold === true && stl?.health?.genus === 30, detail: `manifold=${String(stl?.health?.manifold)} genus=${String(stl?.health?.genus)}` },
        { name: "GLB keeps 347,246 triangles genus 30 manifold", ok: glb?.health?.triangles === 347_246 && glb?.health?.genus === 30 && glb?.health?.manifold === true, detail: `${String(glb?.health?.triangles)} triangles genus ${String(glb?.health?.genus)}` },
        { name: "STEP header and read-back pass in OCCT", ok: step?.header_ok === true && step?.read_back_ok === true, detail: `${String(step?.schema)} ${String(step?.units)} ${String(step?.faces)} faces` },
        { name: "pattern PDF is one page at 1500 × 1694 mm", ok: patternPdf?.pages === 1 && pageMm.length === 2 && Math.abs(pageMm[0] - 1500) <= 1 && Math.abs(pageMm[1] - 1694) <= 1, detail: JSON.stringify(pageMm) },
      ]);
      const outputs = {
        exitCode,
        runtime: summary?.runtime ?? toRecordPath(ctx, ctx.pythonAbs),
        durationMs,
        triangles: stl?.health?.triangles ?? null,
        genus: stl?.health?.genus ?? null,
        manifold: stl?.health?.manifold ?? null,
        stl: { bytes: stl?.bytes ?? null, sha256: stl?.sha256 ?? null, matchesH159D58: stl?.matches_h1_59_d58 ?? false },
        glb: { bytes: glb?.bytes ?? null, sha256: glb?.sha256 ?? null, triangles: glb?.health?.triangles ?? null },
        step: { bytes: step?.bytes ?? null, sha256: step?.sha256 ?? null, faces: step?.faces ?? null, readBackOk: step?.read_back_ok ?? false },
        patternPdf: { bytes: patternPdf?.bytes ?? null, pages: patternPdf?.pages ?? null, pageMm },
        files: artifactPaths,
      };
      return {
        outputs,
        artifacts: artifactPaths,
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "3D modeling validation failed"],
      };
    },
  },
  {
    id: "technical-documentation",
    name: "technical_documentation",
    title: "Technical documentation — couture.design tech pack and Studio PDF/DOCX exports",
    begin: (ctx) => ({
      input: { blockParams: "vest-block-params.json", garment: "slime-vest", size: "M", reference: "reference-vest-h1-58" },
      capability: "ToolDispatcher couture.design action=tech-pack + StudioStore export (PDF/DOCX)",
      tool: "couture.design",
      arguments: { action: "tech-pack", garments: ["slime-vest"], size: "M", reference: "reference-vest-h1-58", name: "Slime Vest", projectId: ctx.projectId },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      if (!state.params) throw new Error("block params are missing: interpretation stage did not complete");
      ensureTools();
      const projectExists = Boolean(ProjectStore.getInstance().get(ctx.projectId));
      const toolArgs: Record<string, unknown> = {
        action: "tech-pack",
        garments: ["slime-vest"],
        size: "M",
        reference: "reference-vest-h1-58",
        name: "Slime Vest",
        vestParams: state.params,
        ...(projectExists ? { projectId: ctx.projectId } : {}),
      };
      const result = await dispatchToolCall(
        {
          id: `p7-doc-${ctx.recordId}`,
          name: toolNameForModel("couture.design"),
          arguments: toolArgs,
        },
        ctx.recordId,
        { request: { prompt: "P7 unified workflow technical documentation for the Slime Vest", timestamp: Date.now() } } as never,
        { path: "direct" },
      );
      const data = (result.data ?? {}) as {
        files?: Array<{ name: string; mime: string; content: string }>;
        techPack?: { checks?: { ok?: number; total?: number; failed?: string[] }; bom?: unknown[]; layouts?: unknown[]; garments?: string[]; size?: string };
        document?: { id?: string; rev?: number; exports?: Array<{ format?: string; ok?: boolean; size?: number; sha256?: string }> };
      };
      const toolFiles = Array.isArray(data.files) ? data.files : [];
      const toolArtifacts: string[] = [];
      for (const file of toolFiles) {
        const safeName = path.basename(file.name);
        toolArtifacts.push(writeRunArtifact(ctx, state, `couture-tool/${safeName}`, file.content));
      }
      const docId = data.document?.id;
      const docRev = data.document?.rev ?? (docId ? StudioStore.getInstance().latest(StudioStore.getInstance().get(docId)!).rev : undefined);
      const exports: WorkflowState["exports"] = [];
      const exportArtifacts: string[] = [];
      if (docId) {
        state.documentId = docId;
        state.documentRev = docRev;
        const studio = StudioStore.getInstance();
        for (const format of ["pdf", "docx"] as const) {
          const exported = await studio.export(docId, format, docRev);
          if (exported.ok) {
            const fileName = format === "pdf" ? "deliverables/vest-tech-pack.pdf" : "deliverables/vest-tech-pack.docx";
            const recordPath = writeRunArtifact(ctx, state, fileName, exported.result.bytes);
            exportArtifacts.push(recordPath);
            exports.push({
              format,
              file: recordPath,
              bytes: exported.result.size,
              sha256: exported.result.sha256,
              verificationOk: exported.result.verification.ok,
              checks: exported.result.verification.checks,
            });
          } else {
            exports.push({ format, file: "", bytes: 0, sha256: "", verificationOk: false });
          }
        }
      }
      state.exports = exports;
      const docFile = writeRunArtifact(
        ctx,
        state,
        "technical-documentation.json",
        runJson(ctx, ctx.recordId, "technical-documentation", {
          tool: "couture.design",
          arguments: { action: "tech-pack", garments: ["slime-vest"], size: "M", reference: "reference-vest-h1-58", name: "Slime Vest", projectIdUsed: projectExists ? ctx.projectId : null },
          result: { ok: result.ok, content: result.content },
          techPack: data.techPack ?? null,
          document: { id: docId ?? null, rev: docRev ?? null, raw: data.document ?? null },
          exports,
          toolFiles: toolFiles.map((file) => ({ name: file.name, mime: file.mime, bytes: file.content.length })),
        }),
      );
      const techPackArtifacts = [...toolArtifacts, ...exportArtifacts, docFile];
      if (state.params && ctx.tracker.record.draft) {
        ctx.tracker.setDraft({
          ...ctx.tracker.record.draft,
          summary: {
            ...(typeof ctx.tracker.record.draft.summary === "object" && ctx.tracker.record.draft.summary ? ctx.tracker.record.draft.summary : {}),
            techPackReady: Boolean(docId),
            documentId: docId ?? null,
            documentRevision: docRev ?? null,
          },
          artifacts: [...new Set([...ctx.tracker.record.draft.artifacts, ...exportArtifacts])],
          status: "draft",
          retained: true,
        });
      }
      const failedChecks = data.techPack?.checks?.failed ?? [];
      const validation = checks([
        { name: "couture.design tech-pack tool call succeeded", ok: result.ok, detail: result.ok ? result.content.slice(0, 180) : result.content },
        { name: "tech-pack checks have no failures", ok: failedChecks.length === 0, detail: failedChecks.length ? failedChecks.join("; ") : `${String(data.techPack?.checks?.ok ?? "?")}/${String(data.techPack?.checks?.total ?? "?")} passed` },
        { name: "tech-pack tool returned files", ok: toolFiles.length > 0, detail: `${toolFiles.length} files` },
        { name: "Studio document created with revision", ok: Boolean(docId) && typeof docRev === "number", detail: `${String(docId)} r${String(docRev)}` },
        { name: "PDF and DOCX exports verified", ok: exports.length === 2 && exports.every((entry) => entry.verificationOk && entry.bytes > 0), detail: exports.map((entry) => `${entry.format}:${entry.verificationOk ? "ok" : "failed"} ${entry.bytes}B`).join(", ") },
      ]);
      return {
        outputs: {
          toolResult: { ok: result.ok, content: result.content },
          techPack: data.techPack ? { size: data.techPack.size, garments: data.techPack.garments, checks: data.techPack.checks, bomLines: data.techPack.bom?.length ?? 0, layouts: data.techPack.layouts?.length ?? 0 } : null,
          document: { id: docId ?? null, rev: docRev ?? null },
          exports,
          exportsSummary: exports.map((entry) => ({ format: entry.format, file: entry.file, bytes: entry.bytes, sha256: entry.sha256, verificationOk: entry.verificationOk })),
          documentId: docId ?? null,
          revision: docRev ?? null,
          toolFiles: toolFiles.map((file) => ({ name: file.name, mime: file.mime, bytes: file.content.length })),
        },
        artifacts: techPackArtifacts,
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "technical documentation validation failed"],
      };
    },
  },
  {
    id: "validation",
    name: "validation",
    title: "Validation — open the saved files and verify them against the record",
    begin: () => ({
      input: { files: "all artifacts recorded by stages 1-8", checks: ["existence", "run ownership", "hashes", "scale", "3D topology", "document exports"] },
      capability: "Independent disk read-back (fs + measureSvgPattern/measureDxfPattern + Studio export verification)",
      tool: "workflow.validate",
      arguments: { runDir: "current run directory" },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      const items: Array<{ name: string; ok: boolean; detail?: string }> = [];
      const checksums: Array<{ path: string; sha256: string; bytes: number }> = [];
      const artifactsBeforeValidation = [...ctx.tracker.record.artifacts];
      for (const recorded of artifactsBeforeValidation) {
        const abs = path.isAbsolute(recorded) ? recorded : path.resolve(ctx.workspaceRoot, recorded);
        const exists = existsSync(abs);
        const bytes = exists ? statSync(abs).size : 0;
        const fileSha = exists ? sha256(readFileSync(abs)) : "";
        if (exists) checksums.push({ path: recorded, sha256: fileSha, bytes });
        items.push({ name: `file exists: ${path.basename(recorded)}`, ok: exists && bytes > 0, detail: exists ? `${bytes} bytes · sha256 ${fileSha.slice(0, 12)}…` : "missing or empty" });
        items.push({ name: `file belongs to run directory: ${path.basename(recorded)}`, ok: exists && inside(ctx.runDir, abs), detail: exists ? path.relative(ctx.runDir, abs) || "." : "missing" });
      }

      const deliverable = (name: string) => path.join(ctx.runDir, "deliverables", name);
      const readDeliverable = (name: string) => (existsSync(deliverable(name)) ? readFileSync(deliverable(name)) : null);
      const svg = readDeliverable("vest-pattern-true-scale.svg");
      const dxf = readDeliverable("vest-pattern-true-scale.dxf");
      if (svg && dxf) {
        const svgMeasure = measureSvgPattern(svg.toString("utf8"), "vest-back");
        const dxfMeasure = measureDxfPattern(dxf.toString("utf8"), "vest-back");
        items.push({ name: "SVG true-scale vest-back net width is 405 mm", ok: svgMeasure.ok && Math.abs(svgMeasure.netWidthMm - 405) <= 0.2, detail: `net ${svgMeasure.netWidthMm.toFixed(2)} mm, cut ${svgMeasure.cutWidthMm.toFixed(2)} mm, SVG ${svgMeasure.sheetWidthMm} mm sheet` });
        items.push({ name: "DXF true-scale vest-back net width is 405 mm", ok: dxfMeasure.ok && Math.abs(dxfMeasure.netWidthMm - 405) <= 0.05, detail: `net ${dxfMeasure.netWidthMm.toFixed(2)} mm, units mm=${dxfMeasure.unitsMm}` });
      } else {
        items.push({ name: "SVG and DXF pattern sheets readable", ok: false, detail: "one or both files are missing" });
      }

      const parseJson = (abs: string): Record<string, any> | null => {
        try {
          return JSON.parse(readFileSync(abs, "utf8")) as Record<string, any>;
        } catch {
          return null;
        }
      };
      const paramsFile = parseJson(path.join(ctx.runDir, "vest-block-params.json"));
      const requirementsFile = parseJson(path.join(ctx.runDir, "requirements.json"));
      const decompositionFile = parseJson(path.join(ctx.runDir, "decomposition.json"));
      const variationsFile = parseJson(path.join(ctx.runDir, "design-variations.json"));
      const piecesFile = parseJson(deliverable("pieces.json"));
      const bomFile = parseJson(deliverable("bom.json"));
      const sewingFile = parseJson(deliverable("sewing-order.json"));
      const gradingFile = parseJson(deliverable("grading.json"));
      const seamFile = parseJson(deliverable("seam-checks.json"));
      const techPackMd = readDeliverable("tech-pack.md")?.toString("utf8") ?? "";
      const p6Summary = parseJson(path.join(ctx.runDir, "exports-summary.json")) ?? state.p6Summary ?? null;
      const docJson = parseJson(path.join(ctx.runDir, "technical-documentation.json"));

      items.push({ name: "vest block params file carries runId", ok: paramsFile?.runId === ctx.recordId, detail: String(paramsFile?.runId ?? "missing") });
      items.push({ name: "requirements file carries runId", ok: requirementsFile?.runId === ctx.recordId, detail: String(requirementsFile?.runId ?? "missing") });
      items.push({ name: "decomposition file carries runId", ok: decompositionFile?.runId === ctx.recordId, detail: String(decompositionFile?.runId ?? "missing") });
      items.push({ name: "design variations file carries runId", ok: variationsFile?.runId === ctx.recordId, detail: String(variationsFile?.runId ?? "missing") });
      items.push({ name: "pieces count is positive", ok: Number(piecesFile?.count ?? 0) > 0 && Array.isArray(piecesFile?.pieces), detail: `${String(piecesFile?.count)} pieces` });
      items.push({ name: "BOM has lines", ok: Number(bomFile?.count ?? 0) > 0 && Array.isArray(bomFile?.lines), detail: `${String(bomFile?.count)} lines` });
      items.push({ name: "sewing order has steps", ok: Number(sewingFile?.count ?? 0) > 0 && Array.isArray(sewingFile?.steps), detail: `${String(sewingFile?.count)} steps` });
      items.push({ name: "grading rows are S/M/L and all pass", ok: Array.isArray(gradingFile?.rows) && gradingFile.rows.length === 3 && gradingFile.rows.every((row: { ok?: boolean }) => row.ok === true), detail: (gradingFile?.rows ?? []).map((row: { size?: string; chestWidthMm?: number }) => `${row.size}:${row.chestWidthMm}`).join(", ") });
      items.push({ name: "seam/pattern checks all pass in saved file", ok: seamFile?.checksTotal > 0 && seamFile?.checksPass === seamFile?.checksTotal, detail: `${String(seamFile?.checksPass)}/${String(seamFile?.checksTotal)}` });
      items.push({ name: "tech-pack.md names the Slime Vest and the run", ok: techPackMd.includes("Slime Vest") && techPackMd.includes(ctx.recordId), detail: `${techPackMd.length} chars` });
      items.push({
        name: "P6 STL file matches the H1-59 D58 source by sha256",
        ok: Boolean(p6Summary?.stl?.matches_h1_59_d58) && existsSync(path.join(ctx.runDir, "vest-d58.stl")),
        detail: `STL sha256 ${String(p6Summary?.stl?.sha256 ?? "").slice(0, 12)}…; ${String(p6Summary?.stl?.health?.triangles ?? "?")} triangles; genus ${String(p6Summary?.stl?.health?.genus ?? "?")}; manifold=${String(p6Summary?.stl?.health?.manifold)}`,
      });
      items.push({ name: "P6 GLB saved and manifold genus 30", ok: Boolean(p6Summary?.glb?.health?.manifold) && p6Summary?.glb?.health?.genus === 30 && existsSync(path.join(ctx.runDir, "vest-d58.glb")), detail: `${String(p6Summary?.glb?.health?.triangles ?? "?")} triangles, ${String(p6Summary?.glb?.bytes ?? "?")} bytes` });
      items.push({ name: "P6 STEP read-back ok", ok: p6Summary?.step?.header_ok === true && p6Summary?.step?.read_back_ok === true && existsSync(path.join(ctx.runDir, "vest-d58.step")), detail: `${String(p6Summary?.step?.faces ?? "?")} faces, ${String(p6Summary?.step?.bytes ?? "?")} bytes` });
      items.push({ name: "P6 pattern PDF saved from true-scale SVG", ok: p6Summary?.pattern?.pdf?.pages === 1 && existsSync(path.join(ctx.runDir, "vest-pattern-true-scale.pdf")), detail: `${String(p6Summary?.pattern?.pdf?.bytes ?? "?")} bytes, page ${JSON.stringify(p6Summary?.pattern?.pdf?.page_mm ?? [])} mm` });

      const techPackPdf = readDeliverable("vest-tech-pack.pdf");
      const techPackDocx = readDeliverable("vest-tech-pack.docx");
      items.push({ name: "technical doc JSON carries runId and document id", ok: docJson?.runId === ctx.recordId && Boolean(docJson?.document?.id), detail: `${String(docJson?.document?.id ?? "missing")} r${String(docJson?.document?.rev ?? "?")}` });
      items.push({ name: "tech-pack PDF opens with PDF header", ok: Boolean(techPackPdf && techPackPdf.subarray(0, 5).toString("latin1") === "%PDF-"), detail: techPackPdf ? `${techPackPdf.length} bytes` : "missing" });
      items.push({ name: "tech-pack DOCX opens as ZIP container", ok: Boolean(techPackDocx && techPackDocx[0] === 0x50 && techPackDocx[1] === 0x4b), detail: techPackDocx ? `${techPackDocx.length} bytes` : "missing" });
      const exportsVerified = Array.isArray(docJson?.exports) && docJson.exports.length === 2 && docJson.exports.every((entry: { verificationOk?: boolean; sha256?: string; bytes?: number }) => entry.verificationOk === true && Number(entry.bytes ?? 0) > 0);
      items.push({ name: "PDF and DOCX exports reported verified with hashes", ok: exportsVerified, detail: (docJson?.exports ?? []).map((entry: { format?: string; bytes?: number; verificationOk?: boolean }) => `${entry.format}:${entry.bytes}B:${entry.verificationOk ? "verified" : "failed"}`).join(", ") });
      if (docJson?.exports && Array.isArray(docJson.exports)) {
        for (const entry of docJson.exports as Array<{ format?: string; file?: string; sha256?: string; bytes?: number }>) {
          if (!entry.file) continue;
          const abs = path.resolve(ctx.workspaceRoot, entry.file);
          const matches = existsSync(abs) && sha256(readFileSync(abs)) === entry.sha256 && statSync(abs).size === Number(entry.bytes ?? 0);
          items.push({ name: `exported ${entry.format ?? "file"} bytes match the recorded sha256`, ok: matches, detail: `${String(entry.bytes ?? 0)} bytes · ${String(entry.sha256 ?? "").slice(0, 12)}…` });
        }
      }

      const validation = checks(items);
      state.validationChecksums = checksums;
      state.validationPassed = items.filter((item) => item.ok).length;
      state.validationTotal = items.length;
      const file = writeRunArtifact(
        ctx,
        state,
        "deliverables/validation.json",
        runJson(ctx, ctx.recordId, "validation", {
          ok: validation.ok,
          passed: state.validationPassed,
          total: state.validationTotal,
          checks: validation.checks,
          files: checksums,
        }),
      );
      return {
        outputs: {
          ok: validation.ok,
          passed: state.validationPassed,
          total: state.validationTotal,
          filesChecked: checksums.length,
          checksums,
          validationFile: file,
        },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "validation failed"],
      };
    },
  },
  {
    id: "revision",
    name: "revision",
    title: "Revision — add the validation record to the tech pack and re-export",
    begin: (ctx) => ({
      input: { documentId: "from technical-documentation", validation: "deliverables/validation.json" },
      capability: "ToolDispatcher studio.revise (addBlock) + StudioStore export (PDF/DOCX)",
      tool: "studio.revise",
      arguments: { op: "addBlock", blockType: "paragraph", export: ["pdf", "docx"], projectId: ctx.projectId },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      if (!state.documentId) throw new Error("no Studio document exists to revise: technical documentation stage did not complete");
      ensureTools();
      state.documentId = state.documentId;
      const revisionTarget = state.documentId;
      const passed = state.validationPassed ?? 0;
      const total = state.validationTotal ?? 0;
      const noteText =
        `P7 unified workflow run ${ctx.recordId} (project ${ctx.projectId}): validation ${passed}/${total} checks passed at ${new Date().toISOString()}. ` +
        `Deliverables include P6 STL/GLB/STEP (347,246 triangles, genus 30, manifold) and true-scale P5 pattern sheets (vest-back net 405.00 mm).`;
      const toolArgs: Record<string, unknown> = {
        artifact: revisionTarget,
        ops: [{ op: "addBlock", block: { type: "paragraph", text: noteText } }],
        note: "P7 validation summary added from the unified workflow run",
        export: ["pdf", "docx"],
      };
      const result = await dispatchToolCall(
        {
          id: `p7-revise-${ctx.recordId}`,
          name: toolNameForModel("studio.revise"),
          arguments: toolArgs,
        },
        ctx.recordId,
        { request: { prompt: "P7 unified workflow revision: add the validation summary to the Slime Vest tech pack", timestamp: Date.now() } } as never,
        { path: "direct" },
      );
      const data = (result.data ?? {}) as { id?: string; rev?: number; changes?: string[] };
      const rev = typeof data.rev === "number" ? data.rev : undefined;
      const studio = StudioStore.getInstance();
      const revExports: WorkflowState["exports"] = [];
      const revArtifacts: string[] = [];
      if (rev !== undefined) {
        state.revision = rev;
        for (const format of ["pdf", "docx"] as const) {
          const exported = await studio.export(revisionTarget, format, rev);
          if (exported.ok) {
            const fileName = format === "pdf" ? "deliverables/vest-tech-pack-rev2.pdf" : "deliverables/vest-tech-pack-rev2.docx";
            const recordPath = writeRunArtifact(ctx, state, fileName, exported.result.bytes);
            revArtifacts.push(recordPath);
            revExports.push({
              format,
              file: recordPath,
              bytes: exported.result.size,
              sha256: exported.result.sha256,
              verificationOk: exported.result.verification.ok,
              checks: exported.result.verification.checks,
            });
          } else {
            revExports.push({ format, file: "", bytes: 0, sha256: "", verificationOk: false });
          }
        }
      }
      state.exports = [...state.exports, ...revExports];
      const revisionFile = writeRunArtifact(
        ctx,
        state,
        "deliverables/revision.json",
        runJson(ctx, ctx.recordId, "revision", {
          tool: "studio.revise",
          arguments: { artifact: revisionTarget, ops: "addBlock(paragraph)", note: "P7 validation summary added from the unified workflow run", export: ["pdf", "docx"] },
          result: { ok: result.ok, content: result.content, data: data ?? null },
          version: rev ?? null,
          changes: data.changes ?? [],
          exports: revExports,
        }),
      );
      const validation = checks([
        { name: "studio.revise tool call succeeded", ok: result.ok, detail: result.ok ? result.content.slice(0, 180) : result.content },
        { name: "new revision created", ok: typeof rev === "number" && rev > (state.documentRev ?? 1), detail: `revision ${String(rev)} from ${String(state.documentRev ?? "?")}` },
        { name: "revision PDF and DOCX exported and verified", ok: revExports.length === 2 && revExports.every((entry) => entry.verificationOk && entry.bytes > 0), detail: revExports.map((entry) => `${entry.format}:${entry.verificationOk ? "ok" : "failed"} ${entry.bytes}B`).join(", ") },
      ]);
      const summary = `Revision ${String(rev ?? "?")} adds a validation paragraph to "${revisionTarget}" and re-exports PDF and DOCX (${revExports.map((entry) => `${entry.format} ${entry.bytes}B`).join(", ") || "no exports"}).`;
      return {
        outputs: {
          summary,
          documentId: revisionTarget,
          revision: rev ?? null,
          previousRevision: state.documentRev ?? null,
          changes: data.changes ?? [],
          exports: revExports.map((entry) => ({ format: entry.format, file: entry.file, bytes: entry.bytes, sha256: entry.sha256, verificationOk: entry.verificationOk })),
          toolResult: { ok: result.ok, content: result.content },
        },
        artifacts: [...revArtifacts, revisionFile],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "revision validation failed"],
      };
    },
  },
  {
    id: "delivery",
    name: "delivery",
    title: "Delivery — verify every saved file belongs to the run and write the manifest",
    begin: (ctx) => ({
      input: { artifacts: "all recorded artifacts", runDir: ctx.runDir },
      capability: "ProductWorkflow delivery manifest + sha256 verification",
      tool: "workflow.deliver",
      arguments: { runId: ctx.recordId, projectId: ctx.projectId },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      const allArtifacts = [...ctx.tracker.record.artifacts];
      const verified: ProductWorkflowDeliveredArtifact[] = [];
      const items: Array<{ name: string; ok: boolean; detail?: string }> = [];
      for (const recorded of allArtifacts) {
        const abs = path.isAbsolute(recorded) ? recorded : path.resolve(ctx.workspaceRoot, recorded);
        const exists = existsSync(abs);
        const bytes = exists ? statSync(abs).size : 0;
        const fileSha = exists ? sha256(readFileSync(abs)) : "";
        const inRunDir = exists && inside(ctx.runDir, abs);
        const prior = state.validationChecksums?.find((entry) => entry.path === recorded);
        const unchanged = !prior || (prior.sha256 === fileSha && prior.bytes === bytes);
        items.push({ name: `deliverable exists and is non-empty: ${path.basename(recorded)}`, ok: exists && bytes > 0, detail: `${bytes} bytes` });
        items.push({ name: `deliverable belongs to run directory: ${path.basename(recorded)}`, ok: inRunDir, detail: exists ? path.relative(ctx.runDir, abs) : "missing" });
        if (prior) items.push({ name: `deliverable unchanged since validation: ${path.basename(recorded)}`, ok: unchanged, detail: unchanged ? "sha256 matches validation read-back" : "changed after validation" });
        if (exists && inRunDir) verified.push({ path: recorded, sha256: fileSha, bytes, stageId: stageOfArtifact(ctx.record, recorded) });
      }
      items.push({ name: "draft exists and is retained (not cleared)", ok: Boolean(ctx.record.draft) && ctx.record.draft?.retained === true && (ctx.record.draft?.artifacts.length ?? 0) > 0, detail: `${String(ctx.record.draft?.artifacts.length ?? 0)} draft artifacts retained` });
      const validation = checks(items);
      if (!validation.ok) {
        return {
          outputs: { delivered: false, reason: validation.reason, files: verified.length },
          artifacts: [],
          validation,
          errors: [validation.reason ?? "delivery verification failed"],
        };
      }
      const manifestAbs = path.join(ctx.runDir, "run-manifest.json");
      const recordAbs = path.join(ctx.runDir, "run.json");
      const manifest = {
        kind: "product-workflow-manifest",
        runId: ctx.recordId,
        recordId: ctx.recordId,
        projectId: ctx.projectId,
        tool: ctx.record.tool,
        product: ctx.record.product ?? "slime-vest",
        workflow: "vest-product-chain",
        createdAt: new Date().toISOString(),
        runDir: toRecordPath(ctx, ctx.runDir),
        recordPath: toRecordPath(ctx, recordAbs),
        files: verified,
        drafts: { retained: true, artifacts: ctx.record.draft?.artifacts ?? [] },
      };
      writeFileSync(manifestAbs, JSON.stringify(manifest, null, 2) + "\n");
      const manifestRead = JSON.parse(readFileSync(manifestAbs, "utf8")) as { recordId?: string; projectId?: string; files?: ProductWorkflowDeliveredArtifact[] };
      const manifestOk =
        manifestRead.recordId === ctx.recordId &&
        manifestRead.projectId === ctx.projectId &&
        Array.isArray(manifestRead.files) &&
        manifestRead.files.length === verified.length &&
        manifestRead.files.every((entry) => inside(ctx.runDir, path.resolve(ctx.workspaceRoot, entry.path)) && existsSync(path.resolve(ctx.workspaceRoot, entry.path)));
      const deliveryValidation = checks([...items, { name: "manifest lists every deliverable with run and project identity", ok: manifestOk, detail: `${String(manifestRead.files?.length ?? 0)} files · ${String(manifestRead.recordId)} · ${String(manifestRead.projectId)}` }]);
      if (!deliveryValidation.ok) {
        return {
          outputs: { delivered: false, reason: deliveryValidation.reason, files: verified.length },
          artifacts: [],
          validation: deliveryValidation,
          errors: [deliveryValidation.reason ?? "delivery manifest verification failed"],
        };
      }
      state.validationPassed = deliveryValidation.checks.filter((item) => item.ok).length;
      state.validationTotal = deliveryValidation.checks.length;
      ctx.tracker.setDelivery({
        delivered: true,
        at: Date.now(),
        manifestPath: toRecordPath(ctx, manifestAbs),
        recordPath: toRecordPath(ctx, recordAbs),
        artifacts: verified,
      });
      return {
        outputs: {
          delivered: true,
          manifestPath: toRecordPath(ctx, manifestAbs),
          recordPath: toRecordPath(ctx, recordAbs),
          manifestRecordId: manifestRead.recordId,
          manifestProjectId: manifestRead.projectId,
          files: verified.length,
          totalBytes: verified.reduce((sum, entry) => sum + entry.bytes, 0),
          artifacts: verified.map((entry) => ({ path: entry.path, bytes: entry.bytes, sha256: entry.sha256, stageId: entry.stageId ?? null })),
        },
        artifacts: verified.map((entry) => entry.path),
        validation: deliveryValidation,
        errors: [],
      };
    },
  },
];

function readJsonAbs(abs: string): Record<string, any> {
  return JSON.parse(readFileSync(abs, "utf8")) as Record<string, any>;
}

function pendantDatasheetMarkdown(doc: Record<string, any>): string {
  const pkg = doc.package ?? {};
  const lines: string[] = [];
  lines.push(`# ${doc.identity?.title ?? "LÉLU EEG Sensor Pendant"} — technical datasheet`);
  lines.push("");
  lines.push(`Workflow run \`${String(doc.runId)}\` · project \`${String(doc.projectId)}\` · product \`${String(doc.product ?? "eeg-pendant")}\` · revision ${String(doc.revision?.version ?? 1)}`);
  if ((doc.revision?.version ?? 1) > 1) lines.push("", `**Revision ${String(doc.revision.version)}:** ${String(doc.revision.reason ?? "")}`);
  lines.push("", "## 1. Reference and scale", "");
  for (const line of doc.scaleStatement ?? []) lines.push(`- ${String(line)}`);
  lines.push("", `Reference record: \`${String(doc.reference?.id ?? "reference-pendant-h1-58")}\` · image ${String(doc.reference?.imagePath ?? "")} · measured pixel entries ${String(doc.reference?.measuredCount ?? 0)} · unknowns ${String(doc.reference?.unknownCount ?? 0)}`);
  lines.push("", "## 2. Product package", "");
  lines.push(`- Identity: ${String(pkg.id)} — ${String(pkg.title)}`);
  lines.push(`- Components ${String(pkg.components)} · Dimensions ${String(pkg.dimensions)} · BOM lines ${String(pkg.bomLines)} · Tests ${String(pkg.tests)}`);
  lines.push(`- Mass ${String(pkg.massG)} g shipped · ${String(pkg.wornMassG)} g worn · ${String(pkg.massUnknownMaxG)} g unweighed max`);
  lines.push(`- Cost ${String(pkg.costAud)} AUD · Open questions ${String(pkg.openQuestionsCount)}`);
  lines.push("", "## 3. Chosen defaults (absolute millimetres stay unknown)", "");
  for (const row of doc.chosenDefaults ?? []) lines.push(`- \`${String(row.field)}\` = ${String(row.value)} ${String(row.unit ?? "")} [${String(row.origin)}] — ${String(row.note ?? "")}`);
  lines.push("", "## 4. Jewellery variations (P2 engine lineage)", "");
  const variants = doc.variants ?? {};
  for (const key of ["base", "child", "retained"]) {
    const row = variants[key];
    if (!row) continue;
    lines.push(`- **${key}:** \`${String(row.id)}\` parent=\`${String(row.parent)}\` identity=${String(row.identity?.domain)} — ${String(row.identity?.title)} · checks ${String(row.checks?.pass)}/${String(row.checks?.total)} · mass ${String(row.mass?.totalMassG)} g <= ${String(row.mass?.limitG)} g`);
  }
  if (variants.realDefect) lines.push(`- Real defect caught and corrected: \`${(variants.realDefect.appearedInCorrected ?? []).join(", ")}\` fixed=${String(variants.realDefect.fixedRetained)} by ${String(variants.realDefect.fixedBy)}`);
  if (variants.child) lines.push(`- Changed axes: ${(variants.child.changedAxes ?? []).join(", ")}`);
  lines.push("", "## 5. Local 3D shell model", "");
  const model = doc.model ?? {};
  const stl = model.stl ?? {};
  const glb = model.glb ?? {};
  lines.push(`- STL: \`${String(stl.file)}\` · ${String(stl.bytes)} bytes · ${String(stl.health?.triangles)} triangles · watertight=${String(stl.health?.watertight)} · manifold=${String(stl.health?.manifold)} · extents ${JSON.stringify(stl.health?.extents_mm ?? null)} mm`);
  lines.push(`- GLB: \`${String(glb.file)}\` · ${String(glb.bytes)} bytes · ${String(glb.note ?? "")}`);
  lines.push(`- Mesh-derived copper shell mass estimate: ${String(model.massEstimateG)} g`);
  lines.push("", "## 6. Limitations and open questions", "");
  for (const line of doc.limitations ?? []) lines.push(`- ${String(line)}`);
  lines.push("");
  for (const line of doc.openQuestions ?? []) lines.push(`- Open: ${String(line)}`);
  lines.push("", "## 7. Validation and revision", "");
  if (doc.validation) lines.push(`- Validation: ${String(doc.validation.passed)}/${String(doc.validation.total)} checks passed · ok=${String(doc.validation.ok)}`);
  if (doc.couture) lines.push(`- Couture pendant construction: \`${String(doc.couture.objectId ?? "")}\` · ${(doc.couture.checks ?? []).filter((check: any) => check.ok !== false).length}/${(doc.couture.checks ?? []).length} checks`);
  lines.push("", `Workflow: \`${String(doc.workflow ?? "pendant-product-chain")}\` · product \`${String(doc.product ?? "eeg-pendant")}\` · generated from the run's real files.`);
  return lines.join("\n") + "\n";
}

function runPendantPdfProcess(
  ctx: StageContext,
  state: WorkflowState,
  docAbs: string,
  pdfAbs: string,
  logName: string,
  attempt: number,
): { exitCode: number; logPath: string; pages: number; durationMs: number; result: ReturnType<typeof spawnSync> } {
  const scriptAbs = path.resolve(ctx.workspaceRoot, DEFAULT_PENDANT_PDF_SCRIPT_PATH);
  const started = Date.now();
  const result = spawnSync(ctx.pythonAbs, [scriptAbs], {
    cwd: ctx.workspaceRoot,
    env: { ...process.env, P8_DOC_JSON: docAbs, P8_PDF_OUT: pdfAbs },
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  });
  const durationMs = Date.now() - started;
  const exitCode = typeof result.status === "number" ? result.status : -1;
  const stdout = typeof result.stdout === "string" ? result.stdout : "";
  const stderr = typeof result.stderr === "string" ? result.stderr : "";
  const pagesMatch = stdout.match(/PAGES=(\d+)/);
  const logPath = writeRunArtifact(ctx, state, logName, [
    `# P8 pendant datasheet PDF · run ${ctx.recordId} · project ${ctx.projectId} · attempt ${attempt}`,
    `# command: ${toRecordPath(ctx, ctx.pythonAbs)} ${toRecordPath(ctx, scriptAbs)}`,
    `# env: P8_DOC_JSON=${docAbs} P8_PDF_OUT=${pdfAbs}`,
    `# exitCode=${exitCode} durationMs=${durationMs}`,
    result.error ? `# spawn error: ${result.error.message}` : "",
    "--- stdout ---", stdout, "--- stderr ---", stderr, "",
  ].filter(Boolean).join("\n"));
  return { exitCode, logPath, pages: pagesMatch ? Number(pagesMatch[1]) : 0, durationMs, result };
}

function dispatchDirect(tag: string, recordId: string, prompt: string, tool: string, args: Record<string, unknown>) {
  return dispatchToolCall(
    { id: `${tag}-${recordId}`, name: toolNameForModel(tool), arguments: args },
    recordId,
    { request: { prompt, timestamp: Date.now() } } as never,
    { path: "direct" },
  );
}

/** P8 pendant stage definitions. Same 11 stages and runner as the vest path. */
const PENDANT_STAGES: StageDefinition[] = [
  {
    id: "reference-input",
    name: "reference_input",
    title: "Reference input — read the P4 pendant record and spec",
    begin: (ctx) => ({
      input: { recordPath: ctx.referenceAbs, specPath: ctx.specAbs, family: "eeg-pendant" },
      capability: "P4 pendant reference adapter (Reference.ts, Spec.ts, PendantSpecification.ts)",
      tool: "reference.read",
      arguments: { recordPath: toRecordPath(ctx, ctx.referenceAbs), specPath: toRecordPath(ctx, ctx.specAbs) },
    }),
    run: async (ctx, state) => {
      const recordBytes = readFileSync(ctx.referenceAbs);
      const specBytes = readFileSync(ctx.specAbs);
      const record = JSON.parse(recordBytes.toString("utf8")) as Record<string, any>;
      const spec = JSON.parse(specBytes.toString("utf8")) as Record<string, any>;
      const recordCopy = writeRunArtifact(ctx, state, "inputs/pendant-reference-record.json", recordBytes);
      const specCopy = writeRunArtifact(ctx, state, "inputs/pendant-spec.json", specBytes);
      const imageRel = typeof record.image?.path === "string" ? record.image.path : "";
      const imageAbs = path.resolve(ctx.workspaceRoot, imageRel);
      const imageExists = Boolean(imageRel) && existsSync(imageAbs) && inside(ctx.workspaceRoot, imageAbs);
      const imageSha = imageExists ? sha256(readFileSync(imageAbs)) : "";
      const unknownEntries = Object.entries((record.unknown ?? {}) as Record<string, any>);
      const fields = Array.isArray(spec.fields) ? (spec.fields as Array<Record<string, any>>) : [];
      const validation = checks([
        { name: "record kind is reference-record", ok: record.kind === "reference-record", detail: String(record.kind) },
        { name: "record family is eeg-pendant", ok: record.family === "eeg-pendant", detail: String(record.family) },
        { name: "record id is reference-pendant-h1-58", ok: record.id === "reference-pendant-h1-58", detail: String(record.id) },
        { name: "reference image exists and matches the recorded sha256", ok: imageExists && imageSha === record.image?.sha256, detail: imageExists ? `${record.image?.widthPx}×${record.image?.heightPx} px · ${imageSha.slice(0, 12)}…` : "image missing" },
        { name: "reference has measured pixel values", ok: Object.keys(record.measured ?? {}).length === 9, detail: `${Object.keys(record.measured ?? {}).length} measurements` },
        { name: "absolute millimetres stay unknown (all unknown values null with howToSettle)", ok: unknownEntries.length === 20 && unknownEntries.every(([, entry]) => entry?.value === null && typeof entry?.howToSettle === "string" && entry.howToSettle.length > 0), detail: `${unknownEntries.length} unknown entries` },
        { name: "copper bezel from reference with 1.6 mm chosen default note", ok: Array.isArray(record.notes) && record.notes.some((note: unknown) => /copper bezel/i.test(String(note)) && /1\.6\s*mm/i.test(String(note))), detail: `${Array.isArray(record.notes) ? record.notes.length : 0} notes` },
        { name: "spec family is eeg-pendant", ok: spec.family === "eeg-pendant", detail: String(spec.family) },
        { name: "spec referenceId matches record", ok: spec.referenceId === record.id, detail: `${String(spec.referenceId)} vs ${record.id}` },
        { name: "spec has 14 chosen-default fields with notes", ok: fields.length === 14 && fields.every((field) => field.origin === "chosen-default" && typeof field.note === "string" && field.note.trim().length > 0), detail: `${fields.length} fields` },
        { name: "P4 adapted spec validation passed", ok: spec.validation?.ok === true && spec.validation?.refused === false, detail: JSON.stringify(spec.validation ?? null) },
      ]);
      const detail = `read pendant record ${record.id} (${Object.keys(record.measured ?? {}).length} pixel measurements, ${unknownEntries.length} unknowns, no scale) and spec ${spec.flagship?.id ?? "?"} (${fields.length} chosen-default fields).`;
      return {
        outputs: {
          summary: detail,
          record: { id: record.id, family: record.family, createdAt: record.createdAt, image: record.image, measuredCount: Object.keys(record.measured ?? {}).length, unknownCount: unknownEntries.length, supportFiles: record.supportFiles?.length ?? 0, notes: record.notes, sha256: sha256(recordBytes), copy: recordCopy },
          spec: { family: spec.family, referenceId: spec.referenceId, flagshipId: spec.flagship?.id, title: spec.flagship?.title, fields: fields.length, validation: spec.validation ?? null, sha256: sha256(specBytes), copy: specCopy },
        },
        artifacts: [recordCopy, specCopy],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "reference input validation failed"],
      };
    },
  },
  {
    id: "interpretation",
    name: "interpretation",
    title: "Interpretation — separate reference facts from chosen defaults and keep every note",
    begin: () => ({
      input: { referenceRecord: "inputs/pendant-reference-record.json", spec: "inputs/pendant-spec.json" },
      capability: "P4 pendant interpretation (reference measurements + spec.fields chosen-default ledger)",
      tool: "pendant.interpret",
      arguments: { recordPath: "inputs/pendant-reference-record.json", specPath: "inputs/pendant-spec.json" },
    }),
    run: async (ctx, state) => {
      const record = readJsonAbs(path.join(ctx.runDir, "inputs/pendant-reference-record.json"));
      const spec = readJsonAbs(path.join(ctx.runDir, "inputs/pendant-spec.json"));
      const fields = Array.isArray(spec.fields) ? (spec.fields as Array<Record<string, any>>) : [];
      const unknown = (record.unknown ?? {}) as Record<string, any>;
      const unknownEntries = Object.entries(unknown);
      const specParams = (spec.flagship?.params ?? {}) as Record<string, any>;
      const requiredParams = ["teardropHeightMm", "teardropWidthMm", "shellDepthMm", "wallMm", "displayDiaMm", "sensorCount", "sensorPadDiaMm", "sensorSpacingMm", "bailBoreMm", "chainLengthMm", "chainWireMm", "batteryMah", "ledCount"];
      const numericParams = requiredParams.filter((key) => typeof specParams[key] === "number" && Number.isFinite(specParams[key]));
      const bezelField = fields.find((field) => String(field.field ?? "").includes("dim-bezel-width"));
      const chosenDefaults = fields.map((field) => ({ field: field.field, value: field.value, unit: field.unit, origin: field.origin, note: field.note, chosenDefault: field.chosenDefault ?? null }));
      const unknownRows = unknownEntries.map(([key, entry]) => ({ field: key, value: entry.value, unit: entry.unit, reason: entry.reason, howToSettle: entry.howToSettle }));
      const allNotesKept = fields.length > 0 && fields.every((field) => typeof field.note === "string" && field.note.trim().length > 0 && typeof field.chosenDefault?.note === "string" && field.chosenDefault.note.trim().length > 0);
      const validation = checks([
        { name: "14 chosen-default fields interpreted", ok: chosenDefaults.length === 14 && chosenDefaults.every((field) => field.origin === "chosen-default"), detail: `${chosenDefaults.length} fields` },
        { name: "every chosen default keeps its note", ok: allNotesKept, detail: `${chosenDefaults.filter((field) => Boolean(field.note && field.chosenDefault?.note)).length}/${chosenDefaults.length} fields with field and chosenDefault notes` },
        { name: "all 20 reference unknowns remain null", ok: unknownRows.length === 20 && unknownRows.every((row) => row.value === null && typeof row.howToSettle === "string"), detail: `${unknownRows.length} unknowns stay null` },
        { name: "all 13 pendant params present", ok: numericParams.length === requiredParams.length, detail: `${numericParams.length}/${requiredParams.length} numeric params` },
        { name: "copper bezel default 1.6 mm keeps chosen-default note", ok: bezelField?.value === 1.6 && bezelField?.origin === "chosen-default" && /copper bezel/i.test(String(bezelField?.note ?? "")) && /chosen default/i.test(String(bezelField?.chosenDefault?.note ?? "")), detail: `value=${String(bezelField?.value)} origin=${String(bezelField?.origin)}` },
        { name: "reference pixel measurements retained (no fabricated mm)", ok: Object.keys(record.measured ?? {}).length === 9 && record.stated && Object.keys(record.stated).length === 0, detail: `${Object.keys(record.measured ?? {}).length} pixel/ratio measurements; stated mm values=0` },
      ]);
      state.pendant = { params: specParams, fields: chosenDefaults, unknown: unknownRows, measured: record.measured ?? {}, notes: record.notes ?? [], referenceId: spec.referenceId, flagshipId: spec.flagship?.id };
      const file = writeRunArtifact(ctx, state, "pendant-interpretation.json", runJson(ctx, ctx.recordId, "interpretation", { summary: "Interpreted P4 pendant reference: pixel ratios only; absolute mm are chosen defaults with notes.", absoluteMmUnknown: true, params: specParams, chosenDefaults, unknowns: unknownRows, measured: record.measured ?? {}, referenceNotes: record.notes ?? [] }));
      return {
        outputs: { summary: `Kept 20 reference unknowns null; recorded 14 chosen defaults with notes; copper bezel 1.6 mm is a chosen default; 13 params ready.`, params: specParams, chosenDefaultsCount: chosenDefaults.length, unknownsCount: unknownRows.length, bezelDefaultMm: bezelField?.value ?? null, file },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "interpretation validation failed"],
      };
    },
  },
  {
    id: "requirements",
    name: "requirements",
    title: "Requirements — turn the pendant reference and product specification into checks",
    begin: () => ({
      input: { interpretation: "pendant-interpretation.json", productSpecification: "P4 pendant-spec productSpecification" },
      capability: "P4 pendant requirements (PendantSpecification package + reference scale rules)",
      tool: "requirements.build",
      arguments: { referenceId: "reference-pendant-h1-58", flagshipId: "eeg-pendant" },
    }),
    run: async (ctx, state) => {
      if (!state.pendant) throw new Error("pendant interpretation is missing");
      const spec = readJsonAbs(path.join(ctx.runDir, "inputs/pendant-spec.json"));
      const ps = (spec.productSpecification ?? {}) as Record<string, any>;
      const dimensions = Array.isArray(ps.dimensions) ? ps.dimensions : [];
      const components = Array.isArray(ps.components) ? ps.components : [];
      const bom = Array.isArray(ps.bom) ? ps.bom : [];
      const tests = Array.isArray(ps.tests) ? ps.tests : [];
      const openQuestions = Array.isArray(ps.openQuestions) ? ps.openQuestions : [];
      const requirements = [
        { id: "REQ-REF", text: "Use the copper bezel visible in the pendant reference; the single front photograph has no scale, so absolute mm stay unknown.", source: "P4 pendant-reference-record.json notes + measured pixels" },
        { id: "REQ-SCALE", text: "Every absolute millimetre used for design is a chosen default with its note kept; no reference measurement may be invented.", source: "pendant-spec.json fields ledger", check: `${state.pendant.fields?.length ?? 0} chosen-default fields` },
        { id: "REQ-ENVELOPE", text: "Chosen-default teardrop envelope 34 × 22 × 9.2 mm, wall 1.1 mm, copper bezel 1.6 mm, 13 params.", source: "P4 pendant-spec params + dim-bezel-width" },
        { id: "REQ-PACKAGE", text: "Deliver a flagship pendant package with spec, BOM, mass basis, dimensions (58) and drawing.", source: "P16/P7 flagship.product family eeg-pendant", check: `${bom.length} BOM lines · ${components.length} components · ${dimensions.length} dimensions · ${tests.length} tests` },
        { id: "REQ-VARIANTS", text: "Deliver jewellery variations with preserved product identity and recorded lineage.", source: "P2 workshop.jewellery.variation (Copper/Second engines)" },
        { id: "REQ-3D", text: "Build a closed local 3D shell from the chosen-default envelope and export/read back STL and GLB.", source: "P8 local engineering runtime (scripts/p8-pendant-export.py)" },
        { id: "REQ-LIMITS", text: "Record open questions and limits honestly: unknown scale, no pendant STEP export, untextured GLB, shell-only mesh, medical/EEG claims not validated.", source: "P4 openQuestions + local runtime limitations" },
      ];
      const validation = checks([
        { name: "product specification id is eeg-pendant", ok: ps.id === "eeg-pendant", detail: String(ps.id) },
        { name: "specification counts match the pendant package", ok: dimensions.length === 58 && components.length === 34 && bom.length === 34 && tests.length === 28, detail: `dimensions=${dimensions.length} components=${components.length} bom=${bom.length} tests=${tests.length}` },
        { name: "specification mass basis is 58.59 g shipped / 46.59 g worn", ok: ps.massG === 58.59 && ps.wornMassG === 46.59, detail: `${String(ps.massG)} g / ${String(ps.wornMassG)} g` },
        { name: "specification validation passed", ok: spec.validation?.ok === true, detail: JSON.stringify(spec.validation ?? null) },
        { name: "10 open questions are carried into requirements", ok: openQuestions.length === 10, detail: `${openQuestions.length} open questions` },
        { name: "requirements include scale rule and chosen-default notes", ok: requirements.some((row) => row.id === "REQ-SCALE") && (state.pendant.fields?.length ?? 0) === 14, detail: `${state.pendant.fields?.length ?? 0} chosen-default fields` },
        { name: "requirements cover package, variants, 3D and limits", ok: ["REQ-PACKAGE", "REQ-VARIANTS", "REQ-3D", "REQ-LIMITS"].every((id) => requirements.some((row) => row.id === id)), detail: `${requirements.length} requirements` },
      ]);
      const file = writeRunArtifact(ctx, state, "requirements.json", runJson(ctx, ctx.recordId, "requirements", { summary: `Built ${requirements.length} pendant requirements from the P4 reference and product specification.`, requirements, specification: { id: ps.id, title: ps.title, dimensions: dimensions.length, components: components.length, bom: bom.length, tests: tests.length, massG: ps.massG, wornMassG: ps.wornMassG, massUnknownMaxG: ps.massUnknownMaxG, costAud: ps.costAud, requiredMassGroups: ps.requiredMassGroups ?? [], openQuestions }, specValidation: spec.validation ?? null }));
      return {
        outputs: { summary: `${requirements.length} requirements · ${dimensions.length} dimensions · ${components.length} components · ${bom.length} BOM lines · ${tests.length} tests · ${ps.massG} g shipped / ${ps.wornMassG} g worn · ${openQuestions.length} open questions`, requirements: requirements.map((row) => row.id), counts: { dimensions: dimensions.length, components: components.length, bom: bom.length, tests: tests.length, openQuestions: openQuestions.length }, massG: ps.massG, wornMassG: ps.wornMassG, costAud: ps.costAud, file },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "requirements validation failed"],
      };
    },
  },
  {
    id: "decomposition",
    name: "decomposition",
    title: "Decomposition — plan the pendant stages and component graph",
    begin: () => ({
      input: { requirements: "requirements.json", stages: [...P7_STAGE_ORDER] },
      capability: "Product workflow decomposition + P4 pendant component graph",
      tool: "workflow.decompose",
      arguments: { product: "eeg-pendant", stages: [...P7_STAGE_ORDER] },
    }),
    run: async (ctx, state) => {
      const ps = (ctx.specJson.productSpecification ?? {}) as Record<string, any>;
      const comps = Array.isArray(ps.components) ? (ps.components as Array<Record<string, any>>) : [];
      const refs = new Set(comps.map((comp) => String(comp.ref)));
      const refRows = comps.map((comp) => ({ ref: comp.ref, name: comp.name, qty: comp.qty, material: comp.material, purpose: comp.purpose, interfaces: comp.interfaces, dependsOn: comp.dependsOn ?? [], connectsTo: comp.connectsTo ?? [], basis: comp.basis }));
      const dangling: string[] = [];
      for (const row of refRows) {
        for (const ref of [...(row.dependsOn as string[]), ...(row.connectsTo as string[])]) if (!refs.has(String(ref))) dangling.push(`${row.ref}->${ref}`);
      }
      const tools = [
        { stage: "design-variations", tool: "workshop.jewellery.variation", capability: "P2 jewellery engine (Second.ts Mk 2) with lineage" },
        { stage: "component-construction", tool: "flagship.product", capability: "flagship eeg-pendant spec/BOM/mass/drawing package" },
        { stage: "component-construction", tool: "couture.design action=product template=pendant", capability: "Couture jewellery bezel-set pendant construction" },
        { stage: "3d-modeling", tool: "p8-pendant-export (scripts/p8-pendant-export.py)", capability: "local 3D runtime: STL + GLB shell, read-back" },
        { stage: "technical-documentation", tool: "p8-pendant-pdf + technical-documentation.json/md", capability: "datasheet PDF + JSON/Markdown from real package files" },
        { stage: "revision", tool: "p8-pendant-pdf rev2", capability: "documentation revision carrying the validation record" },
      ];
      const plan = {
        product: "eeg-pendant",
        stages: [...P7_STAGE_ORDER],
        components: refRows,
        transitions: [
          { from: "component-construction", to: "3d-modeling", passes: "P4 chosen-default params -> local shell STL/GLB" },
          { from: "3d-modeling", to: "technical-documentation", passes: "mesh health + package BOM/mass/drawing -> datasheet PDF" },
          { from: "validation", to: "revision", passes: "validation.json read-back -> datasheet rev2" },
        ],
        tools,
      };
      const validation = checks([
        { name: "all 11 workflow stages planned in P7 order", ok: plan.stages.length === P7_STAGE_ORDER.length && plan.stages[0] === "reference-input" && plan.stages[plan.stages.length - 1] === "delivery", detail: `${plan.stages.length} stages` },
        { name: "34 unique pendant components mapped", ok: refRows.length === 34 && refs.size === 34, detail: `${refRows.length} components / ${refs.size} unique refs` },
        { name: "component dependencies resolve inside the package", ok: dangling.length === 0, detail: dangling.length ? dangling.slice(0, 8).join(", ") : "no dangling refs" },
        { name: "tool plan covers jewellery, flagship, Couture, local 3D and docs", ok: tools.length === 6, detail: tools.map((row) => row.tool).join(" | ") },
        { name: "decomposition keeps chosen-defaults note", ok: state.pendant?.fields?.length === 14, detail: `${state.pendant?.fields?.length ?? 0} chosen-default fields` },
      ]);
      const file = writeRunArtifact(ctx, state, "decomposition.json", runJson(ctx, ctx.recordId, "decomposition", { summary: `Decomposed the pendant job into ${plan.stages.length} stages, ${refRows.length} components and ${tools.length} tools.`, plan }));
      return {
        outputs: { summary: `Decomposed the pendant job into ${refRows.length} components, ${plan.transitions.length} transitions and ${tools.length} tools across jewellery, flagship, Couture and local engineering.`, components: refRows.length, references: refs.size, dangling: dangling.length, tools: tools.map((row) => row.tool), stages: plan.stages, file },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "decomposition validation failed"],
      };
    },
  },
  {
    id: "design-variations",
    name: "design_variations",
    title: "Design variations — run the existing jewellery engine with lineage",
    begin: (ctx) => ({
      input: { projectId: ctx.projectId, parentAxes: { generation: 2, stage: "attempt", version: 2, finish: "copper", configuration: "oval" } },
      capability: "P2 jewellery engine (workshop.jewellery.variation -> Second.ts designCopperSecond) with parent lineage",
      tool: "workshop.jewellery.variation",
      arguments: { projectId: ctx.projectId, baseId: "p8-pendant-base", variantId: "p8-pendant-variant", parent: "p8-pendant-base", childAxes: { generation: 2, stage: "corrected", finish: "oxidised", configuration: "round" }, retainedId: "p8-pendant-retained", retainedAxes: { generation: 2, stage: "retained", finish: "oxidised", configuration: "round" } },
    }),
    run: async (ctx, state) => {
      ensureTools();
      const projectExists = Boolean(ProjectStore.getInstance().get(ctx.projectId));
      if (!projectExists) return { validation: checks([{ name: "project exists for jewellery variation", ok: false, detail: ctx.projectId }]), errors: ["project does not exist"] };
      const baseId = "p8-pendant-base";
      const variantId = "p8-pendant-variant";
      const retainedId = "p8-pendant-retained";
      const baseResult = await dispatchDirect("p8-var-base", ctx.recordId, "P8 pendant workflow: base jewellery variation", "workshop.jewellery.variation", { projectId: ctx.projectId, id: baseId, axes: { generation: 2, stage: "attempt", version: 2, finish: "copper", configuration: "oval" } });
      const childResult = await dispatchDirect("p8-var-child", ctx.recordId, "P8 pendant workflow: child jewellery variation with lineage", "workshop.jewellery.variation", { projectId: ctx.projectId, id: variantId, parent: baseId, axes: { generation: 2, stage: "corrected", finish: "oxidised", configuration: "round" } });
      const retainedResult = await dispatchDirect("p8-var-retained", ctx.recordId, "P8 pendant workflow: retained jewellery variation correcting the real collar take-up defect", "workshop.jewellery.variation", { projectId: ctx.projectId, id: retainedId, parent: variantId, axes: { generation: 2, stage: "retained", finish: "oxidised", configuration: "round" } });
      const baseData = (baseResult.data ?? {}) as Record<string, any>;
      const childData = (childResult.data ?? {}) as Record<string, any>;
      const retainedData = (retainedResult.data ?? {}) as Record<string, any>;
      const copiedBase: string[] = [];
      const copiedChild: string[] = [];
      const copiedRetained: string[] = [];
      const copyVariant = (data: Record<string, any>, dest: string, bucket: string[]): void => {
        const artifacts = (data.artifacts ?? {}) as Record<string, string>;
        for (const key of ["variant", "spec", "bom", "mass", "drawing"]) {
          const rel = artifacts[key];
          if (typeof rel !== "string") continue;
          const abs = path.resolve(ctx.workspaceRoot, rel);
          if (!inside(ctx.workspaceRoot, abs) || !existsSync(abs)) continue;
          const name = path.basename(abs);
          bucket.push(writeRunArtifact(ctx, state, `deliverables/jewellery-variants/${dest}/${name}`, readFileSync(abs)));
        }
      };
      copyVariant(baseData, "base", copiedBase);
      copyVariant(childData, "variant", copiedChild);
      copyVariant(retainedData, "retained", copiedRetained);
      const baseVariant = copiedBase.some((item) => item.endsWith("/variant.json")) ? readJsonAbs(path.join(ctx.runDir, "deliverables/jewellery-variants/base/variant.json")) : null;
      const childVariant = copiedChild.some((item) => item.endsWith("/variant.json")) ? readJsonAbs(path.join(ctx.runDir, "deliverables/jewellery-variants/variant/variant.json")) : null;
      const retainedVariant = copiedRetained.some((item) => item.endsWith("/variant.json")) ? readJsonAbs(path.join(ctx.runDir, "deliverables/jewellery-variants/retained/variant.json")) : null;
      const lineageOk = Boolean(baseVariant && childVariant && retainedVariant && baseVariant.kind === "workshop-jewellery-variant" && childVariant.kind === "workshop-jewellery-variant" && retainedVariant.kind === "workshop-jewellery-variant" && childVariant.parent === baseVariant.id && retainedVariant.parent === childVariant.id && retainedVariant.id !== childVariant.id && childVariant.identity?.title === baseVariant.identity?.title && childVariant.identity?.domain === baseVariant.identity?.domain && retainedVariant.identity?.title === baseVariant.identity?.title && retainedVariant.identity?.domain === baseVariant.identity?.domain);
      const changedAxes = Array.isArray(childVariant?.changedAxes) ? childVariant.changedAxes : [];
      const retainedChangedAxes = Array.isArray(retainedVariant?.changedAxes) ? retainedVariant.changedAxes : [];
      const realDefect = Array.isArray(childVariant?.checks?.failures) ? childVariant.checks.failures : [];
      const retainedFixed = Boolean(retainedVariant && retainedVariant.checks?.fail === 0 && retainedVariant.mass?.withinLimit === true && retainedVariant.accepted === true);
      const defectDetectedThenCorrected = realDefect.length > 0 && retainedFixed && baseVariant?.checks?.fail > 0 && childVariant?.checks?.fail > 0;
      const validation = checks([
        { name: "base jewellery variation tool call succeeded", ok: baseResult.ok, detail: baseResult.ok ? baseResult.content.slice(0, 180) : baseResult.content },
        { name: "child jewellery variation tool call succeeded", ok: childResult.ok, detail: childResult.ok ? childResult.content.slice(0, 180) : childResult.content },
        { name: "retained jewellery variation tool call succeeded", ok: retainedResult.ok, detail: retainedResult.ok ? retainedResult.content.slice(0, 180) : retainedResult.content },
        { name: "base variant wrote five files and delivered copies", ok: copiedBase.length === 5, detail: `${copiedBase.length} files` },
        { name: "child variant wrote five files and delivered copies", ok: copiedChild.length === 5, detail: `${copiedChild.length} files` },
        { name: "retained variant wrote five files and delivered copies", ok: copiedRetained.length === 5, detail: `${copiedRetained.length} files` },
        { name: "variants keep parent identity across three-level lineage", ok: lineageOk, detail: retainedVariant ? `${String(baseVariant?.id)} -> ${String(childVariant?.id)} -> ${String(retainedVariant.id)} · parent=${String(retainedVariant.parent)}` : "missing retained variant" },
        { name: "child records changed axes (stage, finish, configuration)", ok: ["stage", "finish", "configuration"].every((axis) => changedAxes.includes(axis)), detail: changedAxes.join(", ") },
        { name: "real jewellery defect appeared and was corrected by retained stage", ok: defectDetectedThenCorrected, detail: `attempt ${String(baseVariant?.checks?.pass)}/${String(baseVariant?.checks?.total)} -> corrected ${String(childVariant?.checks?.pass)}/${String(childVariant?.checks?.total)} (failures: ${realDefect.join(",") || "none"}) -> retained ${String(retainedVariant?.checks?.pass)}/${String(retainedVariant?.checks?.total)} (mass ${String(retainedVariant?.mass?.totalMassG)} g <= ${String(retainedVariant?.mass?.limitG)} g)` },
        { name: "retained correction records changed stage axis", ok: retainedChangedAxes.includes("stage"), detail: retainedChangedAxes.join(", ") || "none" },
      ]);
      const summary = { base: baseVariant ? { id: baseVariant.id, parent: baseVariant.parent, identity: baseVariant.identity, axes: baseVariant.axes, checks: baseVariant.checks, mass: baseVariant.mass, accepted: baseVariant.accepted } : null, child: childVariant ? { id: childVariant.id, parent: childVariant.parent, identity: childVariant.identity, axes: childVariant.axes, changedAxes: childVariant.changedAxes, checks: childVariant.checks, mass: childVariant.mass, accepted: childVariant.accepted } : null, retained: retainedVariant ? { id: retainedVariant.id, parent: retainedVariant.parent, identity: retainedVariant.identity, axes: retainedVariant.axes, changedAxes: retainedVariant.changedAxes, checks: retainedVariant.checks, mass: retainedVariant.mass, accepted: retainedVariant.accepted } : null, lineageOk, realDefect: { appearedInCorrected: realDefect, fixedRetained: retainedFixed, fixedBy: "existing Second.ts retained stage (braid take-up)" }, files: [...copiedBase, ...copiedChild, ...copiedRetained] };
      const file = writeRunArtifact(ctx, state, "design-variations.json", runJson(ctx, ctx.recordId, "design-variations", { summary, note: "P2 jewellery variation lineage: p8-pendant-base -> p8-pendant-variant -> p8-pendant-retained with the same product identity; the real j2-collar-takeup defect in the corrected variant is fixed by the engine's retained stage." }));
      return {
        outputs: { summary: `Jewellery lineage: ${String(baseVariant?.id)} (${String(baseVariant?.checks?.pass)}/${String(baseVariant?.checks?.total)}) -> ${String(childVariant?.id)} (${String(childVariant?.checks?.pass)}/${String(childVariant?.checks?.total)}, defect ${realDefect.join(",") || "none"}) -> ${String(retainedVariant?.id)} (${String(retainedVariant?.checks?.pass)}/${String(retainedVariant?.checks?.total)}); final ${String(retainedVariant?.mass?.totalMassG)} g.`, baseId, variantId, retainedId, lineageOk, changedAxes, realDefect, defectFixed: retainedFixed, baseChecks: baseVariant?.checks ?? null, childChecks: childVariant?.checks ?? null, retainedChecks: retainedVariant?.checks ?? null, baseMass: baseVariant?.mass ?? null, childMass: childVariant?.mass ?? null, retainedMass: retainedVariant?.mass ?? null, files: summary.files, file },
        artifacts: [...copiedBase, ...copiedChild, ...copiedRetained, file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "design variations validation failed"],
      };
    },
  },
  {
    id: "component-construction",
    name: "component_construction",
    title: "Component construction — flagship pendant package + Couture jewellery construction",
    begin: (ctx) => ({
      input: { projectId: ctx.projectId, product: "eeg-pendant", reference: "reference-pendant-h1-58" },
      capability: "flagship.product (eeg-pendant spec/BOM/mass/drawing) + couture.design product template pendant",
      tool: "flagship.product",
      arguments: { product: "eeg-pendant", projectId: ctx.projectId, coutureTemplate: "pendant" },
    }),
    run: async (ctx, state) => {
      ensureTools();
      const flagshipResult = await dispatchDirect("p8-flagship-product", ctx.recordId, "P8 pendant workflow: flagship eeg-pendant package", "flagship.product", { product: "eeg-pendant", projectId: ctx.projectId });
      const flagshipData = (flagshipResult.data ?? {}) as Record<string, any>;
      const sourceArtifacts = (flagshipData.artifacts ?? {}) as Record<string, string>;
      const copiedPackage: string[] = [];
      for (const key of ["spec", "bom", "mass", "drawing"]) {
        const rel = sourceArtifacts[key];
        if (typeof rel !== "string") continue;
        const abs = path.resolve(ctx.workspaceRoot, rel);
        if (!inside(ctx.workspaceRoot, abs) || !existsSync(abs)) continue;
        copiedPackage.push(writeRunArtifact(ctx, state, `deliverables/product-package/${path.basename(abs)}`, readFileSync(abs)));
      }
      const specFile = path.join(ctx.runDir, "deliverables/product-package/spec.json");
      const bomFile = path.join(ctx.runDir, "deliverables/product-package/bom.json");
      const massFile = path.join(ctx.runDir, "deliverables/product-package/mass.json");
      const drawingFile = path.join(ctx.runDir, "deliverables/product-package/drawing.svg");
      const packageSpec = existsSync(specFile) ? readJsonAbs(specFile) : null;
      const packageBom = existsSync(bomFile) ? readJsonAbs(bomFile) : null;
      const packageMass = existsSync(massFile) ? readJsonAbs(massFile) : null;
      const drawingText = existsSync(drawingFile) ? readFileSync(drawingFile, "utf8") : "";
      const coutureResult = await dispatchDirect("p8-couture-product", ctx.recordId, "P8 pendant workflow: Couture bezel-set pendant construction", "couture.design", { action: "product", template: "pendant", projectId: ctx.projectId, name: "P8 pendant · Couture bezel-set pendant study" });
      const coutureData = (coutureResult.data ?? {}) as Record<string, any>;
      const coutureChecks = Array.isArray(coutureData.checks) ? (coutureData.checks as Array<Record<string, any>>) : [];
      const coutureFile = writeRunArtifact(ctx, state, "deliverables/couture-pendant.json", runJson(ctx, ctx.recordId, "couture-pendant", { tool: "couture.design", arguments: { action: "product", template: "pendant", projectId: ctx.projectId, name: "P8 pendant · Couture bezel-set pendant study" }, result: { ok: coutureResult.ok, content: coutureResult.content }, objectId: coutureData.objectId ?? null, variables: coutureData.variables ?? null, checks: coutureChecks, limitations: coutureData.limitations ?? [] }));
      const artifacts = [...state.draftArtifacts, ...copiedPackage, coutureFile];
      ctx.tracker.setDraft({ createdAt: Date.now(), version: 1, summary: { stage: "component-construction", product: "eeg-pendant", components: packageSpec?.components?.length ?? 0, dimensions: packageSpec?.dimensions?.length ?? 0, bomLines: packageBom?.lineCount ?? 0, massG: packageMass?.massG ?? null, wornMassG: packageMass?.wornMassG ?? null, coutureObjectId: coutureData.objectId ?? null }, artifacts: [...new Set(state.draftArtifacts)], status: "draft", retained: true });
      const validation = checks([
        { name: "flagship.product tool call succeeded for eeg-pendant", ok: flagshipResult.ok && flagshipData.identity?.id === "eeg-pendant", detail: flagshipResult.ok ? flagshipResult.content.slice(0, 180) : flagshipResult.content },
        { name: "flagship package wrote spec, BOM, mass and drawing files", ok: copiedPackage.length === 4, detail: `${copiedPackage.length} files` },
        { name: "flagship package packages 34 components and 58 dimensions", ok: packageSpec?.components?.length === 34 && packageSpec?.dimensions?.length === 58 && packageSpec?.bom?.length === 34, detail: `components=${String(packageSpec?.components?.length)} dimensions=${String(packageSpec?.dimensions?.length)} bom=${String(packageSpec?.bom?.length)}` },
        { name: "flagship pendant mass is 58.59 g shipped / 46.59 g worn", ok: packageMass?.massG === 58.59 && packageMass?.wornMassG === 46.59 && packageSpec?.massG === 58.59, detail: `${String(packageMass?.massG)} g / ${String(packageMass?.wornMassG)} g` },
        { name: "BOM document lists every package line", ok: packageBom?.lineCount === 34 && Array.isArray(packageBom?.lines) && packageBom.lines.length === 34, detail: `${String(packageBom?.lineCount)} lines` },
        { name: "pendant drawing is a real SVG", ok: drawingText.includes("<svg") && drawingText.length > 500, detail: `${drawingText.length} bytes` },
        { name: "couture.design pendant product built", ok: coutureResult.ok && typeof coutureData.objectId === "string" && coutureChecks.every((check) => check.ok !== false), detail: coutureResult.ok ? `${String(coutureData.objectId)} · ${coutureChecks.filter((check) => check.ok !== false).length}/${coutureChecks.length} checks` : coutureResult.content },
      ]);
      return {
        outputs: { summary: `Flagship package: ${String(packageSpec?.components?.length ?? 0)} components, ${String(packageSpec?.dimensions?.length ?? 0)} dimensions, ${String(packageBom?.lineCount ?? 0)} BOM lines, ${String(packageMass?.massG ?? "?")} g shipped / ${String(packageMass?.wornMassG ?? "?")} g worn. Couture pendant study ${String(coutureData.objectId ?? "failed")}.`, files: artifacts, flagship: { identity: flagshipData.identity ?? null, bomLines: packageBom?.lineCount ?? 0, massG: packageMass?.massG ?? null, wornMassG: packageMass?.wornMassG ?? null, dimensions: packageSpec?.dimensions?.length ?? 0, components: packageSpec?.components?.length ?? 0, engineering: flagshipData.engineering ?? null }, couture: { objectId: coutureData.objectId ?? null, checks: coutureChecks, limitations: coutureData.limitations ?? [] } },
        artifacts,
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "component construction validation failed"],
      };
    },
  },
  {
    id: "3d-modeling",
    name: "3d_modeling",
    title: "3D modeling — local engineering runtime pendant shell STL/GLB",
    begin: (ctx) => ({
      input: { spec: "inputs/pendant-spec.json", chosenDefaults: "pendant-interpretation.json", runtime: ".lelu-engineering/shared/venv/bin/python" },
      capability: "P8 local engineering runtime (scripts/p8-pendant-export.py: trimesh + manifold3d + shapely)",
      tool: "p8.pendant-export",
      arguments: { script: DEFAULT_PENDANT_SCRIPT_PATH, python: toRecordPath(ctx, ctx.pythonAbs), env: { P8_OUT_DIR: toRecordPath(ctx, ctx.runDir), P8_PENDANT_SPEC: toRecordPath(ctx, ctx.specAbs) } },
    }),
    maxAttempts: 2,
    run: async (ctx, state, attempt) => {
      mkdirSync(path.join(ctx.runDir, "run-logs"), { recursive: true });
      const scriptAbs = ctx.pendantScriptAbs ?? path.resolve(ctx.workspaceRoot, DEFAULT_PENDANT_SCRIPT_PATH);
      const args = [scriptAbs];
      const env = { ...process.env, P8_OUT_DIR: ctx.runDir, P8_PENDANT_SPEC: ctx.specAbs };
      const started = Date.now();
      const result = spawnSync(ctx.pythonAbs, args, { cwd: ctx.workspaceRoot, env, encoding: "utf8", timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
      const durationMs = Date.now() - started;
      const exitCode = typeof result.status === "number" ? result.status : -1;
      const logText = [
        `# P8 pendant workflow run ${ctx.recordId} · project ${ctx.projectId} · attempt ${attempt}`,
        `# command: ${toRecordPath(ctx, ctx.pythonAbs)} ${toRecordPath(ctx, scriptAbs)}`,
        `# env: P8_OUT_DIR=${ctx.runDir} P8_PENDANT_SPEC=${ctx.specAbs}`,
        `# exitCode=${exitCode} signal=${String(result.signal ?? "")} durationMs=${durationMs}`,
        result.error ? `# spawn error: ${result.error.message}` : "",
        "--- stdout ---", result.stdout ?? "", "--- stderr ---", result.stderr ?? "", "",
      ].filter(Boolean).join("\n");
      const logPath = writeRunArtifact(ctx, state, `run-logs/p8-pendant-export-attempt-${attempt}.txt`, logText);
      const summaryAbs = path.join(ctx.runDir, "exports-summary.json");
      const summary = existsSync(summaryAbs) ? readJsonAbs(summaryAbs) : null;
      if (summary) {
        summary.runId = ctx.recordId;
        summary.projectId = ctx.projectId;
        writeFileSync(summaryAbs, JSON.stringify(summary, null, 2) + "\n");
      }
      const expectedFiles = ["pendant-shell.stl", "pendant-shell.glb"];
      const present = expectedFiles.filter((file) => existsSync(path.join(ctx.runDir, file)));
      const missing = expectedFiles.filter((file) => !present.includes(file));
      const artifactPaths: string[] = [];
      for (const file of [...present, ...(summary ? ["exports-summary.json"] : [])]) {
        const recordPath = toRecordPath(ctx, path.join(ctx.runDir, file));
        if (!ctx.tracker.record.artifacts.includes(recordPath)) ctx.tracker.addArtifact(recordPath);
        artifactPaths.push(recordPath);
      }
      artifactPaths.push(logPath);
      const stl = summary?.stl;
      const glb = summary?.glb;
      const stlShaOk = Boolean(stl?.sha256 && existsSync(path.join(ctx.runDir, "pendant-shell.stl")) && sha256(readFileSync(path.join(ctx.runDir, "pendant-shell.stl"))) === stl.sha256);
      const glbShaOk = Boolean(glb?.sha256 && existsSync(path.join(ctx.runDir, "pendant-shell.glb")) && sha256(readFileSync(path.join(ctx.runDir, "pendant-shell.glb"))) === glb.sha256);
      const validation = checks([
        { name: "P8 pendant runtime exited 0", ok: exitCode === 0 && !result.error, detail: result.error?.message ?? `exitCode=${exitCode} in ${durationMs} ms` },
        { name: "pendant STL and GLB exist", ok: missing.length === 0, detail: missing.length ? `missing: ${missing.join(", ")}` : expectedFiles.join(", ") },
        { name: "exports-summary kind is p8-pendant-exports", ok: summary?.kind === "p8-pendant-exports", detail: String(summary?.kind) },
        { name: "STL is a closed manifold volume", ok: stl?.health?.watertight === true && stl?.health?.manifold === true && stl?.health?.is_volume === true, detail: `${String(stl?.health?.triangles)} triangles, watertight=${String(stl?.health?.watertight)} manifold=${String(stl?.health?.manifold)}` },
        { name: "GLB read-back keeps triangles and closed mesh", ok: glb?.health?.watertight === true && glb?.health?.triangles === stl?.health?.triangles && glb?.health?.manifold === true, detail: `${String(glb?.health?.triangles)} triangles, ${String(glb?.bytes)} bytes` },
        { name: "pendant shell extents match chosen defaults 22 × 34 × 9.2 mm", ok: summary?.specExtentsMatch === true, detail: JSON.stringify(stl?.health?.extents_mm ?? null) },
        { name: "saved STL and GLB hashes match the runtime summary", ok: stlShaOk && glbShaOk, detail: `STL ${String(stl?.sha256 ?? "").slice(0, 12)}… GLB ${String(glb?.sha256 ?? "").slice(0, 12)}…` },
        { name: "pendant shell mass estimate is positive and recorded", ok: typeof summary?.massEstimateG === "number" && summary.massEstimateG > 0, detail: `${String(summary?.massEstimateG)} g copper shell estimate` },
      ]);
      state.pendant = { ...(state.pendant ?? {}), exportsSummary: summary ?? null };
      return {
        outputs: { summary: `Local 3D shell: ${String(stl?.health?.triangles ?? 0)} triangles, watertight=${String(stl?.health?.watertight)}, extents ${JSON.stringify(stl?.health?.extents_mm ?? null)} mm, copper shell mass estimate ${String(summary?.massEstimateG ?? "?")} g; STL and GLB read back.`, exitCode, durationMs, triangles: stl?.health?.triangles ?? null, manifold: stl?.health?.manifold ?? null, stlSha256: stl?.sha256 ?? null, glbSha256: glb?.sha256 ?? null, extentsMm: stl?.health?.extents_mm ?? null, massEstimateG: summary?.massEstimateG ?? null, files: artifactPaths },
        artifacts: artifactPaths,
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "3D modeling validation failed"],
      };
    },
  },
  {
    id: "technical-documentation",
    name: "technical_documentation",
    title: "Technical documentation — pendant datasheet JSON, Markdown and PDF",
    begin: () => ({
      input: { package: "deliverables/product-package/*", variations: "design-variations.json", model: "exports-summary.json" },
      capability: "P8 datasheet builder (real package files) + local runtime scripts/p8-pendant-pdf.py (reportlab + pypdfium2)",
      tool: "p8.pendant-pdf",
      arguments: { json: "deliverables/technical-documentation.json", markdown: "deliverables/technical-documentation.md", pdf: "deliverables/pendant-datasheet.pdf" },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      if (!state.pendant) throw new Error("pendant state is missing: earlier stage did not complete");
      const interpretation = readJsonAbs(path.join(ctx.runDir, "pendant-interpretation.json"));
      const spec = readJsonAbs(path.join(ctx.runDir, "inputs/pendant-spec.json"));
      const variations = readJsonAbs(path.join(ctx.runDir, "design-variations.json"));
      const exportsSummary = state.pendant.exportsSummary ?? readJsonAbs(path.join(ctx.runDir, "exports-summary.json"));
      const pkgSpec = readJsonAbs(path.join(ctx.runDir, "deliverables/product-package/spec.json"));
      const pkgBom = readJsonAbs(path.join(ctx.runDir, "deliverables/product-package/bom.json"));
      const pkgMass = readJsonAbs(path.join(ctx.runDir, "deliverables/product-package/mass.json"));
      const couture = readJsonAbs(path.join(ctx.runDir, "deliverables/couture-pendant.json"));
      const ps = spec.productSpecification ?? {};
      const doc: Record<string, any> = {
        kind: "p8-pendant-technical-documentation",
        runId: ctx.recordId,
        projectId: ctx.projectId,
        product: "eeg-pendant",
        workflow: "pendant-product-chain",
        identity: { id: pkgSpec.id, title: pkgSpec.title },
        revision: { version: 1, reason: "initial pendant technical documentation from the P8 workflow" },
        reference: { id: interpretation.referenceId, imagePath: "docs/missions/h1-58/reference/lelu-pendant-front.png", measuredCount: Object.keys(interpretation.measured ?? {}).length, unknownCount: (interpretation.unknowns ?? []).length },
        scaleStatement: [
          "The single LÉLU pendant reference photograph has no scale. Pixel extents and ratios are measured; absolute millimetres stay unknown.",
          "Every absolute millimetre used here is a chosen default from the P4 adapted spec or PendantSpecification, and every chosen default keeps its note.",
          "The copper bezel is taken from the reference as a material/feature choice; its width 1.6 mm is the existing PendantSpecification chosen default (dim-proposed-bezel), not a measurement.",
        ],
        package: { id: pkgSpec.id, title: pkgSpec.title, summary: pkgSpec.summary, components: pkgSpec.components?.length ?? 0, dimensions: pkgSpec.dimensions?.length ?? 0, bomLines: pkgBom.lineCount ?? 0, tests: pkgSpec.tests?.length ?? 0, massG: pkgMass.massG ?? null, wornMassG: pkgMass.wornMassG ?? null, massUnknownMaxG: pkgMass.massUnknownMaxG ?? null, costAud: pkgSpec.costAud ?? null, openQuestionsCount: (pkgSpec.openQuestions ?? []).length, engineeringMass: pkgMass.engineeringMass ?? null },
        chosenDefaults: interpretation.chosenDefaults ?? [],
        variants: variations.summary ?? {},
        model: exportsSummary,
        couture: { objectId: couture.objectId ?? null, checks: couture.checks ?? [], limitations: couture.limitations ?? [] },
        limitations: exportsSummary.limitations ?? [],
        openQuestions: ps.openQuestions ?? [],
        validation: null,
      };
      const docAbs = path.join(ctx.runDir, "deliverables/technical-documentation.json");
      const mdAbs = path.join(ctx.runDir, "deliverables/technical-documentation.md");
      const pdfAbs = path.join(ctx.runDir, "deliverables/pendant-datasheet.pdf");
      const docJsonPath = writeRunArtifact(ctx, state, "deliverables/technical-documentation.json", JSON.stringify(doc, null, 2) + "\n");
      const mdPath = writeRunArtifact(ctx, state, "deliverables/technical-documentation.md", pendantDatasheetMarkdown(doc));
      const pdfRun = runPendantPdfProcess(ctx, state, docAbs, pdfAbs, "run-logs/p8-pendant-pdf-attempt-1.txt", 1);
      const pdfBytes = existsSync(pdfAbs) ? readFileSync(pdfAbs) : Buffer.alloc(0);
      const pdfMagic = pdfBytes.subarray(0, 5).toString("latin1") === "%PDF-";
      doc.pdf = { file: "deliverables/pendant-datasheet.pdf", bytes: pdfBytes.length, sha256: sha256(pdfBytes), pages: pdfRun.pages, magic: pdfMagic };
      writeFileSync(docAbs, JSON.stringify(doc, null, 2) + "\n");
      const pdfPath = writeRunArtifact(ctx, state, "deliverables/pendant-datasheet.pdf", pdfBytes);
      const mdText = readFileSync(mdAbs, "utf8");
      const artifacts = [docJsonPath, mdPath, pdfPath, pdfRun.logPath];
      ctx.tracker.setDraft({ ...(ctx.tracker.record.draft ?? { createdAt: Date.now(), version: 1, summary: {}, artifacts: [], status: "draft", retained: true }), summary: { ...(ctx.tracker.record.draft?.summary as Record<string, unknown> | undefined ?? {}), techPackReady: true, datasheetPdf: pdfPath }, artifacts: [...new Set([...(ctx.tracker.record.draft?.artifacts ?? []), docJsonPath, mdPath, pdfPath])], status: "draft", retained: true });
      const validation = checks([
        { name: "technical datasheet JSON carries run and product identity", ok: doc.runId === ctx.recordId && doc.product === "eeg-pendant" && doc.identity?.id === "eeg-pendant", detail: `${String(doc.identity?.title)} · ${String(doc.package?.components)} components` },
        { name: "datasheet records 14 chosen defaults with notes", ok: Array.isArray(doc.chosenDefaults) && doc.chosenDefaults.length === 14 && doc.chosenDefaults.every((row: any) => typeof row.note === "string" && row.note.length > 0), detail: `${doc.chosenDefaults?.length ?? 0} chosen defaults` },
        { name: "datasheet records variant lineage and model health", ok: doc.variants?.lineageOk === true && doc.model?.stl?.health?.manifold === true, detail: `variants lineage=${String(doc.variants?.lineageOk)} · mesh manifold=${String(doc.model?.stl?.health?.manifold)}` },
        { name: "Markdown datasheet keeps the unknown-scale rule", ok: mdText.includes("absolute millimetres stay unknown") && mdText.includes("1.6 mm") && mdText.includes(String(ctx.recordId)), detail: `${mdText.length} bytes` },
        { name: "local runtime produced a real PDF datasheet", ok: pdfRun.exitCode === 0 && pdfMagic && pdfRun.pages >= 1, detail: `exit=${pdfRun.exitCode} · ${pdfBytes.length} bytes · ${pdfRun.pages} page(s) · ${pdfRun.durationMs} ms` },
        { name: "PDF is not empty and recorded in the datasheet JSON", ok: pdfBytes.length > 1000 && doc.pdf?.bytes === pdfBytes.length && doc.pdf?.sha256 === sha256(pdfBytes), detail: `sha256 ${sha256(pdfBytes).slice(0, 12)}…` },
      ]);
      return {
        outputs: { summary: `Pendant technical datasheet: JSON + Markdown + ${pdfRun.pages}-page PDF (${pdfBytes.length} bytes); 34 BOM lines, 58 dimensions, 58.59 g shipped / 46.59 g worn; chosen defaults documented.`, files: artifacts, pdf: { file: pdfPath, bytes: pdfBytes.length, pages: pdfRun.pages, sha256: sha256(pdfBytes), exitCode: pdfRun.exitCode }, package: doc.package, chosenDefaultsCount: doc.chosenDefaults.length },
        artifacts,
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "technical documentation validation failed"],
      };
    },
  },
  {
    id: "validation",
    name: "validation",
    title: "Validation — reopen every saved pendant file and verify it",
    begin: () => ({
      input: { artifacts: "all artifacts recorded by stages 1-8", checks: ["existence", "run ownership", "hashes", "package counts", "variants lineage", "3D topology", "PDF datasheet"] },
      capability: "Independent disk read-back (fs + sha256 + package/lineage/topology/PDF checks)",
      tool: "workflow.validate",
      arguments: { runDir: "current run directory" },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      const items: Array<{ name: string; ok: boolean; detail?: string }> = [];
      const checksums: Array<{ path: string; sha256: string; bytes: number }> = [];
      const artifactsBeforeValidation = [...ctx.tracker.record.artifacts];
      for (const recorded of artifactsBeforeValidation) {
        const abs = path.isAbsolute(recorded) ? recorded : path.resolve(ctx.workspaceRoot, recorded);
        const exists = existsSync(abs);
        const bytes = exists ? statSync(abs).size : 0;
        const fileSha = exists ? sha256(readFileSync(abs)) : "";
        if (exists) checksums.push({ path: recorded, sha256: fileSha, bytes });
        items.push({ name: `file exists: ${path.basename(recorded)}`, ok: exists && bytes > 0, detail: exists ? `${bytes} bytes · sha256 ${fileSha.slice(0, 12)}…` : "missing or empty" });
        items.push({ name: `file belongs to run directory: ${path.basename(recorded)}`, ok: exists && inside(ctx.runDir, abs), detail: exists ? path.relative(ctx.runDir, abs) || "." : "missing" });
      }
      const d = (name: string) => path.join(ctx.runDir, "deliverables", name);
      const j = (abs: string): Record<string, any> | null => { try { return existsSync(abs) ? readJsonAbs(abs) : null; } catch { return null; } };
      const interpretation = j(path.join(ctx.runDir, "pendant-interpretation.json"));
      const requirements = j(path.join(ctx.runDir, "requirements.json"));
      const decomposition = j(path.join(ctx.runDir, "decomposition.json"));
      const variations = j(path.join(ctx.runDir, "design-variations.json"));
      const pkgSpec = j(d("product-package/spec.json"));
      const pkgBom = j(d("product-package/bom.json"));
      const pkgMass = j(d("product-package/mass.json"));
      const drawing = existsSync(d("product-package/drawing.svg")) ? readFileSync(d("product-package/drawing.svg"), "utf8") : "";
      const baseVariant = j(d("jewellery-variants/base/variant.json"));
      const childVariant = j(d("jewellery-variants/variant/variant.json"));
      const retainedVariant = j(d("jewellery-variants/retained/variant.json"));
      const exportsSummary = j(path.join(ctx.runDir, "exports-summary.json"));
      const docJson = j(d("technical-documentation.json"));
      const docMd = existsSync(d("technical-documentation.md")) ? readFileSync(d("technical-documentation.md"), "utf8") : "";
      const pdfBytes = existsSync(d("pendant-datasheet.pdf")) ? readFileSync(d("pendant-datasheet.pdf")) : Buffer.alloc(0);
      const stlBytes = existsSync(path.join(ctx.runDir, "pendant-shell.stl")) ? readFileSync(path.join(ctx.runDir, "pendant-shell.stl")) : Buffer.alloc(0);
      const glbBytes = existsSync(path.join(ctx.runDir, "pendant-shell.glb")) ? readFileSync(path.join(ctx.runDir, "pendant-shell.glb")) : Buffer.alloc(0);
      items.push({ name: "interpretation file carries runId and 14 chosen defaults", ok: interpretation?.runId === ctx.recordId && interpretation?.chosenDefaults?.length === 14 && interpretation?.absoluteMmUnknown === true, detail: `${String(interpretation?.chosenDefaults?.length)} chosen defaults; ${String(interpretation?.unknowns?.length)} unknowns` });
      items.push({ name: "requirements file carries runId and 7 requirements", ok: requirements?.runId === ctx.recordId && requirements?.requirements?.length === 7, detail: `${String(requirements?.requirements?.length)} requirements` });
      items.push({ name: "decomposition file carries runId and 34 components with no dangling refs", ok: decomposition?.runId === ctx.recordId && decomposition?.plan?.components?.length === 34 && decomposition?.plan?.tools?.length === 6, detail: `${String(decomposition?.plan?.components?.length)} components, ${String(decomposition?.plan?.tools?.length)} tools` });
      items.push({ name: "design variations JSON carries runId", ok: variations?.runId === ctx.recordId, detail: String(variations?.runId ?? "missing") });
      items.push({ name: "jewellery variation lineage is intact and the real defect was corrected", ok: Boolean(baseVariant && childVariant && retainedVariant && childVariant.parent === baseVariant.id && retainedVariant.parent === childVariant.id && childVariant.identity?.title === baseVariant.identity?.title && retainedVariant.identity?.title === baseVariant.identity?.title && (childVariant.checks?.fail ?? 0) > 0 && retainedVariant.checks?.fail === 0 && retainedVariant.accepted === true), detail: `${String(baseVariant?.id)} (${String(baseVariant?.checks?.pass)}/${String(baseVariant?.checks?.total)}) -> ${String(childVariant?.id)} (${String(childVariant?.checks?.pass)}/${String(childVariant?.checks?.total)}) -> ${String(retainedVariant?.id)} (${String(retainedVariant?.checks?.pass)}/${String(retainedVariant?.checks?.total)})` });
      items.push({ name: "flagship pendant package counts are intact", ok: pkgSpec?.id === "eeg-pendant" && pkgSpec?.components?.length === 34 && pkgSpec?.dimensions?.length === 58 && pkgBom?.lineCount === 34 && pkgBom?.lines?.length === 34 && pkgSpec?.tests?.length === 28, detail: `components ${String(pkgSpec?.components?.length)}, dimensions ${String(pkgSpec?.dimensions?.length)}, BOM ${String(pkgBom?.lineCount)}, tests ${String(pkgSpec?.tests?.length)}` });
      items.push({ name: "flagship pendant mass is 58.59 g shipped / 46.59 g worn", ok: pkgMass?.massG === 58.59 && pkgMass?.wornMassG === 46.59, detail: `${String(pkgMass?.massG)} g / ${String(pkgMass?.wornMassG)} g` });
      items.push({ name: "pendant package drawing is readable SVG", ok: drawing.includes("<svg") && drawing.length > 500, detail: `${drawing.length} bytes` });
      items.push({ name: "pendant STL is the saved closed mesh hash and manifold", ok: exportsSummary?.stl?.sha256 === sha256(stlBytes) && exportsSummary?.stl?.bytes === stlBytes.length && exportsSummary?.stl?.health?.watertight === true && exportsSummary?.stl?.health?.manifold === true && exportsSummary?.specExtentsMatch === true, detail: `${String(exportsSummary?.stl?.health?.triangles)} triangles · ${stlBytes.length} bytes · extents ${JSON.stringify(exportsSummary?.stl?.health?.extents_mm ?? null)}` });
      items.push({ name: "pendant GLB is the saved mesh hash and triangle-identical to STL", ok: exportsSummary?.glb?.sha256 === sha256(glbBytes) && exportsSummary?.glb?.bytes === glbBytes.length && exportsSummary?.glb?.health?.triangles === exportsSummary?.stl?.health?.triangles && exportsSummary?.glb?.health?.watertight === true, detail: `${String(exportsSummary?.glb?.health?.triangles)} triangles · ${glbBytes.length} bytes` });
      items.push({ name: "technical datasheet JSON carries runId and package numbers", ok: docJson?.runId === ctx.recordId && docJson?.package?.massG === 58.59 && docJson?.package?.bomLines === 34 && docJson?.package?.dimensions === 58 && docJson?.chosenDefaults?.length === 14, detail: `${String(docJson?.package?.dimensions)} dims, ${String(docJson?.package?.bomLines)} BOM lines` });
      items.push({ name: "technical datasheet Markdown keeps scale and limitation notes", ok: docMd.includes("absolute millimetres stay unknown") && docMd.includes("no pendant STEP B-rep export"), detail: `${docMd.length} bytes` });
      items.push({ name: "technical datasheet PDF is real and page-read", ok: pdfBytes.subarray(0, 5).toString("latin1") === "%PDF-" && pdfBytes.length > 1000 && docJson?.pdf?.pages >= 1 && docJson?.pdf?.sha256 === sha256(pdfBytes), detail: `${pdfBytes.length} bytes · ${String(docJson?.pdf?.pages)} page(s)` });
      items.push({ name: "draft exists and is retained before delivery", ok: Boolean(ctx.record.draft) && ctx.record.draft?.retained === true && (ctx.record.draft?.artifacts?.length ?? 0) > 0, detail: `${String(ctx.record.draft?.artifacts?.length ?? 0)} draft artifacts retained` });
      const validation = checks(items);
      state.validationChecksums = checksums;
      state.validationPassed = items.filter((item) => item.ok).length;
      state.validationTotal = items.length;
      const file = writeRunArtifact(ctx, state, "deliverables/validation.json", runJson(ctx, ctx.recordId, "validation", { ok: validation.ok, passed: state.validationPassed, total: state.validationTotal, checks: validation.checks, files: checksums }));
      return {
        outputs: { summary: `Validation ${state.validationPassed}/${state.validationTotal} checks passed across ${checksums.length} prior artifacts.`, ok: validation.ok, passed: state.validationPassed, total: state.validationTotal, filesChecked: checksums.length, checksums, validationFile: file },
        artifacts: [file],
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "validation failed"],
      };
    },
  },
  {
    id: "revision",
    name: "revision",
    title: "Revision — revise the pendant datasheet with the validation record",
    begin: (ctx) => ({
      input: { validation: "deliverables/validation.json", datasheet: "deliverables/technical-documentation.json" },
      capability: "P8 datasheet revision builder + local runtime scripts/p8-pendant-pdf.py",
      tool: "p8.pendant-revise",
      arguments: { datasheet: "deliverables/technical-documentation-rev2.json", pdf: "deliverables/pendant-datasheet-rev2.pdf", projectId: ctx.projectId },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      const validationDoc = readJsonAbs(path.join(ctx.runDir, "deliverables/validation.json"));
      const originalAbs = path.join(ctx.runDir, "deliverables/technical-documentation.json");
      const original = readJsonAbs(originalAbs);
      const passed = Number(validationDoc.passed ?? state.validationPassed ?? 0);
      const total = Number(validationDoc.total ?? state.validationTotal ?? 0);
      const validationOk = validationDoc.ok === true;
      const reason = validationOk
        ? `validation ${passed}/${total} checks passed; no design defect found — revision 2 appends the validation record and keeps all limits visible`
        : `validation defect detected (${passed}/${total} checks passed) — revision 2 records the failure and corrective action`;
      const revised: Record<string, any> = JSON.parse(JSON.stringify(original)) as Record<string, any>;
      revised.revision = { version: 2, reason, previousVersion: 1, validation: { passed, total, ok: validationOk }, correctiveAction: validationOk ? null : validationDoc.checks?.filter((check: any) => !check.ok) ?? [] };
      revised.validation = { passed, total, ok: validationOk, file: "deliverables/validation.json" };
      const revJsonAbs = path.join(ctx.runDir, "deliverables/technical-documentation-rev2.json");
      const revMdAbs = path.join(ctx.runDir, "deliverables/technical-documentation-rev2.md");
      const revPdfAbs = path.join(ctx.runDir, "deliverables/pendant-datasheet-rev2.pdf");
      const revJsonPath = writeRunArtifact(ctx, state, "deliverables/technical-documentation-rev2.json", JSON.stringify(revised, null, 2) + "\n");
      const revMdPath = writeRunArtifact(ctx, state, "deliverables/technical-documentation-rev2.md", pendantDatasheetMarkdown(revised));
      const pdfRun = runPendantPdfProcess(ctx, state, revJsonAbs, revPdfAbs, "run-logs/p8-pendant-pdf-rev2-attempt-1.txt", 1);
      const revPdfBytes = existsSync(revPdfAbs) ? readFileSync(revPdfAbs) : Buffer.alloc(0);
      const pdfMagic = revPdfBytes.subarray(0, 5).toString("latin1") === "%PDF-";
      revised.pdf = { file: "deliverables/pendant-datasheet-rev2.pdf", bytes: revPdfBytes.length, sha256: sha256(revPdfBytes), pages: pdfRun.pages, magic: pdfMagic };
      writeFileSync(revJsonAbs, JSON.stringify(revised, null, 2) + "\n");
      const revPdfPath = writeRunArtifact(ctx, state, "deliverables/pendant-datasheet-rev2.pdf", revPdfBytes);
      const revMdText = readFileSync(revMdAbs, "utf8");
      state.revision = 2;
      state.documentRev = 2;
      const artifacts = [revJsonPath, revMdPath, revPdfPath, pdfRun.logPath];
      ctx.tracker.setDraft({ ...(ctx.tracker.record.draft ?? { createdAt: Date.now(), version: 1, summary: {}, artifacts: [], status: "draft", retained: true }), summary: { ...(ctx.tracker.record.draft?.summary as Record<string, unknown> | undefined ?? {}), datasheetRevision: 2, validation: `${passed}/${total}` }, artifacts: [...new Set([...(ctx.tracker.record.draft?.artifacts ?? []), revJsonPath, revMdPath, revPdfPath])], status: "draft", retained: true });
      const originalJsonSha = sha256(readFileSync(originalAbs));
      const revisedJsonSha = sha256(readFileSync(revJsonAbs));
      const validation = checks([
        { name: "validation record is readable and carries this run id", ok: validationDoc.runId === ctx.recordId && typeof validationDoc.ok === "boolean", detail: `${String(validationDoc.passed)}/${String(validationDoc.total)} passed · ok=${String(validationDoc.ok)}` },
        { name: "revision 2 JSON is a real changed revision", ok: revised.revision?.version === 2 && revised.runId === ctx.recordId && originalJsonSha !== revisedJsonSha, detail: `rev1 ${originalJsonSha.slice(0, 12)}… -> rev2 ${revisedJsonSha.slice(0, 12)}…` },
        { name: "revision records whether a design defect appeared", ok: validationOk ? revised.revision.correctiveAction === null : Array.isArray(revised.revision.correctiveAction) && revised.revision.correctiveAction.length > 0, detail: validationOk ? "no design defect found; validation record appended" : "defect findings carried into corrective action" },
        { name: "revision 2 Markdown states the revision and validation counts", ok: revMdText.includes(`${passed}/${total}`) && revMdText.includes("Revision 2"), detail: `${revMdText.length} bytes` },
        { name: "revision 2 PDF is real and page-read by the local runtime", ok: pdfRun.exitCode === 0 && pdfMagic && pdfRun.pages >= 1 && revPdfBytes.length > 1000, detail: `exit=${pdfRun.exitCode} · ${revPdfBytes.length} bytes · ${pdfRun.pages} page(s)` },
      ]);
      return {
        outputs: { summary: `Revision 2 datasheet: ${reason}; rev2 PDF ${revPdfBytes.length} bytes, ${pdfRun.pages} page(s).`, version: 2, previousVersion: 1, reason, validation: { passed, total, ok: validationOk }, defectFound: !validationOk, correctiveAction: revised.revision.correctiveAction, files: artifacts, pdf: { file: revPdfPath, bytes: revPdfBytes.length, pages: pdfRun.pages, sha256: sha256(revPdfBytes) } },
        artifacts,
        validation,
        errors: validation.ok ? [] : [validation.reason ?? "revision validation failed"],
      };
    },
  },
  {
    id: "delivery",
    name: "delivery",
    title: "Delivery — verify every pendant file belongs to the run and write the manifest",
    begin: (ctx) => ({
      input: { artifacts: "all recorded artifacts", runDir: ctx.runDir },
      capability: "ProductWorkflow delivery manifest + sha256 verification (product eeg-pendant)",
      tool: "workflow.deliver",
      arguments: { runId: ctx.recordId, projectId: ctx.projectId, product: "eeg-pendant" },
    }),
    maxAttempts: 1,
    run: async (ctx, state) => {
      const allArtifacts = [...ctx.tracker.record.artifacts];
      const verified: ProductWorkflowDeliveredArtifact[] = [];
      const items: Array<{ name: string; ok: boolean; detail?: string }> = [];
      for (const recorded of allArtifacts) {
        const abs = path.isAbsolute(recorded) ? recorded : path.resolve(ctx.workspaceRoot, recorded);
        const exists = existsSync(abs);
        const bytes = exists ? statSync(abs).size : 0;
        const fileSha = exists ? sha256(readFileSync(abs)) : "";
        const inRunDir = exists && inside(ctx.runDir, abs);
        const prior = state.validationChecksums?.find((entry) => entry.path === recorded);
        const unchanged = !prior || (prior.sha256 === fileSha && prior.bytes === bytes);
        items.push({ name: `deliverable exists and is non-empty: ${path.basename(recorded)}`, ok: exists && bytes > 0, detail: `${bytes} bytes` });
        items.push({ name: `deliverable belongs to run directory: ${path.basename(recorded)}`, ok: inRunDir, detail: exists ? path.relative(ctx.runDir, abs) : "missing" });
        if (prior) items.push({ name: `deliverable unchanged since validation: ${path.basename(recorded)}`, ok: unchanged, detail: unchanged ? "sha256 matches validation read-back" : "changed after validation" });
        if (exists && inRunDir) verified.push({ path: recorded, sha256: fileSha, bytes, stageId: stageOfArtifact(ctx.record, recorded) });
      }
      items.push({ name: "draft exists and is retained (not cleared)", ok: Boolean(ctx.record.draft) && ctx.record.draft?.retained === true && (ctx.record.draft?.artifacts.length ?? 0) > 0, detail: `${String(ctx.record.draft?.artifacts.length ?? 0)} draft artifacts retained` });
      const validation = checks(items);
      if (!validation.ok) return { outputs: { delivered: false, reason: validation.reason, files: verified.length }, artifacts: [], validation, errors: [validation.reason ?? "delivery verification failed"] };
      const manifestAbs = path.join(ctx.runDir, "run-manifest.json");
      const recordAbs = path.join(ctx.runDir, "run.json");
      const manifest = {
        kind: "product-workflow-manifest",
        runId: ctx.recordId,
        recordId: ctx.recordId,
        projectId: ctx.projectId,
        tool: ctx.record.tool,
        product: "eeg-pendant",
        workflow: "pendant-product-chain",
        createdAt: new Date().toISOString(),
        runDir: toRecordPath(ctx, ctx.runDir),
        recordPath: toRecordPath(ctx, recordAbs),
        files: verified,
        drafts: { retained: true, artifacts: ctx.record.draft?.artifacts ?? [] },
      };
      writeFileSync(manifestAbs, JSON.stringify(manifest, null, 2) + "\n");
      const manifestRead = JSON.parse(readFileSync(manifestAbs, "utf8")) as { recordId?: string; projectId?: string; product?: string; workflow?: string; files?: ProductWorkflowDeliveredArtifact[] };
      const manifestOk = manifestRead.recordId === ctx.recordId && manifestRead.projectId === ctx.projectId && manifestRead.product === "eeg-pendant" && manifestRead.workflow === "pendant-product-chain" && Array.isArray(manifestRead.files) && manifestRead.files.length === verified.length && manifestRead.files.every((entry) => inside(ctx.runDir, path.resolve(ctx.workspaceRoot, entry.path)) && existsSync(path.resolve(ctx.workspaceRoot, entry.path)));
      const deliveryValidation = checks([...items, { name: "manifest lists every deliverable with run, project and pendant identity", ok: manifestOk, detail: `${String(manifestRead.files?.length ?? 0)} files · ${String(manifestRead.recordId)} · ${String(manifestRead.projectId)}` }]);
      if (!deliveryValidation.ok) return { outputs: { delivered: false, reason: deliveryValidation.reason, files: verified.length }, artifacts: [], validation: deliveryValidation, errors: [deliveryValidation.reason ?? "delivery manifest verification failed"] };
      state.validationPassed = deliveryValidation.checks.filter((item) => item.ok).length;
      state.validationTotal = deliveryValidation.checks.length;
      ctx.tracker.setDelivery({ delivered: true, at: Date.now(), manifestPath: toRecordPath(ctx, manifestAbs), recordPath: toRecordPath(ctx, recordAbs), artifacts: verified });
      const totalBytes = verified.reduce((sum, entry) => sum + entry.bytes, 0);
      return {
        outputs: { summary: `Delivered ${verified.length} verified pendant files (${totalBytes} bytes) with manifest ${toRecordPath(ctx, manifestAbs)}.`, delivered: true, manifestPath: toRecordPath(ctx, manifestAbs), recordPath: toRecordPath(ctx, recordAbs), manifestRecordId: manifestRead.recordId, manifestProjectId: manifestRead.projectId, files: verified.length, totalBytes, artifacts: verified.map((entry) => ({ path: entry.path, bytes: entry.bytes, sha256: entry.sha256, stageId: entry.stageId ?? null })) },
        artifacts: verified.map((entry) => entry.path),
        validation: deliveryValidation,
        errors: [],
      };
    },
  },
];

function skipRemainingStages(
  stages: StageDefinition[],
  tracker: ProductWorkflowTracker,
  fromIndex: number,
  reason: string,
): void {
  for (let index = fromIndex; index < stages.length; index += 1) {
    const def = stages[index];
    const stage = tracker.beginStage({ id: def.id, name: def.name, title: def.title });
    const now = Date.now();
    tracker.recordStageAttempt(stage, { attempt: 1, status: "stopped", startedAt: now, endedAt: now, error: `not run: ${reason}` });
    tracker.endStage(stage, {
      status: "skipped",
      finalStatus: "skipped",
      validation: { ok: false, checks: [], reason: `not run: ${reason}` },
      errors: [`not run: ${reason}`],
    });
    tracker.addStep({
      toolOrEngine: "workflow",
      action: def.title,
      status: "stopped",
      reason: `not run: ${reason}`,
      stageId: def.id,
      finalStatus: "skipped",
      validation: stage.validation,
      errors: stage.errors,
      retryAttempts: 0,
      correctiveAction: null,
    });
  }
}

export async function runProductWorkflow(input: ProductWorkflowEngineOptions = {}): Promise<ProductWorkflowEngineResult> {
  ensureNodeShims();
  ensureTools();
  const product: ProductWorkflowProductId = input.product === "pendant" ? "pendant" : "vest";
  const isPendant = product === "pendant";
  const stages = isPendant ? PENDANT_STAGES : STAGES;
  const productFamily = isPendant ? "eeg-pendant" : "slime-vest";
  const workflow = isPendant ? "pendant-product-chain" : "vest-product-chain";
  const tool = isPendant ? "pendant.product-chain" : "vest.product-chain";
  const defaultTitle = isPendant ? "LÉLU EEG pendant — unified product workflow" : "Slime Vest — unified product workflow";
  const workspaceRoot = path.resolve(input.workspaceRoot ?? process.cwd());
  const projects = ProjectStore.getInstance();
  let projectId = input.projectId?.trim();
  if (!projectId) {
    const created = projects.create({
      name: input.projectName?.trim() || (isPendant ? "LÉLU EEG pendant — unified workflow" : "Slime Vest — unified workflow"),
      description: isPendant
        ? "Unified product workflow project (P8): P4 pendant reference -> jewellery variations + flagship package -> local 3D STL/GLB -> datasheet PDF -> delivery."
        : "Unified product workflow project (P7): P4 reference -> P5 pattern/BOM/docs -> P6 local 3D runtime -> delivery.",
    });
    projectId = created.id;
  } else if (!projects.get(projectId)) {
    /* Browser-owned project: adopt the exact project id into this runtime so server-side product tools can validate and save objects for it. The browser still owns and displays its local project record. */
    projects.ensure(projectId, {
      name: input.projectName?.trim() || (isPendant ? "LÉLU EEG pendant — unified workflow" : "Slime Vest — unified workflow"),
      description: isPendant
        ? "Browser-owned project adopted for the P8 pendant product workflow run."
        : "Browser-owned project adopted for the P7 vest product workflow run.",
    });
  }
  const outputRoot = path.resolve(workspaceRoot, input.outputRoot ?? (isPendant ? DEFAULT_PENDANT_OUTPUT_ROOT : DEFAULT_VEST_OUTPUT_ROOT));
  const tracker = startProductWorkflow({
    projectId,
    tool,
    title: input.title?.trim() || defaultTitle,
    product: productFamily,
    workflow,
  });
  const record = tracker.record;
  const runDir = path.join(outputRoot, record.id);
  mkdirSync(runDir, { recursive: true });

  const referenceAbs = path.resolve(workspaceRoot, input.referenceRecordPath ?? (isPendant ? DEFAULT_PENDANT_RECORD_PATH : DEFAULT_VEST_RECORD_PATH));
  const specAbs = path.resolve(workspaceRoot, input.specPath ?? (isPendant ? DEFAULT_PENDANT_SPEC_PATH : DEFAULT_VEST_SPEC_PATH));
  const pythonAbs = path.resolve(workspaceRoot, input.pythonPath ?? DEFAULT_PYTHON_PATH);
  const p6Abs = path.resolve(workspaceRoot, input.p6ScriptPath ?? DEFAULT_P6_SCRIPT_PATH);
  const pendantScriptAbs = path.resolve(workspaceRoot, input.pendantScriptPath ?? DEFAULT_PENDANT_SCRIPT_PATH);
  let reference: ReferenceRecord;
  let specJson: StageContext["specJson"];
  try {
    reference = JSON.parse(readFileSync(referenceAbs, "utf8")) as ReferenceRecord;
    specJson = JSON.parse(readFileSync(specAbs, "utf8")) as StageContext["specJson"];
  } catch (error) {
    const reason = `Reference input could not be read: ${error instanceof Error ? error.message : String(error)}`;
    skipRemainingStages(stages, tracker, 0, reason);
    tracker.setDraft({ createdAt: Date.now(), version: 1, summary: { stage: "failed-before-draft" }, artifacts: [], status: "draft", retained: true });
    tracker.setDelivery({ delivered: false, reason });
    const finished = tracker.finish("failed", reason);
    const recordPath = path.join(runDir, "run.json");
    writeFileSync(recordPath, JSON.stringify(finished.record, null, 2) + "\n");
    adoptProductWorkflowRecord(finished.record);
    writeFileSync(recordPath, JSON.stringify(finished.record, null, 2) + "\n");
    return { ok: false, record: finished.record, runDir, manifestPath: null, recordPath: toRecordPath({ workspaceRoot }, recordPath), files: [] };
  }
  const supportMask = reference.supportFiles?.find((file) => /mask/i.test(file.role ?? "") || /mask/i.test(file.path))?.path;
  const maskRel = input.maskPath ?? supportMask ?? DEFAULT_VEST_MASK_PATH;
  const maskAbs = path.resolve(workspaceRoot, maskRel);
  const ctx: StageContext = {
    product,
    workspaceRoot,
    runDir,
    projectId,
    recordId: record.id,
    record,
    tracker,
    referenceAbs,
    specAbs,
    maskAbs,
    pythonAbs,
    p6Abs,
    pendantScriptAbs,
    reference,
    specJson,
    maskFromInput: Boolean(input.maskPath),
  };
  const state: WorkflowState = {
    exports: [],
    draftArtifacts: [],
    deliveryFailed: false,
    skipped: false,
  };

  let failedStageId: P7StageId | null = null;
  let failureReason: string | undefined;

  for (let stageIndex = 0; stageIndex < stages.length; stageIndex += 1) {
    const def = stages[stageIndex];
    const begin = def.begin(ctx, state);
    const stage = tracker.beginStage({
      id: def.id,
      name: def.name,
      title: def.title,
      input: begin.input,
      capability: begin.capability,
      tool: begin.tool,
      arguments: begin.arguments,
    });
    const maxAttempts = def.maxAttempts ?? 1;
    let attempt = 0;
    let success: StageAttemptResult | null = null;
    let lastFailure: StageAttemptResult | null = null;
    let correctiveAction: string | null = null;
    while (attempt < maxAttempts) {
      attempt += 1;
      const startedAt = Date.now();
      try {
        const result = await def.run(ctx, state, attempt);
        const attemptError = result.validation.ok ? undefined : result.validation.reason ?? result.errors?.join("; ") ?? "validation failed";
        tracker.recordStageAttempt(stage, {
          attempt,
          status: result.validation.ok ? "succeeded" : "failed",
          startedAt,
          endedAt: Date.now(),
          ...(attemptError ? { error: attemptError } : {}),
          validation: result.validation,
        });
        if (result.validation.ok) {
          success = result;
          break;
        }
        lastFailure = result;
        if (attempt < maxAttempts) {
          correctiveAction = `Attempt ${attempt + 1}: retried "${def.id}" after failure — ${attemptError}`;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const failedValidation: ProductWorkflowValidationResult = { ok: false, checks: [], reason: message };
        tracker.recordStageAttempt(stage, { attempt, status: "failed", startedAt, endedAt: Date.now(), error: message, validation: failedValidation });
        lastFailure = { validation: failedValidation, errors: [message] };
        if (attempt < maxAttempts) {
          correctiveAction = `Attempt ${attempt + 1}: retried "${def.id}" after error — ${message}`;
        }
      }
    }

    if (!success) {
      const failureText = lastFailure?.validation.reason ?? lastFailure?.errors?.join("; ") ?? "stage failed";
      tracker.endStage(stage, {
        status: "failed",
        finalStatus: "failed",
        outputs: lastFailure?.outputs,
        artifacts: lastFailure?.artifacts,
        validation: lastFailure?.validation ?? { ok: false, checks: [], reason: failureText },
        errors: lastFailure?.errors ?? [failureText],
        correctiveAction,
      });
      tracker.addStep({
        toolOrEngine: begin.tool,
        action: def.title,
        status: "failed",
        result: lastFailure?.outputs ?? null,
        artifacts: lastFailure?.artifacts,
        reason: failureText,
        stageId: def.id,
        input: begin.input,
        capability: begin.capability,
        tool: begin.tool,
        arguments: begin.arguments,
        outputs: lastFailure?.outputs,
        validation: lastFailure?.validation ?? { ok: false, checks: [], reason: failureText },
        errors: stage.errors,
        retryAttempts: stage.retryAttempts,
        correctiveAction,
        finalStatus: "failed",
        attempts: stage.attempts,
      });
      failedStageId = def.id;
      failureReason = `${def.id} failed: ${failureText}`;
      break;
    }

    tracker.endStage(stage, {
      status: "succeeded",
      finalStatus: "succeeded",
      outputs: success.outputs,
      artifacts: success.artifacts,
      validation: success.validation,
      errors: success.errors,
      correctiveAction,
    });
    tracker.addStep({
      toolOrEngine: begin.tool,
      action: def.title,
      status: "succeeded",
      result: success.outputs,
      artifacts: success.artifacts,
      stageId: def.id,
      input: begin.input,
      capability: begin.capability,
      tool: begin.tool,
      arguments: begin.arguments,
      outputs: success.outputs,
      validation: success.validation,
      errors: stage.errors,
      retryAttempts: stage.retryAttempts,
      correctiveAction,
      finalStatus: "succeeded",
      attempts: stage.attempts,
    });
  }

  const recordPathAbs = path.join(runDir, "run.json");
  let finalStatus: ProductWorkflowFinalStatus = "succeeded";
  let manifestPath: string | null = record.delivery?.manifestPath ?? null;

  if (failedStageId) {
    finalStatus = "failed";
    skipRemainingStages(stages, tracker, stages.findIndex((def) => def.id === failedStageId) + 1, failureReason ?? "earlier stage failed");
    state.deliveryFailed = true;
    state.failureReason = failureReason;
    tracker.setDelivery({ delivered: false, reason: failureReason ?? "workflow failed before delivery", recordPath: toRecordPath(ctx, recordPathAbs) });
    if (record.draft) {
      /* Draft stays exactly as built; a failed delivery NEVER clears it. */
      tracker.setDraft({ ...record.draft, retained: true, status: "draft" });
    }
  } else if (record.delivery?.delivered) {
    if (record.draft) tracker.setDraft({ ...record.draft, retained: true, status: "delivered" });
    finalStatus = "succeeded";
  } else {
    finalStatus = "failed";
    failureReason = failureReason ?? "delivery did not happen";
    tracker.setDelivery({ delivered: false, reason: failureReason, recordPath: toRecordPath(ctx, recordPathAbs) });
    if (record.draft) tracker.setDraft({ ...record.draft, retained: true, status: "draft" });
  }

  const finished = tracker.finish(finalStatus, finalStatus === "succeeded" ? undefined : failureReason ?? "workflow failed");
  writeFileSync(recordPathAbs, JSON.stringify(finished.record, null, 2) + "\n");
  adoptProductWorkflowRecord(finished.record);
  writeFileSync(recordPathAbs, JSON.stringify(finished.record, null, 2) + "\n");
  manifestPath = finished.record.delivery?.manifestPath ?? null;
  const files = finished.record.delivery?.artifacts ?? [];
  return {
    ok: finished.record.status === "succeeded" && finished.record.delivery?.delivered === true,
    record: finished.record,
    runDir,
    manifestPath,
    recordPath: toRecordPath(ctx, recordPathAbs),
    files,
  };
}

/** P7 compatibility wrapper: product-agnostic engine with product "vest". */
export async function runVestProductWorkflow(input: VestWorkflowEngineOptions = {}): Promise<ProductWorkflowEngineResult> {
  return runProductWorkflow({ ...input, product: "vest" });
}

/** P8 entry: the same engine and 11-stage record with product "pendant" (eeg-pendant). */
export async function runPendantProductWorkflow(input: ProductWorkflowEngineOptions = {}): Promise<ProductWorkflowEngineResult> {
  return runProductWorkflow({ ...input, product: "pendant" });
}
