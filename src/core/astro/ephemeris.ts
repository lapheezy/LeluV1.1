/**
 * LÉLU — real ephemeris, angles and houses.
 *
 * Bodies come from the free MIT `astronomy-engine` package (VSOP87 planets, truncated ELP/MPP02
 * Moon, numerically-integrated Pluto). It runs fully offline in the browser — no API, no network.
 * Everything here is TROPICAL, APPARENT, geocentric, referred to the TRUE equinox and ecliptic of
 * the date (what an astrologer's chart and JPL Horizons quantity 31 call "ecliptic of date").
 *
 * The angles (Ascendant, Midheaven) and Placidus houses are our own code. They use true local
 * sidereal time (GAST from IAU 2006 precession + nutation, plus east longitude) and the true
 * obliquity of the date — NOT a mean-time or fixed-obliquity shortcut.
 *
 * Measured accuracy against JPL Horizons (DE441) and the Swiss Ephemeris lives in
 * tests/astro-ephemeris.test.ts and scripts/astro/measure-accuracy.ts.
 */
import * as A from "astronomy-engine";

export type BodyId =
  | "sun" | "moon" | "mercury" | "venus" | "mars"
  | "jupiter" | "saturn" | "uranus" | "neptune" | "pluto";

export const BODY_IDS: readonly BodyId[] = [
  "sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto",
];

export const BODY_META: Record<BodyId, { name: string; symbol: string; engine: A.Body }> = {
  sun: { name: "Sun", symbol: "☉", engine: A.Body.Sun },
  moon: { name: "Moon", symbol: "☽", engine: A.Body.Moon },
  mercury: { name: "Mercury", symbol: "☿", engine: A.Body.Mercury },
  venus: { name: "Venus", symbol: "♀", engine: A.Body.Venus },
  mars: { name: "Mars", symbol: "♂", engine: A.Body.Mars },
  jupiter: { name: "Jupiter", symbol: "♃", engine: A.Body.Jupiter },
  saturn: { name: "Saturn", symbol: "♄", engine: A.Body.Saturn },
  uranus: { name: "Uranus", symbol: "⛢", engine: A.Body.Uranus },
  neptune: { name: "Neptune", symbol: "♆", engine: A.Body.Neptune },
  pluto: { name: "Pluto", symbol: "♇", engine: A.Body.Pluto },
};

export const SIGN_NAMES = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
] as const;
export const SIGN_SYMBOLS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"] as const;

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Signed shortest difference a − b, in (−180, 180]. */
export function angleDiff(a: number, b: number): number {
  const d = norm360(a - b);
  return d > 180 ? d - 360 : d;
}

export interface SignPosition {
  /** 0 = Aries … 11 = Pisces */
  signIndex: number;
  sign: string;
  symbol: string;
  /** whole degrees within the sign, 0–29 */
  degree: number;
  /** whole arcminutes, 0–59 */
  minutes: number;
  /** arcseconds within the minute, 0–59 (truncated, never rounded up into the next minute) */
  seconds: number;
}

/** Truncating split so 29°59'59.9" never shows as 30°00' (which would be the next sign). */
export function toSignPosition(longitude: number): SignPosition {
  const total = Math.floor(norm360(longitude) * 3600 + 1e-6); // arcseconds, tolerant of 1e-6" noise
  const wrapped = total % (360 * 3600);
  const signIndex = Math.floor(wrapped / (30 * 3600));
  const inSign = wrapped - signIndex * 30 * 3600;
  return {
    signIndex,
    sign: SIGN_NAMES[signIndex],
    symbol: SIGN_SYMBOLS[signIndex],
    degree: Math.floor(inSign / 3600),
    minutes: Math.floor((inSign % 3600) / 60),
    seconds: inSign % 60,
  };
}

/** "17° Virgo 07′" (minutes truncated, so it changes exactly when the true minute changes). */
export function formatLongitude(longitude: number, withSeconds = false): string {
  const p = toSignPosition(longitude);
  const mm = String(p.minutes).padStart(2, "0");
  const base = `${p.degree}° ${p.sign} ${mm}′`;
  return withSeconds ? `${base} ${String(p.seconds).padStart(2, "0")}″` : base;
}

export interface BodyPosition {
  id: BodyId;
  name: string;
  symbol: string;
  /** apparent geocentric ecliptic longitude of date, degrees 0–360 */
  longitude: number;
  /** apparent geocentric ecliptic latitude of date, degrees */
  latitude: number;
  /** distance from Earth, AU */
  distance: number;
  /** longitude speed, degrees/day (negative = retrograde) */
  speed: number;
  retrograde: boolean;
  position: SignPosition;
}

/** Apparent geocentric longitude/latitude/distance of date. */
export function apparentEcliptic(
  id: BodyId,
  date: Date,
): { lon: number; lat: number; dist: number } {
  const body = BODY_META[id].engine;
  const eqj = A.GeoVector(body, date, true);
  const ect = A.RotateVector(A.Rotation_EQJ_ECT(date), eqj);
  const s = A.SphereFromVector(ect);
  return { lon: norm360(s.lon), lat: s.lat, dist: s.dist };
}

