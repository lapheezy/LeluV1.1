#!/usr/bin/env node
/**
 * Build-time ONLY. Writes tests/fixtures/astro/swiss-houses-reference.json: Ascendant, Midheaven and
 * the twelve Placidus cusps from the Swiss Ephemeris (swetest) for fixed places and instants.
 * Swiss Ephemeris is AGPL, so it is used here only as an external reference tool; none of its code
 * ships in LÉLU — only the numbers it printed are kept.
 *
 * Build swetest once (pyswisseph's sdist carries the C sources):
 *   pip download pyswisseph --no-deps --no-binary :all: && tar xzf pyswisseph-VERSION.tar.gz
 *   cd pyswisseph-VERSION/libswe && gcc -O2 -o swetest swetest.c sweph.c swephlib.c swemmoon.c swemplan.c \
 *       swehouse.c swejpl.c swedate.c swehel.c swecl.c -lm -ldl
 *   SWETEST=/path/to/swetest node scripts/astro/make-swiss-house-reference.mjs
 */
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SWETEST = process.env.SWETEST;
if (!SWETEST) throw new Error("set SWETEST to the swetest binary");
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/astro/swiss-houses-reference.json");

const places = [
  ["London", 51.5074, -0.1278], ["New York", 40.7128, -74.006], ["Lagos", 6.5244, 3.3792],
  ["Sydney", -33.8688, 151.2093], ["Tokyo", 35.6762, 139.6503], ["Reykjavik", 64.1466, -21.9426],
  ["Quito", -0.1807, -78.4678], ["Johannesburg", -26.2041, 28.0473], ["Anchorage", 61.2181, -149.9003],
  ["Buenos Aires", -34.6037, -58.3816], ["Mumbai", 19.076, 72.8777], ["Tromso", 69.6492, 18.9553],
];
const instants = ["2026-12-26T12:00:00Z", "2026-12-26T00:00:00Z", "2026-12-26T06:17:00Z", "2026-12-26T18:43:00Z",
  "1990-06-15T03:30:00Z", "2000-01-01T12:00:00Z", "1975-03-21T09:05:00Z", "2031-08-02T21:40:00Z"];

// Hourly rising-sign series (24 hours of 26 Dec 2026 + a night in June) for two places.
const hourly = [];
for (const place of [places[0], places[2], places[3]]) for (const day of ["2026-12-26", "2026-06-21"]) for (let h = 0; h < 24; h++) hourly.push([place, `${day}T${String(h).padStart(2, "0")}:00:00Z`]);

const rows = [];
const jobs = [
  ...places.flatMap((p) => instants.map((iso) => [p, iso])),
  ...hourly,
];
{
  for (const [[name, lat, lon], iso] of jobs) {
    const d = new Date(iso);
    const date = `${d.getUTCDate()}.${d.getUTCMonth() + 1}.${d.getUTCFullYear()}`;
    const time = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}:00`;
    const out = execFileSync(SWETEST, [`-b${date}`, `-ut${time}`, `-house${lon},${lat},P`, "-emos", "-p0", "-fPl", "-head"], { encoding: "utf8" });
    const num = (label) => Number(out.split("\n").find((l) => l.startsWith(label))?.split(/\s+/).pop());
    const cusps = Array.from({ length: 12 }, (_, i) => Number(out.split("\n").find((l) => new RegExp(`^house\\s+${i + 1}\\s`).test(l))?.split(/\s+/).pop()));
    rows.push({ place: name, lat, lon, iso, asc: num("Ascendant"), mc: num("MC"), armc: num("ARMC"), cusps });
  }
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ source: "Swiss Ephemeris 2.10 swetest, Placidus (P), Moshier mode (-emos)", rows }));
console.log("wrote", rows.length, "rows to", OUT);
