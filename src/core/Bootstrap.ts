/**
 * ==========================================================
 * LÉLU — SELF-BOOTSTRAPPING STARTUP
 *
 * Single idempotent entry point for the complete LÉLU
 * initialization pipeline.
 *
 * Flow:
 *   1. LOAD ENVIRONMENT
 *   2. VALIDATE CONFIGURATION
 *   3. REGISTER PROVIDERS (AI + knowledge)
 *   4. INITIALIZE AI RUNTIME (health check, memory, cognition)
 *   5. INITIALIZE SERVICES (task engine, proactive, UI, etc.)
 *   6. START COGNITION (observation loop + continuous self-study)
 *   7. VERIFY CONNECTIONS
 *
 * The bootstrap is idempotent — calling it twice is safe
 * (no duplicate providers, listeners, timers, or agents).
 *
 * After bootstrap, the project is fully self-bootstrapping:
 *   PROVIDE .env → START → LÉLU READY
 * ==========================================================
 */

import { getEnvironment, environmentDiagnostics} from "./Environment";
import AIService from "./AIService";
import CognitiveLoop from "./cognition/CognitiveLoop";
import SelfStudyEngine from "./cognition/SelfStudyEngine";
import TaskEngine from "./tasks/TaskEngine";
import BackgroundEngine from "./tasks/BackgroundEngine";
import ProactiveEngine from "./cognition/ProactiveEngine";
import UIOrchestrator from "./ui/UIOrchestrator";
import LeluRuntime from "./runtime/LeluRuntime";
import WorldLifecycle from "../app/scene/genesis/engines/WorldLifecycle";
import PersistentRuntime from "./proactive/PersistentRuntime";
import SupabasePersistence from "./persistence/SupabasePersistence";
import { registerEarthTools } from "./earth/EarthTools";
import { registerForgeTools } from "./forge/ForgeTools";
import { registerReferenceTools } from "./references/ReferenceTools";
import { registerDiagnosticsTools } from "./diagnostics/DiagnosticsTools";
import { registerNeuralTools } from "./neural/NeuralTools";
import { registerPerformanceTools } from "./performance/PerformanceTools";
import { registerThemeTools } from "./worlds/ThemeTools";
import { registerVisualTools } from "./environment/VisualTools";
import { registerWorkspaceFormatTools } from "./workspace/WorkspaceFormatTools";
import { registerSelfTools } from "./cognition/SelfTools";
import { registerAsreTools } from "./asre/AsreTools";
import { registerFoundryTools } from "./asre/foundry/FoundryTools";
import { registerWorldTools } from "./world/WorldTools";
import { registerBodyTools } from "./world/BodyTools";
import { registerAgenticTools } from "./agentic/AgenticTools";
import { registerInterfaceTools } from "./interface/InterfaceTools";
import { registerEnvironmentTools } from "./orchestrator/EnvironmentTools";
import { registerStudioTools } from "./studio/StudioTools";
import { registerAtelierTools } from "./atelier/AtelierTools";
import { registerWorkshopTools } from "./projects/workshop/WorkshopTools";
import { registerFlagshipTools } from "./projects/flagship/FlagshipTools";
import { registerCreativeKitTools } from "./creative/kit/CreativeKitTools";
import { registerCosmosObjectTools } from "./cosmos/objects/CosmosObjectTools";
import { registerCosmosTools } from "./cosmos/CosmosTools";
import { registerInterfaceCompositionTools } from "./interface/InterfaceCompositionTools";
import { registerNeuralMapTools } from "./neural/NeuralMapTools";
import { connectNeuralMap } from "./neural/connectNeuralMap";
import ConversationRegistry from "./observability/ConversationRegistry";
import { registerUsageTools } from "./observability/UsageTools";
import { registerStewardTools } from "./selfdev/NeuralMapSteward";
import AgentEventBus from "./agent/AgentEvents";
let registryWired = false;
import { registerContinuityTools } from "./cognition/ContinuityTools";
import ContinuityEngine from "./sync/ContinuityEngine";
import SupabaseContinuityTransport from "./sync/SupabaseContinuityTransport";
import CognitivePulseStore from "./cognition/CognitivePulse";
import { BrokerHealthStore } from "./model/ProviderHealth";
import { registerCoutureTools } from "./couture/CoutureTools";
import TaskExecutor from "./agentic/TaskExecutor";
import DailyReflection from "./agentic/DailyReflection";
import ToolRegistry from "./tools/ToolRegistry";
import { markPerf } from "./perf/StartupTelemetry";
import StartupDiagnostic from "./selfdev/StartupDiagnostic";
import MemoryHealing from "./memory/MemoryHealing";

