/**
 * Natal data and the observer's place — entered by the user, stored on the device, never invented.
 *
 * Birth time is civil time at the birthplace, so it is stored with that place's IANA time zone and
 * converted with the zone's historical offsets (Intl handles DST and past rule changes).
 */
import type { BodyPosition, Angles, Houses } from "./ephemeris";
import { allBodies, computeAngles, computeHouses, houseOf } from "./ephemeris";

export interface NatalSettings {
  name?: string;
  /** YYYY-MM-DD, civil date at the birthplace */
  date: string;
  /** HH:MM, 24-hour civil time at the birthplace */
  time: string;
  /** free-text place, kept for display */
  place: string;
  latitude: number;
  /** east positive */
  longitude: number;
  /** IANA zone of the birthplace, e.g. "Africa/Lagos" */
  timeZone: string;
}

export interface ObserverPlace {
  label: string;
  latitude: number;
  longitude: number;
  source: "device" | "entered" | "birthplace";
}

export const NATAL_KEY = "lelu.natal.v1";
export const OBSERVER_KEY = "lelu.observer.v1";

/**
 * Heru's birth data, given on 2026-12-26. 19:45 in Miami on 23 Oct 1996 is Eastern Daylight Time
 * (UTC−4), so the birth instant is 23:45 UT. It is the default chart until another is entered.
 */
export const HERU_NATAL: NatalSettings = {
  name: "Heru",
  date: "1996-10-23",
  time: "19:45",
  place: "Miami, Florida, United States",
  latitude: 25.7617,
  longitude: -80.1918,
  timeZone: "America/New_York",
};

/** Tampa, Florida: where Heru usually is, the default place for the live rising sign. */
export const TAMPA_PLACE: ObserverPlace = {
  label: "Tampa, Florida, United States",
  latitude: 27.9506,
  longitude: -82.4572,
  source: "entered",
};

type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const store = (): KV | null => {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
};

/** Offset (ms) of `timeZone` from UTC at the UTC instant `utcMs`. */
export function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const v: Record<string, number> = {};
  for (const p of parts) if (p.type !== "literal") v[p.type] = Number(p.value);
  const asUtc = Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * Civil time in a zone → UTC instant. Two passes settle the offset at the corrected instant, which is
 * right everywhere except inside the repeated hour at a DST end (the offset in force at the first pass
 * is used there) and inside the skipped hour at a DST start (resolved forward).
 */
export function civilToUtc(date: string, time: string, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const naive = Date.UTC(y, mo - 1, d, h, mi, 0);
  const first = naive - zoneOffsetMs(naive, timeZone);
  return new Date(naive - zoneOffsetMs(first, timeZone));
}

export function validateNatal(n: Partial<NatalSettings>): string | null {
  if (!n.date || !/^\d{4}-\d{2}-\d{2}$/.test(n.date)) return "Birth date is needed (YYYY-MM-DD).";
  if (!n.time || !/^\d{2}:\d{2}$/.test(n.time)) return "Birth time is needed (HH:MM, 24-hour).";
  if (!n.place || !n.place.trim()) return "Birth place is needed.";
  if (typeof n.latitude !== "number" || !(n.latitude >= -90 && n.latitude <= 90)) return "Latitude must be between −90 and 90.";
  if (typeof n.longitude !== "number" || !(n.longitude >= -180 && n.longitude <= 180)) return "Longitude must be between −180 and 180.";
  if (!n.timeZone) return "Time zone is needed.";
  try { new Intl.DateTimeFormat("en-US", { timeZone: n.timeZone }); } catch { return "Time zone is not a valid IANA name."; }
  const when = civilToUtc(n.date, n.time, n.timeZone);
  if (Number.isNaN(when.getTime())) return "That date and time do not exist.";
  return null;
}

export function loadNatal(kv: KV | null = store()): NatalSettings | null {
  try {
    const raw = kv?.getItem(NATAL_KEY);
    if (!raw) return { ...HERU_NATAL };
    const n = JSON.parse(raw) as NatalSettings;
    return validateNatal(n) ? { ...HERU_NATAL } : n;
  } catch { return { ...HERU_NATAL }; }
}
export function saveNatal(n: NatalSettings, kv: KV | null = store()): void {
  const err = validateNatal(n);
  if (err) throw new Error(err);
  kv?.setItem(NATAL_KEY, JSON.stringify(n));
}
export function clearNatal(kv: KV | null = store()): void { kv?.removeItem(NATAL_KEY); }

export function loadObserver(kv: KV | null = store()): ObserverPlace | null {
  try {
    const raw = kv?.getItem(OBSERVER_KEY);
    if (!raw) return { ...TAMPA_PLACE };
    const o = JSON.parse(raw) as ObserverPlace;
    return Number.isFinite(o.latitude) && Number.isFinite(o.longitude) ? o : { ...TAMPA_PLACE };
  } catch { return { ...TAMPA_PLACE }; }
}
export function saveObserver(o: ObserverPlace, kv: KV | null = store()): void {
  kv?.setItem(OBSERVER_KEY, JSON.stringify(o));
}
export function clearObserver(kv: KV | null = store()): void { kv?.removeItem(OBSERVER_KEY); }

export interface NatalChart {
  settings: NatalSettings;
  at: Date;
  bodies: BodyPosition[];
  angles: Angles;
  houses: Houses;
  houseOfBody: Record<string, number>;
}

/**
 * True when the date is older than standard time in that zone. The time-zone database then only knows the
 * mean time of the zone's own city (all of Germany gets Berlin's), while the clock on the wall followed the
 * local sun.
 */
export function beforeStandardTime(date: string, time: string, timeZone: string): boolean {
  const lmt = zoneOffsetMs(Date.UTC(1800, 0, 1), timeZone);
  return zoneOffsetMs(civilToUtc(date, time, timeZone).getTime(), timeZone) === lmt && lmt % (15 * 60_000) !== 0;
}

/** The UTC instant of a birth. Before standard time, civil time is local mean time: 4 minutes per degree. */
export function birthInstant(n: Pick<NatalSettings, "date" | "time" | "timeZone" | "longitude">): Date {
  if (!beforeStandardTime(n.date, n.time, n.timeZone)) return civilToUtc(n.date, n.time, n.timeZone);
  return new Date(Date.parse(`${n.date}T${n.time}:00Z`) - Math.round(n.longitude * 240) * 1000);
}

export function natalChart(settings: NatalSettings): NatalChart {
  const at = birthInstant(settings);
  const bodies = allBodies(at);
  const angles = computeAngles(at, settings.latitude, settings.longitude);
  const houses = computeHouses(angles, settings.latitude);
  const houseOfBody: Record<string, number> = {};
  for (const b of bodies) houseOfBody[b.id] = houseOf(b.longitude, houses.cusps);
  return { settings, at, bodies, angles, houses, houseOfBody };
}
