/**
 * ==========================================================
 * LÉLU — AGENT SUPERVISION (P7)
 * ==========================================================
 *
 * The main LÉLU runtime supervises an EXISTING agent (Fashion Designer,
 * Designer / product-design, …) while that agent does real work:
 *
 *   • the agent discovers capabilities from its scoped catalog and schemas
 *     (`tools_offered` events carry exactly what the provider saw);
 *   • the agent chooses and calls tools itself through the ONE existing
 *     provider lane (AIService.delegate -> ProviderResolver tool loop:
 *     Groq gpt-oss-120b -> OpenRouter nemotron-3-ultra:free ->
 *     gemma-4-31b-it:free -> Local), with every refusal kept word for word;
 *   • tool calls are dispatched under the agent's own capability scope;
 *   • restricted tools go through the normal ApprovalGate path;
 *   • the supervisor inspects the result, records failures verbatim, and
 *     (when a failed call was not corrected in the same run) sends a
 *     correction follow-up to the SAME agent, never a new agent and never a
 *     second orchestrator;
 *   • everything lands in one ProductWorkflow record: stages, attempts,
 *     retry counts, corrective action, provider lane, supervision details,
 *     real output files, draft and delivery.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import AgentRunner from "../agents/AgentRunner";
import AgentStore from "../agents/AgentStore";
import ProjectStore from "./ProjectStore";
import {
  adoptProductWorkflowRecord,
  startProductWorkflow,
  type ProductWorkflowDeliveredArtifact,
  type ProductWorkflowDraftRecord,
  type ProductWorkflowFinalStatus,
  type ProductWorkflowProviderLaneRecord,
  type ProductWorkflowRecord,
  type ProductWorkflowStageAttempt,
  type ProductWorkflowStageRecord,
  type ProductWorkflowSupervisionApproval,
  type ProductWorkflowSupervisionRecord,
  type ProductWorkflowSupervisionRunRecord,
  type ProductWorkflowSupervisionToolAttempt,
  type ProductWorkflowValidationResult,
  type ProductWorkflowTracker,
} from "./ProductWorkflow";
import type { LeluAgent } from "../agents/AgentTypes";
import type { AIResponse, ToolLifecycleEvent } from "../../providers/AIProvider";
import StudioStore from "../studio/StudioStore";

// Existing tool families. Registering them gives the agent a real scoped
// catalog; none of these starts a background timer.
import { registerEarthTools } from "../earth/EarthTools";
import { registerForgeTools } from "../forge/ForgeTools";
import { registerAsreTools } from "../asre/AsreTools";
import { registerFoundryTools } from "../asre/foundry/FoundryTools";
import { registerWorldTools } from "../world/WorldTools";
import { registerBodyTools } from "../world/BodyTools";
import { registerAgenticTools } from "../agentic/AgenticTools";
import { registerInterfaceTools } from "../interface/InterfaceTools";
import { registerEnvironmentTools } from "../orchestrator/EnvironmentTools";
import { registerStudioTools } from "../studio/StudioTools";
import { registerAtelierTools } from "../atelier/AtelierTools";
import { registerWorkshopTools } from "./workshop/WorkshopTools";
import { registerFlagshipTools } from "./flagship/FlagshipTools";
import { registerCreativeKitTools } from "../creative/kit/CreativeKitTools";
import { registerWorld3DTools } from "../world3d/World3DTools";
import { registerCosmosObjectTools } from "../cosmos/objects/CosmosObjectTools";
import { registerCosmosTools } from "../cosmos/CosmosTools";
import { registerInterfaceCompositionTools } from "../interface/InterfaceCompositionTools";
import { registerNeuralMapTools } from "../neural/NeuralMapTools";
import { registerCoutureTools } from "../couture/CoutureTools";
import { registerContinuityTools } from "../cognition/ContinuityTools";
import { registerUsageTools } from "../observability/UsageTools";
import { registerReferenceTools } from "../references/ReferenceTools";
import { registerDiagnosticsTools } from "../diagnostics/DiagnosticsTools";
import { registerNeuralTools } from "../neural/NeuralTools";
import { registerPerformanceTools } from "../performance/PerformanceTools";
import { registerThemeTools } from "../worlds/ThemeTools";
import { registerWorkspaceFormatTools } from "../workspace/WorkspaceFormatTools";
import { toolScopePermitted } from "../tools/ToolDispatcher";

export const DEFAULT_AGENT_RUNS_OUTPUT_ROOT = "docs/missions/universal-creative-engineering-autonomy/evidence/p7/agent-runs";
export const DEFAULT_PROVIDER_LANE = ["Groq", "OpenRouter", "Local"];
const DISCOVERY_TOOLS = new Set(["tools_catalog", "capabilities_list", "capabilities_activate", "system_config"]);

const sha256 = (value: string | Uint8Array): string => createHash("sha256").update(value).digest("hex");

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
function ensureSupervisionTools(): void {
  ensureNodeShims();
  if (toolsRegistered) return;
  const registrars: Array<() => void> = [
    registerEarthTools,
    registerForgeTools,
    registerAsreTools,
    registerFoundryTools,
    registerWorldTools,
    registerBodyTools,
    registerAgenticTools,
    registerInterfaceTools,
    registerEnvironmentTools,
    registerStudioTools,
    registerAtelierTools,
    registerWorkshopTools,
    registerFlagshipTools,
    registerCreativeKitTools,
    registerWorld3DTools,
    registerCosmosObjectTools,
    registerCosmosTools,
    registerInterfaceCompositionTools,
    registerNeuralMapTools,
    registerCoutureTools,
    () => void registerContinuityTools(),
    registerUsageTools,
    registerReferenceTools,
    registerDiagnosticsTools,
    registerNeuralTools,
    registerPerformanceTools,
    registerThemeTools,
    registerWorkspaceFormatTools,
  ];
  for (const register of registrars) register();
  toolsRegistered = true;
}

export interface SupervisedAgentOptions {
  /** Existing agent by id, template id or exact name. At least one of these or templateId is required. */
  agentId?: string;
  templateId?: string;
  agentName?: string;
  projectId?: string;
  projectName?: string;
  task: string;
  /** Default true: the agent chooses and calls tools itself through the provider lane. */
  allowTools?: boolean;
  /** Provider order preferred ahead of the normal chain. Default Groq -> OpenRouter -> Local. */
  preferredProviders?: string[];
  /** Stable task id for approval requests/events. Default `p7-supervision-<recordId>`. */
  approvalTaskId?: string;
  /** Follow-up correction runs to the same agent when a failed call was not corrected. Default 1. */
  maxFollowUps?: number;
  /** Test seam: fixed run id suffix (not a mock). */
  outputRoot?: string;
  workspaceRoot?: string;
  title?: string;
  product?: string;
  productKind?: "fashion" | "designer" | "generic";
  /** Optional custom follow-up prompt builder; default names the failed call verbatim. */
  followUpPrompt?: (input: { originalTask: string; failures: ProductWorkflowSupervisionToolAttempt[]; attemptNumber: number }) => string;
}

export interface SupervisedAgentResult {
  ok: boolean;
  record: ProductWorkflowRecord;
  runDir: string;
  manifestPath: string | null;
  recordPath: string;
  files: ProductWorkflowDeliveredArtifact[];
  agent: { id: string; name: string; templateId?: string; capabilityScope: string[] };
}

