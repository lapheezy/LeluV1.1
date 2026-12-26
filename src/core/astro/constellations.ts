/**
 * The zodiac's real star constellations at their true ecliptic positions TODAY.
 *
 * Stars are Hipparcos positions (J2000 RA/Dec) bundled by scripts/astro/build-zodiac-constellations.mjs.
 * Here they are rotated to the true ecliptic of the date with the same IAU 2006 precession + nutation
 * the planets use, so a star's longitude is comparable to a planet's. Because of precession the
 * constellations have slid about 24–25° from the tropical signs; that is the real sky, not a bug.
 */
import * as A from "astronomy-engine";
import data from "../../app/scene/genesis/cosmos/zodiacConstellations.json";
import { norm360 } from "./ephemeris";

export interface ConstellationStar { lon: number; lat: number; mag: number; name?: string }
export interface ConstellationShape {
  id: string;
  name: string;
  /** the tropical sign index (0 = Aries) with the same name; −1 for Ophiuchus */
  tropicalSign: number;
  stars: ConstellationStar[];
  /** line paths as ecliptic [lon, lat] degrees of date */
  lines: Array<Array<[number, number]>>;
  /** mean ecliptic longitude of the figure's stars (circular mean), the label anchor */
  centerLon: number;
  centerLat: number;
}

interface Raw {
  id: string; name: string; tropicalSign: number;
  stars: Array<{ ra: number; dec: number; mag: number; name?: string }>;
  lines: Array<Array<[number, number]>>;
}

const RAD = Math.PI / 180;

function toEcliptic(raDeg: number, decDeg: number, rot: A.RotationMatrix): [number, number] {
  const ra = raDeg * RAD, dec = decDeg * RAD;
  const v = new A.Vector(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec), A.MakeTime(new Date()));
  const e = A.RotateVector(rot, v);
  const s = A.SphereFromVector(e);
  return [norm360(s.lon), s.lat];
}

export function zodiacConstellations(date: Date): ConstellationShape[] {
  const rot = A.Rotation_EQJ_ECT(date);
  return (data.constellations as Raw[]).map((c) => {
    const stars = c.stars.map((s) => {
      const [lon, lat] = toEcliptic(s.ra, s.dec, rot);
      return { lon, lat, mag: s.mag, ...(s.name ? { name: s.name } : {}) };
    });
    const lines = c.lines.map((p) => p.map(([ra, dec]) => toEcliptic(ra, dec, rot)));
    const pts = lines.flat();
    const x = pts.reduce((a, [l]) => a + Math.cos(l * RAD), 0);
    const y = pts.reduce((a, [l]) => a + Math.sin(l * RAD), 0);
    const centerLat = pts.reduce((a, [, b]) => a + b, 0) / pts.length;
    return { id: c.id, name: c.name, tropicalSign: c.tropicalSign, stars, lines, centerLon: norm360(Math.atan2(y, x) / RAD), centerLat };
  });
}
