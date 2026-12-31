/**
 * ==========================================================
 * EAGLE EYE — CORE ARCHITECTURE (live, real sources only)
 *
 * The identity and map of the Eagle Eye Core: five layers around
 * the existing LÉLU Core, filled from the authorities that already
 * own each fact. Nothing here stores state of its own:
 *
 *   Nucleus      activity store (chats, tasks, agents), readiness
 *   Cognitive    measured V2 architecture (files/lines/imports)
 *   Operational  ExecutiveBoard, AgentStore, Sentinel, Shaman,
 *                SandboxFS, ArchitectureMap
 *   Observation  readiness, SelfDiagnostics, Sentinel, activity,
 *                SelfChangeAwareness, render stats
 *   External     ConfigStatus (providers, Supabase), env names,
 *                readiness (network, voice), device capabilities
 *
 * Every node says what kind of evidence it has: live, idle,
 * unavailable or history. No simulated fixtures exist here.
 * ==========================================================
 */

import AgentStore from "../../../../core/agents/AgentStore";
import { configCapabilities } from "../../../../core/config/ConfigStatus";
import ExecutiveBoard from "../../../../core/executive/ExecutiveBoard";
import { v2Graph } from "../../../../core/neural/multiverse/Aspects";
import { readiness } from "../../../../core/runtime/readiness";
import SelfDiagnostics, { type DiagnosticReport } from "../../../../core/selfdev/SelfDiagnostics";
import Sentinel from "../../../../core/sentinel/Sentinel";
import KvStore from "../../../../core/storage/KvStore";
import { resolveEnvValue } from "../../../../core/resolveEnv";
import { getActivitySnapshot } from "./activity";

export type ArchLayerId = "nucleus" | "cognitive" | "operational" | "observation" | "external";
export type ArchStatus = "live" | "idle" | "unavailable" | "history";

export interface ArchFact {
  label: string;
  value: string;
}

export interface ArchNodeDef {
  id: string;
  layer: ArchLayerId;
  label: string;
  summary: string;
  /** Real existing panel this structure opens. */
  panel: string;
  /** Real subsystem id in the V2 architecture map, when one exists. */
  neuralId?: string;
  /** World position relative to the core centre [0, 1.15, 0]. */
  local?: [number, number, number];
  /** Observation diagnostics can be run from this node. */
  runDiagnostics?: boolean;
}

export interface ArchNode extends ArchNodeDef {
  local: [number, number, number];
  status: ArchStatus;
  statusLabel: string;
  detail: string;
  facts: ArchFact[];
  /** Real measured subsystem numbers, when the V2 map has this module. */
  measured?: { files: number; lines: number; imports: number };
}

export interface ArchLayer {
  id: ArchLayerId;
  label: string;
  blurb: string;
  color: string;
  radius: number;
  nodes: ArchNode[];
  running: number;
}

export interface ArchSnapshot {
  layers: ArchLayer[];
  nodes: ArchNode[];
  builtAt: number;
  diagnostics: DiagnosticReport | null;
  diagnosticsRunning: boolean;
  counts: { live: number; idle: number; unavailable: number; history: number };
}

export const ARCH_LAYER_ORDER: ArchLayerId[] = ["nucleus", "cognitive", "operational", "observation", "external"];

export const ARCH_LAYERS: Record<ArchLayerId, { label: string; blurb: string; color: string; radius: number }> = {
  nucleus: { label: "Nucleus", blurb: "Primary runtime, reasoning, orchestration and the active conversation.", color: "#67e8f9", radius: 2.20 },
  cognitive: { label: "Cognitive", blurb: "Memory, context, knowledge, learning, reasoning and the self-model.", color: "#a5b4fc", radius: 2.26 },
  operational: { label: "Operational", blurb: "The existing executive systems that run LÉLU.", color: "#fbbf24", radius: 2.32 },
  observation: { label: "Observation", blurb: "Runtime health, activity, history, performance and checks.", color: "#34d399", radius: 2.38 },
  external: { label: "External", blurb: "Providers, cloud, storage, GitHub, Supabase, device and voice.", color: "#f472b6", radius: 2.44 },
};

const TAU = Math.PI * 2;
const LAYER_ANGLE: Record<ArchLayerId, number> = { nucleus: 0.4, cognitive: 0.1, operational: -0.25, observation: 0.6, external: -0.6 };

