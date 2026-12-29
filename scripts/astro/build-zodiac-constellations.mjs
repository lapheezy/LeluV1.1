#!/usr/bin/env node
/**
 * Build-time ONLY. Extracts the twelve zodiac constellations (plus Ophiuchus, which the ecliptic also
 * crosses) from the d3-celestial data set (Hipparcos positions, J2000, BSD-3-Clause, github.com/ofrohn/d3-celestial)
 * into a small bundled JSON: src/app/scene/genesis/cosmos/zodiacConstellations.json.
 * Positions are kept as J2000 RA/Dec in degrees; the app rotates them to the ecliptic OF DATE at runtime,
 * so the constellations sit at their true ecliptic longitude and latitude today.
 *
 *   node scripts/astro/build-zodiac-constellations.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/";
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../../src/app/scene/genesis/cosmos/zodiacConstellations.json");
const get = async (f) => (await fetch(BASE + f)).json();

const WANT = [
  ["Psc", "Pisces", 11], ["Ari", "Aries", 0], ["Tau", "Taurus", 1], ["Gem", "Gemini", 2], ["Cnc", "Cancer", 3],
  ["Leo", "Leo", 4], ["Vir", "Virgo", 5], ["Lib", "Libra", 6], ["Sco", "Scorpius", 7], ["Oph", "Ophiuchus", -1],
  ["Sgr", "Sagittarius", 8], ["Cap", "Capricornus", 9], ["Aqr", "Aquarius", 10],
];
const [lines, stars, names] = await Promise.all([get("constellations.lines.json"), get("stars.6.json"), get("starnames.json")]);
const ra = (lon) => Math.round(((lon + 360) % 360) * 1e4) / 1e4;
const r4 = (v) => Math.round(v * 1e4) / 1e4;

const out = [];
for (const [id, name, tropicalSign] of WANT) {
  const f = lines.features.find((x) => x.id === id);
  if (!f) throw new Error("no lines for " + id);
  const segs = f.geometry.coordinates.map((s) => s.map(([lon, dec]) => [ra(lon), r4(dec)]));
  // stars of this constellation: brighter than 5.0, plus every star the lines pass through (within 0.01°)
  const onLine = (lon, lat) => segs.some((s) => s.some(([a, d]) => Math.abs(a - ra(lon)) < 0.01 && Math.abs(d - lat) < 0.01));
  const members = [];
  for (const s of stars.features) {
    const info = names[s.id];
    if (!info || info.c !== id) continue;
    const [lon, lat] = s.geometry.coordinates;
    const mag = s.properties.mag;
    if (mag > 5.0 && !onLine(lon, lat)) continue;
    members.push({ ra: ra(lon), dec: r4(lat), mag, ...(info.name ? { name: info.name } : {}) });
  }
  members.sort((a, b) => a.mag - b.mag);
  out.push({ id, name, tropicalSign, stars: members, lines: segs });
  console.log(id.padEnd(4), name.padEnd(12), members.length, "stars", segs.length, "line paths", members.filter((m) => m.name).map((m) => m.name).slice(0, 3).join(","));
}
writeFileSync(OUT, JSON.stringify({ source: "d3-celestial (Hipparcos, J2000), BSD-3-Clause", constellations: out }));
console.log("wrote", OUT);
