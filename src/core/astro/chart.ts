/**
 * A chart for anyone, from whatever they know about their birth.
 *
 * Built on the one ephemeris (tropical zodiac, Placidus houses with its polar fallback). What this file
 * adds is honesty about missing data: with no birth time there is no rising sign, and with no place the
 * time cannot be turned into an instant. Instead of guessing, the chart carries the whole window of
 * instants the birth could have been, and a sign is stated only if it is the same across that window.
 *
 * Nothing here knows who the person is, and nothing falls back to anybody else's chart.
 */
import * as A from "astronomy-engine";
import {
  allBodies, angleDiff, formatLongitude, houseOf, norm360, toSignPosition, transitAspects, BODY_IDS,
  type AspectType, type BodyId, type BodyPosition, type HouseSystem,
} from "./ephemeris";
import { beforeStandardTime, civilToUtc, natalChart, type NatalSettings } from "./natal";
import { SIGNS, POINTS, type Element, type Modality, type PointId } from "./knowledge";

export interface BirthPlace { label: string; latitude: number; longitude: number; timeZone: string }

export interface BirthData {
  /** YYYY-MM-DD, as the calendar read where the person was born */
  date: string;
  /** HH:MM, 24-hour, as the clock read there; null when unknown */
  time: string | null;
  place: BirthPlace | null;
  /** Place as the person said it, kept when it could not be found on the map. */
  placeText?: string;
}

export interface Placement {
  id: PointId;
  name: string;
  longitude: number;
  sign: string;
  /** e.g. "20° Taurus 03′"; null when only the sign is known */
  position: string | null;
  house: number | null;
  retrograde: boolean;
  /** Set when the birth window crosses a sign boundary: every sign it could be. */
  possibleSigns: string[] | null;
}

export interface ChartAspect { a: PointId; b: PointId; type: AspectType; orb: number }

export interface PersonChart {
  person: string;
  birth: BirthData;
  /** The instant used for the positions: the birth itself, or the middle of the window. */
  at: Date;
  /** "exact": date, time and place. "day": no time. "zone": a time, but no place to say which clock. */
  precision: "exact" | "day" | "zone";
  placements: Placement[];
  ascendant: Placement | null;
  midheaven: Placement | null;
  houseSystem: HouseSystem | null;
  houseCusps: number[] | null;
  aspects: ChartAspect[];
  elements: Record<Element, number>;
  modalities: Record<Modality, number>;
  /** What the person still has to tell her for the parts that are absent. */
  missing: Array<"time" | "place">;
  notes: string[];
  bodies: BodyPosition[];
}

/**
 * Mean lunar node (Meeus, Astronomical Algorithms 47.7): where the Moon's average orbit crosses the ecliptic
 * going north. Checked against the Swiss Ephemeris mean node in tests/astro-people.test.ts.
 */
export function meanNorthNode(at: Date): number {
  const t = A.MakeTime(at).tt / 36525;
  return norm360(125.0445479 - 1934.1362891 * t + 0.0020754 * t * t + (t * t * t) / 467441 - (t * t * t * t) / 60616000);
}

const HOUR = 3_600_000;

/** Every instant the birth could have been, given what is known. */
export function birthWindow(birth: BirthData): { from: Date; to: Date } {
  if (birth.time && birth.place) {
    const at = natalInstant(birth, birth.time, birth.place);
    return { from: at, to: at };
  }
  if (birth.place) {
    const from = civilToUtc(birth.date, "00:00", birth.place.timeZone);
    return { from, to: new Date(from.getTime() + 24 * HOUR - 60_000) };
  }
  // No place: civil clocks run from UTC−12 to UTC+14.
  const start = Date.parse(`${birth.date}T${birth.time ?? "00:00"}:00Z`);
  const end = Date.parse(`${birth.date}T${birth.time ?? "23:59"}:00Z`);
  return { from: new Date(start - 14 * HOUR), to: new Date(end + 12 * HOUR) };
}

function settingsFor(person: string, birth: BirthData, time: string, place: BirthPlace): NatalSettings {
  return { name: person, date: birth.date, time, place: place.label, latitude: place.latitude, longitude: place.longitude, timeZone: place.timeZone };
}
function natalInstant(birth: BirthData, time: string, place: BirthPlace): Date {
  return natalChart(settingsFor("", birth, time, place)).at;
}

const isDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

export function validateBirth(birth: BirthData, now = new Date()): string | null {
  if (!isDate(birth.date)) return "That birth date does not exist.";
  if (Date.parse(`${birth.date}T00:00:00Z`) > now.getTime() + 24 * HOUR) return "That birth date is in the future.";
  if (birth.time !== null && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(birth.time)) return "That birth time does not exist.";
  return null;
}

/** Aspects inside one set of bodies, with the orbs the ephemeris already uses. */
export function aspectsWithin(bodies: BodyPosition[]): ChartAspect[] {
  return transitAspects(bodies, bodies)
    .filter((x) => BODY_IDS.indexOf(x.transit) < BODY_IDS.indexOf(x.natal))
    .map((x) => ({ a: x.transit, b: x.natal, type: x.type, orb: x.orb }));
}

