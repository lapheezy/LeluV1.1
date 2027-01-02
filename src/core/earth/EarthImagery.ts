/**
 * ==========================================================
 * LÉLU — WHAT THE GLOBE IS SHOWING, AND HOW SHE KNOWS
 *
 * Every picture on the Earth has a product name, a date and an
 * honest class. A mosaic made years ago, a dated satellite pass
 * and an invented aeroplane must never look like the same thing:
 *
 *   reference     real satellite data, composited over months or
 *                 years. True of the place, not of this moment.
 *   observed      one dated satellite pass. True of that day.
 *   illustrative  drawn by LÉLU (curated routes). Not an observation.
 *
 * Nothing here is ever "live": no satellite in this list delivers a
 * picture of the present. Pure functions — no three, no DOM.
 * ==========================================================
 */
import type { EarthState, GeoLocation } from "./EarthTypes";

export type ImageryClass = "reference" | "observed" | "illustrative";
export type ImageryMode = "reference" | "observed";
export type EarthScale = "global" | "continental" | "country" | "city" | "local";

export interface ImagerySource {
  id: string;
  name: string;
  /** What the date means, already in words. */
  when: string;
  kind: ImageryClass;
  confidence: "high" | "medium" | "low" | "none";
  confidenceNote: string;
  attribution: string;
  licence: string;
  /** Smallest thing it can show, in metres; 0 when not applicable. */
  metresPerPixel: number;
}

const NASA = "Imagery by NASA (Worldview / GIBS, part of EOSDIS)";
const NASA_LICENCE = "NASA open data; credit requested";

/** Kept in step with public/cosmos/earth/manifest.json by a test. */
export const CLOUD_OBSERVATION_DATE = "2026-09-22";

export const IMAGERY: Record<string, ImagerySource> = {
  surface: {
    id: "surface", name: "Blue Marble (Terra / MODIS)", when: "cloud-free composite, 2004", kind: "reference",
    confidence: "high", confidenceNote: "real satellite colour, composited over months; not the present season",
    attribution: NASA, licence: NASA_LICENCE, metresPerPixel: 500,
  },
  clouds: {
    id: "clouds", name: "VIIRS cloud cover (NOAA-20, NOAA-21, Suomi NPP)", when: `observed ${CLOUD_OBSERVATION_DATE}`, kind: "reference",
    confidence: "medium", confidenceNote: "a real day's clouds, separated from the ground by brightness; an archived day, not today's weather",
    attribution: NASA, licence: NASA_LICENCE, metresPerPixel: 10000,
  },
  night: {
    id: "night", name: "Black Marble night lights (Suomi NPP / VIIRS)", when: "annual composite, 2016", kind: "reference",
    confidence: "high", confidenceNote: "real city lights, averaged over 2016",
    attribution: NASA, licence: NASA_LICENCE, metresPerPixel: 500,
  },
  landsat: {
    id: "landsat", name: "Landsat (WELD global annual)", when: "annual composite, 2000", kind: "reference",
    confidence: "high", confidenceNote: "real 30 m colour from 2000; newer buildings and coastlines are missing",
    attribution: `${NASA}; Landsat data: USGS`, licence: NASA_LICENCE, metresPerPixel: 30,
  },
  traffic: {
    id: "traffic", name: "Example air and sea routes", when: "not observed", kind: "illustrative",
    confidence: "none", confidenceNote: "real airports and ports, invented movement, sped up; no aircraft or ship is being tracked",
    attribution: "LÉLU", licence: "", metresPerPixel: 0,
  },
};

export function observedSource(layer: string, date: string): ImagerySource {
  const hls = layer.startsWith("HLS");
  return {
    id: hls ? "hls" : "viirs",
    name: hls ? (layer.startsWith("HLS_S30") ? "Sentinel-2 (HLS)" : "Landsat 8/9 (HLS)") : "VIIRS true colour (NOAA-20)",
    when: `observed ${date}`,
    kind: "observed",
    confidence: hls ? "high" : "medium",
    confidenceNote: hls
      ? "one satellite pass; cloud may hide the ground"
      : "one day of passes joined together; seams and glare are part of it, and the polar night, where there is nothing to photograph, shows the reference map",
    attribution: hls ? `${NASA}; Copernicus Sentinel / USGS Landsat` : NASA,
    licence: NASA_LICENCE,
    metresPerPixel: hls ? 30 : 375,
  };
}

/* -------------------------------------------------------------- geometry */

export const EARTH_KM = 6371;

/** EarthCore.cameraZoom (0.5 … 7) → height above ground, in Earth radii. */
export function altitudeForZoom(zoom: number, homeAltitude: number): number {
  const t = Math.max(0, Math.min(1, (zoom - 0.5) / 6.5));
  return homeAltitude * Math.pow(LOCAL_ALTITUDE / homeAltitude, t);
}
export function zoomForAltitude(altitude: number, homeAltitude: number): number {
  const t = Math.log(Math.max(1e-6, altitude) / homeAltitude) / Math.log(LOCAL_ALTITUDE / homeAltitude);
  return 0.5 + 6.5 * Math.max(0, Math.min(1, t));
}
/** ~64 km up: the closest 30 m imagery still looks like a picture. */
export const LOCAL_ALTITUDE = 0.01;

