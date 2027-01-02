/**
 * Round 14: how long LÉLU takes to start, the way a person starts her: a FRESH browser every time, a production build,
 * the iPhone 16e profile. mobile.mjs startup opens its pages one after another in one browser, and there the software
 * graphics process is still finishing the page before; that wait then counts against the next start.
 * Prints every run, with the share of the processor the host took (stealPct) and the share left idle. The limit is 4 s until the chat box is there (median), without a world and with one remembered.
 * Cloud browser with software graphics, never an iPhone. Run it alone.
 *   LELU_BASE=http://127.0.0.1:3000/ node scripts/environment/startup14.mjs [runs] [world]
 */
import { readFileSync } from "node:fs";
import { BASE, choose, closeControls, launch, open } from "./lib.mjs";
const runs = Number(process.argv[2] ?? 5), world = process.argv[3] ?? "ocean", LIMIT = 4000;
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
/** [stolen by the host, idle, all] processor ticks */
const cpu = () => { const v = readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1, 9).map(Number); return [v[7], v[3], v.reduce((a, x) => a + x, 0)]; };
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); if (!ok) failed++; };
const first = await launch(), one = await open(first);
await choose(one.page, world); await closeControls(one.page); await one.page.waitForTimeout(6000);
const saved = await one.context.storageState({ indexedDB: true });
await first.close();
async function start(storageState) {
  const b = await launch();
  try {
    const o = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, storageState }), p = await o.newPage(), c0 = cpu(), t0 = Date.now();
    await p.goto(BASE, { waitUntil: "commit" });
    await p.waitForSelector(".ccx textarea", { timeout: 60000, state: "attached" });
    const chatMs = Date.now() - t0, c1 = cpu(), part = (i) => Math.round((100 * (c1[i] - c0[i])) / Math.max(1, c1[2] - c0[2]));
    const paintMs = await p.evaluate(() => Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1));
    let worldMs = null;
    if (storageState) { await p.waitForFunction(() => document.querySelector(".cosmos-theme canvas")?.dataset.galaxy?.endsWith(":1.00"), null, { timeout: 60000 }).catch(() => {}); worldMs = Date.now() - t0; }
    return { paintMs, chatMs, worldMs, stealPct: part(0), idlePct: part(1) };
  } finally { await b.close(); }
}
const plain = [], dressed = [];
for (let i = 0; i < runs; i++) { for (const [n, a, st] of [["no world", plain], [`${world} remembered`, dressed, saved]]) { a.push(await start(st)); console.log(n, JSON.stringify(a.at(-1))); } }
for (const [n, a] of [["without a world", plain], [`with ${world} remembered`, dressed]]) check(`the chat box is there in under 4 s ${n}`, med(a.map((x) => x.chatMs)) < LIMIT, `median ${med(a.map((x) => x.chatMs))} ms, first paint ${med(a.map((x) => x.paintMs))} ms${a[0].worldMs ? `, world drawn ${med(a.map((x) => x.worldMs))} ms` : ""}`);
process.exit(failed ? 1 : 0);
