/**
 * ==========================================================
 * LÉLU — MOTION FOLLOW
 *
 * Which body, if any, the camera is travelling with.
 *
 * Pure state, no three.js and no React: the scene component
 * (MotionFollow) reads it every frame, and anything else that
 * wants to know who is being followed subscribes.
 *
 * Listeners hear only real changes: setting the same id twice,
 * or clearing when nothing was followed, says nothing.
 * ==========================================================
 */

type Listener = () => void;

let followed: string | null = null;
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

/** Follow a body by id, or null to stop following at once. */
export function followBody(id: string | null): void {
  const next = id === null || id === undefined ? null : String(id);
  if (next === followed) return;
  followed = next;
  notify();
}

/** The id of the body being followed, or null. */
export function followedBody(): string | null {
  return followed;
}

/** Hear about changes. Returns the function that unsubscribes. */
export function subscribeFollow(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