const LAYER_NODES: ArchNodeDef[] = [
  /* ----------------------------- NUCLEUS ----------------------------- */
  { id: "nucleus-conversation", layer: "nucleus", label: "Active conversation", summary: "The conversation being answered now and its live state.", panel: "chat" },
  { id: "nucleus-cognition", layer: "nucleus", label: "Cognition & reasoning", summary: "The reasoning and execution loop working on the current objective.", panel: "reasoning", neuralId: "subsystem:cognition" },
  { id: "nucleus-orchestration", layer: "nucleus", label: "Core orchestration", summary: "The Executive Board that routes and coordinates all work.", panel: "executive", neuralId: "subsystem:orchestrator" },
  { id: "nucleus-runtime", layer: "nucleus", label: "Runtime pulse", summary: "Which core subsystems are READY right now, from the readiness registry.", panel: "diagnostics", neuralId: "subsystem:core-root" },

  /* ----------------------------- COGNITIVE --------------------------- */
  { id: "cognitive-memory", layer: "cognitive", label: "Memory", summary: "Short and long-term memory stores and retrieval.", panel: "memory", neuralId: "subsystem:memory" },
  { id: "cognitive-context", layer: "cognitive", label: "Context management", summary: "Working context and what was recalled into the current turn.", panel: "cognitive-trace", neuralId: "subsystem:conversation" },
  { id: "cognitive-knowledge", layer: "cognitive", label: "Knowledge retrieval", summary: "Knowledge library, retrieval and what it still does not know.", panel: "knowledge", neuralId: "subsystem:retrieval" },
  { id: "cognitive-learning", layer: "cognitive", label: "Learning & adaptation", summary: "Self-development, study and improvement queue.", panel: "evolution", neuralId: "subsystem:selfdev" },
  { id: "cognitive-reasoning", layer: "cognitive", label: "Reasoning & decisions", summary: "Planning, reasoning engines and decision routes.", panel: "reasoning", neuralId: "subsystem:reasoning" },
  { id: "cognitive-identity", layer: "cognitive", label: "Self-model & identity", summary: "LÉLU's persistent self-model and identity.", panel: "identity", neuralId: "subsystem:identity" },

  /* ----------------------------- OPERATIONAL ------------------------- */
  { id: "op-shaman", layer: "operational", label: "SHAMAN", summary: "Routes each objective to the right agent and records why.", panel: "agents", neuralId: "subsystem:agents" },
  { id: "op-board", layer: "operational", label: "Executive Board", summary: "The six executives and their real consultations.", panel: "executive", neuralId: "subsystem:executive" },
  { id: "op-galaxies", layer: "operational", label: "Executive Galaxies", summary: "The board drawn as its own worlds in the Cosmos map.", panel: "cosmos", neuralId: "subsystem:cosmos" },
  { id: "op-agents", layer: "operational", label: "Agent Universes", summary: "Persistent agents, their status and current tasks.", panel: "agents", neuralId: "subsystem:agent" },
  { id: "op-engineering", layer: "operational", label: "Engineering", summary: "The sandbox workspace, build and engineering command center.", panel: "eng-studio", neuralId: "subsystem:engineering" },
  { id: "op-garden", layer: "operational", label: "Memory Garden", summary: "The memory operations view and stored memory operations.", panel: "memory", neuralId: "subsystem:memory" },
  { id: "op-caretaker", layer: "operational", label: "Caretaker", summary: "Life operations, health intelligence and scientific specialists.", panel: "executive", neuralId: "subsystem:caretaker" },
  { id: "op-sentinel", layer: "operational", label: "M.S. Ma'at Sentinel", summary: "Security, privacy and sentinel warnings and errors.", panel: "security-center", neuralId: "subsystem:sentinel" },
  { id: "op-governor", layer: "operational", label: "Governor", summary: "LÉLU's central intelligence: direction, synthesis and identity.", panel: "executive", neuralId: "subsystem:core-root" },
  { id: "op-forge", layer: "operational", label: "Agent Forge", summary: "Creates and evolves specialist agents from real templates.", panel: "agents", neuralId: "subsystem:forge" },

  /* ----------------------------- OBSERVATION ------------------------- */
  { id: "obs-health", layer: "observation", label: "Runtime health", summary: "Readiness of shell, cosmos, chat, cognition, memory, tools, voice, agents, workspace and network.", panel: "diagnostics", neuralId: "subsystem:diagnostics" },
  { id: "obs-diagnostics", layer: "observation", label: "Diagnostics & verification", summary: "Real self-diagnostics checks and their findings.", panel: "evolution", neuralId: "subsystem:diagnostics", runDiagnostics: true },
  { id: "obs-activity", layer: "observation", label: "Agent activity", summary: "Running, waiting, completed and failed work in this session.", panel: "agents", neuralId: "subsystem:observability" },
  { id: "obs-society", layer: "observation", label: "Evolution Observatory", summary: "The agent society running in the server: work, relationships, regions and its verified record.", panel: "observatory", neuralId: "subsystem:society" },
  { id: "obs-history", layer: "observation", label: "Execution history", summary: "Committed changes and completed operations.", panel: "history", neuralId: "subsystem:observability" },
  { id: "obs-providers", layer: "observation", label: "API connectivity", summary: "Provider credential availability, read from ConfigStatus.", panel: "providers", neuralId: "subsystem:router" },
  { id: "obs-performance", layer: "observation", label: "Performance & latency", summary: "Rendered frame rate, uptime and runtime performance.", panel: "infra-monitor", neuralId: "subsystem:perf" },
  { id: "obs-memoryops", layer: "observation", label: "Memory operations", summary: "Remembered keys and memory store operations.", panel: "memory", neuralId: "subsystem:memory" },

  /* ----------------------------- EXTERNAL ---------------------------- */
  { id: "ext-providers", layer: "external", label: "AI providers", summary: "Credential state of each provider in ConfigStatus.", panel: "providers", neuralId: "subsystem:router" },
  { id: "ext-supabase", layer: "external", label: "Supabase", summary: "Cloud persistence: project URL and publishable key.", panel: "settings", neuralId: "subsystem:persistence" },
  { id: "ext-github", layer: "external", label: "GitHub", summary: "Repository connection visible to this page.", panel: "eng-studio", neuralId: "subsystem:integration" },
  { id: "ext-cloud", layer: "external", label: "Cloud & network", summary: "Network readiness and browser connection state.", panel: "infra-monitor", neuralId: "subsystem:core-root" },
  { id: "ext-storage", layer: "external", label: "Storage & persistence", summary: "Local persistence keys this browser holds.", panel: "memory", neuralId: "subsystem:storage" },
  { id: "ext-device", layer: "external", label: "Device & voice", summary: "Voice readiness and the browser devices this page can reach.", panel: "device", neuralId: "subsystem:voice" },
];

