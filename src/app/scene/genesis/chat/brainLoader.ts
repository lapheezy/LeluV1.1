/**
 * The AI brain, loaded when the browser is idle after the first screen.
 *
 * GenesisChat is part of the shell (the composer and the send engine must be
 * there before a tap), but AIService, the Orchestrator and ProactiveCore pull
 * ~230 JS chunks (the brain, tools, creative, projects). Importing them at the
 * top of GenesisChat put all of that on the path right after first paint.
 *
 * So the shell imports this tiny module instead: it warms the brain on
 * requestIdleCallback after first paint (with a short timeout, so it still
 * loads within a second on a busy phone), and a send that arrives before the
 * brain is up awaits the SAME promise and then runs normally.
 */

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

/** How long the browser may wait for a real idle slice before loading anyway. */
export const BRAIN_IDLE_TIMEOUT_MS = 800;

/**
 * Load the brain when the browser goes idle right after first paint.
 * Returns a cancel function (used on unmount in tests / StrictMode).
 */
export function warmBrainWhenIdle(timeoutMs = BRAIN_IDLE_TIMEOUT_MS): () => void {
  if (typeof window === "undefined") return () => {};
  const idle = (
    window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    }
  );
  let started = false;
  let idleId: number | null = null;
  let timer = 0;
  const start = () => {
    if (started) return;
    started = true;
    window.clearTimeout(timer);
    if (idleId !== null) idle.cancelIdleCallback?.(idleId);
    void loadBrain().catch((error) => {
      console.warn("[brainLoader] brain warm-up failed (contained)", error);
    });
  };
  /*
   * requestIdleCallback's timeout is not a real ceiling when the main thread
   * never goes idle: measured on the 390x844 cloud profile (software GL, CPU
   * 4x) it did not fire until ~10 s after first paint, so the brain started
   * at ~13 s instead of within a second. A plain timer guarantees the start
   * by `timeoutMs`; the idle callback still starts it sooner on a quiet page.
   */
  timer = window.setTimeout(start, timeoutMs);
  if (typeof idle.requestIdleCallback === "function") {
    idleId = idle.requestIdleCallback(start, { timeout: timeoutMs });
  }
  return () => {
    started = true;
    window.clearTimeout(timer);
    if (idleId !== null) idle.cancelIdleCallback?.(idleId);
  };
}
