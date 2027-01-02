/**
 * Run `task` once the brain reports PROVIDER_READY.
 *
 * markPerf() fires `lelu:provider-ready` a single time. On a quick boot that is
 * before the interface has mounted, so a listener added afterwards never heard
 * it and sat out its whole fallback: the send engine loaded at 7.5 s although
 * the brain was ready at 0.9 s, and a first message stayed invisible until then.
 * The mark stays readable, so look at it before listening.
 *
 * `fallbackMs` covers a boot that never reports readiness. Returns a cancel function.
 */
export function onProviderReady(task: () => void, fallbackMs: number): () => void {
  if (typeof window === "undefined") return () => {};
  let done = false;
  let timer = 0;
  const stop = () => {
    done = true;
    window.clearTimeout(timer);
    window.removeEventListener("lelu:provider-ready", run);
  };
  const run = () => {
    if (done) return;
    stop();
    task();
  };
  window.addEventListener("lelu:provider-ready", run);
  const alreadyReady = window.performance?.getEntriesByName?.("lelu:PROVIDER_READY").length > 0;
  // Never inside the caller's own effect: the first frame goes first.
  timer = window.setTimeout(run, alreadyReady ? 0 : fallbackMs);
  return stop;
}