/** Deterministic 3D position for each node: a ring on the camera-facing cap of each shell. */
function placeNodes(): ArchNode[] {
  const counts: Record<ArchLayerId, number> = { nucleus: 0, cognitive: 0, operational: 0, observation: 0, external: 0 };
  for (const node of LAYER_NODES) counts[node.layer] += 1;
  const seen: Record<ArchLayerId, number> = { nucleus: 0, cognitive: 0, operational: 0, observation: 0, external: 0 };
  const coneDeg: Record<ArchLayerId, number> = { nucleus: 9, cognitive: 15, operational: 21, observation: 27, external: 33 };
  return LAYER_NODES.map((node) => {
    const n = counts[node.layer];
    const i = seen[node.layer]++;
    const angle = (i / n) * TAU + LAYER_ANGLE[node.layer];
    const r = ARCH_LAYERS[node.layer].radius;
    const cone = (coneDeg[node.layer] * Math.PI) / 180;
    const lat = Math.sin(cone) * Math.sin(angle);
    const lon = Math.sin(cone) * Math.cos(angle);
    const horizontal = Math.cos(lat) * r;
    const x = horizontal * Math.sin(lon);
    const y = Math.sin(lat) * r;
    const z = horizontal * Math.cos(lon);
    return { ...node, local: [x, y, z] as [number, number, number], status: "idle", statusLabel: "Idle", detail: node.summary, facts: [] };
  });
}

/** All architecture nodes with world positions, independent of live status. */
export const ARCH_NODES: ArchNode[] = placeNodes();

/**
 * ArchitectureMap (181 KB of subsystem/file data) is only needed when the
 * Eagle Eye Core panel is open. Loading it at startup cost every phone that
 * much parse time for a panel most sessions never open; the overlay calls
 * loadArchitectureMapDetails() when the panel opens and the snapshot emits
 * again when the real numbers are ready.
 */
type ArchitectureMapClass = typeof import("../../../../core/selfdev/ArchitectureMap").default;
let architectureMap: ArchitectureMapClass | null = null;
let architectureMapWanted = false;

export function loadArchitectureMapDetails(): void {
  if (architectureMap || architectureMapWanted || typeof window === "undefined") return;
  architectureMapWanted = true;
  void import("../../../../core/selfdev/ArchitectureMap")
    .then((module) => {
      architectureMap = module.default;
      architectureMapWanted = false;
      emit();
    })
    .catch(() => {
      architectureMapWanted = false;
    });
}

/** Real measured subsystem numbers from the existing V2 architecture map. */
let archMetrics: { byId: Map<string, { files: number; lines: number; imports: number }> } | null = null;
function metricsOf(neuralId: string): { files: number; lines: number; imports: number } | undefined {
  if (!archMetrics) {
    const byId = new Map<string, { files: number; lines: number; imports: number }>();
    try {
      const graph = v2Graph();
      const imports = new Map<string, number>();
      for (const edge of graph.edges) {
        if (edge.kind !== "imports") continue;
        imports.set(edge.from, (imports.get(edge.from) ?? 0) + 1);
        imports.set(edge.to, (imports.get(edge.to) ?? 0) + 1);
      }
      for (const node of graph.nodes) {
        if (node.kind !== "subsystem") continue;
        byId.set(node.id, {
          files: Number(node.facts.files ?? 0),
          lines: Number(node.facts.lines ?? 0),
          imports: imports.get(node.id) ?? 0,
        });
      }
    } catch {
      /* the generated map is unavailable: report no measurement */
    }
    archMetrics = { byId };
  }
  return archMetrics.byId.get(neuralId);
}

