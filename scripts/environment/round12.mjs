/**
 * Round 12: one phone picture and phone frame time for a chosen world, one desktop picture, and for `notify`
 * the three states of the notification bubble (rest with count, list open by tap, hidden after a long press)
 * composed into r12-notify-phone.png / r12-notify-desktop.png. Run only against a clean export build.
 * 390 x 844 is a cloud browser with software graphics, never an iPhone.
 *   node scripts/environment/round12.mjs <world> [phone|desktop]
 *   node scripts/environment/round12.mjs notify [phone|desktop]
 */
import { execSync } from "node:child_process";
import sharp from "sharp";
import { PICTURES, launch, open, settled, shot, state } from "./lib.mjs";
const [id, device = "phone"] = process.argv.slice(2);
if (!id) throw new Error("usage: round12.mjs <world|notify> [phone|desktop]");
const desktop = device === "desktop", b = await launch(), SHEET = "[data-core-controls]";
let failed = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${n} ${d}`); if (!ok) failed++; };
const sleep = (page, ms) => page.waitForTimeout(ms);
const tapControl = async (page, sel) => {
  const at = await page.evaluate(async (s) => {
    const e = document.querySelector(s); if (!e) return null;
    const sheet = e.closest("[data-core-controls]");
    if (sheet && !e.closest(".ccx-sheet-head, .ccx-sheet-foot")) {
      const q = sheet.getBoundingClientRect();
      for (let i = 0; i < 8; i++) { const r = e.getBoundingClientRect(); if (r.top >= q.top + 54 && r.bottom <= q.bottom - 66) break; sheet.scrollTop += r.top - q.top - q.height / 2; await new Promise((ok) => setTimeout(ok, 160)); }
    }
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y);
    return { x, y, free: hit === e || e.contains(hit), over: hit?.outerHTML?.slice(0, 100) };
  }, sel);
  if (!at) throw new Error(`no ${sel}`);
  if (desktop) await page.mouse.click(at.x, at.y);
  else if (at.free) await page.touchscreen.tap(at.x, at.y);
  else throw new Error(`${sel} lies under ${at.over}`);
  await page.waitForTimeout(200);
};
const frames = (page, ms) => page.evaluate((ms) => new Promise((ok) => {
  const a = [], t0 = performance.now(); let l = t0;
  const f = (t) => { a.push(t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else { a.shift(); const over = a.filter((x) => x > 100).length; a.sort((x, y) => x - y); ok({ n: a.length, over100: over, middle: Math.round(a[a.length >> 1]), p95: Math.round(a[Math.floor(a.length * 0.95)]), worst: Math.round(a.at(-1)) }); } };
  requestAnimationFrame(f);
}), ms);
const FORMS = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };
const GALAXY = { ocean: "fluid", forest: "branching", flower: "petal", crystal: "crystalline", circuit: "circuit", doodle: "handdrawn", volcano: "molten", matrix: "code", graffiti: "sprayed", peacock: "plumed", chromium: "chromed", boondocks: "inked", mirror: "mirrored" };

async function notify() {
  const { page, errors } = await open(b, { desktop });
  await sleep(page, 1800);
  // One settled world behind the bubble so all three states share the same sky.
  await page.click(".ccx-plus");
  await page.waitForSelector(SHEET, { timeout: 15000 });
  await tapControl(page, `[data-core-controls] [data-environment="ocean"]`);
  await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
  await settled(page, "ocean", 70000);
  await page.waitForTimeout(1200);
  // Real notifications through the app's own NotificationProvider store (no mock UI): three entries. The app can
  // raise a real notification of its own while the pictures are taken, so the store is reseeded before each state
  // to keep the picture deterministic; these are still live NotificationProvider records, not drawn mockups.
  const seed = async () => {
    await page.evaluate(async () => {
      const mod = await import("/src/core/notifications/NotificationProvider.ts");
      const p = mod.default.getInstance(), t = Date.now();
      p.clearHistory();
      p.notify({ tag: `pic-a-${t}`, title: "Self-study finished", body: "The latest check on model architectures is done.", type: "info" });
      p.notify({ tag: `pic-b-${t}`, title: "Eagle Eye found a new thread", body: "Three related notes are waiting in the workspace.", type: "info" });
      p.notify({ tag: `pic-c-${t}`, title: "A reply arrived in another chat", body: "Open the conversation to read the whole answer.", type: "reply" });
    });
    await sleep(page, 450);
  };
  await seed();
  const raw = (n) => `/tmp/r12-raw-${device}-${n}.png`;
  const snap = async (n) => {
    // Do not freeze a transient "failure/unreachable" line of her study readout into the picture.
    await page.waitForFunction(() => !/failure|failed|unreachable/i.test(document.body.innerText), null, { timeout: 20000, polling: 400 }).catch(() => {});
    await page.screenshot({ path: raw(n), scale: "css", timeout: 90000, animations: "allow" });
  };
  const geo = () => page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    return { vw: innerWidth, vh: innerHeight, bubble: r("[data-notify-bubble]"), badge: r("[data-notify-count]"), count: document.querySelector("[data-notify-count]")?.textContent ?? null, bubbleText: document.querySelector("[data-notify-bubble]")?.innerText.trim() ?? null, panel: r("[data-notify-panel]"), rows: document.querySelectorAll("[data-notify-record]").length, unread: document.querySelector("[data-notify-unread]")?.getAttribute("data-notify-unread") ?? null, ccxBar: r(".ccx-bar"), stored: localStorage.getItem("lelu.notify.bubble.v1") };
  });
  let g = await geo();
  for (let i = 0; i < 3 && g.count !== "3"; i++) { await seed(); await sleep(page, 300); g = await geo(); }
  const rest = g.count === "3" && g.bubbleText === "3" && !g.panel;
  check("at rest: small bubble at the edge, count badge only, no notification text", rest && !g.panel && g.bubble.w === 40 && g.badge, JSON.stringify({ bubble: g.bubble, badge: g.badge, count: g.count, stored: g.stored }));
  check("at rest: clear of Eagle Eye, workspace button and composer", g.bubble.y > 150 && (g.ccxBar ? (g.bubble.y + g.bubble.h < g.ccxBar.y || g.bubble.x > g.ccxBar.x + g.ccxBar.w || g.bubble.x + g.bubble.w < g.ccxBar.x) : true), JSON.stringify({ bubble: g.bubble, ccxBar: g.ccxBar }));
  await snap("rest");
  const cx = g.bubble.x + g.bubble.w / 2, cy = g.bubble.y + g.bubble.h / 2;
  if (desktop) await page.mouse.click(cx, cy); else await page.touchscreen.tap(cx, cy);
  await sleep(page, 300);
  for (let i = 0; i < 3 && !(await geo()).panel; i++) { await sleep(page, 300); }
  await seed();
  g = await geo();
  const beside = !!g.panel && g.rows === 3 && g.unread === "3" && g.panel.w <= 300 && (g.panel.x + g.panel.w <= g.bubble.x || g.panel.x >= g.bubble.x + g.bubble.w) && g.panel.x >= 0 && g.panel.x + g.panel.w <= g.vw && g.panel.y >= 0 && g.panel.y + g.panel.h <= g.vh;
  check("tap: full list opens BESIDE the bubble with all three real notifications", beside, JSON.stringify({ bubble: g.bubble, panel: g.panel, rows: g.rows, unread: g.unread }));
  await snap("open");
  if (desktop) await page.mouse.click(cx, cy); else await page.touchscreen.tap(cx, cy);
  await sleep(page, 300);
  check("tap again closes the list", await page.evaluate(() => !document.querySelector("[data-notify-panel]")));
  // Long press (~500 ms) hides the bubble.
  await page.mouse.move(cx, cy); await page.mouse.down(); await sleep(page, 650); await page.mouse.up();
  await sleep(page, 400);
  g = await geo();
  check("long press hides the bubble and saves it hidden", !g.bubble && String(g.stored).includes('"hidden":true'), JSON.stringify({ bubble: g.bubble, stored: g.stored }));
  await snap("hidden");
  check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
  // Compose the three real states into one picture with labels.
  const metas = [];
  for (const n of ["rest", "open", "hidden"]) { const m = await sharp(raw(n)).metadata(); metas.push(m); }
  const w = metas[0].width, h = metas[0].height, gap = 12, label = 36, foot = 28;
  const W = gap + 3 * (w + gap), H = label + gap + h + gap + foot;
  const sha = execSync("git rev-parse --short HEAD").toString().trim();
  const labels = ["At rest · count badge only", "Tap · list beside the bubble", "Long press · hidden"];
  const comps = [];
  for (let i = 0; i < 3; i++) comps.push({ input: raw(["rest", "open", "hidden"][i]), left: gap + i * (w + gap), top: label + gap });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
    labels.map((t, i) => `<text x="${gap + i * (w + gap) + 2}" y="23" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" fill="#ffffff">${t}</text>`).join("") +
    `<text x="${gap + 2}" y="${H - 9}" font-family="DejaVu Sans, Arial, sans-serif" font-size="11" fill="#b9b3c9">LÉLU ${sha} · mission/47.1-generative-environment · development · clean build · real NotificationProvider history, ${desktop ? "1280 x 800 desktop" : "390 x 844 phone profile"}</text></svg>`;
  const out = `${PICTURES}/r12-notify-${device}.png`;
  await sharp({ create: { width: W, height: H, channels: 4, background: "#0b0714" } }).composite([...comps, { input: Buffer.from(svg), left: 0, top: 0 }]).png().toFile(out);
  console.log(`picture ${out} ${W}x${H}`);
  console.log(JSON.stringify({ notify: device, width: W, height: H, sha, labels }));
}