interface CapturedAttempt {
  index: number;
  callId: string;
  round: number;
  tool: string;
  registryId: string;
  arguments: Record<string, unknown>;
  startedAt: number;
  endedAt: number;
  status: ProductWorkflowSupervisionToolAttempt["status"];
  ok: boolean;
  content: string;
  data?: unknown;
  approval?: ProductWorkflowSupervisionApproval;
  run: number;
  provider?: string;
  model?: string;
  artifacts: string[];
}

interface CapturedRun {
  run: number;
  task: string;
  startedAt: number;
  endedAt: number;
  result: Awaited<ReturnType<AgentRunner["run"]>>;
  response?: AIResponse;
  provider?: string;
  model?: string;
  lane?: ProductWorkflowProviderLaneRecord;
  offered: string[];
  sent: string[];
  scope: string[];
  toolMode?: string;
  attempts: CapturedAttempt[];
  events: number;
}

interface SavedOutput {
  attemptIndex: number;
  callId: string;
  registryId: string;
  paths: string[];
  exports?: Array<{ format: string; bytes: number; sha256: string; ok: boolean; file: string }>;
  notes?: string[];
}

function toRecordPath(workspaceRoot: string, abs: string): string {
  const rel = path.relative(workspaceRoot, abs);
  return rel && !rel.startsWith("..") && !path.isAbsolute(rel) ? rel.split(path.sep).join("/") : abs;
}

function resolveAgent(store: AgentStore, options: SupervisedAgentOptions): LeluAgent {
  const wantedTemplate = options.templateId ?? (options.productKind === "fashion" ? "fashion" : options.productKind === "designer" ? "designer" : undefined);
  let agent: LeluAgent | undefined;
  if (options.agentId) agent = store.get(options.agentId);
  if (!agent && wantedTemplate) {
    agent = store.list().find((item) => item.templateId === wantedTemplate);
    if (!agent && wantedTemplate === "fashion") agent = store.list().find((item) => item.name === "Fashion Designer");
    if (!agent && wantedTemplate === "designer") agent = store.list().find((item) => item.name === "Designer");
  }
  if (!agent && options.agentName) {
    agent = store.list().find((item) => item.name.toLowerCase() === options.agentName!.toLowerCase());
  }
  if (!agent && wantedTemplate) {
    // Existing seeded template, missing only because storage started empty in this process.
    agent = store.createFromTemplate(wantedTemplate);
  }
  if (!agent) throw new Error(`No existing agent matches ${JSON.stringify({ agentId: options.agentId, templateId: options.templateId, agentName: options.agentName })}.`);
  if (!agent.enabled || agent.status === "archived") throw new Error(`Agent "${agent.name}" is not enabled (status ${agent.status}).`);
  return agent;
}

function statusOfEvent(status: string, ok: boolean): ProductWorkflowSupervisionToolAttempt["status"] {
  if (status === "waiting_approval" || status === "rejected" || status === "suppressed") return status;
  return ok ? "succeeded" : "failed";
}

function defaultFollowUpPrompt(input: { originalTask: string; failures: ProductWorkflowSupervisionToolAttempt[]; attemptNumber: number }): string {
  const lines = input.failures.map(
    (failure) =>
      `- tool "${failure.registryId ?? failure.tool}" with arguments ${JSON.stringify(failure.arguments ?? {})} failed/refused: ${failure.content ?? failure.error ?? "no content"}`,
  );
  return [
    `Supervisor correction follow-up ${input.attemptNumber}: your earlier run had tool failure(s) that were not corrected:`,
    ...lines,
    "Inspect the tool result, correct the call (keep the same project context), and finish the task with real tool output. Do not repeat the failing arguments.",
    `Original task: ${input.originalTask}`,
  ].join("\n");
}

function laneOf(response: AIResponse | undefined): ProductWorkflowProviderLaneRecord | undefined {
  const lane = (response?.metadata as { providerLane?: ProductWorkflowProviderLaneRecord } | undefined)?.providerLane;
  return lane && Array.isArray(lane.attempts) ? lane : undefined;
}

function summaryOfData(data: unknown): unknown {
  if (!data || typeof data !== "object") return data;
  const record = data as Record<string, unknown>;
  if (Array.isArray(record.files)) {
    return {
      ...Object.fromEntries(Object.entries(record).filter(([key]) => key !== "files")),
      files: record.files.map((file) => {
        const entry = file as { name?: string; mime?: string; content?: string };
        return { name: entry.name, mime: entry.mime, bytes: typeof entry.content === "string" ? entry.content.length : 0 };
      }),
    };
  }
  return data;
}

async function saveOutputsForAttempts(
  workspaceRoot: string,
  runDir: string,
  captured: CapturedAttempt[],
  tracker: ProductWorkflowTracker,
): Promise<SavedOutput[]> {
  const saved: SavedOutput[] = [];
  const writtenNames = new Set<string>();
  for (const attempt of captured) {
    if (attempt.status !== "succeeded" || attempt.data === undefined) continue;
    const data = attempt.data as Record<string, unknown>;
    const fileNameBase = (name: string) => path.basename(name).replace(/[^a-zA-Z0-9._-]+/g, "-");
    const deliverableDir = path.join(runDir, "deliverables");
    const record: SavedOutput = { attemptIndex: attempt.index, callId: attempt.callId, registryId: attempt.registryId, paths: [], notes: [] as string[] };
    const addPath = (abs: string) => {
      const rel = toRecordPath(workspaceRoot, abs);
      if (!tracker.record.artifacts.includes(rel)) tracker.addArtifact(rel);
      if (!attempt.artifacts.includes(rel)) attempt.artifacts.push(rel);
      if (!record.paths.includes(rel)) record.paths.push(rel);
    };
    const files = Array.isArray(data.files) ? data.files : [];
    for (const raw of files) {
      const file = raw as { name?: string; mime?: string; content?: string };
      if (!file || typeof file.content !== "string" || !file.name) continue;
      const base = fileNameBase(file.name);
      const sub = attempt.registryId === "couture.design" ? "couture-tool" : attempt.registryId.replace(/[^a-zA-Z0-9._-]+/g, "-");
      let relName = `${sub}/${base}`;
      if (writtenNames.has(relName)) relName = `${sub}/attempt-${attempt.index}-${base}`;
      writtenNames.add(relName);
      const abs = path.join(deliverableDir, relName);
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, file.content);
      addPath(abs);
    }
    const document = data.document as { id?: string; rev?: number; exports?: Array<{ format?: string; ok?: boolean; size?: number; sha256?: string }> } | undefined;
    if (document?.id) {
      const studio = StudioStore.getInstance();
      const artifact = studio.get(document.id);
      const rev = document.rev ?? (artifact ? studio.latest(artifact).rev : undefined);
      record.exports = [];
      if (rev !== undefined) {
        for (const format of ["pdf", "docx"] as const) {
          const exported = await studio.export(document.id, format, rev);
          if (exported.ok) {
            const prefix = attempt.registryId === "couture.design" ? "couture-tool/vest-tech-pack" : `${attempt.registryId.replace(/[^a-zA-Z0-9._-]+/g, "-")}/${document.id}`;
            const abs = path.join(deliverableDir, `${prefix}.${format}`);
            mkdirSync(path.dirname(abs), { recursive: true });
            writeFileSync(abs, exported.result.bytes);
            addPath(abs);
            record.exports.push({
              format,
              bytes: exported.result.size,
              sha256: exported.result.sha256,
              ok: exported.result.verification.ok,
              file: toRecordPath(workspaceRoot, abs),
            });
          } else {
            record.exports.push({ format, bytes: 0, sha256: "", ok: false, file: "" });
            record.notes!.push(`Studio export ${format} failed: ${exported.reason ?? "unknown"}`);
          }
        }
      }
    }
    const artifacts = data.artifacts;
    const externalPaths: string[] = [];
    if (artifacts && typeof artifacts === "object") {
      for (const value of Object.values(artifacts as Record<string, unknown>)) if (typeof value === "string") externalPaths.push(value);
    } else if (Array.isArray(artifacts)) {
      for (const value of artifacts) if (typeof value === "string") externalPaths.push(value);
    }
    for (const rawPath of externalPaths) {
      const abs = path.isAbsolute(rawPath) ? rawPath : path.resolve(workspaceRoot, rawPath);
      if (!existsSync(abs)) {
        record.notes!.push(`tool-reported artifact is missing on disk: ${rawPath}`);
        continue;
      }
      // Outputs written by tools outside the run directory (for example the
      // flagship product package) are copied into this run's deliverables so
      // every delivered file belongs to the run and lives under the evidence
      // root. The original workspace path is kept in the manifest notes.
      if (abs.startsWith(runDir + path.sep)) {
        addPath(abs);
        continue;
      }
      const sub = attempt.registryId.replace(/[^a-zA-Z0-9._-]+/g, "-");
      let destRel = `${sub}/${fileNameBase(path.basename(abs))}`;
      if (writtenNames.has(destRel)) destRel = `${sub}/attempt-${attempt.index}-${fileNameBase(path.basename(abs))}`;
      writtenNames.add(destRel);
      const destAbs = path.join(deliverableDir, destRel);
      mkdirSync(path.dirname(destAbs), { recursive: true });
      copyFileSync(abs, destAbs);
      record.notes!.push(`copied into run from ${toRecordPath(workspaceRoot, abs)}`);
      addPath(destAbs);
    }
    if (record.paths.length > 0 || (record.exports && record.exports.length > 0)) saved.push(record);
  }
  return saved;
}