/** Named by how much ground is in view, which is what a person sees. */
export function scaleForSpan(spanKm: number): EarthScale {
  if (spanKm > 7000) return "global";
  if (spanKm > 2200) return "continental";
  if (spanKm > 450) return "country";
  if (spanKm > 90) return "city";
  return "local";
}

export interface DetailRequest {
  key: string;
  layer: string;
  url: string;
  /** Degrees: west, south, east, north. */
  box: [number, number, number, number];
  source: ImagerySource;
}

const GIBS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi";

function gibs(layer: string, box: DetailRequest["box"], px: number, py: number, format: string, date?: string): string {
  const [w, s, e, n] = box;
  return `${GIBS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&STYLES=&LAYERS=${layer}&BBOX=${s},${w},${n},${e}&WIDTH=${px}&HEIGHT=${py}&FORMAT=${format}${date ? `&TIME=${date}` : ""}`;
}

const isoDay = (now: number, daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString().slice(0, 10);

/**
 * The ground patch worth fetching for a view, or none while the world map is
 * already sharper than the screen. Snapped to a grid, so small camera moves
 * reuse the same picture instead of asking NASA for a new one.
 */
export function detailFor(focus: GeoLocation, spanKm: number, tall = false, px = 1024): DetailRequest | null {
  const box = detailBox(focus, spanKm, tall);
  if (!box) return null;
  const close = spanKm < 420;
  const layer = close ? "Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual" : "BlueMarble_ShadedRelief_Bathymetry";
  return {
    key: `${layer}:${box.map((v) => v.toFixed(3)).join(",")}`,
    layer,
    url: gibs(layer, box, px, tall ? px * 2 : px, "image/jpeg"),
    box,
    source: close ? IMAGERY.landsat : IMAGERY.surface,
  };
}

/** `tall`: a portrait screen shows twice as much ground north-south. */
function detailBox(focus: GeoLocation, spanKm: number, tall: boolean): DetailRequest["box"] | null {
  if (!(spanKm > 0) || spanKm > 2600 || Math.abs(focus.lat) > 80) return null;
  const half = Math.min(14, Math.pow(2, Math.ceil(Math.log2((spanKm / 111) * 1.7))) / 2);
  const halfLon = half / Math.max(0.2, Math.cos((focus.lat * Math.PI) / 180));
  const halfLat = tall ? half * 2 : half;
  const snap = (v: number, step: number) => Math.round(v / step) * step;
  const lat = Math.max(-89 + halfLat, Math.min(89 - halfLat, snap(focus.lat, half / 3)));
  // The grid step is fixed per latitude band, so east-west moves snap alike.
  const lon = Math.max(-180 + halfLon, Math.min(180 - halfLon, snap(focus.lon, halfLon / 3)));
  return [lon - halfLon, lat - halfLat, lon + halfLon, lat + halfLat];
}

/** Dated passes to try, newest first. A gap in one day is filled by the next. */
export function observedCandidates(focus: GeoLocation, spanKm: number, now: number, tall = false, px = 1024): DetailRequest[] {
  const box = spanKm < 420 ? detailBox(focus, spanKm, tall) : null;
  if (!box) {
    // Yesterday (UTC) is the newest day every orbit has finished.
    const world: DetailRequest["box"] = [-180, -90, 180, 90];
    return [1, 2].map((d) => {
      const date = isoDay(now, d);
      const layer = "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
      return { key: `${layer}:${date}`, layer, url: gibs(layer, world, px * 2, px, "image/jpeg", date), box: world, source: observedSource(layer, date) };
    });
  }
  const out: DetailRequest[] = [];
  for (let d = 2; d <= 11; d += 1) {
    const date = isoDay(now, d);
    for (const layer of ["HLS_S30_Nadir_BRDF_Adjusted_Reflectance", "HLS_L30_Nadir_BRDF_Adjusted_Reflectance"]) {
      out.push({ key: `${layer}:${date}:${box.map((v) => v.toFixed(3)).join(",")}`, layer, url: gibs(layer, box, px, tall ? px * 2 : px, "image/png", date), box, source: observedSource(layer, date) });
    }
  }
  return out;
}

/** The same request as a thumbnail, to see whether a pass is worth loading. */
export const previewUrl = (request: DetailRequest): string =>
  request.url.replace(/WIDTH=\d+&HEIGHT=\d+/, "WIDTH=32&HEIGHT=32");

export interface PassPreview {
  /** Which of the thumbnail's pixels the satellite really covered. */
  mask: ArrayLike<number>;
  /** Share of the covered part that is bright and colourless, like cloud. */
  cloudy: number;
}

const share = (mask: ArrayLike<number>) => {
  let n = 0;
  for (let i = 0; i < mask.length; i += 1) if (mask[i]) n += 1;
  return mask.length ? n / mask.length : 0;
};

/**
 * Which passes to show, top one first; empty when nothing covers the place.
 * On top the newest pass that covers the view and is mostly clear, or else the
 * best there is. A satellite's path leaves gaps, so up to two other recent
 * passes are laid underneath when they fill one.
 */
export function choosePasses(previews: Array<PassPreview | null>): number[] {
  let top = previews.findIndex((p) => p !== null && share(p.mask) >= 0.85 && p.cloudy <= 0.25);
  if (top < 0) {
    let score = 0;
    previews.forEach((p, i) => {
      const s = p ? share(p.mask) * (1 - p.cloudy * 0.6) : 0;
      if (s > score) {
        score = s;
        top = i;
      }
    });
  }
  if (top < 0) return [];
  const chosen = [top];
  const have = Array.from(previews[top]!.mask);
  for (let i = 0; i < previews.length && chosen.length < 3; i += 1) {
    const p = previews[i];
    if (!p || chosen.includes(i) || p.cloudy > 0.6) continue;
    let gain = 0;
    for (let k = 0; k < have.length; k += 1) if (p.mask[k] && !have[k]) gain += 1;
    if (gain / have.length < 0.03) continue;
    for (let k = 0; k < have.length; k += 1) if (p.mask[k]) have[k] = 1;
    chosen.push(i);
  }
  return share(have) >= 0.3 ? chosen : [];
}

/** One label for a picture joined from several passes: every day it holds. */
export function joinedSource(sources: ImagerySource[]): ImagerySource {
  if (sources.length <= 1) return sources[0];
  const days = sources.map((s) => s.when.slice(-10)).sort();
  const names = [...new Set(sources.map((s) => s.name))].join(" and ");
  const first = days[0];
  const last = days[days.length - 1];
  return {
    ...sources[0],
    name: names,
    when: first === last ? `observed ${last}` : `observed ${first} to ${last}`,
    confidenceNote: `${sources.length} satellite passes joined; cloud may hide the ground`,
  };
}

/* ------------------------------------------------------------ explanation */

export interface EarthView {
  focus: GeoLocation;
  altitudeKm: number;
  spanKm: number;
  scale: EarthScale;
  /** The same height on EarthCore's 0.5 … 7 zoom scale. */
  zoom: number;
}

export interface EarthImageryStatus {
  mode: ImageryMode;
  /** What is on the surface right now, top picture first. */
  shown: ImagerySource[];
  loading: boolean;
  /** A failed or empty request, in words, or null. */
  problem: string | null;
}

export const DEFAULT_IMAGERY: EarthImageryStatus = {
  mode: "reference",
  shown: [IMAGERY.surface, IMAGERY.clouds, IMAGERY.night],
  loading: false,
  problem: null,
};

const coord = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? pos : neg}`;

/** Plain sentences about the picture: what, from when, how sure. */
export function explainEarth(state: EarthState): string {
  const lines: string[] = [];
  const view = state.view;
  const imagery = state.imagery ?? DEFAULT_IMAGERY;
  if (view) {
    const near = state.placeContext && Math.abs(state.placeContext.lat - view.focus.lat) < 2 && Math.abs(state.placeContext.lon - view.focus.lon) < 2
      ? ` near ${state.placeContext.name}` : "";
    lines.push(`View: ${view.scale}, about ${Math.round(view.spanKm).toLocaleString("en-US")} km across, centred on ${coord(view.focus.lat, "N", "S")} ${coord(view.focus.lon, "E", "W")}${near}.`);
  }
  for (const s of imagery.shown) {
    lines.push(`${s.kind === "observed" ? "Observed" : "Reference"}: ${s.name}, ${s.when}. Confidence ${s.confidence}: ${s.confidenceNote}.`);
  }
  const enabled = Object.values(state.layers).filter((l) => l.enabled && l.entityType);
  for (const layer of enabled) {
    const items = state.entities.filter((e) => e.type === layer.entityType);
    const src = state.providerStatus[layer.id] ?? layer.source;
    const estimated = items.filter((e) => e.estimated).length;
    lines.push(items.length
      ? `Data: ${items.length} ${layer.name.toLowerCase()} from ${src.provider}, ${src.freshnessLabel ?? "time unknown"}${estimated ? `; ${estimated} positions are calculated, not observed` : ""}.`
      : `Data: ${layer.name} is on but has nothing to show (${src.freshnessLabel ?? src.status}).`);
  }
  if (state.illustrative) lines.push(`Illustrative: ${IMAGERY.traffic.name}. ${IMAGERY.traffic.confidenceNote}.`);
  if (imagery.problem) lines.push(`Problem: ${imagery.problem}.`);
  if (imagery.mode === "observed") lines.push("The picture is evenly lit: each place was photographed in its own daytime. No picture here is live.");
  else lines.push(view && view.altitudeKm < 7000
    ? "Up close the ground is lit evenly so it can be read at night; from further out, day and night follow the real Sun. No picture here is live."
    : "Day and night follow the real position of the Sun. No picture here is live.");
  return lines.join("\n");
}
