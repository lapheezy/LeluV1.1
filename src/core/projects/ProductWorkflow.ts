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
 * There is no second store: the finished record is saved as one item in the
 * existing ProjectStore (`kind: "workflow"`, `projectId`, `data` = record).
 * Refused runs leave a record that says so and why, but no creative object
 * or file is written.
 * ==========================================================
 */

import ProjectStore, { type ProjectItem } from "./ProjectStore";

export type ProductWorkflowStatus = "running" | "succeeded" | "failed" | "stopped";
export type ProductWorkflowFinalStatus = Exclude<ProductWorkflowStatus, "running">;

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
}

export interface ProductWorkflowStepInput {
  toolOrEngine: string;
  action: string;
  status?: ProductWorkflowStep["status"];
  result?: unknown;
  artifacts?: string[];
  reason?: string;
}

export interface StartProductWorkflowInput {
  projectId: string;
  tool: string;
  title: string;
  product?: string;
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

  constructor(input: StartProductWorkflowInput) {
    const now = Date.now();
    this.record = {
      kind: "product-workflow-run",
      id: workflowId(),
      projectId: input.projectId,
      tool: input.tool,
      title: input.title,
      ...(input.product ? { product: input.product } : {}),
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
    };
    this.record.steps.push(step);
    for (const artifact of input.artifacts ?? []) {
      if (!this.record.artifacts.includes(artifact)) this.record.artifacts.push(artifact);
    }
    return step;
  }

  /** Save the single run record through ProjectStore. */
  finish(status: ProductWorkflowFinalStatus, reason?: string): { record: ProductWorkflowRecord; item: ProjectItem | undefined } {
    if (this.savedItem) return { record: this.record, item: this.savedItem };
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
        `${this.record.steps.length} step(s) · ${this.record.artifacts.length} artefact(s)` +
        (this.record.reason ? ` · ${this.record.reason}` : ""),
      meta: {
        source: "product-workflow",
        workflowId: this.record.id,
        projectId: this.record.projectId,
        status,
        tool: this.record.tool,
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
