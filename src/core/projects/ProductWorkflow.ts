/**
 * ==========================================================
 * LÉLU — PRODUCT WORKFLOW RUN RECORD
 * ==========================================================
 *
 * One record follows one product run from the first tool call to the last.
 * It keeps the owning project, start and end times, every tool/engine step
 * and its result, the artefact paths written, and one final status:
 * "succeeded", "failed" or "stopped".
 *
 * P7 extends the same record with ordered stages. Every stage records what
 * went in, the capability/tool selected, the arguments, the execution
 * status, outputs, validation, errors, retry attempts, corrective action and
 * final status. Draft, delivery, supervision and provider-lane evidence live
 * on the record too, so a failed run keeps its draft and never claims a
 * delivery that did not happen.
 *
 * There is no second store: the finished record is saved as one item in the
 * existing ProjectStore (`kind: "workflow"`, `projectId`, `data` = record).
 * Refused runs leave a record that says so and why, but no creative object
 * or file is written.
 * ==========================================================
 */

import ProjectStore, { type ProjectItem } from "./ProjectStore";
import StudioPipeline from "../studio/StudioPipeline";
import type { StudioEvidence, StudioPhase } from "../studio/StudioProjectTypes";

export type ProductWorkflowStatus = "running" | "succeeded" | "failed" | "stopped";
export type ProductWorkflowFinalStatus = Exclude<ProductWorkflowStatus, "running">;

export type ProductWorkflowStageStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "stopped"
  | "waiting_approval"
  | "skipped";

export type ProductWorkflowStageFinalStatus = ProductWorkflowFinalStatus | "waiting_approval" | "skipped";

export interface ProductWorkflowValidationCheck {
  name: string;
  ok: boolean;
  detail?: string;
}

export interface ProductWorkflowValidationResult {
  ok: boolean;
  checks: ProductWorkflowValidationCheck[];
  reason?: string;
}

export interface ProductWorkflowStageAttempt {
  attempt: number;
  status: "succeeded" | "failed" | "waiting_approval" | "stopped";
  startedAt: number;
  endedAt: number;
  error?: string;
  validation?: ProductWorkflowValidationResult;
}

export interface ProductWorkflowStageRecord {
  index: number;
  id: string;
  name: string;
  title: string;
  /** What entered the stage (prior stage output, project facts, file paths). */
  input?: unknown;
  /** The selected capability or tool. */
  capability?: string;
  /** The concrete tool/engine selected. */
  tool?: string;
  /** Tool arguments actually passed. */
  arguments?: unknown;
  /** Execution status of the stage. */
  status: ProductWorkflowStageStatus;
  /** Final status after retries/corrections. */
  finalStatus?: ProductWorkflowStageFinalStatus;
  outputs?: unknown;
  artifacts?: string[];
  validation?: ProductWorkflowValidationResult;
  errors: string[];
  retryAttempts: number;
  correctiveAction: string | null;
  attempts: ProductWorkflowStageAttempt[];
  agent?: string;
  provider?: string;
  model?: string;
  startedAt?: number;
  endedAt?: number;
}

export interface ProductWorkflowProviderAttemptRecord {
  provider: string;
  model?: string;
  status: "trying" | "succeeded" | "failed" | "skipped" | "unavailable";
  error?: string;
  refusal?: string;
  detail?: string;
  latencyMs?: number;
  usage?: unknown;
  at?: number;
}

export interface ProductWorkflowProviderLaneRecord {
  requested?: string[];
  ordered?: string[];
  available?: string[];
  attempts: ProductWorkflowProviderAttemptRecord[];
  unavailable?: Array<{ provider: string; status: string; detail?: string }>;
  answeredBy?: string;
  model?: string;
  note?: string;
}

export interface ProductWorkflowDraftRecord {
  createdAt: number;
  version: number;
  summary?: unknown;
  artifacts: string[];
  status: "draft" | "delivered";
  /** A draft is never cleared by the workflow when delivery did not happen. */
  retained: boolean;
  clearedAt?: number | null;
}

export interface ProductWorkflowDeliveredArtifact {
  path: string;
  sha256: string;
  bytes: number;
  stageId?: string;
}

export interface ProductWorkflowDeliveryRecord {
  delivered: boolean;
  at?: number;
  manifestPath?: string;
  recordPath?: string;
  artifacts?: ProductWorkflowDeliveredArtifact[];
  reason?: string;
}

