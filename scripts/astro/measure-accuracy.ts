/**
 * Measures src/core/astro/ephemeris.ts against the committed JPL Horizons fixture
 * (tests/fixtures/astro/horizons-reference.json). Prints per-body error in arcseconds.
 *   npx tsx scripts/astro/measure-accuracy.ts
 */
import { readFileSync } from "node:fs";
import { BODY_IDS, apparentEcliptic, angleDiff, computeAngles, computeHouses } from "../../src/core/astro/ephemeris";

export interface Row { jd: number; lon: number; lat: number }
export function loadReference(): { samples: Record<string, Row[]>; source: string } {
  return JSON.parse(readFileSync(new URL("../../tests/fixtures/astro/horizons-reference.json", import.meta.url), "utf8"));
}
export const jdToDate = (jd: number) => new Date((jd - 2440587.5) * 86400000);

export function measure() {
  const ref = loadReference();
  const out: Record<string, { n: number; maxLonArcsec: number; rmsLonArcsec: number; maxLatArcsec: number; worstJd: number }> = {};
  for (const id of BODY_IDS) {
    let max = 0, sumSq = 0, maxLat = 0, worst = 0;
    const rows = ref.samples[id];
    for (const r of rows) {
      const p = apparentEcliptic(id, jdToDate(r.jd));
      const e = Math.abs(angleDiff(p.lon, r.lon)) * 3600;
      const eLat = Math.abs(p.lat - r.lat) * 3600;
      sumSq += e * e;
      if (e > max) { max = e; worst = r.jd; }
      if (eLat > maxLat) maxLat = eLat;
    }
    out[id] = { n: rows.length, maxLonArcsec: max, rmsLonArcsec: Math.sqrt(sumSq / rows.length), maxLatArcsec: maxLat, worstJd: worst };
  }
  return out;
}

export function measureAngles() {
  const { rows } = JSON.parse(readFileSync(new URL("../../tests/fixtures/astro/swiss-houses-reference.json", import.meta.url), "utf8"));
  let asc = 0, mc = 0, cusp = 0, n = 0, nCusp = 0, porphyry = 0;
  for (const r of rows) {
    const a = computeAngles(new Date(r.iso), r.lat, r.lon);
    asc = Math.max(asc, Math.abs(angleDiff(a.ascendant, r.asc)) * 3600);
    mc = Math.max(mc, Math.abs(angleDiff(a.midheaven, r.mc)) * 3600);
    const h = computeHouses(a, r.lat);
    n++;
    if (h.system !== "placidus") { porphyry++; continue; }
    nCusp++;
    h.cusps.forEach((c, i) => { cusp = Math.max(cusp, Math.abs(angleDiff(c, r.cusps[i])) * 3600); });
  }
  return { n, nCusp, porphyryFallbacks: porphyry, maxAscArcsec: asc, maxMcArcsec: mc, maxCuspArcsec: cusp };
}

if (process.argv[1]?.endsWith("measure-accuracy.ts")) {
  const m = measure();
  console.log("body      n   max lon err   rms lon err   max lat err   (arcsec; 60″ = 1′)");
  for (const [id, v] of Object.entries(m)) {
    console.log(`${id.padEnd(8)} ${String(v.n).padStart(3)}  ${v.maxLonArcsec.toFixed(2).padStart(9)}″  ${v.rmsLonArcsec.toFixed(2).padStart(9)}″  ${v.maxLatArcsec.toFixed(2).padStart(9)}″   worst JD ${v.worstJd}`);
  }
  const m2 = measureAngles();
  console.log(`\nAngles/houses vs Swiss Ephemeris, ${m2.n} place×instant cases (${m2.nCusp} Placidus, ${m2.porphyryFallbacks} polar fallbacks):`);
  console.log(`  Ascendant max error ${m2.maxAscArcsec.toFixed(2)}″, Midheaven max error ${m2.maxMcArcsec.toFixed(2)}″, Placidus cusps max error ${m2.maxCuspArcsec.toFixed(2)}″`);
}