export function bodyPosition(id: BodyId, date: Date): BodyPosition {
  const here = apparentEcliptic(id, date);
  // Central difference over ±6 h: smooth, and exact enough to flip retrograde at the right hour.
  const h = 6 * 3600 * 1000;
  const before = apparentEcliptic(id, new Date(date.getTime() - h)).lon;
  const after = apparentEcliptic(id, new Date(date.getTime() + h)).lon;
  const speed = angleDiff(after, before) / 0.5;
  return {
    id,
    name: BODY_META[id].name,
    symbol: BODY_META[id].symbol,
    longitude: here.lon,
    latitude: here.lat,
    distance: here.dist,
    speed,
    retrograde: speed < 0,
    position: toSignPosition(here.lon),
  };
}

export function allBodies(date: Date): BodyPosition[] {
  return BODY_IDS.map((id) => bodyPosition(id, date));
}

// ───────────────────────── angles & houses ─────────────────────────

export interface Angles {
  /** Greenwich apparent sidereal time, degrees */
  gast: number;
  /** local apparent sidereal time = RAMC, degrees */
  lst: number;
  /** true obliquity of the ecliptic of date, degrees */
  obliquity: number;
  ascendant: number;
  midheaven: number;
  descendant: number;
  imumCoeli: number;
}

/**
 * Ascendant and Midheaven for an observer.
 * @param latitude  geodetic degrees, north positive
 * @param longitude degrees, EAST positive
 */
export function computeAngles(date: Date, latitude: number, longitude: number): Angles {
  const gast = A.SiderealTime(date) * 15; // hours → degrees
  const lst = norm360(gast + longitude);
  const eps = A.e_tilt(A.MakeTime(date)).tobl;
  const ramc = lst * RAD;
  const e = eps * RAD;
  const phi = latitude * RAD;

  const mc = norm360(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(e)) * DEG);
  // Swiss Ephemeris / Meeus formula; the atan2 quadrant already puts the Ascendant on the
  // eastern horizon.
  let asc = norm360(
    Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(e) + Math.tan(phi) * Math.sin(e))) * DEG,
  );
  // The east point of the ecliptic must be above the horizon side of the MC: asc is within
  // 180° east of mc. If it landed on the wrong side (can only happen numerically at the poles)
  // flip it.
  if (angleDiff(asc, mc) < 0) asc = norm360(asc + 180);
  return {
    gast: norm360(gast),
    lst,
    obliquity: eps,
    ascendant: asc,
    midheaven: mc,
    descendant: norm360(asc + 180),
    imumCoeli: norm360(mc + 180),
  };
}

export type HouseSystem = "placidus" | "porphyry" | "whole-sign";

export interface Houses {
  system: HouseSystem;
  /** why a requested system was replaced, if it was */
  note?: string;
  /** 12 cusps, index 0 = house 1 */
  cusps: number[];
}

function eclipticLonFromRA(raDeg: number, eps: number): number {
  return norm360(Math.atan2(Math.sin(raDeg * RAD), Math.cos(raDeg * RAD) * Math.cos(eps * RAD)) * DEG);
}

/**
 * One Placidus intermediate cusp. `frac` is the fraction of the (diurnal or nocturnal) semi-arc,
 * `diurnal` selects which arc, `offset` the RA offset from RAMC (0 for houses 11/12, 180 for 2/3).
 * Returns null when the cusp's declination is circumpolar at this latitude.
 */
function placidusCusp(
  ramc: number, eps: number, lat: number, frac: number, house: 11 | 12 | 2 | 3,
): number | null {
  const tanPhi = Math.tan(lat * RAD);
  let lon = eclipticLonFromRA(ramc + (house === 11 || house === 12 ? 30 : 150), eps);
  for (let i = 0; i < 60; i++) {
    const dec = Math.asin(Math.sin(eps * RAD) * Math.sin(lon * RAD));
    const x = -tanPhi * Math.tan(dec);
    if (x <= -1 || x >= 1) return null; // circumpolar: Placidus does not exist here
    const dsa = Math.acos(x) * DEG; // diurnal semi-arc
    const nsa = 180 - dsa;
    let ra: number;
    if (house === 11 || house === 12) ra = ramc + dsa * frac;
    else ra = ramc + dsa + nsa * frac; // houses 2 and 3 lie below the horizon, after the Ascendant
    const next = eclipticLonFromRA(ra, eps);
    if (Math.abs(angleDiff(next, lon)) < 1e-9) return next;
    lon = next;
  }
  return lon;
}