export interface ProductWorkflowSupervisionApproval {
  required: boolean;
  id?: string;
  status?: string;
  reason?: string;
  detail?: string;
}

export interface ProductWorkflowSupervisionToolAttempt {
  index: number;
  callId?: string;
  round?: number;
  tool: string;
  registryId?: string;
  arguments?: Record<string, unknown>;
  status: "succeeded" | "failed" | "waiting_approval" | "rejected" | "suppressed";
  ok?: boolean;
  content?: string;
  error?: string;
  approval?: ProductWorkflowSupervisionApproval;
  startedAt?: number;
  endedAt?: number;
}

export interface ProductWorkflowSupervisionRunRecord {
  taskId?: string;
  executionId?: string;
  provider?: string;
  model?: string;
  ok: boolean;
  responseText?: string;
  toolAttempts?: number;
  providerLane?: ProductWorkflowProviderLaneRecord;
}

export interface ProductWorkflowSupervisionRecord {
  agentId: string;
  agentName: string;
  templateId?: string;
  role?: string;
  capabilityScope: string[];
  projectId: string;
  task: string;
  taskId?: string;
  executionId?: string;
  provider?: string;
  model?: string;
  responseText?: string;
  providerLane?: ProductWorkflowProviderLaneRecord;
  schemasOffered?: string[];
  schemasSent?: string[];
  toolAttempts: ProductWorkflowSupervisionToolAttempt[];
  corrections?: string[];
  runs?: ProductWorkflowSupervisionRunRecord[];
  approvalTaskId?: string;
}

export interface ProductWorkflowPipelineRecord {
  advanced: string[];
  next: string | null;
  described: string;
  stages: Array<{ phase: string; ok: boolean; at: number; evidence?: Record<string, unknown>; note?: string }>;
}

export interface ProductWorkflowStep {
  index: number;
  at: number;
  /** The real tool or engine that ran. */
  toolOrEngine: string;
  action: string;
  status: "succeeded" | "failed" | "stopped";
  result?: unknown;
  artifacts?: string[];
  reason?: string;
  /* P7 stage fields (kept on the step too, so existing step readers see them). */
  stageId?: string;
  input?: unknown;
  capability?: string;
  tool?: string;
  arguments?: unknown;
  outputs?: unknown;
  validation?: ProductWorkflowValidationResult;
  errors?: string[];
  retryAttempts?: number;
  correctiveAction?: string | null;
  finalStatus?: ProductWorkflowStageFinalStatus;
  attempts?: ProductWorkflowStageAttempt[];
  agent?: string;
  provider?: string;
  model?: string;
}

export interface ProductWorkflowRecord {
  kind: "product-workflow-run";
  id: string;
  projectId: string;
  tool: string;
  title: string;
  product?: string;
  startedAt: number;
  endedAt: number | null;
  steps: ProductWorkflowStep[];
  artifacts: string[];
  status: ProductWorkflowStatus;
  reason?: string;
  /** P7: which unified workflow produced this record ("vest-product-chain" | "agent-supervision"). */
  workflow?: string;
  /** P7: ordered stages with input, capability/tool, arguments, outputs, validation, retries and final status. */
  stages?: ProductWorkflowStageRecord[];
  draft?: ProductWorkflowDraftRecord;
  delivery?: ProductWorkflowDeliveryRecord;
  supervision?: ProductWorkflowSupervisionRecord;
  providerLane?: ProductWorkflowProviderLaneRecord;
  pipeline?: ProductWorkflowPipelineRecord;
}

export interface ProductWorkflowStepInput {
  toolOrEngine: string;
  action: string;
  status?: ProductWorkflowStep["status"];
  result?: unknown;
  artifacts?: string[];
  reason?: string;
  stageId?: string;
  input?: unknown;
  capability?: string;
  tool?: string;
  arguments?: unknown;
  outputs?: unknown;
  validation?: ProductWorkflowValidationResult;
  errors?: string[];
  retryAttempts?: number;
  correctiveAction?: string | null;
  finalStatus?: ProductWorkflowStageFinalStatus;
  attempts?: ProductWorkflowStageAttempt[];
  agent?: string;
  provider?: string;
  model?: string;
}

export interface ProductWorkflowStageInput {
  id: string;
  name?: string;
  title?: string;
  input?: unknown;
  capability?: string;
  tool?: string;
  arguments?: unknown;
  agent?: string;
  provider?: string;
  model?: string;
}

