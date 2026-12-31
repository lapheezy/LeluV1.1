/**
 * Asks LELU for themes in the real chat, with no model: she proposes, the person approves; a stop needs no approval.
 *   node scripts/environment/ask-themes.mjs [phone|desktop]
 */
import { launch, open, shot, state } from "./lib.mjs";
const device = process.argv[2] ?? "phone", b = await launch();
let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const live = (page) => page.evaluate(async () => { const { default: O } = await import("/src/core/interface/InterfaceOrchestrator.ts"); const v = O.getInstance().view(), l = v.live; return { cosmos: l.environment?.id ?? null, browsers: l.browserEnvironment?.id ?? null, show: l.show, pending: v.pending.length }; });
const until = async (page, f, ms = 45000) => { for (const t0 = Date.now(); ; await page.waitForTimeout(150)) { const l = { ...(await live(page)), ...(await state(page)) }; if (f(l)) return l; if (Date.now() - t0 > ms) throw new Error(`waited: ${JSON.stringify(l)}`); } };
const say = async (page, text) => { await page.fill(".ccx textarea, .ccx input:not([type=file])", text); await page.evaluate(() => document.querySelector(".ccx-send").click()); };
const approve = async (page) => { const k = page.locator("[data-lelu-consent] button[data-tone=\"primary\"]").first(); await k.waitFor({ state: "attached", timeout: 15000 }); await k.evaluate((e) => e.click()); };
try {
  const { page, errors } = await open(b, { desktop: device === "desktop" });
  await say(page, "Volcano cosmos with crystal browsers");
  let l = await until(page, (x) => x.pending === 1 && !x.running && x.shown?.startsWith("volcano"));
  check("shown as a preview, nothing stored", l.cosmos === null && l.browsers === null);
  await page.waitForTimeout(600); await shot(page, `r2-ask-pair-${device}`);
  await approve(page); l = await until(page, (x) => x.pending === 0 && x.cosmos === "volcano");
  check("approved: the pair is stored", l.browsers === "crystal");
  await say(page, "Cycle through all the themes every 300 seconds with quick transitions");
  await until(page, (x) => x.pending === 1); await approve(page); l = await until(page, (x) => x.pending === 0 && x.show.cosmos === "cycle");
  check("approved: a cycle, its pace and the transition time", l.show.browsers === "cycle" && l.show.everySeconds === 300 && l.show.transitionSeconds === 1.2, JSON.stringify(l.show));
  await say(page, "Stop the cycle"); l = await until(page, (x) => x.show.cosmos === "fixed");
  check("stopped at once, the look stays", l.show.browsers === "fixed" && l.cosmos === "volcano" && l.browsers === "crystal");
  check("no page errors", !errors.length, errors.join(" | "));
} catch (e) { console.log(`FAIL ${e.message}`); await b.contexts()[0]?.pages()[0]?.screenshot({ path: "/tmp/m47/fail.png" }).catch(() => {}); failed++; }
await b.close(); process.exit(failed ? 1 : 0);