try {
  if (id === "notify") {
    await notify();
  } else {
    const { page, errors } = await open(b, { desktop });
    await page.click(".ccx-plus");
    await page.waitForSelector(SHEET, { timeout: 15000 });
    await tapControl(page, `[data-core-controls] [data-environment="${id}"]`);
    await page.waitForSelector(SHEET, { state: "detached", timeout: 15000 }).catch(() => {});
    const s = await settled(page, id, 70000);
    check("chosen by hand", s.shown?.split("@")[0] === id && s.galaxy?.startsWith(GALAXY[id] ?? id) && s.form === FORMS[id], JSON.stringify({ shown: s.shown, galaxy: s.galaxy, form: s.form, tier: s.tier, errors: (s.errors ?? []).join(" | ").slice(0, 200) }));
    await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);
    if (!desktop) {
      // Frame time on the settled world: wait for the app's own quality choice to stop moving, then time six seconds.
      await page.waitForTimeout(2000);
      let last = (await state(page)).tier, steady = 0;
      for (let i = 0; i < 24 && steady < 3; i++) { await page.waitForTimeout(1000); const t = (await state(page)).tier; steady = t === last ? steady + 1 : 0; last = t; }
      const f = await frames(page, 6000);
      const after = await state(page);
      console.log(JSON.stringify({ world: id, device, frameMs: f.middle, p95Ms: f.p95, worstMs: f.worst, over100ms: f.over100, frames: f.n, tier: after.tier, stageMs: after.ms }));
    } else {
      await page.waitForTimeout(2600);
    }
    // Bubble guards on the world picture too: at rest at the right edge, no notification text.
    const bubble = await page.evaluate(() => { const e = document.querySelector("[data-notify-bubble]"), r = e?.getBoundingClientRect(); const bar = document.querySelector(".ccx-bar")?.getBoundingClientRect(); return { r: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, text: e?.innerText.trim() ?? null, badge: !!document.querySelector("[data-notify-count]"), bar: bar && { x: Math.round(bar.x), y: Math.round(bar.y), w: Math.round(bar.width), h: Math.round(bar.height) } }; });
    check("notification bubble rests at the right edge, small, count only (never notification text), clear of the composer", !!bubble.r && bubble.r.w === 40 && bubble.r.x + bubble.r.w === (desktop ? 1280 : 390) - 8 && (!bubble.text || /^\d+\+?$/.test(bubble.text)) && (!bubble.bar || bubble.r.y + bubble.r.h < bubble.bar.y || bubble.r.x > bubble.bar.x + bubble.bar.w), JSON.stringify(bubble));
    await shot(page, `r12-${id}-${device}`);
    check("no page errors", !errors.length, errors.join(" | ").slice(0, 300));
  }
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 400)); }
await b.close();
process.exit(failed ? 1 : 0);