export function computeHouses(
  angles: Angles, latitude: number, requested: HouseSystem = "placidus",
): Houses {
  const { ascendant: asc, midheaven: mc, lst: ramc, obliquity: eps } = angles;

  if (requested === "whole-sign") {
    const start = Math.floor(asc / 30) * 30;
    return { system: "whole-sign", cusps: Array.from({ length: 12 }, (_, i) => norm360(start + i * 30)) };
  }

  if (requested === "placidus") {
    const c11 = placidusCusp(ramc, eps, latitude, 1 / 3, 11);
    const c12 = placidusCusp(ramc, eps, latitude, 2 / 3, 12);
    const c2 = placidusCusp(ramc, eps, latitude, 1 / 3, 2);
    const c3 = placidusCusp(ramc, eps, latitude, 2 / 3, 3);
    if (c11 !== null && c12 !== null && c2 !== null && c3 !== null) {
      return {
        system: "placidus",
        cusps: [
          asc, c2, c3, norm360(mc + 180),
          norm360(c11 + 180), norm360(c12 + 180),
          norm360(asc + 180), norm360(c2 + 180), norm360(c3 + 180),
          mc, c11, c12,
        ],
      };
    }
  }

  // Porphyry: trisect each quadrant of the ecliptic between the angles. Defined everywhere.
  const span1 = norm360(asc - mc); // MC → Ascendant (houses 10–12) and IC → Descendant
  const span2 = norm360(norm360(mc + 180) - asc); // Ascendant → IC (houses 1–3) and Descendant → MC
  return {
    system: "porphyry",
    note: requested === "placidus" ? "Placidus is undefined at this latitude/date; Porphyry used." : undefined,
    cusps: [
      asc,
      norm360(asc + span2 / 3),
      norm360(asc + (2 * span2) / 3),
      norm360(mc + 180),
      norm360(mc + 180 + span1 / 3),
      norm360(mc + 180 + (2 * span1) / 3),
      norm360(asc + 180),
      norm360(asc + 180 + span2 / 3),
      norm360(asc + 180 + (2 * span2) / 3),
      mc,
      norm360(mc + span1 / 3),
      norm360(mc + (2 * span1) / 3),
    ],
  };
}

/** 1–12: the house containing `longitude` given 12 ordered cusps. */
export function houseOf(longitude: number, cusps: number[]): number {
  const lon = norm360(longitude);
  for (let i = 0; i < 12; i++) {
    const start = cusps[i];
    const span = norm360(cusps[(i + 1) % 12] - start);
    if (norm360(lon - start) < span) return i + 1;
  }
  return 1;
}

// ───────────────────────── aspects ─────────────────────────

export type AspectType = "conjunction" | "sextile" | "square" | "trine" | "opposition";
const ASPECTS: Array<{ type: AspectType; angle: number; orb: number }> = [
  { type: "conjunction", angle: 0, orb: 8 },
  { type: "sextile", angle: 60, orb: 5 },
  { type: "square", angle: 90, orb: 7 },
  { type: "trine", angle: 120, orb: 7 },
  { type: "opposition", angle: 180, orb: 8 },
];

export interface TransitAspect {
  transit: BodyId;
  natal: BodyId;
  type: AspectType;
  /** distance from exactness, degrees */
  orb: number;
  applying: boolean;
}

/** Transiting body → natal body aspects. `applying` uses the transit's own speed. */
export function transitAspects(transits: BodyPosition[], natal: BodyPosition[]): TransitAspect[] {
  const out: TransitAspect[] = [];
  for (const t of transits) {
    for (const n of natal) {
      const sep = Math.abs(angleDiff(t.longitude, n.longitude));
      for (const a of ASPECTS) {
        const orb = Math.abs(sep - a.angle);
        if (orb <= a.orb) {
          // Applying when the signed offset to exactness is shrinking.
          const signed = angleDiff(t.longitude, n.longitude);
          const target = signed >= 0 ? a.angle : -a.angle;
          const applying = (target - signed) * t.speed > 0;
          out.push({ transit: t.id, natal: n.id, type: a.type, orb, applying });
          break;
        }
      }
    }
  }
  return out.sort((x, y) => x.orb - y.orb);
}

// ───────────────────────── whole-sky snapshot ─────────────────────────

export interface SkySnapshot {
  at: number; // ms epoch
  observer: { latitude: number; longitude: number } | null;
  bodies: BodyPosition[];
  angles: Angles | null;
  houses: Houses | null;
  ascendant: SignPosition | null;
  midheaven: SignPosition | null;
}

export function skySnapshot(
  date: Date, observer: { latitude: number; longitude: number } | null,
): SkySnapshot {
  const bodies = allBodies(date);
  if (!observer) {
    return { at: date.getTime(), observer: null, bodies, angles: null, houses: null, ascendant: null, midheaven: null };
  }
  const angles = computeAngles(date, observer.latitude, observer.longitude);
  const houses = computeHouses(angles, observer.latitude);
  return {
    at: date.getTime(),
    observer,
    bodies,
    angles,
    houses,
    ascendant: toSignPosition(angles.ascendant),
    midheaven: toSignPosition(angles.midheaven),
  };
}
