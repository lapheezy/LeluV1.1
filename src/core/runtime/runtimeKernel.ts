/**
 * ==========================================================
 * LÉLU — RUNTIME KERNEL
 *
 * The engine tree, loaded on purpose instead of by being imported.
 *
 * Step 3 of the boot-speed work: this file used to import the whole
 * engine tree statically (LeluRuntime, Orchestrator, TaskEngine,
 * BackgroundEngine, ProactiveEngine, PersistentRuntime, CognitiveLoop,
 * SelfHealing, ToolRegistry, UIOrchestrator, WorldLifecycle). That
 * made `import("./runtimeKernel")` pull 4.2 MB / 375 chunks before
 * Bootstrap could even run — the brain waited for code the first
 * screen and first reply never use.
 *
 * Now this module imports only readiness/probes. It fetches Bootstrap
 * first, starts the tiny boot-critical pipeline (environment +
 * providers → PROVIDER_READY / BOOTSTRAP_DONE), lets Bootstrap's own
 * deferred pipeline load and start the engine tree, and only then
 * constructs the kernel singletons for the hook.
 *
 * Invariants kept:
 *   1. ONE start. The module-level promise is the lock: React
 *      StrictMode mounts the hook twice, and two concurrent loaders
 *      would otherwise both start the engines and both subscribe.
 *   2. A teardown that belongs to the last consumer (refcount).
 * ==========================================================
 */

import type LeluRuntime from "./LeluRuntime";
import type { RuntimeSnapshot } from "./LeluRuntime";
import type Orchestrator from "../orchestrator/Orchestrator";
import type TaskEngine from "../tasks/TaskEngine";
import type ProactiveEngine from "../cognition/ProactiveEngine";
import type SelfHealing from "../cognition/SelfHealing";
import type ToolRegistry from "../tools/ToolRegistry";
import type UIOrchestrator from "../ui/UIOrchestrator";
import type WorldLifecycle from "../../app/scene/genesis/engines/WorldLifecycle";
import type BootstrapType from "../Bootstrap";
import type { BootstrapReport } from "../Bootstrap";
import { exposeReadinessOnWindow, readiness } from "./readiness";
import { startReadinessProbes } from "./domProbes";

export interface RuntimeKernel {
  runtime: LeluRuntime;
  orchestrator: Orchestrator;
  taskEngine: TaskEngine;
  tools: ToolRegistry;
  selfHealing: SelfHealing;
  proactive: ProactiveEngine;
  worldLifecycle: WorldLifecycle;
  ui: UIOrchestrator;
}

export type SnapshotListener = (snapshot: RuntimeSnapshot) => void;

export interface RuntimeHandle {
  kernel: RuntimeKernel;
  /** Drop this consumer; the engines stop when the last one lets go. */
  release(): void;
}

const listeners = new Set<SnapshotListener>();
let load: Promise<RuntimeKernel> | null = null;
let releaseEngines: (() => void) | null = null;
let refs = 0;

/** True after Bootstrap has finished every deferred step (or failed). */
function reportSettled(report: BootstrapReport | null): boolean {
  if (!report) return false;
  if (report.overall === "FAILED") return true;
  return report.steps.some(
    (s) => s.step === "verification" && (s.status === "DONE" || s.status === "FAILED"),
  );
}

function waitForBootstrapSettled(bootstrap: BootstrapType): Promise<void> {
  if (reportSettled(bootstrap.lastReport)) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = bootstrap.subscribe((report) => {
      if (reportSettled(report)) {
        unsubscribe();
        resolve();
      }
    });
  });
}

async function createKernel(): Promise<RuntimeKernel> {
  const [
    leluRuntime,
    orchestrator,
    taskEngine,
    backgroundEngine,
    proactiveEngine,
    persistentRuntime,
    cognitiveLoop,
    selfHealing,
    toolRegistry,
    uiOrchestrator,
    worldLifecycle,
  ] = await Promise.all([
    import("./LeluRuntime"),
    import("../orchestrator/Orchestrator"),
    import("../tasks/TaskEngine"),
    import("../tasks/BackgroundEngine"),
    import("../cognition/ProactiveEngine"),
    import("../proactive/PersistentRuntime"),
    import("../cognition/CognitiveLoop"),
    import("../cognition/SelfHealing"),
    import("../tools/ToolRegistry"),
    import("../ui/UIOrchestrator"),
    import("../../app/scene/genesis/engines/WorldLifecycle"),
  ]);

  const k: RuntimeKernel = {
    runtime: leluRuntime.default.getInstance(),
    orchestrator: orchestrator.default.getInstance(),
    taskEngine: taskEngine.default.getInstance(),
    tools: toolRegistry.default.getInstance(),
    selfHealing: selfHealing.default.getInstance(),
    proactive: proactiveEngine.default.getInstance(),
    worldLifecycle: worldLifecycle.default.getInstance(),
    ui: uiOrchestrator.default.getInstance(),
  };

  releaseEngines = () => {
    backgroundEngine.default.getInstance().stop();
    proactiveEngine.default.getInstance().stop();
    persistentRuntime.default.getInstance().stop();
    cognitiveLoop.default.getInstance().stop();
    worldLifecycle.default.getInstance().shutdown();
    k.runtime.shutdown();
  };

  return k;
}

/**
 * Fetch + start the engine tree. Idempotent, safe under concurrent calls and
 * under a StrictMode remount: the second caller joins the first's promise.
 */
