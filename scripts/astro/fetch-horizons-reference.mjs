#!/usr/bin/env node
/**
 * Build-time ONLY. Fetches apparent geocentric ecliptic longitudes (true equinox of date, i.e.
 * Horizons quantity 31 "ObsEcLon") from NASA/JPL Horizons (DE441) for the ten LÉLU bodies at a fixed
 * set of instants, and writes tests/fixtures/astro/horizons-reference.json.
 * The app never calls Horizons at runtime. Run again only to refresh the committed fixture.
 *
 *   node scripts/astro/fetch-horizons-reference.mjs
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/astro/horizons-reference.json");
const BODIES = { sun: "10", moon: "301", mercury: "199", venus: "299", mars: "499",
  jupiter: "599", saturn: "699", uranus: "799", neptune: "899", pluto: "999" };

// Deterministic spread of instants, 1960–2060, plus the present decade densely.
let seed = 20261226;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const jds = [];
const J = (iso) => Date.parse(iso) / 86400000 + 2440587.5;
for (let i = 0; i < 40; i++) jds.push(J("1960-01-01T00:00:00Z") + rnd() * (J("2060-01-01T00:00:00Z") - J("1960-01-01T00:00:00Z")));
for (let i = 0; i < 20; i++) jds.push(J("2024-01-01T00:00:00Z") + rnd() * (J("2028-01-01T00:00:00Z") - J("2024-01-01T00:00:00Z")));
jds.push(J("2000-01-01T12:00:00Z"), J("2026-12-26T12:00:00Z"), J("1990-06-15T03:30:00Z"));
const times = jds.map((v) => Number(v.toFixed(6))).sort((a, b) => a - b);

const result = { source: "NASA/JPL Horizons API, DE441, QUANTITIES=31 (apparent ecliptic lon/lat, true equinox of date)",
  fetchedAt: new Date().toISOString(), samples: {} };
for (const [id, cmd] of Object.entries(BODIES)) {
  const params = new URLSearchParams({
    format: "text", COMMAND: `'${cmd}'`, OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'OBSERVER'",
    CENTER: "'500@399'", TLIST: times.map((t) => `'${t}'`).join(" "), QUANTITIES: "'31'", ANG_FORMAT: "'DEG'", CAL_FORMAT: "'JD'",
  });
  const res = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${params}`);
  const text = await res.text();
  const body = text.split("$$SOE")[1]?.split("$$EOE")[0];
  if (!body) throw new Error(`${id}: no data\n${text.slice(0, 600)}`);
  const rows = body.trim().split("\n").map((l) => l.trim().split(/\s+/).map(Number));
  // columns: JD, [flags...], lon, lat — take the last two numbers, and the first as the JD.
  result.samples[id] = rows.map((r) => ({ jd: r[0], lon: r[r.length - 2], lat: r[r.length - 1] }));
  if (result.samples[id].length !== times.length) throw new Error(`${id}: ${rows.length} rows for ${times.length} times`);
  console.log(id, rows.length, "rows");
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(result));
console.log("wrote", OUT);
