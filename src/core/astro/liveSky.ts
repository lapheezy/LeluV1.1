/**
 * The live sky: one shared clock that keeps the transit chart true as the hours pass.
 *
 * Positions are recomputed from the real clock every REFRESH_MS (10 s, well inside the one-minute
 * requirement) and immediately when the tab becomes visible again or the natal / observer settings
 * change, so the rising sign flips at the right second and the arcminutes never lag.
 * The timer only runs while something is subscribed.
 */
import {
  allBodies, computeAngles, computeHouses, houseOf, transitAspects, toSignPosition,
  type Angles, type BodyPosition, type Houses, type SignPosition, type TransitAspect,
} from "./ephemeris";
import {
  loadNatal, loadObserver, natalChart, saveNatal, saveObserver, clearNatal, clearObserver,
  type NatalChart, type NatalSettings, type ObserverPlace,
} from "./natal";

export const REFRESH_MS = 10_000;

export interface LiveSky {
  /** the instant these numbers are for (ms epoch) */
  at: number;
  bodies: BodyPosition[];
  observer: ObserverPlace | null;
  angles: Angles | null;
  houses: Houses | null;
  ascendant: SignPosition | null;
  midheaven: SignPosition | null;
  natal: NatalChart | null;
  /** transiting house, in the NATAL chart, for each moving body */
  transitNatalHouse: Record<string, number>;
  aspects: TransitAspect[];
}

export function computeLiveSky(at: Date, observer: ObserverPlace | null, natalSettings: NatalSettings | null): LiveSky {
  const bodies = allBodies(at);
  const angles = observer ? computeAngles(at, observer.latitude, observer.longitude) : null;
  const houses = angles && observer ? computeHouses(angles, observer.latitude) : null;
  const natal = natalSettings ? natalChart(natalSettings) : null;
  const transitNatalHouse: Record<string, number> = {};
  if (natal) for (const b of bodies) transitNatalHouse[b.id] = houseOf(b.longitude, natal.houses.cusps);
  return {
    at: at.getTime(),
    bodies,
    observer,
    angles,
    houses,
    ascendant: angles ? toSignPosition(angles.ascendant) : null,
    midheaven: angles ? toSignPosition(angles.midheaven) : null,
    natal,
    transitNatalHouse,
    aspects: natal ? transitAspects(bodies, natal.bodies) : [],
  };
}

// ── shared store (useSyncExternalStore-compatible) ──

type Listener = () => void;
const listeners = new Set<Listener>();
let natalSettings: NatalSettings | null = null;
let observer: ObserverPlace | null = null;
let loaded = false;
let snapshot: LiveSky | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  natalSettings = loadNatal();
  observer = loadObserver();
}

function recompute(now = Date.now()) {
  ensureLoaded();
  snapshot = computeLiveSky(new Date(now), observer, natalSettings);
  for (const l of listeners) l();
}

function onVisible() { if (typeof document === "undefined" || document.visibilityState === "visible") recompute(); }

export function getLiveSky(): LiveSky {
  if (!snapshot) { ensureLoaded(); snapshot = computeLiveSky(new Date(), observer, natalSettings); }
  return snapshot;
}

export function subscribeLiveSky(l: Listener): () => void {
  listeners.add(l);
  if (listeners.size === 1) {
    recompute(); // anything held while nobody listened is stale
    timer = setInterval(() => recompute(), REFRESH_MS);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
    if (typeof window !== "undefined") window.addEventListener("focus", onVisible);
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) {
      if (timer) clearInterval(timer);
      timer = null;
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
      if (typeof window !== "undefined") window.removeEventListener("focus", onVisible);
    }
  };
}

export function getNatalSettings(): NatalSettings | null { ensureLoaded(); return natalSettings; }
export function setNatalSettings(n: NatalSettings | null): void {
  ensureLoaded();
  if (n) saveNatal(n); else clearNatal();
  // Clearing falls back to Heru's birth data, the built-in default chart.
  natalSettings = loadNatal();
  recompute();
}
export function setObserverPlace(o: ObserverPlace | null): void {
  ensureLoaded();
  if (o) saveObserver(o); else clearObserver();
  // Clearing falls back to Tampa, the default place for the live rising sign.
  observer = loadObserver();
  recompute();
}

/** Test hook: forget loaded state so a different storage can be read. */
export function __resetLiveSkyForTests(): void {
  loaded = false; snapshot = null; natalSettings = null; observer = null;
}
