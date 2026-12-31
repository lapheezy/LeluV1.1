/**
 * Is any part of the app still the old design? With one environment on, opens each kind of surface (section 7)
 * and reads every visible element: opaque surfaces and text whose colour is not made of the environment's palette.
 *   node scripts/environment/coverage.mjs [environment] [surfaces…]     PICTURES=1 also takes a picture of each
 */
import { choose, closeControls, launch, open, openWindow, settled, shot } from "./lib.mjs";
const [env = "flower", ...only] = process.argv.slice(2);
const click = (sel) => (page) => page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width); if (!e) throw new Error(`no ${s}`); e.click(); }, sel);
const win = (id) => (page) => openWindow(page, id);
const SURFACES = {
  home: async () => {}, controls: click(".ccx-plus"), palette: click("[data-command-pill], button:has(> [data-command-pill])"), menu: click("[data-lelu-orbit-toggle], button[aria-label*='menu' i], button[aria-label*='navigation' i]"), spatial: click("[data-spatial-nav-tab]"), workspace: click(".cw-pill"),
  eagle: click('[data-testid="eagle-eye-readout"]'), filter: click('[data-testid="eagle-eye-filter"]'), notifications: win("notifications"), browser: win("browser"), settings: win("settings"), projects: win("projects"), agents: win("agents"), environments: win("environments"), memory: win("memory"), dial: click(".lws-compact button, [data-core-dial]"), chat: win("chat"), conversation: async (page) => { await win("chat")(page); await page.waitForTimeout(1200); await click(".lcu-card-new, [data-lcu-new], .lcu button[aria-label*='New' i]")(page); }, thread: async (page) => { await SURFACES.conversation(page); await page.waitForTimeout(1500); await page.evaluate(() => [...document.querySelectorAll(".lst-switch button")].find((b) => /Thread/.test(b.textContent)).click()); await page.waitForTimeout(1500); },
};
const names = only.length ? only : Object.keys(SURFACES), b = await launch();
let failed = 0;
try {
  const { page, errors } = await open(b);
  await choose(page, env);
  await closeControls(page);
  await settled(page, env);
  for (const name of names) {
    try { await (SURFACES[name] ?? win(name))(page); } catch (e) { console.log(`SKIP ${name}: ${String(e).split("\n")[0].slice(0, 120)}`); continue; }
    await page.waitForTimeout(1500);
    // A slow machine may still be drawing the surface; an almost empty page proves nothing.
    for (let i = 0, n = -1; i < 20; i++) { const m = await page.evaluate(() => document.querySelectorAll("body *").length); if (m === n) break; n = m; await page.waitForTimeout(500); }
    const r = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement), cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const px = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = "#000"; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
      const names = ["paper", "paper-2", "ink", "ink-2", "accent", "accent-2", "accent-3", "rule", "frame", "bar", "bar-ink", "danger", "success", "warning"], pal = names.map((n) => cs.getPropertyValue(`--env-${n}`).trim()).filter(Boolean).map(px);
      const near = (c) => Math.min(...pal.flatMap((p, i) => [p, ...pal.slice(i + 1).flatMap((q) => [0.12, 0.3, 0.5, 0.7, 0.88].map((t) => p.map((v, k) => v * (1 - t) + q[k] * t)))]).map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
      const bad = new Map(), kept = new Map(); let seen = 0;
      for (const el of document.querySelectorAll("body *")) {
        if (el.closest("canvas, iframe, img, video, picture, .cosmos-theme, [data-world-label], [data-environment-veil], [data-cosmos-sky], .es-library, [data-mini], input[type=color], .es-palette")) continue;
        const q = el.getBoundingClientRect(), s = getComputedStyle(el);
        if (q.width < 6 || q.height < 6 || q.bottom < 0 || q.top > innerHeight || q.right < 0 || q.left > innerWidth || s.visibility === "hidden" || +s.opacity < 0.1) continue;
        if (!el.checkVisibility?.({ checkOpacity: true })) continue;
        const cx = Math.max(1, Math.min(innerWidth - 2, q.x + q.width / 2)), cy = Math.max(1, Math.min(innerHeight - 2, q.y + q.height / 2)), top = document.elementFromPoint(cx, cy);
        if (top && !el.contains(top) && !top.contains(el)) continue; // covered
        seen++;
        // Colour alone is not enough: white on pink is "made of the palette" and still cannot be read.
        const words = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
        if (words && s.backgroundClip !== "text") {
          const layers = []; let picture = false;
          for (let x = el; x; x = x.parentElement) { const b = getComputedStyle(x); if (/url\(|gradient/.test(b.backgroundImage)) { const g = b.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/g)?.map(px); if (/url\(/.test(b.backgroundImage) || !g) picture = true; else if (g[0][3] > 200) { layers.push(g[0]); break; } } const c = px(b.backgroundColor); if (c[3] > 8) layers.push(c); if (c[3] > 250) break;
            // A selected tab is often drawn by a sibling that fills the same box (a sliding glow or pill).
            const pad = [...(x.parentElement?.children ?? [])].filter((n) => n !== x && getComputedStyle(n).position === "absolute" && !n.textContent.trim()).find((n) => { const r = n.getBoundingClientRect(); return r.left <= q.left && r.right >= q.right && r.top <= q.top + 2 && r.bottom >= q.bottom - 2; });
            if (pad) { const c2 = px(getComputedStyle(pad).backgroundColor); if (c2[3] > 8) layers.push(c2); if (c2[3] > 250) break; } }
          if (!picture) {
            let ground = pal[0]; for (const c of layers.reverse()) ground = ground.map((v, k) => (k < 3 ? v + (c[k] - v) * (c[3] / 255) : 255));
            const t = px(s.color), o = +s.opacity * (t[3] / 255), seenAs = ground.map((v, k) => v + (t[k] - v) * o);
            const lum = (c) => c.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, k) => n + v * [0.2126, 0.7152, 0.0722][k], 0), [hi, lo] = [lum(seenAs), lum(ground)].sort((a, b) => b - a), ratio = (hi + 0.05) / (lo + 0.05);
            if (ratio < 3 && !el.closest(":disabled, [aria-disabled=true], [aria-hidden=true]")) bad.set(`unreadable ${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(" ")[0]} contrast ${ratio.toFixed(1)} “${el.textContent.trim().slice(0, 18)}”`, { area: 1e6, d: 0 });
          }
        }
        if (q.right > innerWidth + 3 && el.matches("button, a, p, h1, h2, h3, section, input, textarea")) {
          let slides = false; for (let x = el.parentElement; x; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth + 2 && x.getBoundingClientRect().right <= innerWidth + 1) slides = getComputedStyle(x).display === "flex" || slides;
          if (!slides) bad.set(`off the edge by ${Math.round(q.right - innerWidth)}px: ${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`, { area: 9e5, d: 0 });
        }
        const bg = px(s.backgroundColor), area = Math.round(q.width * q.height), id = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${String(el.className?.baseVal ?? el.className).split(" ").slice(0, 2).join(".")}${[...el.attributes].filter((a) => /^data-/.test(a.name)).slice(0, 2).map((a) => `[${a.name}]`).join("")}`;
        if (bg[3] > 110) { const d = near(bg); if (d > 34) (el.matches(".ee-panel i[aria-hidden], .ee-dot") ? kept : bad).set(`${id} background ${s.backgroundColor}`, { area, d }); }
        const grad = s.backgroundImage.startsWith("linear") || s.backgroundImage.startsWith("radial") ? s.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/g)?.map(px).filter((c) => c[3] > 150) ?? [] : [];
        const gd = Math.max(0, ...grad.map(near)); if (gd > 40 && area > 900) bad.set(`${id} gradient ${s.backgroundImage.slice(0, 70)}`, { area, d: gd });
        const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1), c = px(s.color);
        if (text && c[3] > 90) { const d = near(c); if (d > 46) bad.set(`${id} text ${s.color} “${el.textContent.trim().slice(0, 18)}”`, { area: area / 4, d }); }
      }
      return { seen, kept: kept.size, bad: [...bad].sort((a, b) => b[1].area - a[1].area).slice(0, 14).map(([k, v]) => `${k} (${Math.round(v.d)} away, ${Math.round(v.area)}px²)`), more: Math.max(0, bad.size - 14) };
    });
    if (r.bad.length) failed++;
    console.log(`${r.bad.length ? "FAIL" : "PASS"} ${name}: ${r.seen} elements${r.bad.length ? `\n   ${r.bad.join("\n   ")}${r.more ? `\n   and ${r.more} more` : ""}` : ""}`);
    if (r.kept) console.log(`   kept on purpose: ${r.kept} map-key dots, whose hue names a layer of the 3D map`);
    if (process.env.PICTURES) await shot(page, `${process.env.PREFIX ?? "p3"}-${env}-${name}`);
    // Back to the bare home before the next one.
    await page.evaluate(async () => { document.activeElement?.blur?.(); const { default: Bus } = await import("/src/core/cognition/UIActionBus.ts"); for (const id of new Set([...["notifications", "browser", "settings", "projects", "agents", "environments", "memory", "chat"], ...[...document.querySelectorAll("[data-lelu-module-window]")].map((w) => w.dataset.leluModuleWindow)])) Bus.getInstance().dispatch({ type: "close_panel", target: id, reason: "verify", initiatedBy: "lelu" }); });
    await page.keyboard.press("Escape");
    await closeControls(page);
    await page.waitForTimeout(500);
  }
  if (errors.length) { failed++; console.log("FAIL page errors", errors.join()); }
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 300)); } finally { await b.close(); }
process.exit(failed ? 1 : 0);