function agentSnapshot(): { total: number; runnable: number; running: number; failed: number } {
  try {
    const list = AgentStore.getInstance().list();
    return {
      total: list.length,
      runnable: AgentStore.getInstance().runnable().length,
      running: list.filter((a) => a.tasks.some((t) => t.status === "running")).length,
      failed: list.reduce((count, a) => count + a.tasks.filter((t) => t.status === "failed").length, 0),
    };
  } catch {
    return { total: 0, runnable: 0, running: 0, failed: 0 };
  }
}

function readReadiness(): { ready: number; degraded: number; failed: number; waiting: number; detail: string } {
  const snap = readiness().get();
  let ready = 0;
  let degraded = 0;
  let failed = 0;
  let waiting = 0;
  for (const s of snap.subsystems) {
    if (s.state === "READY") ready += 1;
    else if (s.state === "FAILED") failed += 1;
    else if (s.state === "DEGRADED") degraded += 1;
    else waiting += 1;
  }
  const detail = snap.subsystems.map((s) => `${s.id}:${s.state.toLowerCase().replace(/_/g, " ")}`).join(" · ");
  return { ready, degraded, failed, waiting, detail };
}

function readinessNode(id: "network" | "voice"): { status: ArchStatus; label: string; detail: string } {
  const state = readiness().stateOf(id);
  const entry = readiness().get().subsystems.find((s) => s.id === id);
  const detail = entry?.detail ?? "Nothing has reported yet.";
  if (state === "READY") return { status: "live", label: "Live · verified", detail };
  if (state === "FAILED") return { status: "unavailable", label: "Unavailable · failed", detail };
  if (state === "DEGRADED") return { status: "idle", label: "Degraded", detail };
  if (state === "INITIALIZING" || state === "RECOVERING") return { status: "idle", label: "Starting", detail };
  return { status: "idle", label: "Idle · not verified", detail };
}

function providerStatus(): { configured: number; total: number; names: string[]; missing: string[] } {
  const caps = configCapabilities().filter((c) => c.id.startsWith("provider."));
  const ready = caps.filter((c) => c.configured);
  return {
    configured: ready.length,
    total: caps.length,
    names: ready.map((c) => c.id.replace("provider.", "")),
    missing: caps.filter((c) => !c.configured).map((c) => c.id.replace("provider.", "")),
  };
}

function envVisible(names: string[]): boolean {
  return names.some((name) => {
    try {
      const value = resolveEnvValue(name);
      return typeof value === "string" && value.trim().length > 0;
    } catch {
      return false;
    }
  });
}

