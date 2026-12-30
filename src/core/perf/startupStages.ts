/**
 * LÉLU — THE ORDER SHE STARTS IN
 *
 * One queue for everything that is downloaded after the shell paints:
 *
 *   conversation   the composer is on screen and can take a letter
 *   brain          the model router, tools and memory (what answers)
 *   world          the 3D Cosmos, her body, Eagle Eye, the spatial rail
 *
 * WHY (Mission 45, measured on the production build as an iPhone loads it)
 *
 * All of these used to be requested in the same instant. A phone has a handful
 * of connections, so the composer's code queued between ~500 files of 3D world
 * and AI brain and arrived last: 860 requests and 8 MB before a letter could
 * be typed. `requestIdleCallback` was meant to hold the brain back, but Safari
 * does not have it, and the fallback was `setTimeout(0)`: on the one device
 * that needed the delay there was none.
 *
 * So the order is stated here and does not depend on the browser being idle.
 * A stage opens when the one before it reports that it is DONE. A ceiling
 * opens it anyway: an optional part that never loads (or fails) may delay the
 * parts behind it, never prevent them.
 */

import { markPerf } from "./StartupTelemetry";

export type StartupStage = "conversation" | "brain" | "world";

/** What must be done before a stage may start, and the longest it will wait for that. */
const AFTER: Record<StartupStage, { done: StartupStage | null; ceilingMs: number }> = {
  conversation: { done: null, ceilingMs: 0 },
  brain: { done: "conversation", ceilingMs: 20_000 },
  world: { done: "brain", ceilingMs: 12_000 },
};

const done = new Set<StartupStage>();
const open = new Set<StartupStage>(["conversation"]);
const listeners = new Set<() => void>();
const ceilings = new Map<StartupStage, ReturnType<typeof setTimeout>>();

function armCeiling(stage: StartupStage): void {
  if (open.has(stage) || ceilings.has(stage)) return;
  const timer = setTimeout(() => openStage(stage), AFTER[stage].ceilingMs);
  (timer as { unref?: () => void }).unref?.();
  ceilings.set(stage, timer);
}

function openStage(stage: StartupStage): void {
  if (open.has(stage)) return;
  open.add(stage);
  const timer = ceilings.get(stage);
  if (timer) clearTimeout(timer);
  ceilings.delete(stage);
  markPerf(`STAGE_${stage.toUpperCase()}`);
  // The next stage may only wait for this one from the moment it could start.
  for (const next of Object.keys(AFTER) as StartupStage[]) if (AFTER[next].done === stage) armCeiling(next);
  for (const listener of [...listeners]) {
    try { listener(); } catch (error) { console.error("[startup] a stage listener threw (contained)", error); }
  }
}

/** The first stage's ceiling starts with the app, whoever asks first. */
export function beginStartup(): void {
  armCeiling("brain");
}

/** This part is finished, loaded or failed: what waits behind it may start. */
export function stageDone(stage: StartupStage): void {
  if (done.has(stage)) return;
  done.add(stage);
  for (const next of Object.keys(AFTER) as StartupStage[]) if (AFTER[next].done === stage) openStage(next);
}

export const stageOpen = (stage: StartupStage): boolean => open.has(stage);

export function subscribeStages(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Run once the stage opens (now, if it is open). Returns a cancel. */
export function whenStage(stage: StartupStage, run: () => void): () => void {
  if (open.has(stage)) { run(); return () => {}; }
  const stop = subscribeStages(() => {
    if (!open.has(stage)) return;
    stop();
    run();
  });
  return stop;
}

/** Test hook. */
export function resetStagesForTests(): void {
  for (const timer of ceilings.values()) clearTimeout(timer);
  ceilings.clear(); done.clear(); open.clear(); open.add("conversation"); listeners.clear();
}
