/**
 * ==========================================================
 * LÉLU — IDLE WORK SLICES
 *
 * Startup has one boot-critical path and a lot of work that is real but not
 * urgent: tool registrars, background engines, bridges, knowledge providers.
 * Running all of that in one task after readiness blocked taps and made the
 * main thread stall for hundreds of milliseconds.
 *
 * This helper runs ONE task per idle callback, across the whole app. Every
 * caller (Bootstrap, StartupDeferred, bridges, docks, brain warm-up,
 * knowledge providers) joins the same queue, so two deferred steps never run
 * in the same idle slice. Callers break their work into small steps (one
 * dynamic import, one registrar call, one start()) and await whenIdle()
 * between steps. The timeout is only a ceiling for a busy main thread.
 * ==========================================================
 */

type IdleWindow = Window & {
  requestIdleCallback?: (cb: (deadline: { didTimeout: boolean; timeRemaining(): number }) => void, opts?: { timeout: number }) => number;
};

interface IdleWaiter {
  resolve: () => void;
  timeout: number;
}

const waiters: IdleWaiter[] = [];
let scheduled = false;

function pump(): void {
  if (scheduled || waiters.length === 0) return;
  scheduled = true;
  const run = () => {
    scheduled = false;
    const next = waiters.shift();
    if (!next) return;
    next.resolve();
    pump();
  };
  const head = waiters[0];
  if (typeof window !== "undefined") {
    const ric = (window as IdleWindow).requestIdleCallback;
    if (typeof ric === "function") {
      ric(run, { timeout: head.timeout });
      return;
    }
  }
  setTimeout(run, 0);
}

/** Resolve on the next idle callback (one task per idle slice, app-wide). */
export function whenIdle(timeout = 250): Promise<void> {
  return new Promise((resolve) => {
    waiters.push({ resolve, timeout });
    pump();
  });
}

/** Queue one small task for its own idle callback. */
export function scheduleIdle(task: () => void, timeout = 250): void {
  void whenIdle(timeout).then(task).catch(() => undefined);
}

/** Run one small task inside its own idle callback and resolve with its result. */
export function inIdle<T>(task: () => T | Promise<T>, timeout = 250): Promise<T> {
  return whenIdle(timeout).then(task);
}