/** Aspects between two people's charts: a's planet to b's planet. */
export function aspectsBetween(a: PersonChart, b: PersonChart): ChartAspect[] {
  return transitAspects(a.bodies, b.bodies).map((x) => ({ a: x.transit, b: x.natal, type: x.type, orb: x.orb }));
}

export function computeChart(person: string, birth: BirthData): PersonChart {
  const error = validateBirth(birth);
  if (error) throw new Error(error);

  const window = birthWindow(birth);
  const exact = birth.time && birth.place ? natalChart(settingsFor(person, birth, birth.time, birth.place)) : null;
  const at = exact ? exact.at : new Date((window.from.getTime() + window.to.getTime()) / 2);
  const bodies = exact ? exact.bodies : allBodies(at);
  const first = exact ? null : allBodies(window.from);
  const last = exact ? null : allBodies(window.to);

  const place = (id: PointId, longitude: number, retrograde: boolean, ends: [number, number] | null): Placement => {
    const sign = toSignPosition(longitude).sign;
    const seen = ends ? [...new Set([toSignPosition(ends[0]).sign, sign, toSignPosition(ends[1]).sign])] : [sign];
    return {
      id, name: POINTS[id].name, longitude, sign,
      position: exact ? formatLongitude(longitude) : null,
      house: exact ? houseOf(longitude, exact.houses.cusps) : null,
      retrograde,
      possibleSigns: seen.length > 1 ? seen : null,
    };
  };

  const placements = bodies.map((b, i) =>
    place(b.id, b.longitude, b.retrograde, first && last ? [first[i].longitude, last[i].longitude] : null));
  const node = meanNorthNode(at);
  const nodeEnds: [number, number] | null = exact ? null : [meanNorthNode(window.from), meanNorthNode(window.to)];
  placements.push(place("northNode", node, true, nodeEnds));
  placements.push(place("southNode", norm360(node + 180), true, nodeEnds && [norm360(nodeEnds[0] + 180), norm360(nodeEnds[1] + 180)]));

  const elements: Record<Element, number> = { fire: 0, earth: 0, air: 0, water: 0 };
  const modalities: Record<Modality, number> = { cardinal: 0, fixed: 0, mutable: 0 };
  for (const p of placements.slice(0, BODY_IDS.length)) {
    if (p.possibleSigns) continue;
    const sign = SIGNS[toSignPosition(p.longitude).signIndex];
    elements[sign.element] += 1;
    modalities[sign.modality] += 1;
  }

  // Without an exact instant, keep only aspects that hold across the whole window.
  let aspects = aspectsWithin(bodies);
  if (first && last) {
    const key = (x: ChartAspect) => `${x.a}|${x.b}|${x.type}`;
    const atStart = new Set(aspectsWithin(first).map(key));
    const atEnd = new Set(aspectsWithin(last).map(key));
    aspects = aspects.filter((x) => atStart.has(key(x)) && atEnd.has(key(x)));
  }

  const notes: string[] = [];
  if (exact?.houses.note) notes.push(exact.houses.note);
  if (birth.time && birth.place && beforeStandardTime(birth.date, birth.time, birth.place.timeZone)) {
    notes.push("Born before standard time zones there, so the clock time was read as local mean time.");
  }

  const angle = (id: "ascendant" | "midheaven"): Placement | null => exact && {
    ...place(id, exact.angles[id], false, null),
    house: id === "ascendant" ? 1 : 10,
  };

  return {
    person, birth, at,
    precision: exact ? "exact" : birth.time ? "zone" : "day",
    placements,
    ascendant: angle("ascendant"),
    midheaven: angle("midheaven"),
    houseSystem: exact?.houses.system ?? null,
    houseCusps: exact?.houses.cusps ?? null,
    aspects, elements, modalities,
    missing: [...(birth.time ? [] : ["time" as const]), ...(birth.place ? [] : ["place" as const])],
    notes, bodies,
  };
}

export const placementOf = (chart: PersonChart, id: PointId): Placement | null =>
  id === "ascendant" ? chart.ascendant : id === "midheaven" ? chart.midheaven : chart.placements.find((p) => p.id === id) ?? null;

/** The strongest element and modality, or null when nothing stands out (a tie at the top). */
export function dominant<T extends string>(counts: Record<T, number>): T | null {
  const sorted = (Object.entries(counts) as Array<[T, number]>).sort((x, y) => y[1] - x[1]);
  return sorted[0][1] > sorted[1][1] && sorted[0][1] >= 4 ? sorted[0][0] : null;
}

/** Angle from the Sun to the Moon, 0–360: 0 new, 180 full. */
export const moonAge = (bodies: BodyPosition[]): number => {
  const lon = (id: BodyId) => bodies.find((b) => b.id === id)!.longitude;
  return norm360(angleDiff(lon("moon"), lon("sun")));
};
