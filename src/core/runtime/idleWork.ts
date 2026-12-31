/**
 * ==========================================================
 * LÉLU — IDLE WORK SLICES
 *
 * Startup has one boot-critical path and a lot of work that is real but not
 * urgent: tool registrars, background engines, bridges, knowledge providers.
 * Running all of that in one task after readiness blocked taps and made the
 * main thread stall for hundreds of milliseconds.
 *
 * This helper runs ONE task per idle callback. Callers break their work into
 * small steps (one dynamic import, one registrar call, one start()) and call
 * this between steps. The browser gets a frame and a chance to handle input
 * between every task. The timeout is only a ceiling for a busy main thread.
 * ==========================================================
 */

type IdleWindow = Window & {
  requestIdleCallback?: (cb: (deadline: { didTimeout: boolean; timeRemaining(): number }) => void, opts?: { timeout: number }) => number;
};

/** Resolve on the next idle callback (one task per idle slice). */
export function whenIdle(timeout = 1000): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined") {
      const ric = (window as IdleWindow).requestIdleCallback;
      if (typeof ric === "function") {
        ric(() => resolve(), { timeout });
        return;
      }
    }
    setTimeout(resolve, 0);
  });
}

/** Run one small task inside an idle callback and resolve with its result. */
export function inIdle<T>(task: () => T | Promise<T>, timeout = 1000): Promise<T> {
  return whenIdle(timeout).then(task);
}
