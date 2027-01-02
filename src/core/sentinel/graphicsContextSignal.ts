/**
 * LÉLU — is a graphics context lost right now?
 *
 * A lost WebGL context stops the render loop, so `window.__leluRenderStats`
 * (written once per painted second) keeps its last, stale values. Crash sense
 * must hear the loss from the surface that had it, not from the loop that
 * stopped. The render guard marks the loss here; crash sense reads it.
 */
let lostSurfaces = 0;

export function markGraphicsContextLost(): void {
  lostSurfaces += 1;
}

export function markGraphicsContextRestored(): void {
  lostSurfaces = Math.max(0, lostSurfaces - 1);
}

export function isGraphicsContextLost(): boolean {
  return lostSurfaces > 0;
}

/** For tests only: forget any loss left by an earlier case. */
export function resetGraphicsContextSignal(): void {
  lostSurfaces = 0;
}
