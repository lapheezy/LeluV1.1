/**
 * LÉLU — call every tool she has, for real, through her own dispatcher.
 *
 *   npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs scripts/proof/tools-sweep.mts <base-url> <out.json> [shard/of]
 *
 * Arguments are made from each tool's own schema. A tool may work, or refuse with a reason (a missing
 * key, an approval, an input that does not exist): both are right answers. Throwing, hanging past its
 * time or answering with nothing is a fault. Run it against a server WITHOUT provider keys, so nothing is spent.
 */
import { writeFileSync } from "node:fs";

const BASE = process.argv[2] ?? "http://127.0.0.1:4173";
const OUT = process.argv[3] ?? "tools.json";
const [SHARD, SHARDS] = (process.argv[4] ?? "1/1").split("/").map(Number);
const LIMIT_MS = 25_000;

// In the app a path like /api/x belongs to the page's own server; Node needs the address.
const real = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  real(typeof input === "string" && input.startsWith("/") ? `${BASE}${input}` : input, init)) as typeof fetch;

const loose: string[] = [];
process.on("unhandledRejection", (e) => void loose.push(String((e as Error)?.message ?? e).slice(0, 200)));
process.on("uncaughtException", (e) => void loose.push(String(e?.message ?? e).slice(0, 200)));

const D = await import("../../src/core/tools/ToolDispatcher.ts");
const Registry = (await import("../../src/core/tools/ToolRegistry.ts")).default;
const { default: Bootstrap } = await import("../../src/core/Bootstrap.ts");
await Bootstrap.getInstance().start();
// Tool packs register one by one after the first screen; her own report says when they are all in.
const bootT0 = Date.now();
// Bootstrap keeps the first PENDING placeholder and appends each real status
// after it, so the current state is the LAST step with that name, not the first.
const stepOf = (name: string) => (Bootstrap.getInstance().lastReport?.steps ?? []).filter((x) => x.step === name).at(-1);
while (!["DONE", "FAILED"].includes(stepOf("services")?.status ?? "") && Date.now() - bootT0 < 60_000) await new Promise((r) => setTimeout(r, 100));
let services = stepOf("services")?.status ?? "TIMEOUT";
let servicesDetail = stepOf("services")?.detail ?? "";
if (services === "FAILED") {
  // In Node there is no `window`: the browser-only service core stops before the tool registrars run.
  // The real browser run of the same commit registers 287 tools / 254 executors (proved with Preview).
  // Load the same registrars, in the same order, so every pack is represented here too.
  const S = await import("../../src/core/StartupDeferred.ts");
  let failed = 0;
  for (const key of S.REGISTRAR_KEYS) {
    try { const fn = await S.loadRegistrar(key); await fn(); }
    catch (e) { failed += 1; console.error(`registrar ${key} failed: ${(e as Error)?.message ?? e}`); }
  }
  services = failed ? "REGISTRARS FAILED" : "REGISTRARS LOADED";
  servicesDetail = `Node has no window; deferred service core said: ${servicesDetail}. Loaded ${S.REGISTRAR_KEYS.length - failed}/${S.REGISTRAR_KEYS.length} registrars directly.`;
}
console.log(`services: ${services} after ${Date.now() - bootT0} ms — ${servicesDetail.slice(0, 200)}`);
console.log(`${Registry.getInstance().all().length} tools registered, ${D.executableToolIds().length} with an executor`);

type Schema = { type?: string | string[]; enum?: unknown[]; properties?: Record<string, Schema>; required?: string[]; items?: Schema; minimum?: number; default?: unknown };
const WORDS: Record<string, unknown> = { url: "https://example.com/", query: "ocean tides", path: "README.md", file: "README.md", prompt: "a small blue sphere", title: "Audit probe", name: "Audit probe", text: "audit probe", content: "audit probe", goal: "audit probe", objective: "Say what two plus two is", expression: "2+2", code: "1+1", place: "Tampa", latitude: 27.95, longitude: -82.45, lat: 27.95, lon: -82.45, kind: undefined };
function sample(schema: Schema | undefined, name = ""): unknown {
  if (!schema) return "audit probe";
  if (schema.default !== undefined) return schema.default;
  if (schema.enum?.length) return schema.enum[0];
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (type === "object") return Object.fromEntries((schema.required ?? []).map((k) => [k, sample(schema.properties?.[k], k)]));
  if (type === "array") return [sample(schema.items, name.replace(/s$/, ""))];
  if (WORDS[name] !== undefined && (type === typeof WORDS[name] || !type)) return WORDS[name];
  if (type === "number" || type === "integer") return Math.max(1, schema.minimum ?? 1);
  if (type === "boolean") return false;
  return `audit-probe`;
}

const ids = D.executableToolIds();
const registry = Registry.getInstance();
type Row = { id: string; registered: boolean; verdict: string; ms: number; args: unknown; said: string };
const rows: Row[] = [];
const queue = ids.filter((_, i) => i % SHARDS === SHARD - 1);
async function callOne(id: string): Promise<void> {
  const args = sample({ type: "object", ...(D.executorParameters(id) as Schema) }) as Record<string, unknown>;
  const t0 = performance.now();
  let verdict: string;
  let said = "";
  try {
    const result = await Promise.race([
      D.dispatchToolCall({ id: `audit-${id}`, name: D.toolNameForModel(id), arguments: args } as never, `audit-${id}`),
      new Promise<null>((r) => setTimeout(() => r(null), LIMIT_MS)),
    ]);
    if (result === null) verdict = "HUNG";
    else {
      said = String(result.content ?? "");
      if (/^There is no tool named/.test(said)) verdict = "NOT REACHABLE";
      else verdict = result.ok ? "worked" : !said.trim() ? "EMPTY" : "refused with a reason";
    }
  } catch (e) {
    verdict = "THREW";
    said = (e as Error)?.stack ?? String(e);
  }
  rows.push({ id, registered: Boolean(registry.get(id)), verdict, ms: Math.round(performance.now() - t0), args, said: said.slice(0, 260) });
}
await Promise.all(Array.from({ length: 6 }, async () => { for (let id = queue.shift(); id; id = queue.shift()) await callOne(id); }));
if (loose.length) rows.push({ id: "(errors nobody caught)", registered: false, verdict: "LOOSE", ms: 0, args: null, said: loose.join(" | ").slice(0, 2000) });
writeFileSync(OUT, JSON.stringify(rows, null, 1));
const count: Record<string, number> = {};
for (const r of rows) count[r.verdict] = (count[r.verdict] ?? 0) + 1;
console.log(JSON.stringify(count));
process.exit(rows.some((r) => /HUNG|THREW|EMPTY|LOOSE|NOT REACHABLE/.test(r.verdict)) ? 1 : 0);