export async function runSupervisedAgentTask(options: SupervisedAgentOptions): Promise<SupervisedAgentResult> {
  ensureNodeShims();
  ensureSupervisionTools();
  const workspaceRoot = path.resolve(options.workspaceRoot ?? process.cwd());
  const store = AgentStore.getInstance();
  const projects = ProjectStore.getInstance();
  const agent = resolveAgent(store, options);
  const capabilityScope = [...(agent.capabilityScope ?? [])];
  let projectId = options.projectId?.trim();
  if (!projectId) {
    projectId = projects.create({ name: options.projectName?.trim() || "Agent supervision project", description: "P7 supervised agent run project." }).id;
  } else if (!projects.get(projectId)) {
    throw new Error(`Project "${projectId}" does not exist. The supervised agent needs real project context; nothing was run.`);
  }
  const task = options.task.trim();
  if (!task) throw new Error("The supervised task is empty.");
  const preferredProviders = options.preferredProviders?.length ? [...options.preferredProviders] : [...DEFAULT_PROVIDER_LANE];
  const maxFollowUps = options.maxFollowUps ?? 1;
  const outputRoot = path.resolve(workspaceRoot, options.outputRoot ?? DEFAULT_AGENT_RUNS_OUTPUT_ROOT);
  const tracker = startProductWorkflow({
    projectId,
    tool: "agent.supervised-task",
    title: options.title?.trim() || `Agent supervision · ${agent.name} · ${task.slice(0, 80)}`,
    ...(options.product ? { product: options.product } : {}),
    workflow: "agent-supervision",
  });
  const record = tracker.record;
  const runDir = path.join(outputRoot, record.id);
  mkdirSync(runDir, { recursive: true });
  const recordPathAbs = path.join(runDir, "run.json");
  const manifestAbs = path.join(runDir, "run-manifest.json");
  const approvalTaskId = options.approvalTaskId?.trim() || `p7-supervision-${record.id}`;
  const runner = AgentRunner.getInstance();

  const capturedRuns: CapturedRun[] = [];
  const allAttempts: CapturedAttempt[] = [];
  let globalAttemptIndex = 0;

  const runOnce = async (runNumber: number, prompt: string): Promise<CapturedRun> => {
    const startedAt = Date.now();
    const runCapture: CapturedRun = {
      run: runNumber,
      task: prompt,
      startedAt,
      endedAt: startedAt,
      result: { ok: false, taskId: approvalTaskId, error: "not started" },
      offered: [],
      sent: [],
      scope: capabilityScope,
      attempts: [],
      events: 0,
    };
    const pendingByCallId = new Map<string, { name: string; registryId: string; args: Record<string, unknown>; round: number; requestedAt: number }>();
    const approvalByCallId = new Map<string, ProductWorkflowSupervisionApproval>();
    const onToolEvent = (event: ToolLifecycleEvent): void => {
      runCapture.events += 1;
      if (event.type === "tools_offered") {
        runCapture.offered = [...event.offered];
        runCapture.sent = [...event.sent];
        runCapture.scope = event.capabilityScope ? [...event.capabilityScope] : capabilityScope;
        runCapture.toolMode = event.toolMode;
      } else if (event.type === "tool_requested") {
        pendingByCallId.set(event.callId, { name: event.name, registryId: event.registryId, args: event.args ?? {}, round: event.round, requestedAt: Date.now() });
      } else if (event.type === "tool_approval") {
        approvalByCallId.set(event.callId, {
          required: true,
          id: event.approvalId,
          status: event.status,
          reason: event.reason,
          detail: event.detail,
        });
      } else if (event.type === "tool_finished") {
        const pending = pendingByCallId.get(event.callId);
        const approval = event.approval
          ? {
              required: true,
              ...(event.approval.id ? { id: event.approval.id } : {}),
              ...(event.approval.status ? { status: event.approval.status } : {}),
              ...(event.approval.reason ? { reason: event.approval.reason } : {}),
              detail: event.content,
            }
          : approvalByCallId.get(event.callId);
        const status = statusOfEvent(event.status, event.ok);
        globalAttemptIndex += 1;
        const captured: CapturedAttempt = {
          index: globalAttemptIndex,
          callId: event.callId,
          round: pending?.round ?? 1,
          tool: event.name,
          registryId: event.registryId,
          arguments: pending?.args ?? {},
          startedAt: pending?.requestedAt ?? Date.now(),
          endedAt: Date.now(),
          status,
          ok: event.ok,
          content: event.content,
          ...(event.data !== undefined ? { data: event.data } : {}),
          ...(approval ? { approval } : {}),
          run: runNumber,
          provider: runCapture.provider,
          model: runCapture.model,
          artifacts: [],
        };
        runCapture.attempts.push(captured);
        allAttempts.push(captured);
      }
    };
    try {
      const result = await runner.run(agent.id, prompt, projectId, undefined, {
        delegatedBy: "lelu",
        routeReason: `P7 supervision of ${agent.name} on project ${projectId}`,
        allowTools: options.allowTools !== false,
        preferredProviders,
        taskIdOverride: approvalTaskId,
        onToolEvent,
      });
      runCapture.result = result;
      runCapture.response = result.response;
      runCapture.provider = result.response?.provider;
      runCapture.model = result.response?.model;
      runCapture.lane = laneOf(result.response);
    } catch (error) {
      runCapture.result = {
        ok: false,
        taskId: approvalTaskId,
        error: error instanceof Error ? error.message : String(error),
      };
    }
    runCapture.endedAt = Date.now();
    for (const attempt of runCapture.attempts) {
      attempt.provider = runCapture.provider;
      attempt.model = runCapture.model;
    }
    capturedRuns.push(runCapture);
    return runCapture;
  };

  const hasPendingApproval = (): boolean =>
    allAttempts.some((attempt) => attempt.status === "waiting_approval" && (attempt.approval?.status ?? "pending") === "pending");
  const hasRejectedApproval = (): boolean =>
    allAttempts.some((attempt) => attempt.status === "rejected" || attempt.approval?.status === "rejected");
  const correctedFailureFor = (attempt: CapturedAttempt): CapturedAttempt | undefined => {
    if (attempt.ok) return undefined;
    return allAttempts.find((other) => other.index > attempt.index && other.ok && other.registryId === attempt.registryId);
  };
  const unresolvedFailures = (): CapturedAttempt[] =>
    allAttempts.filter(
      (attempt) =>
        (attempt.status === "failed" || attempt.status === "suppressed") &&
        !correctedFailureFor(attempt),
    );
  const providerOffline = (run: CapturedRun): boolean =>
    !run.result.ok || !run.provider || run.provider === "offline" || run.provider === "brain" || run.provider === "error";

  let firstRun = await runOnce(1, task);
  let followUps = 0;
  while (
    followUps < maxFollowUps &&
    firstRun.provider &&
    !providerOffline(firstRun) &&
    !hasPendingApproval() &&
    !hasRejectedApproval() &&
    unresolvedFailures().length > 0
  ) {
    followUps += 1;
    const failures = unresolvedFailures();
    const builder = options.followUpPrompt ?? defaultFollowUpPrompt;
    const prompt = builder({ originalTask: task, failures, attemptNumber: followUps });
    const next = await runOnce(followUps + 1, prompt);
    if (providerOffline(next)) break;
  }

  // 1) Save any real output files returned by tool calls (before stages are built).
  const savedOutputs = await saveOutputsForAttempts(workspaceRoot, runDir, allAttempts, tracker);
  const savedByCallId = new Map<string, SavedOutput[]>();
  for (const output of savedOutputs) {
    const list = savedByCallId.get(output.callId) ?? [];
    list.push(output);
    savedByCallId.set(output.callId, list);
  }

  // 2) Build stages from the real event stream.
  const primaryRun = capturedRuns[0];
  const primaryProvider = capturedRuns.find((run) => !providerOffline(run))?.provider ?? primaryRun.provider;
  const primaryModel = capturedRuns.find((run) => !providerOffline(run))?.model ?? primaryRun.model;
  const offeredEvent = capturedRuns.find((run) => run.offered.length > 0 || run.sent.length > 0);
  const discoveryStage = tracker.beginStage({
    id: "capability-discovery",
    name: "capability_discovery",
    title: `Capabilities and schemas offered to ${agent.name}`,
    input: { agentId: agent.id, agentName: agent.name, templateId: agent.templateId, task, capabilityScope, projectId },
    capability: "Scoped tools.catalog discovery + capability-scoped tool schemas",
    tool: "tools_catalog",
    arguments: { scope: capabilityScope, allowTools: options.allowTools !== false, preferredProviders },
    agent: agent.name,
    ...(primaryProvider ? { provider: primaryProvider } : {}),
    ...(primaryModel ? { model: primaryModel } : {}),
  });
  const discoveryStarted = primaryRun.startedAt;
  const discoveryValidation: ProductWorkflowValidationResult = {
    ok: Boolean(offeredEvent && offeredEvent.sent.length > 0 && offeredEvent.scope.join(",") === capabilityScope.join(",")),
    checks: [
      { name: "provider showed tool schemas through the tool loop", ok: Boolean(offeredEvent && offeredEvent.sent.length > 0), detail: offeredEvent ? `${offeredEvent.sent.length} schema(s) sent of ${offeredEvent.offered.length} offered` : "no tools_offered event" },
      { name: "schema scope equals the agent's capability scope", ok: Boolean(offeredEvent && offeredEvent.scope.join(",") === capabilityScope.join(",")), detail: offeredEvent ? offeredEvent.scope.join(", ") : "none" },
      { name: "tools_catalog discovery is available in the sent schemas", ok: Boolean(offeredEvent && offeredEvent.sent.includes("tools_catalog")), detail: offeredEvent ? offeredEvent.sent.join(", ") : "none" },
    ],
    ...(offeredEvent && offeredEvent.sent.length > 0 ? {} : { reason: "the provider lane never offered tool schemas to this agent" }),
  };
  tracker.recordStageAttempt(discoveryStage, {
    attempt: 1,
    status: discoveryValidation.ok ? "succeeded" : "failed",
    startedAt: discoveryStarted,
    endedAt: discoveryStarted,
    ...(discoveryValidation.ok ? {} : { error: discoveryValidation.reason }),
    validation: discoveryValidation,
  });
  tracker.endStage(discoveryStage, {
    status: discoveryValidation.ok ? "succeeded" : "failed",
    finalStatus: discoveryValidation.ok ? "succeeded" : "failed",
    outputs: {
      scope: offeredEvent?.scope ?? capabilityScope,
      toolMode: offeredEvent?.toolMode ?? null,
      offered: offeredEvent?.offered ?? [],
      offeredCount: offeredEvent?.offered.length ?? 0,
      sent: offeredEvent?.sent ?? [],
      sentCount: offeredEvent?.sent.length ?? 0,
      discoveryTools: (offeredEvent?.sent ?? []).filter((name) => DISCOVERY_TOOLS.has(name)),
    },
    validation: discoveryValidation,
    errors: discoveryValidation.ok ? [] : [discoveryValidation.reason ?? "capability discovery failed"],
  });
  tracker.addStep({
    toolOrEngine: "tools_catalog",
    action: `capability discovery for ${agent.name}`,
    status: discoveryValidation.ok ? "succeeded" : "failed",
    result: { scope: offeredEvent?.scope ?? capabilityScope, offered: offeredEvent?.sent ?? [] },
    stageId: discoveryStage.id,
    input: discoveryStage.input,
    capability: discoveryStage.capability,
    tool: discoveryStage.tool,
    arguments: discoveryStage.arguments,
    outputs: discoveryStage.outputs,
    validation: discoveryValidation,
    errors: discoveryStage.errors,
    retryAttempts: 0,
    correctiveAction: null,
    finalStatus: discoveryStage.finalStatus,
    attempts: discoveryStage.attempts,
    agent: agent.name,
    ...(primaryProvider ? { provider: primaryProvider } : {}),
    ...(primaryModel ? { model: primaryModel } : {}),
  });

  const registryOrder: string[] = [];
  const byRegistry = new Map<string, CapturedAttempt[]>();
  for (const attempt of allAttempts) {
    if (!byRegistry.has(attempt.registryId)) {
      byRegistry.set(attempt.registryId, []);
      registryOrder.push(attempt.registryId);
    }
    byRegistry.get(attempt.registryId)!.push(attempt);
  }

  const stageIdByRegistry = new Map<string, string>();
  const corrections: string[] = [];
  for (let groupIndex = 0; groupIndex < registryOrder.length; groupIndex += 1) {
    const registryId = registryOrder[groupIndex];
    const group = byRegistry.get(registryId)!;
    const first = group[0];
    const toolFamilyCheck = toolScopePermitted(registryId, capabilityScope);
    const stageId = `tool-${groupIndex + 1}-${registryId.replace(/[^a-zA-Z0-9_-]+/g, "-")}`;
    stageIdByRegistry.set(registryId, stageId);
    const stage = tracker.beginStage({
      id: stageId,
      name: registryId,
      title: `Agent tool — ${registryId}`,
      input: {
        requestedBy: agent.name,
        agentId: agent.id,
        task,
        projectId,
        callId: first.callId,
        round: first.round,
        provider: first.provider ?? primaryProvider,
        model: first.model ?? primaryModel,
        capabilityScope,
      },
      capability: `provider-selected tool "${registryId}" (scope-checked by ProviderResolver and ToolDispatcher)`,
      tool: registryId,
      arguments: first.arguments,
      agent: agent.name,
      ...(first.provider ?? primaryProvider ? { provider: first.provider ?? primaryProvider } : {}),
      ...(first.model ?? primaryModel ? { model: first.model ?? primaryModel } : {}),
    });
    let stageCorrectiveAction: string | null = null;
    const stageErrors: string[] = [];
    for (let attemptIndex = 0; attemptIndex < group.length; attemptIndex += 1) {
      const attempt = group[attemptIndex];
      const saved = savedByCallId.get(attempt.callId) ?? [];
      const attemptArtifacts = [...new Set([...attempt.artifacts, ...saved.flatMap((entry) => entry.paths)])];
      const attemptStatus: ProductWorkflowStageAttempt["status"] =
        attempt.status === "succeeded" ? "succeeded" : attempt.status === "waiting_approval" ? "waiting_approval" : "failed";
      const attemptValidation: ProductWorkflowValidationResult = {
        ok: attempt.ok,
        checks: [
          { name: `${registryId} call ${attempt.callId} ${attempt.ok ? "returned ok" : "failed or was refused"}`, ok: attempt.ok, detail: attempt.content.slice(0, 240) },
          ...(attemptStatus === "waiting_approval"
            ? [{ name: "approval request raised before dispatch", ok: true, detail: attempt.approval?.detail ?? attempt.content.slice(0, 240) }]
            : []),
        ],
        ...(attempt.ok ? {} : { reason: attempt.content }),
      };
      tracker.recordStageAttempt(stage, {
        attempt: attemptIndex + 1,
        status: attemptStatus,
        startedAt: attempt.startedAt,
        endedAt: attempt.endedAt,
        ...(attempt.ok ? {} : { error: attempt.content }),
        validation: attemptValidation,
      });
      if (!attempt.ok) stageErrors.push(attempt.content);
      const attemptedSaved = savedByCallId.get(attempt.callId);
      if (attemptedSaved) {
        for (const entry of attemptedSaved) {
          for (const artifact of entry.paths) tracker.addArtifact(artifact);
        }
      }
      if (attemptArtifacts.length > 0) stage.artifacts = [...new Set([...(stage.artifacts ?? []), ...attemptArtifacts])];
      tracker.addStep({
        toolOrEngine: registryId,
        action: `agent tool call ${registryId} (${attemptIndex + 1}/${group.length})`,
        status: attempt.ok ? "succeeded" : attempt.status === "waiting_approval" || attempt.status === "rejected" ? "stopped" : "failed",
        result: { ok: attempt.ok, content: attempt.content, data: summaryOfData(attempt.data), artifacts: attemptArtifacts },
        artifacts: attemptArtifacts,
        reason: attempt.ok ? undefined : attempt.content,
        stageId,
        input: { callId: attempt.callId, round: attempt.round, run: attempt.run, provider: attempt.provider, model: attempt.model, capabilityScope },
        capability: stage.capability,
        tool: registryId,
        arguments: attempt.arguments,
        outputs: { ok: attempt.ok, content: attempt.content, approval: attempt.approval ?? null, savedOutputs: (attemptedSaved ?? []).map((entry) => ({ paths: entry.paths, exports: entry.exports ?? [] })), dataSummary: summaryOfData(attempt.data) },
        validation: attemptValidation,
        errors: attempt.ok ? [] : [attempt.content],
        retryAttempts: Math.max(0, attemptIndex),
        correctiveAction: stageCorrectiveAction,
        finalStatus: attemptStatus === "succeeded" ? "succeeded" : attemptStatus === "waiting_approval" ? "waiting_approval" : "failed",
        attempts: stage.attempts,
        agent: agent.name,
        ...(attempt.provider ? { provider: attempt.provider } : {}),
        ...(attempt.model ? { model: attempt.model } : {}),
      });
    }
    // Correction derivation: a failed call in this tool group followed by a
    // successful call to the same tool (same run or supervisor follow-up).
    for (let attemptIndex = 0; attemptIndex < group.length; attemptIndex += 1) {
      const failed = group[attemptIndex];
      if (failed.ok) continue;
      const fixedBy = group.slice(attemptIndex + 1).find((other) => other.ok);
      if (fixedBy) {
        const text =
          `Attempt ${attemptIndex + 1} failed ("${failed.registryId}" ${failed.content.length > 200 ? failed.content.slice(0, 200) + "…" : failed.content}); ` +
          `attempt ${group.indexOf(fixedBy) + 1} corrected the arguments (${JSON.stringify(failed.arguments)} -> ${JSON.stringify(fixedBy.arguments)}) and succeeded` +
          (fixedBy.run !== failed.run ? ` after a supervisor follow-up to ${agent.name}.` : ".");
        stageCorrectiveAction = text;
        corrections.push(text);
      }
    }
    // A failure corrected by a successful call to a DIFFERENT registryId after a
    // supervisor follow-up still counts through the follow-up step; same-tool
    // correction above is the strict ordinary path.
    const hasSucceeded = group.some((attempt) => attempt.status === "succeeded");
    const hasWaiting = group.some((attempt) => attempt.status === "waiting_approval" && (attempt.approval?.status ?? "pending") === "pending");
    const hasRejected = group.some((attempt) => attempt.status === "rejected" || attempt.approval?.status === "rejected");
    const anyFailure = group.some((attempt) => !attempt.ok);
    const latest = group[group.length - 1];
    const savedGroup = group.flatMap((attempt) => savedByCallId.get(attempt.callId) ?? []);
    let finalStageStatus: ProductWorkflowStageRecord["status"];
    let finalStatus: ProductWorkflowStageRecord["finalStatus"];
    if (hasWaiting) {
      finalStageStatus = "waiting_approval";
      finalStatus = "waiting_approval";
    } else if (hasRejected) {
      finalStageStatus = "stopped";
      finalStatus = "stopped";
    } else if (hasSucceeded) {
      finalStageStatus = "succeeded";
      finalStatus = "succeeded";
    } else if (anyFailure) {
      finalStageStatus = "failed";
      finalStatus = "failed";
    } else {
      finalStageStatus = "stopped";
      finalStatus = "stopped";
    }
    const groupValidation: ProductWorkflowValidationResult = {
      ok: finalStageStatus === "succeeded" || finalStageStatus === "waiting_approval" || finalStageStatus === "stopped",
      checks: [
        { name: "tool is permitted in the agent's capability scope", ok: toolFamilyCheck, detail: `${registryId} in [${capabilityScope.join(", ")}]` },
        { name: "latest attempt outcome recorded verbatim", ok: Boolean(latest), detail: latest.content.slice(0, 240) },
        { name: "attempts and retry count recorded", ok: stage.attempts.length === group.length && stage.retryAttempts === Math.max(0, group.length - 1), detail: `${group.length} attempt(s), ${stage.retryAttempts} retry(ies)` },
        ...(anyFailure
          ? [{ name: "every failed call either got a later correction or is reported as unresolved", ok: Boolean(stageCorrectiveAction) || !hasSucceeded, detail: stageCorrectiveAction ?? "unresolved failure" }]
          : []),
      ],
      ...(finalStageStatus === "failed" || finalStageStatus === "stopped" ? { reason: stageErrors.join("; ") || latest.content } : {}),
    };
    const stageInputArtifacts = [...new Set(group.flatMap((attempt) => attempt.artifacts))];
    tracker.endStage(stage, {
      status: finalStageStatus,
      finalStatus,
      outputs: {
        attempts: group.map((attempt) => ({
          index: attempt.index,
          run: attempt.run,
          callId: attempt.callId,
          round: attempt.round,
          registryId: attempt.registryId,
          arguments: attempt.arguments,
          status: attempt.status,
          ok: attempt.ok,
          content: attempt.content,
          approval: attempt.approval ?? null,
          provider: attempt.provider ?? null,
          model: attempt.model ?? null,
        })),
        savedOutputs: savedGroup.map((entry) => ({ paths: entry.paths, exports: entry.exports ?? [], notes: entry.notes ?? [] })),
        latestContent: latest.content,
      },
      artifacts: stageInputArtifacts,
      validation: groupValidation,
      errors: stageErrors,
      correctiveAction: stageCorrectiveAction,
      agent: agent.name,
      provider: first.provider ?? primaryProvider,
      model: first.model ?? primaryModel,
    });
  }

  // 3) Any failed call fixed by a successful call to a different tool after a
  // follow-up still needs an explicit corrective action; derive those too.
  const unresolved = unresolvedFailures();
  const scopePreserved = allAttempts.every((attempt) => toolScopePermitted(attempt.registryId, capabilityScope));
  const pendingApproval = allAttempts.find((attempt) => attempt.status === "waiting_approval" && (attempt.approval?.status ?? "pending") === "pending");
  const rejectedApproval = allAttempts.find((attempt) => attempt.status === "rejected" || attempt.approval?.status === "rejected");
  const offlineRun = capturedRuns.find((run) => providerOffline(run));
  const successfulAttempts = allAttempts.filter((attempt) => attempt.ok);
  const realOutputs = tracker.record.artifacts.filter((artifact) => existsSync(path.isAbsolute(artifact) ? artifact : path.resolve(workspaceRoot, artifact)));

  let finalStatus: ProductWorkflowFinalStatus;
  let stopReason: string | undefined;
  if (pendingApproval) {
    finalStatus = "stopped";
    stopReason = `Approval required (${pendingApproval.approval?.id ?? "pending"}): "${pendingApproval.registryId}" was not executed. A person must approve or reject the request; the same call can then run once.`;
  } else if (rejectedApproval) {
    finalStatus = "stopped";
    stopReason = `Approval rejected: "${rejectedApproval.registryId}" did not run. ${rejectedApproval.content}`;
  } else if (!primaryProvider || offlineRun && capturedRuns.every((run) => providerOffline(run))) {
    finalStatus = "failed";
    stopReason = `No AI provider answered for ${agent.name}: ${offlineRun?.result.error ?? offlineRun?.response?.text?.slice(0, 240) ?? "offline"}`;
  } else if (allAttempts.length === 0) {
    finalStatus = "failed";
    stopReason = `${agent.name} answered without selecting or calling any tool; no real output was produced.`;
  } else if (unresolved.length > 0) {
    finalStatus = "failed";
    stopReason = `Unresolved tool failure(s) after ${followUps} supervisor follow-up(s): ${unresolved.map((attempt) => `${attempt.registryId}: ${attempt.content.slice(0, 200)}`).join(" | ")}`;
  } else if (successfulAttempts.length === 0) {
    finalStatus = "failed";
    stopReason = "No tool call succeeded; nothing was delivered.";
  } else if (realOutputs.length === 0) {
    finalStatus = "failed";
    stopReason = "Tool calls succeeded but no real output file was saved; delivery did not happen.";
  } else if (!discoveryValidation.ok) {
    finalStatus = "failed";
    stopReason = discoveryValidation.reason ?? "capability discovery failed";
  } else {
    finalStatus = "succeeded";
  }

  const supervisionRuns: ProductWorkflowSupervisionRunRecord[] = capturedRuns.map((run) => ({
    taskId: run.result.taskId ?? approvalTaskId,
    ...(run.result.executionId ? { executionId: run.result.executionId } : {}),
    ...(run.provider ? { provider: run.provider } : {}),
    ...(run.model ? { model: run.model } : {}),
    ok: !providerOffline(run),
    ...(run.response?.text ? { responseText: run.response.text } : {}),
    toolAttempts: run.attempts.length,
    ...(run.lane ? { providerLane: run.lane } : {}),
  }));
  const supervisorTaskId = capturedRuns[0]?.result.taskId ?? approvalTaskId;
  const supervision: ProductWorkflowSupervisionRecord = {
    agentId: agent.id,
    agentName: agent.name,
    ...(agent.templateId ? { templateId: agent.templateId } : {}),
    ...(agent.role ? { role: agent.role } : {}),
    capabilityScope,
    projectId,
    task,
    taskId: supervisorTaskId,
    ...(capturedRuns[0]?.result.executionId ? { executionId: capturedRuns[0].result.executionId } : {}),
    ...(primaryProvider ? { provider: primaryProvider } : {}),
    ...(primaryModel ? { model: primaryModel } : {}),
    ...(capturedRuns[0]?.response?.text ? { responseText: capturedRuns[0].response.text } : {}),
    ...(capturedRuns[0]?.lane ? { providerLane: capturedRuns[0].lane } : {}),
    ...(offeredEvent ? { schemasOffered: offeredEvent.offered, schemasSent: offeredEvent.sent } : {}),
    toolAttempts: allAttempts.map((attempt) => ({
      index: attempt.index,
      callId: attempt.callId,
      round: attempt.round,
      tool: attempt.tool,
      registryId: attempt.registryId,
      arguments: attempt.arguments,
      status: attempt.status,
      ok: attempt.ok,
      content: attempt.content,
      ...(attempt.ok ? {} : { error: attempt.content }),
      ...(attempt.approval ? { approval: attempt.approval } : {}),
      startedAt: attempt.startedAt,
      endedAt: attempt.endedAt,
    })),
    corrections,
    runs: supervisionRuns,
    approvalTaskId,
  };
  tracker.setSupervision(supervision);
  if (capturedRuns[0]?.lane) tracker.setProviderLane(capturedRuns[0].lane);

  // 4) Supervisor review stage.
  const reviewStage = tracker.beginStage({
    id: "supervision-review",
    name: "supervision_review",
    title: "LÉLU supervisor review — inspect tool results, failures and corrections",
    input: {
      originalTask: task,
      toolAttempts: allAttempts.length,
      failedAttempts: allAttempts.filter((attempt) => !attempt.ok).length,
      followUps,
      capabilityScope,
      projectId,
    },
    capability: "LÉLU runtime supervision over the existing agent runtime (no second orchestrator)",
    tool: "supervision.review",
    arguments: { agentId: agent.id, taskId: supervisorTaskId, approvalTaskId, maxFollowUps },
    agent: agent.name,
    ...(primaryProvider ? { provider: primaryProvider } : {}),
    ...(primaryModel ? { model: primaryModel } : {}),
  });
  const reviewStarted = Date.now();
  const reviewChecks = [
    { name: "provider and model named for the run", ok: Boolean(primaryProvider && primaryModel), detail: `${String(primaryProvider)} / ${String(primaryModel)}` },
    { name: "per-agent capability scope kept", ok: scopePreserved, detail: `${allAttempts.length} attempt(s) checked against [${capabilityScope.join(", ")}]` },
    { name: "agent selected and called tools itself", ok: allAttempts.length > 0, detail: `${allAttempts.length} tool attempt(s), ${byRegistry.size} tool(s)` },
    { name: "provider lane and refusals recorded", ok: Boolean(capturedRuns[0]?.lane?.attempts?.length), detail: `${capturedRuns[0]?.lane?.attempts?.length ?? 0} lane attempt(s)` },
    {
      name: "every failed call has a corrective action or is reported unresolved",
      ok: allAttempts.filter((attempt) => !attempt.ok).every((attempt) => Boolean(correctedFailureFor(attempt)) || unresolved.includes(attempt)),
      detail: `${corrections.length} correction(s); ${unresolved.length} unresolved failure(s)`,
    },
  ];
  const reviewValidation: ProductWorkflowValidationResult = {
    ok: reviewChecks.every((check) => check.ok),
    checks: reviewChecks,
    ...(reviewChecks.every((check) => check.ok) ? {} : { reason: reviewChecks.filter((check) => !check.ok).map((check) => `${check.name}: ${check.detail}`).join("; ") }),
  };
  tracker.recordStageAttempt(reviewStage, {
    attempt: 1,
    status: reviewValidation.ok ? "succeeded" : "failed",
    startedAt: reviewStarted,
    endedAt: reviewStarted,
    ...(reviewValidation.ok ? {} : { error: reviewValidation.reason }),
    validation: reviewValidation,
  });
  tracker.endStage(reviewStage, {
    status: reviewValidation.ok ? "succeeded" : "failed",
    finalStatus: reviewValidation.ok ? "succeeded" : "failed",
    outputs: {
      decision: finalStatus,
      reason: stopReason ?? null,
      provider: primaryProvider ?? null,
      model: primaryModel ?? null,
      followUps,
      corrections,
      unresolvedFailures: unresolved.map((attempt) => ({ registryId: attempt.registryId, content: attempt.content })),
      successfulToolCalls: successfulAttempts.length,
      realOutputFiles: realOutputs,
      providerLane: capturedRuns[0]?.lane ?? null,
      runs: supervisionRuns.map((run) => ({ provider: run.provider, model: run.model, ok: run.ok, toolAttempts: run.toolAttempts, providerLane: run.providerLane ?? null })),
    },
    validation: reviewValidation,
    errors: reviewValidation.ok ? [] : [reviewValidation.reason ?? "supervisor review failed"],
    correctiveAction: corrections.length ? corrections.join(" | ") : null,
    agent: agent.name,
    provider: primaryProvider,
    model: primaryModel,
  });
  tracker.addStep({
    toolOrEngine: "supervision.review",
    action: "inspect tool results, notice failures, record corrections",
    status: reviewValidation.ok ? "succeeded" : "failed",
    result: { decision: finalStatus, corrections: corrections.length, unresolved: unresolved.length, followUps },
    stageId: reviewStage.id,
    input: reviewStage.input,
    capability: reviewStage.capability,
    tool: reviewStage.tool,
    arguments: reviewStage.arguments,
    outputs: reviewStage.outputs,
    validation: reviewValidation,
    errors: reviewStage.errors,
    retryAttempts: 0,
    correctiveAction: reviewStage.correctiveAction,
    finalStatus: reviewStage.finalStatus,
    attempts: reviewStage.attempts,
    agent: agent.name,
    provider: primaryProvider,
    model: primaryModel,
  });

  // 5) Draft and delivery.
  const existingDraft: ProductWorkflowDraftRecord | undefined = record.draft;
  if (realOutputs.length > 0) {
    tracker.setDraft({
      ...(existingDraft ?? { createdAt: Date.now(), version: 1 }),
      summary: {
        agent: agent.name,
        provider: primaryProvider ?? null,
        model: primaryModel ?? null,
        successfulToolCalls: successfulAttempts.length,
        files: realOutputs.length,
        deliveryPending: true,
      },
      artifacts: [...realOutputs],
      status: "draft",
      retained: true,
    });
  }

  const deliveryStage = tracker.beginStage({
    id: "delivery",
    name: "delivery",
    title: "Delivery — verify real output files and write the supervision manifest",
    input: { artifacts: realOutputs, runDir, finalStatus },
    capability: "Supervision delivery verification + sha256 manifest",
    tool: "supervision.deliver",
    arguments: { runId: record.id, projectId, agentId: agent.id, manifest: "run-manifest.json" },
    agent: agent.name,
    ...(primaryProvider ? { provider: primaryProvider } : {}),
    ...(primaryModel ? { model: primaryModel } : {}),
  });
  const deliveryStarted = Date.now();
  if (finalStatus === "succeeded" && realOutputs.length > 0) {
    const verified: ProductWorkflowDeliveredArtifact[] = [];
    const deliveryChecks: Array<{ name: string; ok: boolean; detail?: string }> = [];
    for (const artifact of realOutputs) {
      const abs = path.isAbsolute(artifact) ? artifact : path.resolve(workspaceRoot, artifact);
      const exists = existsSync(abs);
      const bytes = exists ? statSync(abs).size : 0;
      const fileSha = exists ? sha256(readFileSync(abs)) : "";
      deliveryChecks.push({ name: `real output exists and is non-empty: ${path.basename(artifact)}`, ok: exists && bytes > 0, detail: `${bytes} bytes · sha256 ${fileSha.slice(0, 12)}…` });
      if (exists && bytes > 0) verified.push({ path: artifact, sha256: fileSha, bytes, stageId: registryOrder.length ? `tool-${registryOrder.indexOf(allAttempts.find((attempt) => attempt.artifacts.includes(artifact))?.registryId ?? "") + 1}-${(allAttempts.find((attempt) => attempt.artifacts.includes(artifact))?.registryId ?? "delivery").replace(/[^a-zA-Z0-9_-]+/g, "-")}` : "supervision-review" });
    }
    const manifest = {
      kind: "agent-supervision-manifest",
      runId: record.id,
      recordId: record.id,
      projectId,
      agent: { id: agent.id, name: agent.name, templateId: agent.templateId ?? null, capabilityScope },
      provider: primaryProvider ?? null,
      model: primaryModel ?? null,
      task,
      createdAt: new Date().toISOString(),
      runDir: toRecordPath(workspaceRoot, runDir),
      recordPath: toRecordPath(workspaceRoot, recordPathAbs),
      files: verified,
      corrections,
    };
    writeFileSync(manifestAbs, JSON.stringify(manifest, null, 2) + "\n");
    const readBack = JSON.parse(readFileSync(manifestAbs, "utf8")) as { recordId?: string; projectId?: string; files?: ProductWorkflowDeliveredArtifact[] };
    const manifestOk =
      readBack.recordId === record.id &&
      readBack.projectId === projectId &&
      Array.isArray(readBack.files) &&
      readBack.files.length === verified.length &&
      readBack.files.every((entry) => {
        const abs = path.isAbsolute(entry.path) ? entry.path : path.resolve(workspaceRoot, entry.path);
        return existsSync(abs) && sha256(readFileSync(abs)) === entry.sha256;
      });
    deliveryChecks.push({ name: "manifest lists every real output with run/project/agent identity", ok: manifestOk, detail: `${verified.length} file(s) · ${record.id} · ${projectId} · ${agent.name}` });
    if (existingDraft || record.draft) deliveryChecks.push({ name: "draft retained and promoted after verified delivery", ok: Boolean(record.draft?.retained), detail: `${String(record.draft?.artifacts.length ?? 0)} draft artifact(s)` });
    const deliveryValidation: ProductWorkflowValidationResult = {
      ok: deliveryChecks.every((check) => check.ok),
      checks: deliveryChecks,
      ...(deliveryChecks.every((check) => check.ok) ? {} : { reason: deliveryChecks.filter((check) => !check.ok).map((check) => check.detail ?? check.name).join("; ") }),
    };
    if (deliveryValidation.ok) {
      tracker.recordStageAttempt(deliveryStage, { attempt: 1, status: "succeeded", startedAt: deliveryStarted, endedAt: deliveryStarted, validation: deliveryValidation });
      tracker.endStage(deliveryStage, {
        status: "succeeded",
        finalStatus: "succeeded",
        outputs: { delivered: true, manifestPath: toRecordPath(workspaceRoot, manifestAbs), recordPath: toRecordPath(workspaceRoot, recordPathAbs), files: verified },
        validation: deliveryValidation,
      });
      tracker.setDelivery({
        delivered: true,
        at: Date.now(),
        manifestPath: toRecordPath(workspaceRoot, manifestAbs),
        recordPath: toRecordPath(workspaceRoot, recordPathAbs),
        artifacts: verified,
      });
      if (record.draft) tracker.setDraft({ ...record.draft, status: "delivered", retained: true });
      tracker.addStep({
        toolOrEngine: "supervision.deliver",
        action: "verify real output files and write manifest",
        status: "succeeded",
        result: { delivered: true, files: verified.length, manifestPath: toRecordPath(workspaceRoot, manifestAbs) },
        artifacts: verified.map((entry) => entry.path),
        stageId: deliveryStage.id,
        input: deliveryStage.input,
        capability: deliveryStage.capability,
        tool: deliveryStage.tool,
        arguments: deliveryStage.arguments,
        outputs: deliveryStage.outputs,
        validation: deliveryValidation,
        errors: [],
        retryAttempts: 0,
        correctiveAction: null,
        finalStatus: "succeeded",
        attempts: deliveryStage.attempts,
        agent: agent.name,
        provider: primaryProvider,
        model: primaryModel,
      });
    } else {
      finalStatus = "failed";
      stopReason = deliveryValidation.reason ?? "delivery verification failed";
      tracker.recordStageAttempt(deliveryStage, { attempt: 1, status: "failed", startedAt: deliveryStarted, endedAt: deliveryStarted, error: stopReason, validation: deliveryValidation });
      tracker.endStage(deliveryStage, {
        status: "failed",
        finalStatus: "failed",
        outputs: { delivered: false, reason: stopReason, files: verified.length },
        validation: deliveryValidation,
        errors: [stopReason],
      });
      tracker.setDelivery({ delivered: false, reason: stopReason, recordPath: toRecordPath(workspaceRoot, recordPathAbs) });
      if (record.draft) tracker.setDraft({ ...record.draft, retained: true, status: "draft" });
      tracker.addStep({
        toolOrEngine: "supervision.deliver",
        action: "verify real output files and write manifest",
        status: "failed",
        reason: stopReason,
        stageId: deliveryStage.id,
        input: deliveryStage.input,
        capability: deliveryStage.capability,
        tool: deliveryStage.tool,
        arguments: deliveryStage.arguments,
        outputs: deliveryStage.outputs,
        validation: deliveryValidation,
        errors: [stopReason],
        retryAttempts: 0,
        correctiveAction: null,
        finalStatus: "failed",
        attempts: deliveryStage.attempts,
        agent: agent.name,
        provider: primaryProvider,
        model: primaryModel,
      });
    }
  } else {
    const reason = stopReason ?? "delivery did not happen";
    const skippedValidation: ProductWorkflowValidationResult = {
      ok: true,
      checks: [
        { name: "delivery skipped because the task did not reach verified delivery", ok: true, detail: reason },
        { name: "no delivery claim is made", ok: true, detail: `record final status ${finalStatus}` },
      ],
    };
    tracker.recordStageAttempt(deliveryStage, { attempt: 1, status: "stopped", startedAt: deliveryStarted, endedAt: deliveryStarted, error: reason, validation: skippedValidation });
    tracker.endStage(deliveryStage, {
      status: "skipped",
      finalStatus: "skipped",
      outputs: { delivered: false, reason, draftRetained: Boolean(record.draft?.retained), draftArtifacts: record.draft?.artifacts ?? [] },
      validation: skippedValidation,
      errors: [reason],
    });
    tracker.setDelivery({ delivered: false, reason, recordPath: toRecordPath(workspaceRoot, recordPathAbs) });
    if (record.draft) tracker.setDraft({ ...record.draft, retained: true, status: "draft" });
    tracker.addStep({
      toolOrEngine: "supervision.deliver",
      action: "delivery skipped — task did not reach verified delivery",
      status: "stopped",
      reason,
      stageId: deliveryStage.id,
      input: deliveryStage.input,
      capability: deliveryStage.capability,
      tool: deliveryStage.tool,
      arguments: deliveryStage.arguments,
      outputs: deliveryStage.outputs,
      validation: skippedValidation,
      errors: [reason],
      retryAttempts: 0,
      correctiveAction: null,
      finalStatus: "skipped",
      attempts: deliveryStage.attempts,
      agent: agent.name,
      provider: primaryProvider,
      model: primaryModel,
    });
  }

  const finished = tracker.finish(finalStatus, finalStatus === "succeeded" ? undefined : stopReason ?? "supervised task did not succeed");
  writeFileSync(recordPathAbs, JSON.stringify(finished.record, null, 2) + "\n");
  adoptProductWorkflowRecord(finished.record);
  writeFileSync(recordPathAbs, JSON.stringify(finished.record, null, 2) + "\n");
  return {
    ok: finished.record.status === "succeeded" && finished.record.delivery?.delivered === true,
    record: finished.record,
    runDir,
    manifestPath: finished.record.delivery?.manifestPath ?? null,
    recordPath: toRecordPath(workspaceRoot, recordPathAbs),
    files: finished.record.delivery?.artifacts ?? [],
    agent: { id: agent.id, name: agent.name, ...(agent.templateId ? { templateId: agent.templateId } : {}), capabilityScope },
  };
}

/**
 * Approve a pending request raised during a supervised run, then re-run the
 * SAME task with the SAME approvalTaskId so ProviderResolver dispatches the
 * exact approved call once. The previous record stays in history; the new
 * run record links nothing new by itself — the caller keeps both.
 */
export async function approveAndResumeSupervisedTask(
  approvalId: string,
  options: SupervisedAgentOptions,
): Promise<{ approved: boolean; result: SupervisedAgentResult }> {
  const gate = (await import("../agentic/ApprovalGate")).default.getInstance();
  const request = gate.get(approvalId);
  if (!request || request.status !== "approved") {
    const decided = request ? gate.decide(approvalId, "approved") : undefined;
    if (!decided) throw new Error(`Approval request "${approvalId}" does not exist.`);
  }
  return {
    approved: true,
    result: await runSupervisedAgentTask({
      ...options,
      approvalTaskId: request?.taskId ?? options.approvalTaskId,
    }),
  };
}
