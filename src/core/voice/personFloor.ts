/**
 * LÉLU — is the person talking right now?
 *
 * One fact, kept by VoiceEngine from its voice detector, for everything that
 * moves on its own: the chat following new words, a page she is reading. All
 * of it stops the moment the person starts, and goes on when they are done.
 */

/** A breath between two halves of a sentence is not the end of it. */
export const FLOOR_RELEASE_MS = 700;

let held = false;
let release: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(held: boolean) => void>();

function change(next: boolean): void {
  if (held === next) return;
  held = next;
  for (const listener of [...listeners]) {
    try { listener(held); } catch { /* one broken listener must not keep the others moving */ }
  }
}

/** VoiceEngine only: speech confirmed (true), or that stretch of speech ended (false). */
export function notePersonTalking(talking: boolean): void {
  if (release) { clearTimeout(release); release = null; }
  if (talking) change(true);
  else if (held) release = setTimeout(() => { release = null; change(false); }, FLOOR_RELEASE_MS);
}

export function personHasFloor(): boolean {
  return held;
}

export function onPersonFloor(listener: (held: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Resolves at once when nobody is talking, otherwise when they are done. */
export function whenPersonDone(signal?: AbortSignal): Promise<void> {
  if (!held) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const off = onPersonFloor((now) => { if (!now) { end(); resolve(); } });
    const abort = () => { end(); reject(signal!.reason); };
    const end = () => { off(); signal?.removeEventListener("abort", abort); };
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}
