/**
 * ==========================================================
 * LÉLU — MOTION FOLLOW
 *
 * Which body, if any, the camera is travelling with, and how far
 * from it the camera would like to stand.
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
let wanted: number | null = null;
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

/**
 * Follow a body by id, or null to stop following at once.
 * A distance, when given, is the distance from the body the camera
 * would like to keep; without one the camera keeps whatever the
 * person chose.
 */
export function followBody(id: string | null, distance?: number): void {
  const next = id === null || id === undefined ? null : String(id);
  const nextDistance =
    next === null || distance === undefined || distance === null || !Number.isFinite(distance)
      ? null
      : Number(distance);
  if (next === followed && nextDistance === wanted) return;
  followed = next;
  wanted = nextDistance;
  notify();
}

/** The id of the body being followed, or null. */
export function followedBody(): string | null {
  return followed;
}

/** The distance asked for, or null when none was given or nothing is followed. */
export function followedDistance(): number | null {
  return wanted;
}
export function subscribeFollow(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
