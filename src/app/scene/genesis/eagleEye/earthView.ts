/**
 * ==========================================================
 * EAGLE EYE EARTH — VIEW STORE
 *
 * Written by the in-canvas Eagle Eye Earth layer each frame
 * (throttled) and read by the DOM overlay: zoom level, marker
 * and traffic counts, and the on-screen pixel radius of the
 * Earth versus the core. Also holds the Earth's current world
 * centre so the camera controller can tell when the viewer is
 * looking at the secondary Earth instead of the core.
 * ==========================================================
 */

/**
 * A plain 3-vector for the Earth centre. earthView is imported by the DOM
 * Eagle Eye overlay at startup; importing three's Vector3 here alone pulled
 * the 367 KB three.core chunk onto every phone after first paint, before any
 * WebGL canvas existed. The maths here is x/y/z only, so it stays plain.
 */
export interface EarthCenter {
  x: number;
  y: number;
  z: number;
}

export interface EarthViewState {
  /** 0 = world view, 1 = close / city view. */
  zoomT: number;
  /** Camera distance from the Earth centre in Earth radii. */
  altitude: number;
  markerCount: number;
  planeCount: number;
  shipCount: number;
  /** On-screen pixel radius of the secondary Earth. */
  earthRadiusPx: number;
  /** On-screen pixel centre of the secondary Earth. */
  earthX: number;
  earthY: number;
  /** On-screen pixel centre of the primary core body. */
  coreX: number;
  coreY: number;
  /** On-screen pixel radius of the primary core body. */
  coreRadiusPx: number;
  activityCount: number;
  source: string;
  freshness: string;
  timeLabel: string;
  /** Camera world position, for proving the same camera between frames. */
  camera: [number, number, number];
  /** Look of the ONE body: core | earth | merged. */
  bodyMode: "core" | "earth" | "merged";
  /** Earth mix currently on the body mesh (0 = core, 1 = earth). */
  bodyMix: number;
  /** Planet-body meshes found in the live scene (must be 1). */
  bodyMeshes: number;
  /** Name of the world group that holds the body. */
  world: string;
}

export const DEFAULT_EARTH_VIEW: EarthViewState = {
  zoomT: 0,
  altitude: 0,
  markerCount: 0,
  planeCount: 0,
  shipCount: 0,
  earthRadiusPx: 0,
  earthX: 0,
  earthY: 0,
  coreX: 0,
  coreY: 0,
  coreRadiusPx: 0,
  activityCount: 0,
  source: "",
  freshness: "",
  timeLabel: "",
  camera: [0, 0, 0],
  bodyMode: "core",
  bodyMix: 0,
  bodyMeshes: 0,
  world: "GenesisWorld",
};

let state: EarthViewState = DEFAULT_EARTH_VIEW;
const listeners = new Set<() => void>();

export function setEarthViewState(next: EarthViewState): void {
  state = next;
  if (typeof window !== "undefined") {
    (window as unknown as { __leluEarthView?: EarthViewState }).__leluEarthView = next;
  }
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* contained */
    }
  }
}

export function getEarthViewState(): EarthViewState {
  return state;
}

export function subscribeEarthView(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Live world position + radius of the secondary Earth (updated per frame). */
export const earthWorld: { center: EarthCenter; radius: number } = {
  center: { x: 0, y: 1.15, z: 0 },
  radius: 0,
};

export function setEarthWorld(center: EarthCenter, radius: number): void {
  earthWorld.center.x = center.x;
  earthWorld.center.y = center.y;
  earthWorld.center.z = center.z;
  earthWorld.radius = radius;
}

export function getEarthWorld(): { center: EarthCenter; radius: number } {
  return earthWorld;
}