function liveForNode(def: ArchNodeDef, activity: ReturnType<typeof getActivitySnapshot>): Pick<ArchNode, "status" | "statusLabel" | "detail" | "facts" | "measured"> {
  const running = activity.filter((i) => i.state === "running");
  const waiting = activity.filter((i) => i.state === "waiting");
  const failed = activity.filter((i) => i.state === "failed");
  const done = activity.filter((i) => i.state === "done");
  const measured = def.neuralId ? metricsOf(def.neuralId) : undefined;
  const measuredFacts: ArchFact[] = measured
    ? [
        { label: "Source files", value: String(measured.files) },
        { label: "Lines of code", value: String(measured.lines) },
        { label: "Measured imports", value: String(measured.imports) },
      ]
    : [];
  const withMeasured = (facts: ArchFact[]) => [...facts, ...measuredFacts];

  try {
    switch (def.id) {
      case "nucleus-conversation": {
        const multi = activity.filter((i) => i.kind === "chat");
        const chatRunning = multi.filter((i) => i.state === "running");
        return {
          status: chatRunning.length > 0 ? "live" : multi.length > 0 ? "idle" : "idle",
          statusLabel: chatRunning.length > 0 ? "Live · replying" : multi.length > 0 ? "Idle · waiting" : "Idle · no chat",
          detail: chatRunning[0]?.label ?? (multi[0] ? `Latest: ${multi[0].label}` : "No conversation has activity in this session."),
          facts: withMeasured([
            { label: "Conversations active", value: String(multi.length) },
            { label: "Replying now", value: String(chatRunning.length) },
          ]),
        };
      }
      case "nucleus-cognition":
        return {
          status: running.length > 0 ? "live" : "idle",
          statusLabel: running.length > 0 ? "Live · working" : "Idle",
          detail: running[0]?.label ?? "No reasoning or task is running now.",
          facts: withMeasured([
            { label: "Running operations", value: String(running.length) },
            { label: "Waiting", value: String(waiting.length) },
            { label: "Failed", value: String(failed.length) },
          ]),
        };
      case "nucleus-orchestration": {
        const board = ExecutiveBoard.getInstance().snapshot();
        return {
          status: board.runnableAgents > 0 ? "live" : "idle",
          statusLabel: board.runnableAgents > 0 ? "Live · ready" : "Idle",
          detail: `${board.executives.length} executives · ${board.runnableAgents}/${board.agents} agents runnable · autonomy L${board.autonomyLevel}.`,
          facts: withMeasured([
            { label: "Executives", value: String(board.executives.length) },
            { label: "Agents runnable", value: `${board.runnableAgents}/${board.agents}` },
            { label: "Autonomy level", value: `L${board.autonomyLevel}` },
            { label: "Consultation mode", value: board.consultationMode },
          ]),
        };
      }
      case "nucleus-runtime": {
        const r = readReadiness();
        return {
          status: r.ready > 0 ? "live" : "idle",
          statusLabel: r.ready > 0 ? "Live · reporting" : "Idle · nothing reported",
          detail: r.detail,
          facts: withMeasured([
            { label: "Ready", value: String(r.ready) },
            { label: "Degraded", value: String(r.degraded) },
            { label: "Failed", value: String(r.failed) },
            { label: "Waiting to report", value: String(r.waiting) },
          ]),
        };
      }
      case "cognitive-memory":
      case "cognitive-context":
      case "cognitive-knowledge":
      case "cognitive-learning":
      case "cognitive-reasoning":
      case "cognitive-identity": {
        const r = readReadiness();
        const status: ArchStatus = measured ? (r.ready > 0 ? "live" : "idle") : "idle";
        const facts: ArchFact[] = [];
        if (def.id === "cognitive-memory") {
          let keys = 0;
          try {
            keys = KvStore.getInstance().keys().length;
          } catch { /* unavailable */ }
          facts.push({ label: "Persisted keys", value: String(keys) });
        }
        if (def.id === "cognitive-knowledge") {
          facts.push({ label: "Knowledge gaps", value: String(activity.filter((i) => i.kind === "task").length ? "tracked in Knowledge Library" : "see Knowledge panel") });
        }
        if (def.id === "cognitive-learning" && architectureMap) {
          try {
            const map = architectureMap.getInstance();
            facts.push({ label: "Architecture subsystems", value: String(map.list().length) });
            facts.push({ label: "Real source files", value: String(map.allSourceFiles().length) });
          } catch { /* unavailable */ }
        }
        return {
          status,
          statusLabel: measured ? (status === "live" ? "Live · loaded" : "Idle") : "Idle",
          detail: measured
            ? `Module present in the V2 architecture map: ${measured.files} files, ${measured.lines} lines, ${measured.imports} imports.`
            : "No measured subsystem is recorded for this node.",
          facts: withMeasured(facts),
        };
      }
      case "op-shaman": {
        const a = agentSnapshot();
        return {
          status: a.runnable > 0 ? "live" : "idle",
          statusLabel: a.runnable > 0 ? "Live · routing ready" : "Idle · no runnable agent",
          detail: "SHAMAN routes work to an agent through AgentRunner; every decision is recorded on the task.",
          facts: withMeasured([
            { label: "Agents", value: String(a.total) },
            { label: "Runnable", value: String(a.runnable) },
            { label: "Routing now", value: String(a.running) },
          ]),
        };
      }
      case "op-board": {
        const board = ExecutiveBoard.getInstance().snapshot();
        return {
          status: "live",
          statusLabel: "Live · active",
          detail: "The Executive Board model is loaded and readable.",
          facts: withMeasured([
            { label: "Executives", value: board.executives.map((e) => `${e.name} (${e.status})`).join(", ") },
            { label: "Agents", value: `${board.runnableAgents}/${board.agents} runnable` },
            { label: "Autonomy", value: `L${board.autonomyLevel}` },
          ]),
        };
      }
      case "op-galaxies":
        return {
          status: "live",
          statusLabel: "Live · available",
          detail: "Executive Galaxies are the Cosmos map's own structure; the panel opens that map.",
          facts: withMeasured([{ label: "Board galaxies", value: String(ExecutiveBoard.getInstance().list().length) }]),
        };
      case "op-agents": {
        const a = agentSnapshot();
        return {
          status: a.running > 0 ? "live" : a.total > 0 ? "idle" : "idle",
          statusLabel: a.running > 0 ? "Live · working" : a.total > 0 ? "Idle" : "Idle · no agents",
          detail: `${a.total} persistent agents in AgentStore, ${a.runnable} runnable.`,
          facts: withMeasured([
            { label: "Agents", value: String(a.total) },
            { label: "Runnable", value: String(a.runnable) },
            { label: "Running tasks", value: String(a.running) },
            { label: "Failed tasks", value: String(a.failed) },
          ]),
        };
      }
      case "op-engineering": {
        let sizeKB = 0;
        try {
          if (architectureMap) sizeKB = architectureMap.getInstance().snapshot().totalSourceFiles;
        } catch { /* unavailable */ }
        return {
          status: "live",
          statusLabel: "Live · available",
          detail: "The sandbox workspace and engineering command center are present.",
          facts: withMeasured([
            { label: "Real source files", value: String(sizeKB) },
            { label: "Sandbox cap", value: "512 KB" },
          ]),
        };
      }
      case "op-garden": {
        let keys = 0;
        try {
          keys = KvStore.getInstance().keys().length;
        } catch { /* unavailable */ }
        return {
          status: "live",
          statusLabel: "Live · readable",
          detail: "Memory Garden reads the memory stores through the Memory panel.",
          facts: withMeasured([{ label: "Persisted keys", value: String(keys) }]),
        };
      }
      case "op-caretaker": {
        const board = ExecutiveBoard.getInstance().snapshot();
        const caretaker = board.executives.find((e) => e.id === "caretaker");
        return {
          status: caretaker ? "live" : "unavailable",
          statusLabel: caretaker ? "Live · ready" : "Unavailable",
          detail: "Caretaker is an executive of the board; health intelligence is its runtime module.",
          facts: withMeasured([
            { label: "Board status", value: caretaker ? `${caretaker.status} · ${caretaker.consultations} consultations` : "missing" },
          ]),
        };
      }
      case "op-sentinel": {
        const snap = Sentinel.getInstance().getSnapshot();
        return {
          status: snap.activeErrors > 0 ? "unavailable" : snap.activeWarnings > 0 ? "idle" : "live",
          statusLabel: snap.activeErrors > 0 ? `${snap.activeErrors} error(s)` : snap.activeWarnings > 0 ? `${snap.activeWarnings} warning(s)` : "Live · quiet",
          detail: "Sentinel monitors providers, cognition, memory, agents and runtime events.",
          facts: withMeasured([
            { label: "Active errors", value: String(snap.activeErrors) },
            { label: "Active warnings", value: String(snap.activeWarnings) },
            { label: "Events held", value: String(snap.events.length) },
          ]),
        };
      }
      case "op-governor": {
        const board = ExecutiveBoard.getInstance().snapshot();
        const lelu = board.executives.find((e) => e.id === "lelu");
        return {
          status: "live",
          statusLabel: "Live · active",
          detail: "Governor is LÉLU's central intelligence: direction, cognition and synthesis.",
          facts: withMeasured([
            { label: "Identity", value: board.identityName || "not set" },
            { label: "Board status", value: lelu ? `${lelu.status} · ${lelu.consultations} consultations` : "missing" },
          ]),
        };
      }
      case "op-forge": {
        const a = agentSnapshot();
        return {
          status: a.total > 0 ? "live" : "idle",
          statusLabel: a.total > 0 ? "Live · templates loaded" : "Idle",
          detail: "Agent Forge creates and evolves agents with AgentStore and real templates.",
          facts: withMeasured([
            { label: "Agents", value: String(a.total) },
            { label: "Runnable", value: String(a.runnable) },
          ]),
        };
      }
      case "obs-health": {
        const r = readReadiness();
        return {
          status: r.failed > 0 ? "unavailable" : r.ready > 0 ? "live" : "idle",
          statusLabel: r.failed > 0 ? `${r.failed} failed` : r.ready > 0 ? `Live · ${r.ready} ready` : "Idle",
          detail: r.detail,
          facts: withMeasured([
            { label: "Ready", value: String(r.ready) },
            { label: "Degraded", value: String(r.degraded) },
            { label: "Failed", value: String(r.failed) },
          ]),
        };
      }
      case "obs-diagnostics": {
        const report = SelfDiagnostics.getInstance().getLastReport();
        if (!report) {
          return {
            status: "idle",
            statusLabel: "Idle · not run",
            detail: "No self-diagnostics check has run in this session yet.",
            facts: withMeasured([{ label: "Checks", value: "not run" }]),
          };
        }
        return {
          status: report.summary.error > 0 ? "unavailable" : report.healthy ? "live" : "idle",
          statusLabel: report.healthy ? "Live · healthy" : `${report.summary.warn} warning(s)`,
          detail: `${report.findings.length} findings recorded by SelfDiagnostics.`,
          facts: withMeasured([
            { label: "OK", value: String(report.summary.ok) },
            { label: "Info", value: String(report.summary.info) },
            { label: "Warn", value: String(report.summary.warn) },
            { label: "Error", value: String(report.summary.error) },
            { label: "Checked", value: new Date(report.updatedAt).toLocaleTimeString() },
          ]),
        };
      }
      case "obs-activity":
        return {
          status: running.length > 0 ? "live" : "idle",
          statusLabel: running.length > 0 ? `Live · ${running.length} running` : "Idle",
          detail: `${activity.length} current activity rows from chats, agents, jobs, tasks and errors.`,
          facts: withMeasured([
            { label: "Running", value: String(running.length) },
            { label: "Waiting", value: String(waiting.length) },
            { label: "Done this session", value: String(done.length) },
            { label: "Failed", value: String(failed.length) },
          ]),
        };
      case "obs-history": {
        const commits = activity.filter((i) => i.kind === "commit");
        return {
          status: commits.length > 0 ? "history" : "idle",
          statusLabel: commits.length > 0 ? "History · recorded" : "Idle",
          detail: commits[0]?.label ?? "No commit history recorded yet.",
          facts: withMeasured([
            { label: "Commits visible", value: String(commits.length) },
            { label: "Completed operations", value: String(done.length) },
          ]),
        };
      }
      case "obs-providers":
      case "ext-providers": {
        const p = providerStatus();
        return {
          status: p.configured > 0 ? "live" : "unavailable",
          statusLabel: p.configured > 0 ? `Live · ${p.configured}/${p.total} configured` : `Unavailable · 0/${p.total} configured`,
          detail: p.configured > 0 ? `Configured: ${p.names.join(", ")}.` : `No provider credential is visible to this page (${p.total} providers checked).`,
          facts: withMeasured([
            { label: "Configured", value: p.names.join(", ") || "none" },
            { label: "Missing credentials", value: p.missing.join(", ") || "none" },
          ]),
        };
      }
      case "obs-performance": {
        const stats = (globalThis as { __leluRenderStats?: { fps?: number } }).__leluRenderStats;
        const snap = Sentinel.getInstance().getSnapshot();
        const fps = stats?.fps;
        return {
          status: typeof fps === "number" && fps > 0 ? "live" : "idle",
          statusLabel: typeof fps === "number" && fps > 0 ? `Live · ${Math.round(fps)} fps` : "Idle · no render reading",
          detail: typeof fps === "number" ? `Measured render rate ${Math.round(fps)} fps; Sentinel uptime ${Math.round(snap.uptime / 1000)}s.` : "No render stats have been published yet.",
          facts: withMeasured([
            { label: "FPS", value: typeof fps === "number" ? String(Math.round(fps)) : "not published" },
            { label: "Uptime", value: `${Math.round(snap.uptime / 1000)} s` },
          ]),
        };
      }
      case "obs-memoryops": {
        let keys = 0;
        try {
          keys = KvStore.getInstance().keys().length;
        } catch { /* unavailable */ }
        return {
          status: "live",
          statusLabel: "Live · readable",
          detail: "Local memory keys are readable through the shared persistence layer.",
          facts: withMeasured([{ label: "Persisted keys", value: String(keys) }]),
        };
      }
      case "ext-supabase": {
        const cap = configCapabilities().find((c) => c.id === "persistence.supabase");
        if (!cap) return { status: "unavailable", statusLabel: "Unavailable", detail: "Supabase capability is missing from ConfigStatus.", facts: [] };
        return {
          status: cap.configured ? "live" : "unavailable",
          statusLabel: cap.configured ? "Configured" : `Unavailable · missing ${cap.missing.join(", ")}`,
          detail: cap.configured ? "Project URL and publishable key are present." : `Cloud persistence needs: ${cap.missing.join(", ")}.`,
          facts: cap.parts.map((part) => ({ label: part.label, value: part.present ? "present" : `absent (${part.names[0]})` })),
        };
      }
      case "ext-github": {
        const visible = envVisible(["GITHUB_TOKEN", "GH_TOKEN", "GITHUB_MODELS_TOKEN"]);
        const commits = activity.filter((i) => i.kind === "commit").length;
        return {
          status: visible ? "live" : "unavailable",
          statusLabel: visible ? "Live · credential visible" : "Unavailable · not visible to page",
          detail: visible
            ? "A GitHub token name resolves on this page; repository tools run in Engineering Studio."
            : "No GitHub token is visible to this page. A server-held token can still exist (Git history is readable).",
          facts: [
            { label: "Page credential", value: visible ? "present" : "not visible" },
            { label: "Commit history readable", value: commits > 0 ? `${commits} commits` : "none" },
          ],
        };
      }
      case "ext-cloud": {
        const r = readinessNode("network");
        const online = typeof navigator === "undefined" ? null : navigator.onLine;
        return {
          status: r.status,
          statusLabel: online === false ? "Unavailable · browser offline" : r.label,
          detail: r.detail,
          facts: [
            { label: "Browser online", value: online === null ? "unknown" : online ? "yes" : "no" },
            { label: "Network readiness", value: readiness().stateOf("network") },
          ],
        };
      }
      case "ext-storage": {
        let keys = 0;
        let readable = true;
        try {
          keys = KvStore.getInstance().keys().length;
        } catch {
          readable = false;
        }
        return {
          status: readable ? "live" : "unavailable",
          statusLabel: readable ? "Live · readable" : "Unavailable",
          detail: "Local persistence uses KvStore (localStorage → sessionStorage → window.name).",
          facts: [{ label: "Persisted keys", value: readable ? String(keys) : "unreadable" }],
        };
      }
      case "ext-device": {
        const r = readinessNode("voice");
        const media = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices);
        const speech = typeof window !== "undefined" && "speechSynthesis" in window;
        return {
          status: r.status,
          statusLabel: r.label,
          detail: r.detail,
          facts: [
            { label: "Microphone API", value: media ? "available" : "not available" },
            { label: "Speech synthesis", value: speech ? "available" : "not available" },
            { label: "Voice readiness", value: readiness().stateOf("voice") },
          ],
        };
      }
      default:
        return { status: "idle", statusLabel: "Idle", detail: def.summary, facts: withMeasured([]) };
    }
  } catch (error) {
    return {
      status: "unavailable",
      statusLabel: "Unavailable · check failed",
      detail: error instanceof Error ? error.message : String(error),
      facts: withMeasured([]),
    };
  }
}

