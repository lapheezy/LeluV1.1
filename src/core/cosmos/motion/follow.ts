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

/** Where the followed body is remembered between reloads. */
export const FOLLOW_KEY = "lelu.cosmos.follow.v1";

/** The little bit of a browser storage this module needs. */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

type Listener = () => void;

let followed: string | null = null;
let wanted: number | null = null;
let storage: KeyValue | null = null;
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

/** Write the current wish, if a storage was given. Never throws. */
function writeFollow(): void {
  if (!storage) return;
  try {
    storage.setItem(FOLLOW_KEY, JSON.stringify({ id: followed, distance: wanted }));
  } catch {
    // A storage that refuses to write must not break the camera.
  }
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
  writeFollow();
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

/**
 * Remember the followed body in a storage, and pick up what was saved
 * there before. Passing null stops the writing. Never throws.
 */
export function keepFollow(next: KeyValue | null): void {
  storage = next ?? null;
  if (!storage) return;
  if (followed !== null) return;

  let raw: string | null = null;
  try {
    raw = storage.getItem(FOLLOW_KEY);
  } catch {
    return;
  }
  if (typeof raw !== "string" || raw.length === 0) return;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return;
  }
  if (parsed === null || typeof parsed !== "object") return;

  const data = parsed as { id?: unknown; distance?: unknown };
  const id = typeof data.id === "string" && data.id.length > 0 ? data.id : null;
  if (id === null) return;

  const saved = data.distance;
  const distance =
    typeof saved === "number" && Number.isFinite(saved) && saved > 0 ? saved : null;
  followBody(id, distance === null ? undefined : distance);
}