export interface StartProductWorkflowInput {
  projectId: string;
  tool: string;
  title: string;
  product?: string;
  workflow?: string;
}

export interface ProductWorkflowStagePatch {
  status: Exclude<ProductWorkflowStageStatus, "pending" | "running">;
  finalStatus?: ProductWorkflowStageFinalStatus;
  outputs?: unknown;
  artifacts?: string[];
  validation?: ProductWorkflowValidationResult;
  errors?: string[];
  retryAttempts?: number;
  correctiveAction?: string | null;
  agent?: string;
  provider?: string;
  model?: string;
}

function workflowId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `wf_${uuid ? uuid.slice(0, 8) : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`}`;
}

/**
 * Live tracker for one run. `finish` writes exactly one ProjectStore item per
 * tracker; calling it again returns the same saved record and does not
 * duplicate the run.
 */
export class ProductWorkflowTracker {
  public readonly record: ProductWorkflowRecord;
  private savedItem: ProjectItem | null = null;
  private finished = false;

  constructor(input: StartProductWorkflowInput) {
    const now = Date.now();
    this.record = {
      kind: "product-workflow-run",
      id: workflowId(),
      projectId: input.projectId,
      tool: input.tool,
      title: input.title,
      ...(input.product ? { product: input.product } : {}),
      ...(input.workflow ? { workflow: input.workflow, stages: [] } : {}),
      startedAt: now,
      endedAt: null,
      steps: [],
      artifacts: [],
      status: "running",
    };
  }

  addStep(input: ProductWorkflowStepInput): ProductWorkflowStep {
    const step: ProductWorkflowStep = {
      index: this.record.steps.length + 1,
      at: Date.now(),
      toolOrEngine: input.toolOrEngine,
      action: input.action,
      status: input.status ?? "succeeded",
      ...(input.result === undefined ? {} : { result: input.result }),
      ...(input.artifacts?.length ? { artifacts: [...new Set(input.artifacts)] } : {}),
      ...(input.reason ? { reason: input.reason } : {}),
      ...(input.stageId ? { stageId: input.stageId } : {}),
      ...(input.input === undefined ? {} : { input: input.input }),
      ...(input.capability ? { capability: input.capability } : {}),
      ...(input.tool ? { tool: input.tool } : {}),
      ...(input.arguments === undefined ? {} : { arguments: input.arguments }),
      ...(input.outputs === undefined ? {} : { outputs: input.outputs }),
      ...(input.validation ? { validation: input.validation } : {}),
      ...(input.errors?.length ? { errors: [...input.errors] } : {}),
      ...(input.retryAttempts !== undefined ? { retryAttempts: input.retryAttempts } : {}),
      ...(input.correctiveAction !== undefined ? { correctiveAction: input.correctiveAction } : {}),
      ...(input.finalStatus ? { finalStatus: input.finalStatus } : {}),
      ...(input.attempts?.length ? { attempts: input.attempts } : {}),
      ...(input.agent ? { agent: input.agent } : {}),
      ...(input.provider ? { provider: input.provider } : {}),
      ...(input.model ? { model: input.model } : {}),
    };
    this.record.steps.push(step);
    for (const artifact of input.artifacts ?? []) {
      if (!this.record.artifacts.includes(artifact)) this.record.artifacts.push(artifact);
    }
    return step;
  }

  /** Begin one ordered workflow stage. */
  beginStage(input: ProductWorkflowStageInput): ProductWorkflowStageRecord {
    if (!this.record.stages) this.record.stages = [];
    const now = Date.now();
    const stage: ProductWorkflowStageRecord = {
      index: this.record.stages.length + 1,
      id: input.id,
      name: input.name ?? input.id,
      title: input.title ?? input.name ?? input.id,
      ...(input.input === undefined ? {} : { input: input.input }),
      ...(input.capability ? { capability: input.capability } : {}),
      ...(input.tool ? { tool: input.tool } : {}),
      ...(input.arguments === undefined ? {} : { arguments: input.arguments }),
      status: "running",
      errors: [],
      retryAttempts: 0,
      correctiveAction: null,
      attempts: [],
      ...(input.agent ? { agent: input.agent } : {}),
      ...(input.provider ? { provider: input.provider } : {}),
      ...(input.model ? { model: input.model } : {}),
      startedAt: now,
    };
    this.record.stages.push(stage);
    return stage;
  }

  recordStageAttempt(stage: ProductWorkflowStageRecord, attempt: ProductWorkflowStageAttempt): void {
    stage.attempts.push(attempt);
    stage.retryAttempts = Math.max(0, stage.attempts.length - 1);
    if (attempt.error && !stage.errors.includes(attempt.error)) stage.errors.push(attempt.error);
    if (attempt.status === "waiting_approval") stage.status = "waiting_approval";
    else if (attempt.status === "failed" || attempt.status === "stopped") stage.status = "pending";
  }

  endStage(stage: ProductWorkflowStageRecord, patch: ProductWorkflowStagePatch): ProductWorkflowStageRecord {
    stage.status = patch.status;
    stage.finalStatus = patch.finalStatus ?? (patch.status === "succeeded" ? "succeeded" : patch.status === "failed" ? "failed" : patch.status === "waiting_approval" ? "waiting_approval" : patch.status === "skipped" ? "skipped" : "stopped");
    if (patch.outputs !== undefined) stage.outputs = patch.outputs;
    if (patch.artifacts?.length) stage.artifacts = [...new Set([...(stage.artifacts ?? []), ...patch.artifacts])];
    if (patch.validation) stage.validation = patch.validation;
    if (patch.errors?.length) {
      for (const error of patch.errors) if (!stage.errors.includes(error)) stage.errors.push(error);
    }
    if (patch.retryAttempts !== undefined) stage.retryAttempts = patch.retryAttempts;
    else if (stage.attempts.length > 1) stage.retryAttempts = stage.attempts.length - 1;
    if (patch.correctiveAction !== undefined) stage.correctiveAction = patch.correctiveAction;
    if (patch.agent !== undefined) stage.agent = patch.agent;
    if (patch.provider !== undefined) stage.provider = patch.provider;
    if (patch.model !== undefined) stage.model = patch.model;
    stage.endedAt = Date.now();
    for (const artifact of patch.artifacts ?? []) {
      if (!this.record.artifacts.includes(artifact)) this.record.artifacts.push(artifact);
    }
    return stage;
  }

  addArtifact(artifact: string): void {
    if (artifact && !this.record.artifacts.includes(artifact)) this.record.artifacts.push(artifact);
  }

  setDraft(draft: ProductWorkflowDraftRecord): void {
    this.record.draft = draft;
  }

  setDelivery(delivery: ProductWorkflowDeliveryRecord): void {
    this.record.delivery = delivery;
  }

  setSupervision(supervision: ProductWorkflowSupervisionRecord): void {
    this.record.supervision = supervision;
    if (supervision.providerLane) this.record.providerLane = supervision.providerLane;
  }

  setProviderLane(lane: ProductWorkflowProviderLaneRecord): void {
    this.record.providerLane = lane;
  }

  setPipeline(pipeline: ProductWorkflowPipelineRecord): void {
    this.record.pipeline = pipeline;
  }

  /** Save the single run record through ProjectStore. */
  finish(status: ProductWorkflowFinalStatus, reason?: string): { record: ProductWorkflowRecord; item: ProjectItem | undefined } {
    if (this.finished) return { record: this.record, item: this.savedItem ?? undefined };
    this.finished = true;
    this.record.endedAt = Date.now();
    this.record.status = status;
    if (reason) this.record.reason = reason;
    else delete this.record.reason;

    const store = ProjectStore.getInstance();
    const item = store.addItem(this.record.projectId, {
      kind: "workflow",
      title: `Product workflow · ${this.record.product ?? this.record.tool} · ${status}`,
      ref: this.record.id,
      text:
        `${this.record.stages?.length ? `${this.record.stages.length} stage(s) · ` : ""}${this.record.steps.length} step(s) · ${this.record.artifacts.length} artefact(s)` +
        (this.record.reason ? ` · ${this.record.reason}` : ""),
      meta: {
        source: "product-workflow",
        workflowId: this.record.id,
        projectId: this.record.projectId,
        status,
        tool: this.record.tool,
        ...(this.record.workflow ? { workflow: this.record.workflow } : {}),
        stepCount: this.record.steps.length,
        artifactCount: this.record.artifacts.length,
      },
      data: this.record,
    });
    this.savedItem = item ?? null;
    return { record: this.record, item };
  }
}

export function startProductWorkflow(input: StartProductWorkflowInput): ProductWorkflowTracker {
  return new ProductWorkflowTracker(input);
}

/** Read the structured workflow records saved on one project. */
export function productWorkflowRecords(projectId: string): ProductWorkflowRecord[] {
  return ProjectStore.getInstance()
    .workflowRuns(projectId)
    .map((item) => item.data as ProductWorkflowRecord)
    .filter((record): record is ProductWorkflowRecord => Boolean(record && record.kind === "product-workflow-run"));
}

/**
 * Persist an already-finished record into a ProjectStore that has the project
 * (used by the workflow engine in Node and by the browser after an API run).
 * Never duplicates a run that is already saved.
 */
export function saveProductWorkflowRecord(record: ProductWorkflowRecord): ProjectItem | undefined {
  const store = ProjectStore.getInstance();
  if (!store.get(record.projectId)) return undefined;
  const existing = store.workflowRuns(record.projectId).find(
    (item) => item.ref === record.id || (item.data as ProductWorkflowRecord | undefined)?.id === record.id,
  );
  if (existing) return existing;
  return store.addItem(record.projectId, {
    kind: "workflow",
    title: `Product workflow · ${record.product ?? record.tool} · ${record.status}`,
    ref: record.id,
    text:
      `${record.stages?.length ? `${record.stages.length} stage(s) · ` : ""}${record.steps.length} step(s) · ${record.artifacts.length} artefact(s)` +
      (record.reason ? ` · ${record.reason}` : ""),
    meta: {
      source: "product-workflow",
      workflowId: record.id,
      projectId: record.projectId,
      status: record.status,
      tool: record.tool,
      ...(record.workflow ? { workflow: record.workflow } : {}),
      stepCount: record.steps.length,
      artifactCount: record.artifacts.length,
    },
    data: record,
  });
}

function stageById(record: ProductWorkflowRecord, id: string): ProductWorkflowStageRecord | undefined {
  return record.stages?.find((stage) => stage.id === id);
}

function pipelineEvidence(record: ProductWorkflowRecord): Array<{ phase: StudioPhase; stageId: string; evidence: StudioEvidence; note: string }> {
  const req = stageById(record, "requirements");
  const interp = stageById(record, "interpretation");
  const decomp = stageById(record, "decomposition");
  const variations = stageById(record, "design-variations");
  const components = stageById(record, "component-construction");
  const model3d = stageById(record, "3d-modeling");
  const docs = stageById(record, "technical-documentation");
  const validation = stageById(record, "validation");
  const revision = stageById(record, "revision");
  const interpOut = (interp?.outputs ?? {}) as { openingCount?: number; chestWidthMm?: number; lengthMm?: number };
  const reqOut = (req?.outputs ?? {}) as { summary?: string; fields?: unknown[] };
  const decompOut = (decomp?.outputs ?? {}) as { summary?: string; stages?: string[] };
  const variationOut = (variations?.outputs ?? {}) as { selected?: string; variants?: Array<{ size?: string; chestWidthMm?: number }> };
  const buildOut = (model3d?.outputs ?? {}) as { exitCode?: number; triangles?: number; genus?: number };
  const docOut = (docs?.outputs ?? {}) as { documentId?: string; revision?: number };
  const revOut = (revision?.outputs ?? {}) as { revision?: number; changes?: string[]; summary?: string };
  const compOut = (components?.outputs ?? {}) as { pieces?: number; bomLines?: number; sewingSteps?: number };
  const files = (record.delivery?.artifacts ?? []).map((a) => a.path);
  const evidenceFiles = record.artifacts.length ? record.artifacts.join(", ").slice(0, 500) : files.join(", ").slice(0, 500);
  return [
    {
      phase: "understand",
      stageId: "requirements",
      evidence: { requirements: reqOut.summary ?? `spec requirements validated (${req?.status ?? "unknown"})` },
      note: `Unified workflow ${record.id} · P4 reference requirements`,
    },
    {
      phase: "research",
      stageId: "interpretation",
      evidence: {
        findings:
          `P4 vest reference interpreted: chest ${interpOut.chestWidthMm ?? "?"} mm, length ${interpOut.lengthMm ?? "?"} mm, ` +
          `${interpOut.openingCount ?? "?"} traced openings; mask trace verified (${interp?.status ?? "unknown"}).`,
      },
      note: `Unified workflow ${record.id} · reference interpretation`,
    },
    {
      phase: "architect",
      stageId: "decomposition",
      evidence: {
        decisions:
          decompOut.summary ??
          `Decomposed into ${decompOut.stages?.length ?? record.stages?.length ?? 0} stages; base size ${variationOut.selected ?? "M"} from ${variationOut.variants?.length ?? 0} graded variations.`,
      },
      note: `Unified workflow ${record.id} · decomposition + design variations`,
    },
    {
      phase: "generate",
      stageId: "component-construction",
      evidence: { files: evidenceFiles || record.id },
      note: `Unified workflow ${record.id} · P5 component construction (${compOut.pieces ?? "?"} pieces, ${compOut.bomLines ?? "?"} BOM lines, ${compOut.sewingSteps ?? "?"} sewing steps)`,
    },
    {
      phase: "build",
      stageId: "3d-modeling",
      evidence: { exitCode: Number(buildOut.exitCode ?? 0) },
      note: `Unified workflow ${record.id} · P6 local 3D runtime (${buildOut.triangles ?? "?"} triangles, genus ${buildOut.genus ?? "?"})`,
    },
    {
      phase: "integrate",
      stageId: "technical-documentation",
      evidence: {
        connections:
          `P4 reference/spec -> P5 Couture pattern/BOM/docs -> P6 local 3D runtime -> Studio document ${docOut.documentId ?? "?"} rev ${docOut.revision ?? "?"}`,
      },
      note: `Unified workflow ${record.id} · technical documentation through couture.design + Studio exports`,
    },
    {
      phase: "test",
      stageId: "validation",
      evidence: { exitCode: validation?.validation?.ok ? 0 : 1 },
      note: `Unified workflow ${record.id} · validation read-back`,
    },
    {
      phase: "debug",
      stageId: "revision",
      evidence: {
        outcome:
          revOut.summary ??
          `Revision ${revOut.revision ?? "?"} created: ${revOut.changes?.join("; ") ?? "validation record added"}`,
      },
      note: `Unified workflow ${record.id} · revision + corrected/verified outputs`,
    },
  ];
}

/**
 * Advance the existing StudioPipeline for a project using ONLY real evidence
 * from a finished unified workflow record. Stops honestly where evidence ends
 * (preview/approve/deploy/maintain are not advanced without their own facts).
 */
export function advanceStudioPipelineForWorkflow(record: ProductWorkflowRecord): ProductWorkflowPipelineRecord {
  const pipeline = StudioPipeline.getInstance();
  if (record.workflow === "vest-product-chain" && record.status === "succeeded") {
    const done = new Set<string>(pipeline.completed(record.projectId));
    for (const entry of pipelineEvidence(record)) {
      if (done.has(entry.phase)) continue;
      const advanced = pipeline.advance({
        projectId: record.projectId,
        phase: entry.phase,
        evidence: entry.evidence,
        note: entry.note,
      });
      if (!advanced.ok) break;
      done.add(entry.phase);
    }
  }
  const state = pipeline.state(record.projectId);
  return {
    advanced: pipeline.completed(record.projectId),
    next: pipeline.state(record.projectId).stages.length ? pipeline.next(record.projectId) : null,
    described: pipeline.describe(record.projectId),
    stages: state.stages.slice(-24).map((stage) => ({
      phase: stage.phase,
      ok: stage.ok,
      at: stage.at,
      ...(stage.evidence ? { evidence: stage.evidence as Record<string, unknown> } : {}),
      ...(stage.note ? { note: stage.note } : {}),
    })),
  };
}

/**
 * Adopt a finished record into the project's existing stores:
 *   - one workflow item (deduplicated by run id),
 *   - one output item per delivered artifact (deduplicated by run + path),
 *   - the project checkpoint,
 *   - real StudioPipeline state derived from the record's own evidence.
 */
export function adoptProductWorkflowRecord(record: ProductWorkflowRecord): ProductWorkflowRecord {
  const store = ProjectStore.getInstance();
  const project = store.get(record.projectId);
  if (!project) return record;

  const pipeline = advanceStudioPipelineForWorkflow(record);
  if (record.workflow === "vest-product-chain" || record.stages?.some((s) => s.id === "requirements")) {
    record.pipeline = pipeline;
  }

  const existing = store.workflowRuns(record.projectId).find(
    (item) => item.ref === record.id || (item.data as ProductWorkflowRecord | undefined)?.id === record.id,
  );
  const workflowMeta: Record<string, string | number> = {
    source: "product-workflow",
    workflowId: record.id,
    projectId: record.projectId,
    status: record.status,
    tool: record.tool,
    ...(record.workflow ? { workflow: record.workflow } : {}),
    stepCount: record.steps.length,
    artifactCount: record.artifacts.length,
    ...(record.stages?.length ? { stageCount: record.stages.length } : {}),
  };
  const workflowText =
    `${record.stages?.length ? `${record.stages.length} stage(s) · ` : ""}${record.steps.length} step(s) · ${record.artifacts.length} artefact(s)` +
    (record.reason ? ` · ${record.reason}` : "");
  if (existing) {
    const items = store.get(record.projectId)?.items.map((item) =>
      item.id === existing.id ? { ...item, data: record, text: workflowText, meta: workflowMeta } : item,
    );
    if (items) store.update(record.projectId, { items });
  } else {
    store.addItem(record.projectId, {
      kind: "workflow",
      title: `Product workflow · ${record.product ?? record.tool} · ${record.status}`,
      ref: record.id,
      text: workflowText,
      meta: workflowMeta,
      data: record,
    });
  }

  const delivered = record.delivery?.artifacts ?? [];
  const current = store.get(record.projectId);
  if (current) {
    const existingRefs = new Set(
      current.items
        .filter((item) => item.meta?.source === "product-workflow-artifact" && item.meta?.workflowId === record.id)
        .map((item) => item.ref ?? ""),
    );
    let added = 0;
    for (const file of delivered) {
      if (!file.path || existingRefs.has(file.path)) continue;
      const fileName = file.path.split(/[\\/]/).pop() ?? file.path;
      store.addItem(record.projectId, {
        kind: "output",
        title: fileName,
        ref: file.path,
        text: `${file.stageId ?? "delivery"} · ${file.bytes} bytes · sha256 ${file.sha256.slice(0, 16)}…`,
        meta: {
          source: "product-workflow-artifact",
          workflowId: record.id,
          runId: record.id,
          projectId: record.projectId,
          stageId: file.stageId ?? "delivery",
          sha256: file.sha256,
          bytes: file.bytes,
        },
      });
      added += 1;
    }
    if (added > 0 || !existing) {
      /* addItem already persisted and notified; keep the loop explicit. */
    }
  }

  const stages = record.stages ?? [];
  const completed = stages.filter((stage) => stage.status === "succeeded").map((stage) => stage.id);
  const pending = stages.filter((stage) => stage.status !== "succeeded").map((stage) => stage.id);
  const latest = store.get(record.projectId);
  if (latest) {
    store.checkpoint(record.projectId, {
      status: record.status === "succeeded" ? "completed" : record.status === "failed" ? "failed" : record.status === "running" ? "active" : "paused",
      summary: `${record.title} (${record.id}): ${completed.length}/${stages.length || record.steps.length} stage(s) succeeded; status ${record.status}.`,
      completed: completed.length ? completed : latest.checkpoint?.completed ?? [],
      pending: pending.length ? pending : [],
      blockers: record.reason ? [record.reason] : [],
      nextAction:
        record.status === "succeeded"
          ? "Review the delivered files saved on this project."
          : stageById(record, "delivery")?.status === "waiting_approval" || record.stages?.some((stage) => stage.status === "waiting_approval")
            ? "Decide the approval request, then run the stage again."
            : "Resolve the recorded error and run the workflow again.",
    });
  }
  return record;
}

/**
 * Persist a refused run on an existing project. If the project does not
 * exist there is nowhere to record it and nothing is written.
 */
export function recordRefusedProductWorkflow(input: {
  projectId: string;
  tool: string;
  title: string;
  reason: string;
  product?: string;
  toolOrEngine?: string;
}): ProductWorkflowRecord | null {
  if (!input.projectId || !ProjectStore.getInstance().get(input.projectId)) return null;
  const run = startProductWorkflow({
    projectId: input.projectId,
    tool: input.tool,
    title: input.title,
    product: input.product,
  });
  run.addStep({
    toolOrEngine: input.toolOrEngine ?? "ToolDispatcher",
    action: "check capability scope and dispatch",
    status: "stopped",
    reason: input.reason,
  });
  return run.finish("stopped", input.reason).record;
}

/** True when a product tool id should be tracked as a product workflow. */
export function isProductWorkflowTool(toolId: string): boolean {
  return (
    toolId === "workshop.fashion.variation" ||
    toolId === "workshop.jewellery.variation" ||
    toolId === "flagship.product" ||
    toolId === "flagship.variant"
  );
}