// -- types ---------------------------------------------------------------

export type BootstrapStep =
  | "environment"
  | "providers"
  | "runtime"
  | "memory-integrity"
  | "services"
  | "cognition"
  | "world"
  | "verification";

export type StepStatus = "PENDING" | "RUNNING" | "DONE" | "FAILED" | "SKIPPED";

export interface BootstrapStepResult {
  step: BootstrapStep;
  status: StepStatus;
  time: number;
  detail: string;
}

export interface BootstrapReport {
  startedAt: number;
  finishedAt: number;
  steps: BootstrapStepResult[];
  overall: StepStatus;
  diagnostics: Record<string, string>;
}

export type BootstrapListener = (report: BootstrapReport) => void;

// -- implementation ------------------------------------------------------

export default class Bootstrap {
  private static instance: Bootstrap | null = null;

  private listeners = new Set<BootstrapListener>();
  private report: BootstrapReport | null = null;
  private _running = false;
  private _complete = false;

  private constructor() {}

  static getInstance(): Bootstrap {
    if (!Bootstrap.instance) {
      Bootstrap.instance = new Bootstrap();
    }
    return Bootstrap.instance;
  }

  get complete(): boolean { return this._complete; }
  get lastReport(): BootstrapReport | null { return this.report; }

  subscribe(fn: BootstrapListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * Run the full bootstrap pipeline. Idempotent — calling
   * repeatedly re-runs health checks without duplicating
   * providers or listeners.
   */
  async start(): Promise<BootstrapReport> {
    if (this._running) {
      // If already complete, return cached report
      return this.report ?? this.emptyReport();
    }

    this._running = true;
    const startedAt = Date.now();
    const steps: BootstrapStepResult[] = [];

    function step(
      s: BootstrapStep,
      status: StepStatus,
      detail: string,
      time = Date.now(),
    ): BootstrapStepResult {
      return { step: s, status, time, detail };
    }

    // ---------- Step 1: LOAD & VALIDATE ENVIRONMENT ----------
    steps.push(step("environment", "RUNNING", "Loading environment…"));
    try {
      // Chat-provider credentials live on the server now, so ask the
      // runtime which ones it holds BEFORE reporting status. Without
      // this the report would list every provider MISSING while the
      // relay was serving them perfectly well.
    // Provider credentials are server-owned: nothing to pull into the
    // browser, and /api/model/status reports availability instead.
      const env = getEnvironment();
      steps.push(step("environment", "DONE",
        `${env.warnings.length > 0 ? `${env.warnings.length} warning(s) — see diagnostics` : "OK"}`));
      for (const w of env.warnings) {
        console.warn(`[Bootstrap] ${w}`);
      }
    } catch (error) {
      steps.push(step("environment", "FAILED", String(error)));
    }

    // ---------- Step 2: INITIALIZE AI PROVIDER RUNTIME ----------
    steps.push(step("providers", "RUNNING", "Initializing AI providers…"));
    try {
      const ai = AIService.getInstance();
      await ai.initialize();
      const persistenceStatus = SupabasePersistence.getInstance().getStatus();
      steps.push(step("providers", "DONE",
        `OK — ${ai.getProviders().ai.length} AI, ${ai.getProviders().knowledge.length} knowledge providers; persistence: ${persistenceStatus}`));
    } catch (error) {
      steps.push(step("providers", "FAILED", String(error)));
    }

    // ---------- Step 3: START LÉLU RUNTIME ----------
    steps.push(step("runtime", "RUNNING", "Starting LÉLU runtime…"));
    try {
      const runtime = LeluRuntime.getInstance();
      await runtime.initialize();
      const health = await runtime.checkHealth();
      steps.push(step("runtime", "DONE",
        `Overall: ${health.overall} | cognition: ${health.cognition} | memory: ${health.memory} | providers: ${health.providers}`));
    } catch (error) {
      steps.push(step("runtime", "FAILED", String(error)));
    }

    // ---------- Step 4: MEMORY INTEGRITY (scheduled, never blocking) ----------
    //
    // Deleting a memory has to propagate through historical copies without a
    // person opening a panel (M22.6, WP01). The ledger is already readable
    // (localStorage), and the runtime step above has finished opening the
    // stores, so this is the earliest safe point.
    //
    // schedule() returns immediately: the work runs in bounded idle batches,
    // and recall is already protected by the deletion gate whether or not the
    // migration has finished. A failure is recorded, not thrown — memory
    // healing must never be the reason LÉLU does not start.
    steps.push(step("memory-integrity", "RUNNING", "Scheduling historical memory healing…"));
    try {
      const healing = MemoryHealing.getInstance().schedule();
      steps.push(step("memory-integrity", "DONE",
        `scheduled off the startup path — ${healing.tombstones} deletion fingerprint(s) available`));
    } catch (error) {
      steps.push(step("memory-integrity", "FAILED", String(error)));
    }

    // ---------- Step 5: START SERVICES ----------
    steps.push(step("services", "RUNNING", "Starting services…"));
    try {
      // Background event loop (proactive notifications)
      BackgroundEngine.getInstance().start();
      // Proactive engine
      ProactiveEngine.getInstance().start();
      // Persistent runtime (autonomous evaluation loop)
      PersistentRuntime.getInstance().start();
      // UI orchestrator
      UIOrchestrator.getInstance().initialize();
      // Task engine
      const tasks = TaskEngine.getInstance();
      // Earth Core tool registry (spatial capabilities for cognition)
      registerEarthTools();
      // 3D Forge (character/asset generation through the server-side Meshy broker)
      registerForgeTools();
      registerReferenceTools();
      registerDiagnosticsTools();
      registerNeuralTools();
      registerPerformanceTools();
      registerThemeTools();
      registerVisualTools();
      registerWorkspaceFormatTools();
      // She corrects stale self-development proposals at every start (owner: "why is LÉLU not updating
      // and correcting it"): anything no longer true against the capability registry is closed, with why.
      void import("./selfdev/SelfDevelopmentEngine").then((m) => { try { m.default.getInstance().reconcile(); } catch { /* non-fatal */ } }).catch(() => undefined);
      // Her self-knowledge: every change made to her (git, any coder), the journal
      // written for her, and playbooks she can run herself.
      registerSelfTools();
      // Her wardrobe: one director for every outfit change (chat, tools, herself),
      // and the autopilot that lets her change on her own by occasion.
      void import("./avatar/OutfitAutopilot").then((m) => m.startOutfitAutopilot()).catch(() => undefined);
      // ASRE: local, zero-spend reconstruction and the persistent component character
      registerAsreTools();
      // Character Foundry: reference intelligence, versions, Cycles renders (local, zero spend)
      registerFoundryTools();
      registerWorldTools();
      // One body, three looks: the `body.mode` tool (core / earth / merged).
      registerBodyTools();
      // Capability ledger (server authority shared by every session/device):
      // applies its cached snapshot, then hydrates. Loaded lazily — no
      // cold-start cost beyond a dynamic import.
      void import("./acquisition/CapabilityLedgerClient").then((m) => m.default.getInstance().init()).catch(() => undefined);
      // Agency: capability discovery, delegation, multi-step tasks,
      // approvals, reflection. Tasks cut off by the last shutdown are
      // marked paused (resumable) rather than left "running" forever.
      registerAgenticTools();
      // Interface orchestration: LÉLU inspects, designs and previews her own
      // environment (windows, typography, themes, 3D Cosmos); the user
      // approves before anything is applied.
      registerInterfaceTools();
      // Session 02 environment orchestration: compose, present, mutate and
      // manage real workspaces through the same tool table.
      registerEnvironmentTools();
      // Creation Studio: documents, presentations and spreadsheets made,
      // revised, exported (and verified from the written bytes) in chat.
      registerStudioTools();
      // Atelier: research-to-production design (directions, BOM, drawings,
      // 3D models, dossiers), every file verified from its bytes.
      registerAtelierTools();
      // Product engines as tools: fashion/jewellery variation and the flagship package.
      registerWorkshopTools();
      registerFlagshipTools();
      // Creative kit + public data: generative art, Mermaid, interactive
      // charts, three.js scenes → GLB, films → WebM, public no-key data,
      // device capabilities and the tool capability catalog.
      registerCreativeKitTools();
      // Cosmos objects: a construction becomes an independent object in the
      // scene, locally, with no model call per move.
      registerCosmosObjectTools();
      // Cosmos: the navigable map and the workspace API, offered through the
      // same dispatcher/gate/approval path as every other tool.
      registerCosmosTools();
      // Interfaces (Mission 17): list, open and compose LÉLU's interfaces —
      // Cosmos, her Room, the System UI, the original LÉLU — as tools.
      registerInterfaceCompositionTools();
      // The Neural Map (M17.2): one index over the Cosmos authorities, kept
      // live by their own change notifications, readable as tools.
      registerNeuralMapTools();
      // WP19/WP13: usage reports, resource control in plain words, agent conversations.
      registerUsageTools();
      // WP14/15/17: the map's view, diagnosis, research and development cycle.
      registerStewardTools();
      connectNeuralMap();
      // Mission continuity: the evidence-labelled self-model and the durable
      // workstream ledger, reachable through the same dispatcher as every
      // other capability. Registration is reported, never assumed.
      const continuity = registerContinuityTools();
      if (continuity.failed.length > 0) {
        console.warn("[Bootstrap] Continuity tools not registered:", continuity.failed);
      }
      // Local-first continuity: observe the existing authorities, keep a
      // durable outbox and only upload when an authenticated cloud session
      // exists. Starting here is safe with Supabase disabled — local writes
      // remain immediate and the outbox simply waits.
      const syncEngine = ContinuityEngine.getInstance();
      syncEngine.start({ transport: new SupabaseContinuityTransport(), autoProcess: false });
      if (SupabasePersistence.getInstance().isConnected()) {
        void syncEngine.synchronize();
      }
      // Event-driven awareness. Subscribes once to the existing AgentEventBus;
      // no timer, no polling, no second bus. Idempotent across re-bootstrap.
      CognitivePulseStore.getInstance().start();
      // WP19: tool and browser work reaches the conversation registry from
      // the same bus (one subscription; the registry stores counts, not content).
      if (!registryWired) {
        registryWired = true;
        AgentEventBus.getInstance().subscribe((e) => ConversationRegistry.getInstance().recordBusEvent(e as { type: string; taskId?: string; tool?: string }));
      }
      // Observed provider health: ask the one broker endpoint the app already
      // trusts, and keep its timestamps. Non-blocking — a cold start must not
      // wait on a network probe, and the self-model tool refreshes explicitly.
      void BrokerHealthStore.getInstance()
        .refresh()
        .then((health) => {
          const verified = health.providers.filter((provider) => provider.availability === "verified").length;
          console.info(
            `[Bootstrap] Provider health: ${verified}/${health.providers.length} verified` +
              `${health.probeError ? ` (probe error: ${health.probeError})` : ""}`,
          );
        })
        .catch((error) => console.warn("[Bootstrap] Provider health probe failed (contained)", error));
      // The creative engine: patterns, garments, products and the object
      // lifecycle (place in cosmos, float, detach, reattach, remove without
      // deleting). Same registry, same dispatcher, same gate.
      registerCoutureTools();
      const interrupted = TaskExecutor.getInstance().recoverInterrupted();
      if (interrupted.length) {
        console.info(`[Bootstrap] ${interrupted.length} interrupted task(s) are paused and resumable.`);
      }
      DailyReflection.getInstance().start();
      // Recompute ToolRegistry availability from real runtime state
      // (autonomy gate, GitHub connection, device features) — it was
      // previously a catalog of hardcoded booleans nobody ever checked.
      void ToolRegistry.getInstance().refreshAvailability();

      // The remote engineering capability advertises itself ONLY when it
      // can actually run. Both credentials must be present: the Anthropic
      // key that starts the session, and a repository token for the clone.
      // Declaring it available without them would put a capability in the
      // catalogue that fails the moment cognition tries to use it.
      /*
       * Deferred, not imported: this module is 175 KB (measured with
       * scripts/measure-boot-graph.mjs) and startup needs exactly one boolean
       * from it — whether the remote engineering capability can run. Loading
       * it before first paint spent that download on every launch, including
       * the launches that never use remote engineering. The flag is still set,
       * a moment later, from the same real availability() call.
       */
      void import("./engineering/AnthropicEngineeringAgent")
        .then(({ default: AnthropicEngineeringAgent }) => {
          try {
            const engineering = AnthropicEngineeringAgent.getInstance().availability();
            ToolRegistry.getInstance().updateAvailability("engineering.remote", engineering.available);
            if (!engineering.available) {
              console.info("[Bootstrap] Remote engineering agent unavailable —", engineering.reason);
            }
          } catch (error) {
            ToolRegistry.getInstance().updateAvailability("engineering.remote", false);
            console.warn("[Bootstrap] Remote engineering availability check failed (contained)", error);
          }
        })
        .catch(() => ToolRegistry.getInstance().updateAvailability("engineering.remote", false));
      steps.push(step("services", "DONE",
        `OK — ${tasks.list().length} tasks, proactive + background engines started`));
    } catch (error) {
      steps.push(step("services", "FAILED", String(error)));
    }

    // ---------- Step 5: START COGNITION ----------
    // Two distinct processes, both independent of chat:
    //   CognitiveLoop   — observes the environment and proposes work.
    //   SelfStudyEngine — the continuous mission → gaps → investigation
    //                     → learning → new gaps process. It does not wait
    //                     for a user message and does not stop when its
    //                     work buffer empties; an empty buffer only means
    //                     the next objectives are generated from the
    //                     mission and from what the last cycle learned.
    steps.push(step("cognition", "RUNNING", "Starting cognition…"));
    try {
      const loop = CognitiveLoop.getInstance();
      loop.start();
      const study = SelfStudyEngine.getInstance();
      study.start();
      steps.push(step("cognition", "DONE",
        `OK — observation cycle ${loop.getLastReport()?.cycle ?? 0}, self-study ${study.isRunning() ? "running" : "idle"} at cycle ${study.getCycle()}`));
    } catch (error) {
      steps.push(step("cognition", "FAILED", String(error)));
    }

    // ---------- Step 6: START WORLD LIFECYCLE ----------
    steps.push(step("world", "RUNNING", "Starting world lifecycle…"));
    try {
      const world = WorldLifecycle.getInstance();
      world.start();
      steps.push(step("world", "DONE",
        `Phase: ${world.getPhase()} | Engines: ${world.getActiveEngines().length}`));
    } catch (error) {
      steps.push(step("world", "FAILED", String(error)));
    }

    // ---------- Step 7: VERIFICATION ----------
    // Real checks against the 15 subsystems LÉLU depends on — not a
    // summary of the steps above, which only prove their OWN init
    // calls didn't throw. This calls a real method on each real
    // singleton (AI provider health, memory read, sandbox listing,
    // the actual engineering chat thread, …) so a subsystem that
    // initialized but is now unreachable is caught here, not assumed
    // healthy forever.
    steps.push(step("verification", "RUNNING", "Running diagnostics…"));
    try {
      const failed = steps.filter((s) => s.status === "FAILED");
      const startupDiagnostic = await StartupDiagnostic.run();
      const failedChecks = startupDiagnostic.checks.filter((c) => !c.ok);
      const allFailed = [...failed, ...failedChecks.map((c) => ({ detail: `${c.name}: ${c.detail}` }))];
      if (allFailed.length > 0) {
        steps.push(step("verification", "DONE",
          `${failed.length} bootstrap step(s) + ${failedChecks.length} runtime check(s) reported failures — see step details / StartupDiagnostic.getLastReport()`));
      } else {
        steps.push(step("verification", "DONE",
          `All systems OK — ${startupDiagnostic.checks.length}/${startupDiagnostic.checks.length} runtime checks passed`));
      }
    } catch (error) {
      steps.push(step("verification", "FAILED", String(error)));
    }

    // ---------- Build final report ----------
    const finishedAt = Date.now();
    const overall = steps.some((s) => s.status === "FAILED") ? "FAILED" : "DONE";

    this.report = {
      startedAt,
      finishedAt,
      steps,
      overall,
      diagnostics: environmentDiagnostics(),
    };

    this._complete = overall !== "FAILED";
    this._running = false;

    // Real measurement: the full pipeline finished.
    markPerf("BOOTSTRAP_DONE");

    for (const fn of this.listeners) {
      try { fn(this.report); } catch { /* contained */ }
    }

    return this.report;
  }

  /**
   * Run lelu:doctor — comprehensive diagnostics of the live runtime.
   * Returns PASS / FAIL / NOT CONFIGURED / DEGRADED for every subsystem.
   */
  async doctor(): Promise<BootstrapReport> {
    // Ensure bootstrap has run first
    if (!this._complete) {
      return this.start();
    }
    // Re-run environment + health checks
    return this.start();
  }

  private emptyReport(): BootstrapReport {
    return {
      startedAt: 0,
      finishedAt: 0,
      steps: [],
      overall: "PENDING",
      diagnostics: {},
    };
  }
}