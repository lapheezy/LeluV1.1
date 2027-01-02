/**
 * ==========================================================
 * LÉLU — SELF-BOOTSTRAPPING STARTUP
 *
 * Single idempotent entry point for the complete LÉLU
 * initialization pipeline.
 *
 * Boot-critical path (finishes before BOOTSTRAP_DONE):
 *   1. LOAD ENVIRONMENT
 *   2. VALIDATE CONFIGURATION
 *   3. INITIALIZE AI PROVIDER RUNTIME (AIService, PROVIDER_READY)
 *
 * Deferred path (starts after the first screen, in idle time):
 *   4. LÉLU runtime health snapshot
 *   5. MEMORY INTEGRITY (scheduled, never blocking)
 *   6. SERVICES (background engines, tool registrars, continuity)
 *   7. COGNITION (observation loop + continuous self-study)
 *   8. WORLD LIFECYCLE
 *   9. VERIFICATION (diagnostics)
 *
 * The deferred steps pull the tool families, engineering/self-development
 * graph and neural map. None of them is needed for the first screen or the
 * first reply, so they no longer block PROVIDER_READY / BOOTSTRAP_DONE.
 *
 * The bootstrap is idempotent — calling it twice is safe
 * (no duplicate providers, listeners, timers, or agents).
 * ==========================================================
 */

import { getEnvironment, environmentDiagnostics } from "./Environment";
import AIService from "./AIService";
import { markPerf } from "./perf/StartupTelemetry";
import { whenIdle } from "./runtime/idleWork";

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

const DEFERRED_STEPS: Array<[BootstrapStep, string]> = [
  ["runtime", "Deferred until after the first screen — LÉLU runtime health snapshot"],
  ["memory-integrity", "Deferred until after the first screen — historical memory healing"],
  ["services", "Deferred until after the first screen — background services and tool registrars"],
  ["cognition", "Deferred until after the first screen — observation loop and self-study"],
  ["world", "Deferred until after the first screen — world lifecycle"],
  ["verification", "Deferred until after the first screen — startup diagnostics"],
];

// -- implementation ------------------------------------------------------

export default class Bootstrap {
  private static instance: Bootstrap | null = null;

  private listeners = new Set<BootstrapListener>();
  private report: BootstrapReport | null = null;
  private _running = false;
  private _complete = false;
  private _deferredStarted = false;
  private _deferredRunning = false;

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
   * Run the boot-critical pipeline: environment + providers. Deferred work
   * (runtime/services/cognition/world/verification) starts after this report
   * in browser idle time. Idempotent — a second call returns the report.
   */
  async start(): Promise<BootstrapReport> {
    if (this._running || this._deferredRunning) {
      return this.report ?? this.emptyReport();
    }
    if (this._complete && this.report) {
      return this.report;
    }

    this._running = true;
    const startedAt = Date.now();
    const steps: BootstrapStepResult[] = [];

    const step = (
      s: BootstrapStep,
      status: StepStatus,
      detail: string,
      time = Date.now(),
    ): BootstrapStepResult => ({ step: s, status, time, detail });

    // ---------- Step 1: LOAD & VALIDATE ENVIRONMENT ----------
    steps.push(step("environment", "RUNNING", "Loading environment…"));
    try {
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
      const providers = ai.getProviders();
      steps.push(step("providers", "DONE",
        `OK — ${providers.ai.length} AI, ${providers.knowledge.length} knowledge providers; persistence: background`));
    } catch (error) {
      steps.push(step("providers", "FAILED", String(error)));
    }

    // The remaining steps are reported now as PENDING and run after the
    // first screen has painted. Readiness understands PENDING as not yet
    // verified (INITIALIZING), and the updated report replaces it later.
    for (const [name, detail] of DEFERRED_STEPS) {
      steps.push(step(name, "PENDING", detail));
    }

    const overall = steps.some((s) => s.status === "FAILED") ? "FAILED" : "DONE";
    this.report = {
      startedAt,
      finishedAt: Date.now(),
      steps,
      overall,
      diagnostics: environmentDiagnostics(),
    };
    this._complete = overall !== "FAILED";
    this._running = false;

    // Real measurement: the boot-critical pipeline finished. Deferred work
    // is tracked separately and updates the same report in place.
    markPerf("BOOTSTRAP_DONE");

    this.emit();

    if (this._complete) this.scheduleDeferred();
    return this.report;
  }

  private emit(): void {
    if (!this.report) return;
    for (const fn of this.listeners) {
      try { fn(this.report); } catch { /* contained */ }
    }
  }

