/**
 * ==========================================================
 * EAGLE EYE EARTH — CURATED REAL ROUTES + ACTIVITY MARKERS
 *
 * A small curated set of real air and sea routes between real
 * airports and ports, plus a deterministic geographic position
 * for every live Eagle Eye activity item. No paid key, no
 * network: this is labelled in the UI as curated routes that
 * are not live traffic, and motion is time-compressed so a
 * plane or ship visibly travels during a short look.
 *
 * Pure functions only — no React, no Three, no DOM.
 * ==========================================================
 */

export interface GeoPoint {
  lat: number;
  lon: number;
}

export const EARTH_ROUTE_SOURCE = "Curated real air and sea routes";
export const EARTH_ROUTE_FRESHNESS = "not live · positions interpolated";
/** Motion is time-compressed so traffic visibly moves on screen. */
export const AIR_TIME_SCALE = 800;
export const SEA_TIME_SCALE = 4000;
export const EARTH_TIME_LABEL = "time ×800 air / ×4000 sea";

const EARTH_KM_RADIUS = 6371;
const DEG = Math.PI / 180;

/** Same lat/lon → unit-sphere mapping the globe renderer uses. */
export function latLonToUnit(lat: number, lon: number): [number, number, number] {
  const phi = (90 - lat) * DEG;
  const theta = (lon + 180) * DEG;
  return [-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
}

export function unitToLatLon(v: [number, number, number]): GeoPoint {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  const x = v[0] / len;
  const y = v[1] / len;
  const z = v[2] / len;
  const lat = Math.asin(Math.max(-1, Math.min(1, y))) / DEG;
  let lon = Math.atan2(z, -x) / DEG - 180;
  lon = ((((lon + 180) % 360) + 360) % 360) - 180;
  return { lat, lon };
}

function dot(a: [number, number, number], b: [number, number, number]): number {
  return Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
}

/** Great-circle interpolation between two unit vectors. */
export function slerpUnit(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const omega = Math.acos(dot(a, b));
  if (omega < 1e-5) {
    return normalizeUnit([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  const sinOmega = Math.sin(omega);
  const wa = Math.sin((1 - t) * omega) / sinOmega;
  const wb = Math.sin(t * omega) / sinOmega;
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}

export function normalizeUnit(v: [number, number, number]): [number, number, number] {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export interface RouteDef {
  id: string;
  kind: "air" | "sea";
  name: string;
  from: GeoPoint;
  to: GeoPoint;
  /** Cruise speed in km/h (real-world order of magnitude). */
  speedKph: number;
  /** Time compression factor applied to the clock. */
  timeScale: number;
}

const AIRPORTS: Record<string, GeoPoint & { name: string }> = {
  JFK: { name: "New York JFK", lat: 40.6413, lon: -73.7781 },
  LHR: { name: "London Heathrow", lat: 51.47, lon: -0.4543 },
  CDG: { name: "Paris CDG", lat: 49.0097, lon: 2.5479 },
  DXB: { name: "Dubai", lat: 25.2532, lon: 55.3657 },
  SIN: { name: "Singapore Changi", lat: 1.3644, lon: 103.9915 },
  SYD: { name: "Sydney", lat: -33.9399, lon: 151.1753 },
  LAX: { name: "Los Angeles", lat: 33.9416, lon: -118.4085 },
  NRT: { name: "Tokyo Narita", lat: 35.772, lon: 140.3929 },
  GRU: { name: "São Paulo", lat: -23.4356, lon: -46.4731 },
  JNB: { name: "Johannesburg", lat: -26.1367, lon: 28.2411 },
  HKG: { name: "Hong Kong", lat: 22.308, lon: 113.9185 },
  FRA: { name: "Frankfurt", lat: 50.0379, lon: 8.5622 },
};

const PORTS: Record<string, GeoPoint & { name: string }> = {
  RTM: { name: "Rotterdam", lat: 51.95, lon: 4.14 },
  NYC: { name: "New York", lat: 40.7, lon: -74.02 },
  SIN: { name: "Singapore", lat: 1.26, lon: 103.83 },
  SHA: { name: "Shanghai", lat: 31.23, lon: 121.47 },
  LAX: { name: "Los Angeles", lat: 33.74, lon: -118.27 },
  PAM: { name: "Panama", lat: 8.98, lon: -79.52 },
  JEA: { name: "Jebel Ali", lat: 25.0, lon: 55.06 },
  SAN: { name: "Santos", lat: -23.95, lon: -46.3 },
  CPT: { name: "Cape Town", lat: -33.92, lon: 18.42 },
};

function air(id: string, from: keyof typeof AIRPORTS, to: keyof typeof AIRPORTS, speedKph: number): RouteDef {
  const a = AIRPORTS[from];
  const b = AIRPORTS[to];
  return {
    id,
    kind: "air",
    name: `${a.name} → ${b.name}`,
    from: { lat: a.lat, lon: a.lon },
    to: { lat: b.lat, lon: b.lon },
    speedKph,
    timeScale: AIR_TIME_SCALE,
  };
}

function sea(id: string, from: keyof typeof PORTS, to: keyof typeof PORTS, speedKph: number): RouteDef {
  const a = PORTS[from];
  const b = PORTS[to];
  return {
    id,
    kind: "sea",
    name: `${a.name} → ${b.name}`,
    from: { lat: a.lat, lon: a.lon },
    to: { lat: b.lat, lon: b.lon },
    speedKph,
    timeScale: SEA_TIME_SCALE,
  };
}

/** Eight real air routes. */
export const AIR_ROUTES: RouteDef[] = [
  air("air-jfk-lhr", "JFK", "LHR", 880),
  air("air-lhr-dxb", "LHR", "DXB", 900),
  air("air-dxb-sin", "DXB", "SIN", 910),
  air("air-sin-syd", "SIN", "SYD", 890),
  air("air-lax-nrt", "LAX", "NRT", 900),
  air("air-cdg-jfk", "CDG", "JFK", 880),
  air("air-gru-jnb", "GRU", "JNB", 850),
  air("air-hkg-fra", "HKG", "FRA", 900),
];

/** Six real sea lanes. 34 km/h ≈ 18 knots. */
export const SEA_ROUTES: RouteDef[] = [
  sea("sea-rtm-nyc", "RTM", "NYC", 34),
  sea("sea-sin-sha", "SIN", "SHA", 32),
  sea("sea-sha-lax", "SHA", "LAX", 34),
  sea("sea-pam-rtm", "PAM", "RTM", 32),
  sea("sea-jea-sin", "JEA", "SIN", 30),
  sea("sea-san-cpt", "SAN", "CPT", 32),
];

export interface RoutePose {
  /** Position on the unit sphere, oldest to newest not used here. */
  position: [number, number, number];
  /** Unit tangent in the direction of travel. */
  tangent: [number, number, number];
  /** Fraction along the route, 0..1. */
  fraction: number;
}

/** Normalised progress added per second (route fraction / second). */
export function routeRate(route: RouteDef): number {
  const a = latLonToUnit(route.from.lat, route.from.lon);
  const b = latLonToUnit(route.to.lat, route.to.lon);
  const omega = Math.acos(dot(a, b));
  if (omega < 1e-5) return 0;
  const angularSpeed = (route.speedKph * route.timeScale) / 3600 / EARTH_KM_RADIUS;
  return angularSpeed / omega;
}

export function routePose(route: RouteDef, fraction: number): RoutePose {
  const a = latLonToUnit(route.from.lat, route.from.lon);
  const b = latLonToUnit(route.to.lat, route.to.lon);
  const t = ((fraction % 1) + 1) % 1;
  const position = slerpUnit(a, b, t);
  const eps = 0.003;
  const before = slerpUnit(a, b, Math.max(0, t - eps));
  const after = slerpUnit(a, b, Math.min(1, t + eps));
  const tangent = normalizeUnit([after[0] - before[0], after[1] - before[1], after[2] - before[2]]);
  return { position, tangent, fraction: t };
}

/* ------------------------------------------------------------------
 * Activity markers — deterministic geographic position per item
 * ------------------------------------------------------------------ */

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function markerLatLon(id: string): GeoPoint {
  const hash = hashString(id);
  const lat = ((hash % 16001) / 100) - 80;
  const lon = (((hash >>> 13) % 36001) / 100) - 180;
  return { lat, lon };
}

export interface ActivityMarkerSeed {
  id: string;
  kind: string;
}

export interface MarkerCluster {
  lat: number;
  lon: number;
  count: number;
  kinds: string[];
}

/**
 * Group activity seeds into at most `target` geographic clusters.
 * A larger target (closer zoom) gives more, finer markers; a small
 * target (world view) merges nearby activity into fewer, larger
 * cluster markers. Deterministic for a given seed order.
 */
export function clusterMarkers(seeds: ActivityMarkerSeed[], target: number): MarkerCluster[] {
  if (seeds.length === 0) return [];
  const goal = Math.max(1, Math.round(target));
  const points = seeds.map((seed) => ({ ...markerLatLon(seed.id), kind: seed.kind }));
  const cells = [4, 6, 9, 13, 18, 25, 35, 50, 70, 100, 140, 200];
  let result: MarkerCluster[] = [];
  for (const cell of cells) {
    const buckets = new Map<
      string,
      { sum: [number, number, number]; count: number; kinds: Set<string> }
    >();
    for (const point of points) {
      const ix = Math.floor((point.lat + 90) / cell);
      const iy = Math.floor((point.lon + 180) / cell);
      const key = `${ix}:${iy}`;
      const bucket = buckets.get(key);
      const unit = latLonToUnit(point.lat, point.lon);
      if (bucket) {
        bucket.sum[0] += unit[0];
        bucket.sum[1] += unit[1];
        bucket.sum[2] += unit[2];
        bucket.count += 1;
        bucket.kinds.add(point.kind);
      } else {
        buckets.set(key, { sum: [unit[0], unit[1], unit[2]], count: 1, kinds: new Set([point.kind]) });
      }
    }
    result = Array.from(buckets.values())
      .map((bucket) => {
        const ll = unitToLatLon(bucket.sum);
        return { lat: ll.lat, lon: ll.lon, count: bucket.count, kinds: Array.from(bucket.kinds) };
      })
      .sort((a, b) => b.count - a.count || a.lat - b.lat || a.lon - b.lon);
    if (result.length <= goal) break;
  }
  return result.slice(0, goal);
}

/** Number of marker clusters at a given zoom (0 = world, 1 = city). */
export function markerTargetForZoom(zoomT: number): number {
  const z = Math.max(0, Math.min(1, zoomT));
  return Math.round(5 + 23 * Math.pow(z, 1.1));
}
