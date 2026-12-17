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
export const DEFAULT_PYTHON_PATH = ".lelu-engineering/shared/venv/bin/python";
export const DEFAULT_P6_SCRIPT_PATH = "scripts/p6-vest-export.py";

export interface VestWorkflowEngineOptions {
  projectId?: string;
  projectName?: string;
  workspaceRoot?: string;
  outputRoot?: string;
  referenceRecordPath?: string;
  specPath?: string;
  maskPath?: string;
  pythonPath?: string;
  p6ScriptPath?: string;
  title?: string;
}

export interface VestWorkflowEngineResult {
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
  toolsRegistered = true;
}

interface StageContext {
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
  reference: ReferenceRecord;
  specJson: { family?: string; flagship?: { id?: string; title?: string; params?: Record<string, unknown> } };
  maskFromInput: boolean;
}

interface WorkflowState {
  params?: VestBlockParams;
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
  const payload = { kind: `p7-vest-${name}`, runId, projectId: ctx.projectId, ...body };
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
        artifacts: [],
        validation: deliveryValidation,
        errors: [],
      };
    },
  },
];

function skipRemainingStages(
  tracker: ProductWorkflowTracker,
  fromIndex: number,
  reason: string,
): void {
  for (let index = fromIndex; index < STAGES.length; index += 1) {
    const def = STAGES[index];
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

export async function runVestProductWorkflow(input: VestWorkflowEngineOptions = {}): Promise<VestWorkflowEngineResult> {
  ensureNodeShims();
  ensureTools();
  const workspaceRoot = path.resolve(input.workspaceRoot ?? process.cwd());
  const projects = ProjectStore.getInstance();
  let projectId = input.projectId?.trim();
  if (!projectId) {
    const created = projects.create({
      name: input.projectName?.trim() || "Slime Vest — unified workflow",
      description: "Unified product workflow project (P7): P4 reference -> P5 pattern/BOM/docs -> P6 local 3D runtime -> delivery.",
    });
    projectId = created.id;
  } else if (!projects.get(projectId)) {
    /* Browser-owned project: the engine still runs and returns the record; the browser adopts it into its local store. */
  }
  const outputRoot = path.resolve(workspaceRoot, input.outputRoot ?? DEFAULT_VEST_OUTPUT_ROOT);
  const tracker = startProductWorkflow({
    projectId,
    tool: "vest.product-chain",
    title: input.title?.trim() || "Slime Vest — unified product workflow",
    product: "slime-vest",
    workflow: "vest-product-chain",
  });
  const record = tracker.record;
  const runDir = path.join(outputRoot, record.id);
  mkdirSync(runDir, { recursive: true });

  const referenceAbs = path.resolve(workspaceRoot, input.referenceRecordPath ?? DEFAULT_VEST_RECORD_PATH);
  const specAbs = path.resolve(workspaceRoot, input.specPath ?? DEFAULT_VEST_SPEC_PATH);
  const pythonAbs = path.resolve(workspaceRoot, input.pythonPath ?? DEFAULT_PYTHON_PATH);
  const p6Abs = path.resolve(workspaceRoot, input.p6ScriptPath ?? DEFAULT_P6_SCRIPT_PATH);
  let reference: ReferenceRecord;
  let specJson: StageContext["specJson"];
  try {
    reference = JSON.parse(readFileSync(referenceAbs, "utf8")) as ReferenceRecord;
    specJson = JSON.parse(readFileSync(specAbs, "utf8")) as StageContext["specJson"];
  } catch (error) {
    const reason = `Reference input could not be read: ${error instanceof Error ? error.message : String(error)}`;
    skipRemainingStages(tracker, 0, reason);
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

  for (let stageIndex = 0; stageIndex < STAGES.length; stageIndex += 1) {
    const def = STAGES[stageIndex];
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
    skipRemainingStages(tracker, STAGES.findIndex((def) => def.id === failedStageId) + 1, failureReason ?? "earlier stage failed");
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