  private scheduleDeferred(): void {
    if (this._deferredStarted) return;
    this._deferredStarted = true;
    const run = () => { void this.runDeferredStartup(); };
    if (typeof window === "undefined") {
      setTimeout(run, 0);
      return;
    }
    const ric = (window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    }).requestIdleCallback;
    if (typeof ric === "function") {
      ric(run, { timeout: 1200 });
    } else {
      window.setTimeout(run, 200);
    }
  }

  /**
   * Run the non-critical pipeline and publish the updated step report.
   * Each step keeps the same contract and statuses Bootstrap always used.
   */
  private async runDeferredStartup(): Promise<void> {
    if (!this.report) return;
    this._deferredRunning = true;
    const steps = this.report.steps;
    const step = (
      s: BootstrapStep,
      status: StepStatus,
      detail: string,
      time = Date.now(),
    ): BootstrapStepResult => ({ step: s, status, time, detail });
    const load = async <T>(loader: () => Promise<T>, timeout = 1500): Promise<T> => {
      await whenIdle(timeout);
      return loader();
    };
    const call = async <T>(fn: () => T, timeout = 1500): Promise<T> => {
      await whenIdle(timeout);
      return fn();
    };

    try {
      // ---------- LÉLU runtime health snapshot ----------
      steps.push(step("runtime", "RUNNING", "Starting LÉLU runtime…"));
      try {
        const { default: LeluRuntime } = await load(() => import("./runtime/LeluRuntime"));
        const runtime = LeluRuntime.getInstance();
        await runtime.initialize();
        const health = await runtime.checkHealth();
        steps.push(step("runtime", "DONE",
          `Overall: ${health.overall} | cognition: ${health.cognition} | memory: ${health.memory} | providers: ${health.providers}`));
      } catch (error) {
        steps.push(step("runtime", "FAILED", String(error)));
      }

      // ---------- Memory integrity (scheduled, never blocking) ----------
      steps.push(step("memory-integrity", "RUNNING", "Scheduling historical memory healing…"));
      try {
        const { default: MemoryHealing } = await load(() => import("./memory/MemoryHealing"));
        const healing = MemoryHealing.getInstance().schedule();
        steps.push(step("memory-integrity", "DONE",
          `scheduled off the startup path — ${healing.tombstones} deletion fingerprint(s) available`));
      } catch (error) {
        steps.push(step("memory-integrity", "FAILED", String(error)));
      }

      // ---------- Services: background engines + tool registrars ----------
      // Every import, every start and every registrar call gets its own idle
      // slice. One task per idle callback keeps taps responsive.
      steps.push(step("services", "RUNNING", "Starting services…"));
      try {
        const deferred = await load(() => import("./StartupDeferred"));
        const serviceCore = await deferred.startDeferredServiceCore();
        const loadOne = async (key: Parameters<typeof deferred.loadRegistrar>[0]) => {
          await whenIdle(150);
          return deferred.loadRegistrar(key);
        };

        // Earth Core tool registry (spatial capabilities for cognition)
        const registerEarthTools = await loadOne("earth");
        await call(() => registerEarthTools());
        // 3D Forge (character/asset generation through the server-side Meshy broker)
        const registerForgeTools = await loadOne("forge");
        await call(() => registerForgeTools());
        const registerReferenceTools = await loadOne("reference");
        await call(() => registerReferenceTools());
        const registerDiagnosticsTools = await loadOne("diagnostics");
        await call(() => registerDiagnosticsTools());
        const registerNeuralTools = await loadOne("neural");
        await call(() => registerNeuralTools());
        const registerPerformanceTools = await loadOne("performance");
        await call(() => registerPerformanceTools());
        const registerThemeTools = await loadOne("theme");
        await call(() => registerThemeTools());
        const registerWorkspaceFormatTools = await loadOne("workspaceFormat");
        await call(() => registerWorkspaceFormatTools());
        // Her self-knowledge: changes, journal, playbooks.
        const registerSelfTools = await loadOne("self");
        await call(() => registerSelfTools());
        // ASRE: local, zero-spend reconstruction and the persistent component character
        const registerAsreTools = await loadOne("asre");
        await call(() => registerAsreTools());
        // Character Foundry: reference intelligence, versions, Cycles renders (local, zero spend)
        const registerFoundryTools = await loadOne("foundry");
        await call(() => registerFoundryTools());
        const registerWorldTools = await loadOne("world");
        await call(() => registerWorldTools());
        // One body, three looks: the `body.mode` tool (core / earth / merged).
        const registerBodyTools = await loadOne("body");
        await call(() => registerBodyTools());
        // Agency: capability discovery, delegation, multi-step tasks,
        // approvals, reflection.
        const registerAgenticTools = await loadOne("agentic");
        await call(() => registerAgenticTools());
        // Interface orchestration.
        const registerInterfaceTools = await loadOne("interface");
        await call(() => registerInterfaceTools());
        // Session 02 environment orchestration.
        const registerEnvironmentTools = await loadOne("environment");
        await call(() => registerEnvironmentTools());
        // Creation Studio: documents, presentations and spreadsheets.
        const registerStudioTools = await loadOne("studio");
        await call(() => registerStudioTools());
        // Atelier: research-to-production design.
        const registerAtelierTools = await loadOne("atelier");
        await call(() => registerAtelierTools());
        // Product engines as tools: fashion/jewellery variation and the flagship package.
        const registerWorkshopTools = await loadOne("workshop");
        await call(() => registerWorkshopTools());
        const registerFlagshipTools = await loadOne("flagship");
        await call(() => registerFlagshipTools());
        // Creative kit + public data.
        const registerCreativeKitTools = await loadOne("creativeKit");
        await call(() => registerCreativeKitTools());
        // The 3D Studio as tools (the heavy parts load when one first runs).
        const registerWorld3DTools = await loadOne("world3d");
        await call(() => registerWorld3DTools());
        // Cosmos objects.
        const registerCosmosObjectTools = await loadOne("cosmosObject");
        await call(() => registerCosmosObjectTools());
        // Cosmos: the navigable map and the workspace API.
        const registerCosmosTools = await loadOne("cosmos");
        await call(() => registerCosmosTools());
        // Interfaces (Mission 17).
        const registerInterfaceCompositionTools = await loadOne("interfaceComposition");
        await call(() => registerInterfaceCompositionTools());
        // The Neural Map (M17.2).
        const registerNeuralMapTools = await loadOne("neuralMap");
        await call(() => registerNeuralMapTools());
        // WP19/WP13: usage reports, resource control, agent conversations.
        const registerUsageTools = await loadOne("usage");
        await call(() => registerUsageTools());
        // WP14/15/17: the map's view, diagnosis, research and development cycle.
        const registerStewardTools = await loadOne("steward");
        await call(() => registerStewardTools());
        const connectNeuralMap = await loadOne("connectMap");
        await call(() => connectNeuralMap());
        // Mission continuity: the evidence-labelled self-model and workstream ledger.
        const registerContinuityTools = await loadOne("continuity");
        const continuity = await call(() => registerContinuityTools() as { failed: string[] });
        if (continuity.failed.length > 0) {
          console.warn("[Bootstrap] Continuity tools not registered:", continuity.failed);
        }
        // The creative engine: patterns, garments, products and the object lifecycle.
        const registerCoutureTools = await loadOne("couture");
        await call(() => registerCoutureTools());

        steps.push(step("services", "DONE",
          `OK — ${serviceCore.tasks} tasks, proactive + background engines started`));
      } catch (error) {
        steps.push(step("services", "FAILED", String(error)));
      }

      // ---------- Cognition: observation loop + self-study ----------
      steps.push(step("cognition", "RUNNING", "Starting cognition…"));
      try {
        const { default: CognitiveLoop } = await load(() => import("./cognition/CognitiveLoop"));
        const loop = CognitiveLoop.getInstance();
        await call(() => loop.start());
        const { default: SelfStudyEngine } = await load(() => import("./cognition/SelfStudyEngine"));
        const study = SelfStudyEngine.getInstance();
        await call(() => study.start());
        steps.push(step("cognition", "DONE",
          `OK — observation cycle ${loop.getLastReport()?.cycle ?? 0}, self-study ${study.isRunning() ? "running" : "idle"} at cycle ${study.getCycle()}`));
      } catch (error) {
        steps.push(step("cognition", "FAILED", String(error)));
      }

      // ---------- World lifecycle ----------
      steps.push(step("world", "RUNNING", "Starting world lifecycle…"));
      try {
        const { default: WorldLifecycle } = await load(() => import("../app/scene/genesis/engines/WorldLifecycle"));
        const world = WorldLifecycle.getInstance();
        await call(() => world.start());
        steps.push(step("world", "DONE",
          `Phase: ${world.getPhase()} | Engines: ${world.getActiveEngines().length}`));
      } catch (error) {
        steps.push(step("world", "FAILED", String(error)));
      }

      // ---------- Verification ----------
      steps.push(step("verification", "RUNNING", "Running diagnostics…"));
      try {
        const failed = steps.filter((s) => s.status === "FAILED");
        const { default: StartupDiagnostic } = await load(() => import("./selfdev/StartupDiagnostic"));
        const startupDiagnostic = await call(() => StartupDiagnostic.run());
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
    } finally {
      const failed = steps.filter((s) => s.status === "FAILED").length;
      const overall = failed > 0 ? "FAILED" : "DONE";
      this.report = {
        ...this.report,
        finishedAt: Date.now(),
        steps,
        overall,
        diagnostics: environmentDiagnostics(),
      };
      this._complete = overall !== "FAILED";
      this._deferredRunning = false;
      this.emit();
    }
  }

  /**
   * Run lelu:doctor — comprehensive diagnostics of the live runtime.
   * Returns PASS / FAIL / NOT CONFIGURED / DEGRADED for every subsystem.
   */
  async doctor(): Promise<BootstrapReport> {
    if (!this._complete || !this.report) {
      return this.start();
    }
    return this.report;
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