export function loadRuntimeKernel(): Promise<RuntimeKernel> {
  if (load) return load;

  load = (async () => {
    /*
     * Readiness starts reporting with the kernel, not with a page reload. The
     * snapshot is mirrored on `window.__leluReadiness` so the real state can
     * be read from a browser without a build flag, and the probes watch for
     * the composer and the world actually being laid out.
     */
    exposeReadinessOnWindow();
    readiness().confirm(
      "shell",
      typeof performance !== "undefined"
        ? `React root mounted; kernel started at ${Math.round(performance.now())} ms.`
        : "React root mounted; kernel started.",
    );
    // Start the Bootstrap fetch first. Layout probes wait one task so their
    // first DOM measurement cannot delay the network request.
    const bootstrapImport = import("../Bootstrap");
    if (typeof window !== "undefined") {
      window.setTimeout(() => startReadinessProbes(), 0);
    } else {
      startReadinessProbes();
    }

    // Fetch Bootstrap (environment + AIService only) before anything else.
    const { default: Bootstrap } = await bootstrapImport;
    const bootstrap = Bootstrap.getInstance();
    installBootstrapReadiness(Bootstrap);

    // Boot-critical pipeline: environment + providers → PROVIDER_READY /
    // BOOTSTRAP_DONE. The engine tree is NOT on this path.
    await bootstrap.start();

    // Bootstrap's deferred pipeline loads and starts the engine tree after
    // the first screen. Wait for it, then build the kernel from the loaded
    // singletons (all imports below are cached by then).
    await waitForBootstrapSettled(bootstrap);
    if (!bootstrap.lastReport || bootstrap.lastReport.overall === "FAILED") {
      // A failed bootstrap still returns a usable object graph; create it.
    }
    const k = await createKernel();

    // Snapshots are pushed to whoever is listening now, not captured once:
    // subscribers may attach before or after the first snapshot resolves.
    k.runtime.subscribe((snapshot) => {
      for (const fn of listeners) {
        try { fn(snapshot); } catch { /* one bad listener must not stop the rest */ }
      }
    });

    // Initial snapshot, published to whoever is subscribed by the time it
    // arrives rather than returned to one caller.
    void k.runtime.getSnapshot().then((snapshot) => {
      for (const fn of listeners) {
        try { fn(snapshot); } catch { /* contained */ }
      }
    });

    return k;
  })();

  // A failed load must be retryable instead of pinning a rejected promise.
  load.catch(() => { load = null; });

  return load;
}

/** Attach a snapshot listener. Returns its own unsubscribe. */
export function onRuntimeSnapshot(fn: SnapshotListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Hold the kernel for one consumer's lifetime. The engines start on the first
 * retain and stop when the last consumer releases — the same start/stop pair
 * the hook used to run inline, now shared.
 */
export async function retainRuntimeKernel(): Promise<RuntimeHandle> {
  const k = await loadRuntimeKernel();
  refs += 1;

  let released = false;
  return {
    kernel: k,
    release() {
      if (released) return;
      released = true;
      refs -= 1;
      if (refs > 0) return;
      // Same stop order the hook used inline, lowest-level service first.
      releaseEngines?.();
      releaseEngines = null;
      // A stopped runtime is not a ready one: the next mount must re-verify
      // everything rather than inherit a READY claim nothing checked.
      readiness().reset("Runtime stopped.");
      load = null;
    },
  };
}

let readinessWired = false;

/**
 * Translate Bootstrap's own step report into readiness states.
 *
 * Bootstrap already runs each subsystem and RECORDS the outcome per step, so
 * this reads that record instead of re-deciding anything: no second scheduler,
 * no duplicated health checks. Each mapping is deliberately conservative —
 * DONE means the step's own call returned, which for providers, tools and
 * agents is an investment of code, not yet proof of a working turn. Those stay
 * INITIALIZING until a real event confirms them (a provider reply for
 * cognition, a tool result for tools, orchestration output for agents).
 *
 * Subscribed once; Bootstrap publishes one report per start.
 */
function installBootstrapReadiness(Bootstrap: typeof BootstrapType): void {
  if (readinessWired) return;
  readinessWired = true;

  Bootstrap.getInstance().subscribe((report) => {
    const r = readiness();

    // The report carries both RUNNING and final entries per step; the last one
    // for a name is the outcome.
    const latest = new Map<string, { status: string; detail: string }>();
    for (const step of report.steps) {
      latest.set(step.step, { status: step.status, detail: step.detail });
    }

    for (const [step, outcome] of latest) {
      const { status, detail } = outcome;
      switch (step) {
        case "environment":
          if (status === "FAILED") r.fail("network", detail);
          break;
        case "providers":
          if (status === "FAILED") r.fail("cognition", detail);
          else if (status === "DONE") {
            r.begin("cognition", `Provider runtime initialized (${detail}). Awaiting a verified reply.`);
          } else r.begin("cognition", detail);
          break;
        case "runtime":
          if (status === "FAILED") r.fail("memory", detail);
          else if (status === "DONE") {
            // The runtime's own health check is not a read/write proof.
            r.degrade("memory", `Runtime health: ${detail}. No read/write verified.`);
          } else r.begin("memory", detail);
          break;
        case "services":
          if (status === "FAILED") r.fail("tools", detail);
          else if (status === "DONE") {
            r.begin("tools", `Tool registrars ran (${detail}). Awaiting a real invocation.`);
          } else r.begin("tools", detail);
          break;
        case "cognition":
          if (status === "FAILED") r.fail("agents", detail);
          else if (status === "DONE") {
            r.begin("agents", `Cognition loop started (${detail}). Awaiting orchestration.`);
          } else r.begin("agents", detail);
          break;
        case "world":
          if (status === "FAILED") r.fail("cosmos", detail);
          else r.begin("cosmos", `World lifecycle: ${detail}. Awaiting the mounted canvas.`);
          break;
        default:
          break;
      }
    }
  });
}