function buildSnapshot(): ArchSnapshot {
  const activity = getActivitySnapshot();
  const nodes: ArchNode[] = ARCH_NODES.map((def) => ({ ...def, ...liveForNode(def, activity) }));
  const byLayer = new Map<ArchLayerId, ArchNode[]>();
  for (const node of nodes) byLayer.set(node.layer, [...(byLayer.get(node.layer) ?? []), node]);
  const running = activity.filter((i) => i.state === "running").length;
  const layers: ArchLayer[] = ARCH_LAYER_ORDER.map((id) => ({
    id,
    label: ARCH_LAYERS[id].label,
    blurb: ARCH_LAYERS[id].blurb,
    color: ARCH_LAYERS[id].color,
    radius: ARCH_LAYERS[id].radius,
    nodes: byLayer.get(id) ?? [],
    running: id === "observation" || id === "nucleus" ? running : 0,
  }));
  const counts = { live: 0, idle: 0, unavailable: 0, history: 0 };
  for (const node of nodes) counts[node.status] += 1;
  return {
    layers,
    nodes,
    builtAt: Date.now(),
    diagnostics: SelfDiagnostics.getInstance().getLastReport(),
    diagnosticsRunning: diagnosticsRunning,
    counts,
  };
}

/* ------------------------------ store ------------------------------ */

