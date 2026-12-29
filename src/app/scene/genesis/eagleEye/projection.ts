/**
 * ==========================================================
 * EAGLE EYE — CORE PROJECTION STORE
 *
 * Screen positions for activity markers and architecture
 * nodes around the Earth core, written by the in-canvas probe
 * (same WebGL context, no new renderer) and read by the DOM
 * overlay. Plain store, no React.
 * ==========================================================
 */

export interface ProjectedMarker {
  id: string;
  x: number;
  y: number;
  /** On the far side of the core from the camera: pinned to the limb. */
  behind: boolean;
  visible: boolean;
}

let markers: ProjectedMarker[] = [];
const listeners = new Set<() => void>();

export function setProjectedMarkers(next: ProjectedMarker[]): void {
  markers = next;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* contained */
    }
  }
}

export function getProjectedMarkers(): ProjectedMarker[] {
  return markers;
}

export function subscribeProjection(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let archNodes: ProjectedMarker[] = [];
const archListeners = new Set<() => void>();

export function setProjectedArchNodes(next: ProjectedMarker[]): void {
  archNodes = next;
  for (const listener of archListeners) {
    try {
      listener();
    } catch {
      /* contained */
    }
  }
}

export function getProjectedArchNodes(): ProjectedMarker[] {
  return archNodes;
}

export function subscribeArchProjection(listener: () => void): () => void {
  archListeners.add(listener);
  return () => {
    archListeners.delete(listener);
  };
}

/** Stable hash for a deterministic place on the core for each activity id. */
export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic unit direction on the core sphere. */
export function coreDirection(id: string): { lat: number; lon: number; radius: number } {
  const hash = hashString(id);
  // Front face of the core: all markers are visible from the opening
  // camera, and scrolling around moves them toward the limb / far side.
  const lat = ((hash % 1001) / 1000) * 52 - 26; // -26° .. +26°
  const lon = ((hash >>> 10) % 481) / 10 - 24; // -24° .. +24°
  const radius = 2.14 + ((hash >>> 20) % 4) * 0.02;
  return { lat, lon, radius };
}
