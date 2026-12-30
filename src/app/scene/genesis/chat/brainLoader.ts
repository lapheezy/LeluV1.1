/**
 * The AI brain, loaded when the browser is idle after the first screen.
 *
 * GenesisChat is part of the shell (the composer and the send engine must be
 * there before a tap), but AIService, the Orchestrator and ProactiveCore pull
 * ~230 JS chunks (the brain, tools, creative, projects). Importing them at the
 * top of GenesisChat put all of that on the path right after first paint.
 *
 * So the shell imports this tiny module instead: it warms the brain as soon as
 * the composer is usable (core/perf/startupStages), and a send that arrives
 * before the brain is up awaits the SAME promise and then runs normally.
 */

import { stageDone, whenStage } from "../../../../core/perf/startupStages";

export type Brain = {
  AIService: typeof import("../../../../core/AIService").default;
  Orchestrator: typeof import("../../../../core/orchestrator/Orchestrator").default;
  ProactiveCore: typeof import("../../../../core/proactive/ProactiveCore").default;
};

let brainPromise: Promise<Brain> | null = null;
let brain: Brain | null = null;
const loadedListeners = new Set<(brain: Brain) => void>();

/** Run `listener` when the brain is loaded (now if it already is). Does not start loading. */
export function whenBrainLoaded(listener: (brain: Brain) => void): () => void {
  if (brain) {
    listener(brain);
    return () => {};
  }
  loadedListeners.add(listener);
  return () => loadedListeners.delete(listener);
}

export function loadBrain(): Promise<Brain> {
  if (!brainPromise) {
    brainPromise = Promise.all([
      import("../../../../core/AIService"),
      import("../../../../core/orchestrator/Orchestrator"),
      import("../../../../core/proactive/ProactiveCore"),
    ]).then(([ai, orchestrator, proactive]) => {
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
    });
    // A failed fetch must not poison every later send: allow a retry.
    brainPromise.catch(() => {
      brainPromise = null;
    });
  }
  return brainPromise;
}

/** The brain synchronously when it is already loaded, otherwise null. */
export function getLoadedBrain(): Brain | null {
  return brain;
}

/**
 * Load the brain when its startup stage opens: once the composer is usable.
 * Loaded or failed, it reports itself done, so the 3D world waiting behind it
 * always starts. Returns a cancel function.
 */
export function warmBrain(): () => void {
  if (typeof window === "undefined") return () => {};
  return whenStage("brain", () => {
    void loadBrain()
      .catch((error) => {
        console.warn("[brainLoader] brain warm-up failed (contained)", error);
      })
      .finally(() => stageDone("brain"));
  });
}