let snapshot: ArchSnapshot | null = null;
const listeners = new Set<() => void>();
let started = false;
let timer: ReturnType<typeof setInterval> | null = null;
let diagnosticsRunning = false;

function emit(): void {
  snapshot = buildSnapshot();
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* contained */
    }
  }
}

function start(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  emit();
  timer = setInterval(emit, 2000);
}

export function subscribeArchitecture(listener: () => void): () => void {
  listeners.add(listener);
  if (!started) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
      started = false;
    }
  };
}

export function getArchitectureSnapshot(): ArchSnapshot {
  if (!started && typeof window !== "undefined") start();
  if (!snapshot) snapshot = buildSnapshot();
  return snapshot;
}

/** Run the existing read-only SelfDiagnostics checks and record the report. */
export async function runDiagnostics(): Promise<void> {
  if (diagnosticsRunning) return;
  diagnosticsRunning = true;
  emit();
  try {
    await SelfDiagnostics.getInstance().run();
  } catch {
    /* the report stays as it was; the panel shows the last real report */
  } finally {
    diagnosticsRunning = false;
    emit();
  }
}

/* --------------------------- presentation state --------------------------- */

export interface ArchUi {
  selectedId: string | null;
  hiddenLayers: ArchLayerId[];
  revision: number;
}

let ui: ArchUi = { selectedId: null, hiddenLayers: [], revision: 0 };
const uiListeners = new Set<() => void>();

function emitUi(): void {
  for (const listener of uiListeners) {
    try {
      listener();
    } catch {
      /* contained */
    }
  }
}

export function getArchUi(): ArchUi {
  return ui;
}

export function subscribeArchUi(listener: () => void): () => void {
  uiListeners.add(listener);
  return () => {
    uiListeners.delete(listener);
  };
}

export function selectArchNode(id: string | null): void {
  if (ui.selectedId === id) return;
  ui = { ...ui, selectedId: id, revision: ui.revision + 1 };
  emitUi();
}

export function setLayerVisible(id: ArchLayerId, visible: boolean): void {
  const hidden = visible ? ui.hiddenLayers.filter((l) => l !== id) : [...new Set([...ui.hiddenLayers, id])];
  ui = { ...ui, hiddenLayers: hidden, revision: ui.revision + 1 };
  emitUi();
}

export function resetArchView(): void {
  ui = { selectedId: null, hiddenLayers: [], revision: ui.revision + 1 };
  emitUi();
}
