/**
 * Demonstration C: Ocean → Forest → Crystal → back to Ocean, with the chat, browser, Core and notifications open.
 * The transition is held at chosen moments for the pictures (a software renderer cannot be on time). After each
 * one EVERY visible element is read: no colour and no font that belongs only to a world that was left may remain.
 *   node scripts/environment/morph.mjs [prefix] [phone|desktop] [mid|check|cancel]
 */
import { createServer } from "node:http";
import { atRest, choose, closeControls, launch, open, openWindow, settled, shot } from "./lib.mjs";
const [prefix = "c", device = "phone", part = "check"] = process.argv.slice(2);
let loads = 0, failed = 0;
const server = createServer((_, r) => { loads++; r.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>Tide tables</title><body style='margin:0;font:18px Georgia;padding:18px;background:#fbf8f1'><h2>Tide tables</h2><input id=n>"); }).listen(0, "127.0.0.1");
await new Promise((ok) => server.once("listening", ok));
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); if (!ok) failed++; };
const b = await launch();
try {
  const desktop = device === "desktop", { page, errors } = await open(b, { desktop });
  const E = (fn, arg) => page.evaluate(`(async () => { const E = (await import("/src/core/environment/EnvironmentEngine.ts")).default.getInstance(); return (${fn})(E, ${JSON.stringify(arg ?? null)}); })()`);
  const go = async (id) => { await choose(page, id); await closeControls(page); };
  const gone = () => page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 12000 }).catch(() => {});
  /** Starts the change and stops its clock at `at` (0 to 1); `run()` lets it go on. */
  const hold = async (id, at) => {
    await E("(E) => { window.__t = E.now(); window.__at = 0; window.__now ??= E.now; E.now = () => window.__t; }");
    await go(id);
    await E("async (E, at) => { while (E.coordinator.state.progress < at - 0.001 && E.coordinator.state.running) { window.__t += 40; await new Promise(requestAnimationFrame); } }", at);
    await page.waitForTimeout(900);
  };
  const move = async (at) => { await E("async (E, at) => { while (E.coordinator.state.progress < at - 0.001 && E.coordinator.state.running) { window.__t += 40; await new Promise(requestAnimationFrame); } }", at); await page.waitForTimeout(900); };
  const run = () => E("(E) => { const t = window.__t, n = window.__now, s = n(); E.now = () => t + n() - s; }");
  /** What only the worlds that are gone would draw. */
  const leftovers = (now, old) => page.evaluate(async ([now, old]) => {
    const R = (await import("/src/core/environment/EnvironmentRegistry.ts")).default, F = await import("/src/core/interface/FontLibrary.ts"), d = R.get(now);
    const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), rgb = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = "#000"; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).join(); };
    const mine = new Set(Object.values(d.palette).map(rgb)), fam = (x) => [x.typography.body, x.typography.heading, x.typography.mono].map((f) => F.getFont(f)?.family), myFonts = new Set(fam(d)), bad = new Map(), alien = new Map();
    for (const id of old) { const o = R.get(id); for (const [k, v] of Object.entries(o.palette)) if (!mine.has(rgb(v))) alien.set(rgb(v), `${id} ${k}`); for (const f of fam(o)) if (f && !myFonts.has(f)) alien.set(f, `${id} font`); }
    let seen = 0;
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const s = getComputedStyle(el);
      if (s.visibility === "hidden") continue;
      seen++;
      const has = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const look = { background: s.backgroundColor, ...(has ? { colour: s.color, font: s.fontFamily.split(",")[0].replace(/"/g, "") } : {}), ...(parseFloat(s.borderTopWidth) ? { border: s.borderTopColor } : {}) };
      for (const [k, v] of Object.entries(look)) { if (/, 0\)$/.test(v)) continue; const hit = alien.get(k === "font" ? v : rgb(v)); if (hit) bad.set(`${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(" ")[0]}${[...(el.closest("[class]:not([class='']), [data-testid], [id]")?.attributes ?? [])].slice(0, 3).map((a) => `[${a.name}=${a.value.slice(0, 30)}]`).join("")} “${el.textContent.trim().slice(0, 16)}” ${k} = ${hit}`, 1); }
    }
    return { seen, bad: [...bad.keys()].slice(0, 12) };
  }, [now, old]);
  /** The dressing of each component, to compare a restored world with the first time it was on. */
  const dressing = () => page.evaluate(() => { const S = { chat: ".ccx-bar", window: "[data-lelu-module-window] .genesis-window-frame", titleBar: ".cl-chrome", tabs: ".lbr-tabs", tab: '.lbt-tab[data-on="true"]', notice: "[data-notice-card]", dial: "[data-core-dial], .lws-compact", pill: ".cw-pill" }, out = {}; for (const [k, q] of Object.entries(S)) { const e = document.querySelector(q); if (!e) continue; const s = getComputedStyle(e); out[k] = [s.backgroundColor, s.color, s.borderTopColor, s.borderRadius, s.clipPath, s.fontFamily.split(",")[0]].join(" | "); } return out; });
  const same = (a, c) => Object.keys(a).filter((k) => a[k] !== c[k]);

  await go("ocean");
  await settled(page, "ocean");
  await gone();
  const draft = "Ask about the tides tomorrow";
  if (desktop) {
    await openWindow(page, "browser");
    await page.waitForSelector(".lbr-address input", { timeout: 40000 });
    await page.fill(".lbr-address input", `http://127.0.0.1:${server.address().port}/tides`);
    await page.press(".lbr-address input", "Enter");
    await page.waitForSelector(".lbf-pane iframe");
    await openWindow(page, "notifications");
    await page.waitForTimeout(900);
  }
  const CHAT = ".ccx textarea, .ccx [contenteditable=true], .ccx input[type=text]", all = await page.$$(CHAT), seen = await Promise.all(all.map((e) => e.isVisible())), box = all[seen.indexOf(true)] ?? null;
  if (box) { await box.click({ force: true }); await page.keyboard.type(draft); } else console.log("NOTE no chat box is visible with these windows open");
  const typed = () => page.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.value ?? e.textContent ?? "").join(" "), CHAT);
  const notice = () => page.evaluate(async () => { const { default: P } = await import("/src/core/notifications/NotificationProvider.ts"), { default: M } = await import("/src/core/multichat/MultiChatStore.ts"); P.getInstance().notify({ type: "approval", title: "Sample notice", body: "Kept open to show how it changes.", tag: `m${Date.now()}`, conversationId: M.getInstance().getActiveId() }); });
  await notice();
  await page.waitForTimeout(1500);

  if (part === "mid") {
    await hold("forest", 0.24);
    await shot(page, `${prefix}-1-ocean-lets-go`);
    await move(0.5);
    await shot(page, `${prefix}-2-between`);
    await move(0.8);
    await shot(page, `${prefix}-3-forest-grows`);
    await run();
    check("the forest settles", (await settled(page, "forest")).galaxy?.startsWith("branching") ?? desktop);
  } else if (part === "cancel") {
    const live = () => page.evaluate(async () => { const v = (await import("/src/core/interface/InterfaceOrchestrator.ts")).default.getInstance().view(); return v.live.environment?.id; });
    await hold("forest", 0.6);
    check("halfway, the forest is stored", (await live()) === "forest");
    await page.evaluate(() => { const c = document.querySelector(".ccx-plus"); if (c?.getAttribute("aria-expanded") !== "true") c.click(); });
    await page.waitForSelector("[data-environment-cancel]", { timeout: 6000 });
    await shot(page, `${prefix}-cancel-1-offered`);
    await page.click("[data-environment-cancel]");
    await run();
    const s = await settled(page, "ocean");
    check("cancelling plays it back to the Ocean", s.attr === "ocean" && (s.galaxy?.startsWith("fluid") ?? true), JSON.stringify({ attr: s.attr, galaxy: s.galaxy }));
    check("and the stored choice went back with it", (await live()) === "ocean");
    await closeControls(page);
    await shot(page, `${prefix}-cancel-2-back`);
    check("the history says it was cancelled", (await E("(E) => E.coordinator.history[0]")).outcome === "cancelled");
  } else {
    await atRest(page);
    const first = await dressing();
    // What already looked so before any other world was on (the build stamp's grey, say) is not a leftover.
    const always = new Set((await leftovers("ocean", ["forest", "crystal"])).bad);
    if (always.size) console.log("already so in the first Ocean:", [...always].join("; "));
    console.log("open:", Object.keys(first).join(", "));
    await shot(page, `${prefix}-0-ocean`);
    const before = loads;
    for (const [n, id, old, form] of [[4, "forest", ["ocean"], "branching"], [5, "crystal", ["ocean", "forest"], "crystalline"]]) {
      await go(id);
      const s = await settled(page, id);
      await gone();
      await atRest(page);
      const l = await leftovers(id, old), now = await dressing();
      check(`${id}: nothing of ${old.join(" or ")} is left`, !l.bad.length, `${l.seen} visible elements read ${l.bad.join("; ")}`);
      check(`${id}: every open component changed`, Object.keys(first).every((k) => !now[k] || now[k] !== first[k]), Object.keys(now).join(", "));
      if (s.galaxy) check(`${id}: its own galaxy is drawn`, s.galaxy === `${form}:1.00`, s.galaxy);
      await shot(page, `${prefix}-${n}-${id}`);
    }
    // Back with the person's own control, one version at a time.
    await E("(E) => { E.restorePrevious(); }");
    await settled(page, "forest");
    await E("(E) => { E.restorePrevious(); }");
    await settled(page, "ocean");
    await gone();
    await atRest(page);
    const again = await dressing(), diff = same(first, again);
    check("the Ocean came back exactly as it was", !diff.length, diff.map((k) => `${k}: ${first[k]} ≠ ${again[k]}`).join("; "));
    const remains = (await leftovers("ocean", ["forest", "crystal"])).bad.filter((x) => !always.has(x));
    check("nothing of the others is left", !remains.length, remains.join("; "));
    if (box) check("what was being typed is still there", (await typed()).includes(draft), await typed());
    if (desktop) check("the page in the browser was never reloaded", loads === before, `${loads} load(s)`);
    await shot(page, `${prefix}-6-ocean-again`);
  }
  check("no page errors", !errors.length, errors.join());
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 500)); } finally { await b.close(); server.close(); }
process.exit(failed ? 1 : 0);
