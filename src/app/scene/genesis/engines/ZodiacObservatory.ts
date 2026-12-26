/**
 * ==========================================================
 * LÉLUVERSE — ZODIAC OBSERVATORY
 *
 * Sign table and the observatory facade. All astronomy is in src/core/astro/ephemeris.ts:
 * real apparent positions (astronomy-engine, within an arcminute of JPL Horizons), true
 * sidereal time, Ascendant/Midheaven and Placidus houses (checked against the Swiss
 * Ephemeris). There is no simplified model left in this file.
 * ==========================================================
 */

import {
  formatLongitude, houseOf, skySnapshot, toSignPosition,
  type BodyPosition, type HouseSystem,
} from "../../../../core/astro/ephemeris";

export interface ZodiacSign {
  name: string;
  symbol: string;
  element: 'fire' | 'earth' | 'air' | 'water';
  quality: 'cardinal' | 'fixed' | 'mutable';
  startDegree: number;
  endDegree: number;
}

// The 12 zodiac signs
export const ZODIAC_SIGNS: ZodiacSign[] = [
  { name: 'Aries', symbol: '♈', element: 'fire', quality: 'cardinal', startDegree: 0, endDegree: 30 },
  { name: 'Taurus', symbol: '♉', element: 'earth', quality: 'fixed', startDegree: 30, endDegree: 60 },
  { name: 'Gemini', symbol: '♊', element: 'air', quality: 'mutable', startDegree: 60, endDegree: 90 },
  { name: 'Cancer', symbol: '♋', element: 'water', quality: 'cardinal', startDegree: 90, endDegree: 120 },
  { name: 'Leo', symbol: '♌', element: 'fire', quality: 'fixed', startDegree: 120, endDegree: 150 },
  { name: 'Virgo', symbol: '♍', element: 'earth', quality: 'mutable', startDegree: 150, endDegree: 180 },
  { name: 'Libra', symbol: '♎', element: 'air', quality: 'cardinal', startDegree: 180, endDegree: 210 },
  { name: 'Scorpio', symbol: '♏', element: 'water', quality: 'fixed', startDegree: 210, endDegree: 240 },
  { name: 'Sagittarius', symbol: '♐', element: 'fire', quality: 'mutable', startDegree: 240, endDegree: 270 },
  { name: 'Capricorn', symbol: '♑', element: 'earth', quality: 'cardinal', startDegree: 270, endDegree: 300 },
  { name: 'Aquarius', symbol: '♒', element: 'air', quality: 'fixed', startDegree: 300, endDegree: 330 },
  { name: 'Pisces', symbol: '♓', element: 'water', quality: 'mutable', startDegree: 330, endDegree: 360 },
];

export interface PlanetaryBody {
  id: string;
  name: string;
  symbol: string;
  /** apparent ecliptic longitude of date, degrees */
  longitude: number;
  latitude: number;
  /** AU from Earth */
  distance: number;
  /** degrees/day, negative = retrograde */
  speed: number;
  retrograde: boolean;
  sign: ZodiacSign;
  signDegree: number;
  signMinutes: number;
  house: number | null;
}

export interface HouseCusp {
  houseNumber: number;
  sign: ZodiacSign;
  /** ecliptic longitude of the cusp */
  degree: number;
  signDegree: number;
  signMinutes: number;
}

export interface TransitState {
  timestamp: Date;
  observer: { latitude: number; longitude: number } | null;
  planetaryPositions: PlanetaryBody[];
  houseSystem: HouseSystem | null;
  houseCusps: HouseCusp[];
  ascendant: ZodiacSign | null;
  midheaven: ZodiacSign | null;
}

function toBody(b: BodyPosition, cusps: number[] | null): PlanetaryBody {
  return {
    id: b.id, name: b.name, symbol: b.symbol, longitude: b.longitude, latitude: b.latitude,
    distance: b.distance, speed: b.speed, retrograde: b.retrograde,
    sign: ZODIAC_SIGNS[b.position.signIndex], signDegree: b.position.degree, signMinutes: b.position.minutes,
    house: cusps ? houseOf(b.longitude, cusps) : null,
  };
}

/**
 * Facade over src/core/astro/ephemeris.ts. Positions are real and apparent; the Ascendant, Midheaven and
 * Placidus houses use true local sidereal time for the observer you give it. With no observer there are no
 * angles or houses — it never assumes a city.
 */
export default class ZodiacObservatory {
  private observer: { latitude: number; longitude: number } | null = null;
  private time = new Date();
  private live = true;

  setObserver(latitude: number, longitude: number): void { this.observer = { latitude, longitude }; }
  clearObserver(): void { this.observer = null; }
  setTime(date: Date): void { this.live = false; this.time = date; }
  returnToNow(): void { this.live = true; }
  isLiveMode(): boolean { return this.live; }
  getTimestamp(): Date { return this.live ? new Date() : new Date(this.time); }

  getCurrentTransits(): TransitState {
    const timestamp = this.getTimestamp();
    const snap = skySnapshot(timestamp, this.observer);
    const cusps = snap.houses?.cusps ?? null;
    return {
      timestamp,
      observer: this.observer,
      planetaryPositions: snap.bodies.map((b) => toBody(b, cusps)),
      houseSystem: snap.houses?.system ?? null,
      houseCusps: (cusps ?? []).map((c, i) => {
        const p = toSignPosition(c);
        return { houseNumber: i + 1, sign: ZODIAC_SIGNS[p.signIndex], degree: c, signDegree: p.degree, signMinutes: p.minutes };
      }),
      ascendant: snap.ascendant ? ZODIAC_SIGNS[snap.ascendant.signIndex] : null,
      midheaven: snap.midheaven ? ZODIAC_SIGNS[snap.midheaven.signIndex] : null,
    };
  }

  getSummary(): string {
    const t = this.getCurrentTransits();
    return t.planetaryPositions
      .map((b) => `${b.symbol} ${b.name} ${formatLongitude(b.longitude)}${b.retrograde ? " (R)" : ""}`)
      .join("\n");
  }
}
