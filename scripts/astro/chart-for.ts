/**
 * Read a chart for anyone, exactly as LÉLU computes it for a conversation. Offline: coordinates and zone are given.
 *
 *   npx tsx --tsconfig tsconfig.test.json scripts/astro/chart-for.ts 1988-05-14 23:40 -23.5475 -46.6361 America/Sao_Paulo "São Paulo"
 *   npx tsx --tsconfig tsconfig.test.json scripts/astro/chart-for.ts 1988-05-14          (date only)
 */
import { computeChart, validateBirth } from "../../src/core/astro/chart";
import { placementFact, readChart } from "../../src/core/astro/reading";

const [date, time, lat, lon, timeZone, label] = process.argv.slice(2);
const birth = { date: date ?? "", time: time ?? null, place: timeZone ? { label: label ?? timeZone, latitude: Number(lat), longitude: Number(lon), timeZone } : null };
const problem = validateBirth(birth);
if (problem) { console.error(problem); process.exit(1); }
const chart = computeChart("this person", birth);
console.log(`${chart.precision === "exact" ? chart.at.toISOString() : "approximate"} | missing: ${chart.missing.join(", ") || "nothing"} | houses: ${chart.houseSystem ?? "none"}`);
for (const p of [...chart.placements, chart.ascendant, chart.midheaven]) if (p) console.log(`  ${placementFact(p)}`);
for (const i of readChart(chart).slice(0, 10)) console.log(`- ${i.text} [${i.because.join("; ")}]`);
