/**
 * Demonstration E, the part this machine can show. A phone-sized page with touch, drawn by a SOFTWARE rasteriser:
 * times are honest only against each other (with an environment / without one), never as an iPhone's speed.
 *   node scripts/environment/mobile.mjs startup            against a production build (LELU_BASE)
 *   node scripts/environment/mobile.mjs memory [rounds]    changes worlds again and again and counts what stays
 *   node scripts/environment/mobile.mjs touch [ids…]       size of every control, sideways overflow, chat in reach
 *   node scripts/environment/mobile.mjs calm               prefers-reduced-motion
 */
import { BASE, choose, closeControls, enter, launch, open, settled, shot, state } from "./lib.mjs";
const [part = "startup", ...rest] = process.argv.slice(2);
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); if (!ok) failed++; };
const b = await launch();
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
/** Counts what is really handed to the graphics card, by wrapping the calls that do it. */
const countTextures = () => {
  const P = WebGL2RenderingContext.prototype, live = (window.__tex = new Map()), bound = new WeakMap(), units = new WeakMap();
  window.__draws = 0;
  const unit = (g) => units.get(g) ?? 0, wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { f(this, a); return o.apply(this, a); }; };
  wrap("activeTexture", (g, [u]) => units.set(g, u));
  wrap("bindTexture", (g, [, t]) => { const m = bound.get(g) ?? new Map(); m.set(unit(g), t); bound.set(g, m); });
  const put = (g, w, h) => { const t = bound.get(g)?.get(unit(g)); if (t && w > 0) { const was = live.get(t); if (!was || was[0] * was[1] < w * h) live.set(t, [w, h]); } };
  wrap("texStorage2D", (g, [, , , w, h]) => put(g, w, h));
  wrap("texImage2D", (g, a) => (a.length >= 9 ? put(g, a[3], a[4]) : put(g, a[5]?.width ?? 0, a[5]?.height ?? 0)));
  wrap("deleteTexture", (g, [t]) => live.delete(t));
};
const textures = (page) => page.evaluate(() => { const a = [...window.__tex.values()]; return { count: a.length, MB: +(a.reduce((n, [w, h]) => n + w * h * 4, 0) / 1048576).toFixed(1), largest: a.sort((x, y) => y[0] * y[1] - x[0] * x[1])[0]?.join("x") }; });
try {
  if (part === "startup") {
    // One run warms the server; then each case three times, in a fresh browser context each time.
    const { page, context } = await open(b);
    await choose(page, "ocean"); await closeControls(page); await page.waitForTimeout(6000);
    const saved = await context.storageState({ indexedDB: true });
    check("the choice is stored for the next start", JSON.stringify(saved).includes("ocean"));
    await context.close();
    const measure = async (storageState) => {
      const o = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, storageState }), p = await o.newPage();
      let bytes = 0; const late = [];
      p.on("response", async (r) => { const n = +(r.headers()["content-length"] ?? 0); bytes += n; late.push([r.url().split("/").pop().slice(0, 40), n]); });
      const t0 = Date.now();
      await p.goto(BASE, { waitUntil: "commit" });
      await p.waitForSelector(".ccx textarea", { timeout: 60000, state: "attached" });
      const chat = Date.now() - t0, atChat = bytes;
      const paint = await p.evaluate(() => Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1));
      let world = null;
      if (storageState) { await p.waitForFunction(() => document.querySelector(".cosmos-theme canvas")?.dataset.galaxy?.endsWith(":1.00"), null, { timeout: 60000 }).catch(() => {}); world = Date.now() - t0; }
      const env = await p.evaluate(() => document.documentElement.getAttribute("data-lelu-environment"));
      await o.close();
      return { paint, chat, world, atChatKB: Math.round(atChat / 1024), totalKB: Math.round(bytes / 1024), env };
    };
    const plain = [], dressed = [];
    for (let i = 0; i < 3; i++) { plain.push(await measure(undefined)); dressed.push(await measure(saved)); }
    const row = (n, a) => console.log(`${n}: first paint ${med(a.map((x) => x.paint))} ms, chat box there ${med(a.map((x) => x.chat))} ms, world drawn ${a[0].world ? med(a.map((x) => x.world)) : "-"} ms, ${med(a.map((x) => x.atChatKB))} KB by then, ${med(a.map((x) => x.totalKB))} KB in all, environment ${a[0].env}`);
    row("no environment ", plain); row("Ocean remembered", dressed);
    check("the remembered world comes back by itself", dressed.every((x) => x.env === "ocean"));
    check("the chat box does not wait for the world", med(dressed.map((x) => x.chat)) < med(dressed.map((x) => x.world)));
    check("a remembered world delays the chat box by less than half a second", med(dressed.map((x) => x.chat)) - med(plain.map((x) => x.chat)) < 500, `${med(dressed.map((x) => x.chat)) - med(plain.map((x) => x.chat))} ms`);
  } else if (part === "memory") {
    const { page, context } = await open(b, {});
    await page.addInitScript(countTextures); await page.reload({ waitUntil: "domcontentloaded" }); await enter(page);
    const cdp = await context.newCDPSession(page), heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); return +((await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576).toFixed(1); };
    const seen = [], names = ["ocean", "forest", "crystal"];
    for (let r = 0; r < +(rest[0] ?? 3); r++) for (const id of names) {
      const t = Date.now(); await choose(page, id); await settled(page, id); const ms = Date.now() - t;
      await page.waitForTimeout(1200);
      const row = { round: r + 1, id, changeMs: ms, heapMB: await heap(), ...(await textures(page)), canvases: await page.evaluate(() => document.querySelectorAll("canvas").length), tier: (await state(page)).tier, frameMs: (await state(page)).ms };
      seen.push(row); console.log(JSON.stringify(row));
    }
    const of = (id) => seen.filter((x) => x.id === id), first = of("ocean")[1] ?? of("ocean")[0], last = of("ocean").at(-1);
    check("no canvas is left behind", last.canvases <= first.canvases, `${first.canvases} then ${last.canvases}`);
    check("textures do not pile up", last.MB <= first.MB * 1.1 + 1, `${first.MB} MB then ${last.MB} MB`);
    check("memory does not pile up", last.heapMB <= first.heapMB * 1.15 + 5, `${first.heapMB} MB then ${last.heapMB} MB`);
  } else if (part === "touch") {
    const { page } = await open(b);
    for (const id of rest.length ? rest : ["ocean", "forest", "flower", "crystal", "circuit", "doodle"]) {
      await choose(page, id); await closeControls(page); await settled(page, id);
      const r = await page.evaluate(() => {
        const small = [...document.querySelectorAll("button, a, input, textarea, select")].filter((e) => { const q = e.getBoundingClientRect(); return e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) && q.width && q.right > 0 && q.left < innerWidth && q.top < innerHeight && q.bottom > 0 && Math.min(q.width, q.height) < 32 && e.matches(".ccx *, [data-notice-tray] *, [data-interface-bar] *, .lbr *"); }).map((e) => `${e.className || e.tagName} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
        const t = document.querySelector(".ccx-bar textarea"), q = t.getBoundingClientRect(), hit = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2);
        return { small, wide: document.documentElement.scrollWidth - innerWidth, chat: t === hit || t.contains(hit), font: parseFloat(getComputedStyle(t).fontSize) };
      });
      check(`${id}: controls are finger-sized, nothing slides sideways, the chat box is in reach`, !r.small.length && r.wide <= 0 && r.chat && r.font >= 16, JSON.stringify(r));
    }
  } else {
    const { page, errors } = await open(b, { reducedMotion: "reduce" });
    await choose(page, "ocean"); await settled(page, "ocean");
    const t = Date.now(); await choose(page, "crystal"); await settled(page, "crystal");
    const h = await page.evaluate(async () => (await import("/src/core/environment/EnvironmentEngine.ts")).default.getInstance().coordinator.history[0]);
    check("with reduced motion the change is not played as a morph", h.mode === "reduced", JSON.stringify(h));
    await closeControls(page); console.log(`${Date.now() - t} ms`);
    const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity && a.effect.target?.closest?.(".ccx, .cosmos-theme, [data-notice-tray], .lbr, [data-lelu-module-window]")).map((a) => a.animationName ?? "?"));
    check("nothing of the environment keeps moving", !moving.length, moving.join());
    await shot(page, "e-calm-crystal");
    check("no page errors", !errors.length, errors.join());
  }
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); } finally { await b.close(); }
process.exit(failed ? 1 : 0);
