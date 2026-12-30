/**
 * LIVE verification of the API-ecosystem sources: real network calls
 * through the real provider classes and the real catalog parser.
 *
 *   npx tsx scripts/verify-api-ecosystem-live.ts [out.json]
 *
 * Every row says whether it reached the service. Nothing is mocked here;
 * the offline (fixture) checks are tests/api-ecosystem.test.ts.
 */
import { writeFileSync } from "node:fs";
import { DictionaryProvider, FrankfurterProvider, OpenLibraryProvider, UsgsEarthquakeProvider } from "../src/providers/ReferenceProviders.ts";
import { parsePublicApis, filterDiscovered } from "../src/core/apiEcosystem/PublicApisParser.ts";
import { safeFetch } from "../plugins/safeFetch.ts";
import { PUBLIC_APIS_URL } from "../plugins/sourceCatalogApi.ts";

type Row = { check: string; live: true; ok: boolean; refusedHere?: true; latencyMs: number; detail: string };
const rows: Row[] = [];

/**
 * Some services refuse whole hosting networks, GitHub's included. That is not a
 * fault in LÉLU, but her own bad request would look the same. So a failure is
 * put to the service again as a plain request that shares none of her code:
 * refused as well → this machine is refused, and the row says so; answered →
 * the fault is hers and the check fails.
 */
async function refusesThisMachine(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    await response.body?.cancel();
    return response.status === 403 || response.status === 429 || response.status >= 500 ? `HTTP ${response.status}` : null;
  } catch (error) {
    return error instanceof Error ? error.name : "no connection";
  }
}

async function run(check: string, control: string, fn: () => Promise<string>) {
  const started = Date.now();
  try {
    const detail = await fn();
    rows.push({ check, live: true, ok: true, latencyMs: Date.now() - started, detail });
  } catch (error) {
    const latencyMs = Date.now() - started;
    const detail = error instanceof Error ? error.message : String(error);
    const refused = await refusesThisMachine(control);
    rows.push({ check, live: true, ok: false, ...(refused ? { refusedHere: true as const } : {}), latencyMs, detail: refused ? `${detail} — NOT VERIFIED: a plain request is refused too (${refused})` : detail });
  }
}

const first = async (p: { search: (q: string) => Promise<Array<{ title: string; content: string }>> }, q: string) => {
  const results = await p.search(q);
  if (results.length === 0) throw new Error(`0 results for "${q}"`);
  return `${results.length} result(s); first: ${results[0].title} — ${results[0].content.slice(0, 140)}`;
};

await run("dictionary: define serendipity", "https://api.dictionaryapi.dev/api/v2/entries/en/hello", () => first(new DictionaryProvider(), "define serendipity"));
await run("openlibrary: books by Octavia Butler", "https://openlibrary.org/search.json?q=dune&limit=1", () => first(new OpenLibraryProvider(), "books by Octavia Butler"));
await run("frankfurter: convert 100 USD to EUR", "https://api.frankfurter.dev/v1/latest", () => first(new FrankfurterProvider(), "convert 100 USD to EUR"));
await run("usgs: recent earthquakes", "https://earthquake.usgs.gov/fdsnws/event/1/version", () => first(new UsgsEarthquakeProvider(), "recent earthquakes"));
await run("discovery: public-apis README via safeFetch + parser", PUBLIC_APIS_URL, async () => {
  const page = await safeFetch(PUBLIC_APIS_URL, { maxBytes: 1_000_000 });
  const apis = parsePublicApis(page.body);
  const open = filterDiscovered(apis, { freeOpen: true, limit: 100 });
  const known = apis.filter((a) => a.knownAs).map((a) => `${a.name}→${a.knownAs}`);
  return `${page.bytes} bytes; ${apis.length} APIs in ${new Set(apis.map((a) => a.category)).size} categories; ` +
    `${open.length}+ key-less HTTPS+CORS; matched to catalog: ${known.slice(0, 12).join(", ")}`;
});

const report = { ranAt: new Date().toISOString(), node: process.version, rows };
console.log(JSON.stringify(report, null, 2));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n");
const refused = rows.filter((r) => r.refusedHere);
for (const row of refused) console.log(`${process.env.GITHUB_ACTIONS ? "::warning::" : "WARNING "}${row.check}: ${row.detail}`);
// Most of them must really have answered, or nothing was verified at all.
process.exitCode = rows.every((r) => r.ok || r.refusedHere) && refused.length * 2 < rows.length ? 0 : 1;
