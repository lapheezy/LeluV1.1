/**
 * The AI brain, loaded when the browser is idle after the first screen.
 *
 * GenesisChat is part of the shell (the composer and the send engine must be
 * there before a tap), but AIService, the Orchestrator and ProactiveCore pull
 * ~230 JS chunks (the brain, tools, creative, projects). Importing them at the
 * top of GenesisChat put all of that on the path right after first paint.
 *
 * So the shell imports this tiny module instead: it warms the brain after
 * PROVIDER_READY in separate idle slices (AIService, then ProactiveCore, then
 * Orchestrator), and a send that arrives before the brain is up awaits the
 * SAME promises and then runs normally.
 */

import { whenIdle } from "../../../../core/runtime/idleWork";

export type Brain = {
  AIService: typeof import("../../../../core/AIService").default;
  Orchestrator: typeof import("../../../../core/orchestrator/Orchestrator").default;
  ProactiveCore: typeof import("../../../../core/proactive/ProactiveCore").default;
};

type AIModule = typeof import("../../../../core/AIService");
type OrchestratorModule = typeof import("../../../../core/orchestrator/Orchestrator");
type ProactiveModule = typeof import("../../../../core/proactive/ProactiveCore");

let aiModule: Promise<AIModule> | null = null;
let orchestratorModule: Promise<OrchestratorModule> | null = null;
let proactiveModule: Promise<ProactiveModule> | null = null;
let brainPromise: Promise<Brain> | null = null;
let brain: Brain | null = null;
const loadedListeners = new Set<(brain: Brain) => void>();

function importAI(): Promise<AIModule> {
  if (!aiModule) aiModule = import("../../../../core/AIService");
  aiModule.catch(() => { aiModule = null; });
  return aiModule;
}

function importOrchestrator(): Promise<OrchestratorModule> {
  if (!orchestratorModule) orchestratorModule = import("../../../../core/orchestrator/Orchestrator");
  orchestratorModule.catch(() => { orchestratorModule = null; });
  return orchestratorModule;
}

function importProactive(): Promise<ProactiveModule> {
  if (!proactiveModule) proactiveModule = import("../../../../core/proactive/ProactiveCore");
  proactiveModule.catch(() => { proactiveModule = null; });
  return proactiveModule;
}

/** Run `listener` when the brain is loaded (now if it already is). Does not start loading. */
export function whenBrainLoaded(listener: (brain: Brain) => void): () => void {
  if (brain) {
    listener(brain);
    return () => {};
  }
  loadedListeners.add(listener);
  return () => loadedListeners.delete(listener);
}

function buildBrainPromise(): Promise<Brain> {
  if (!brainPromise) {
    brainPromise = Promise.all([importAI(), importOrchestrator(), importProactive()]).then(
      ([ai, orchestrator, proactive]) => {
        brain = {
          AIService: ai.default,
          Orchestrator: orchestrator.default,
          ProactiveCore: proactive.default,
        };
        for (const listener of loadedListeners) {
          try {
            listener(brain);
          } catch (error) {
            console.error("[brainLoader] loaded listener threw (contained)", error);
          }
        }
        loadedListeners.clear();
        return brain;
      },
    );
    // A failed fetch must not poison every later send: allow a retry.
    brainPromise.catch(() => {
      brainPromise = null;
    });
  }
  return brainPromise;
}

export function loadBrain(): Promise<Brain> {
  return buildBrainPromise();
}

/** The brain synchronously when it is already loaded, otherwise null. */
export function getLoadedBrain(): Brain | null {
  return brain;
}

/** How long the browser may wait for a real idle slice before loading anyway. */
export const BRAIN_IDLE_TIMEOUT_MS = 800;

/**
 * Warm the brain after PROVIDER_READY, one module per idle slice. A send
 * before that calls loadBrain() directly and awaits the same module promises.
 */
async function warmBrainInSlices(isCancelled: () => boolean): Promise<void> {
  await whenIdle(1200);
  if (isCancelled()) return;
  void importAI().catch(() => undefined);
  await whenIdle(1200);
  if (isCancelled()) return;
  void importProactive().catch(() => undefined);
  await whenIdle(1200);
  if (isCancelled()) return;
  void importOrchestrator().catch(() => undefined);
  await buildBrainPromise().catch((error) => {
    console.warn("[brainLoader] brain warm-up failed (contained)", error);
  });
}

/**
 * Load the brain after the provider-ready moment, staggered into idle slices.
 * Returns a cancel function (used on unmount in tests / StrictMode).
 */
export function warmBrainWhenIdle(timeoutMs = BRAIN_IDLE_TIMEOUT_MS): () => void {
  if (typeof window === "undefined") return () => {};
  let started = false;
  let cancelled = false;
  let timer = 0;
  const start = () => {
    if (started) return;
    started = true;
    window.clearTimeout(timer);
    window.removeEventListener("lelu:provider-ready", start);
    void warmBrainInSlices(() => cancelled);
  };
  /*
   * Wait for PROVIDER_READY before warming the extra brain modules
   * (Orchestrator/ProactiveCore and their tool/studio graph). Warming them on
   * the idle slice made them compete with Bootstrap on the 4x CPU profile.
   * A send before that still calls loadBrain() directly and awaits the same
   * promises; the fallback timer covers a boot that never reports readiness.
   */
  window.addEventListener("lelu:provider-ready", start, { once: true });
  timer = window.setTimeout(start, timeoutMs + 6000);
  return () => {
    cancelled = true;
    started = true;
    window.clearTimeout(timer);
    window.removeEventListener("lelu:provider-ready", start);
  };
}
