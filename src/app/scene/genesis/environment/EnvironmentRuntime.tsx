/**
 * THE ENVIRONMENT ON THE DOCUMENT (Mission 47.1). Mounted once for the whole session.
 *
 *   structure   one <style> on :root, rewritten when the shown environment changes (once per transition)
 *   colours     the --env-* variables, moved twenty times a second while one world turns into another
 *   veil        a canvas over the windows on which the old structure's points cross into the new one's;
 *               it is what a phone sees when a window covers the 3D stage. It never takes a touch.
 *
 * Every surface reads these variables, so no window, menu or notification carries environment code.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import EnvironmentEngine from "../../../../core/environment/EnvironmentEngine";
import { environmentStyle, paletteVariables } from "../../../../core/environment/EnvironmentStyle";
import type { EnvironmentDefinition } from "../../../../core/environment/EnvironmentSchema";
import { FORMS, formPoints, morphPoints, type Form } from "../../../../core/environment/forms";
import { CODE_LINES } from "../../../../core/environment/codeLines";
import { SWAP_AT } from "../../../../core/environment/TransitionCoordinator";
import InterfaceOrchestrator from "../../../../core/interface/InterfaceOrchestrator";
import { getPerformance } from "../../../../core/performance/PerformanceMode";
import { imageUrl } from "../../worlds/workspaceImages";
import BrowserThemeEngine from "../../../../core/environment/BrowserThemeEngine";
import AliveEngine from "../../../../core/environment/AliveEngine";
import { ALTER } from "../../../../core/environment/aliveTheme";
import PresenceCore from "../../../../core/presence/PresenceCore";
import ThemeShowRunner from "../../../../core/environment/ThemeShowRunner";
import { googleFontsUrl, isKnownFont } from "../../../../core/interface/FontLibrary";
import { useBrowserThemeStyle } from "./BrowserThemeScope";
import { isPhone, reducedMotion, reformMs } from "./environmentDevice";
import useInterface from "../interface/useInterface";
import useEnvironment from "./useEnvironment";
import { connectAuthor } from "./studio/authorBridge";
import "./environment.css";

const STYLE_ID = "lelu-environment";
const isLight = () => document.documentElement.dataset.leluWeight === "light";
/** The weight as it is on the document (PerformanceModeBridge writes it there). */
const watchWeight = (fn: () => void) => { const o = new MutationObserver(fn); o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-lelu-weight"] }); return () => o.disconnect(); };
/** A theme's letters stay loaded once they were used: a change back must not show another font first. */
const askedFonts = new Set<string>();
function loadFonts(ids: string[]): void {
  const fresh = ids.filter((id) => isKnownFont(id) && !askedFonts.has(id)), url = fresh.length ? googleFontsUrl(fresh) : null;
  fresh.forEach((id) => askedFonts.add(id));
  if (!url) return;
  const link = document.createElement("link");
  link.rel = "stylesheet"; link.href = url; link.dataset.themeFonts = fresh.join(" ");
  document.head.appendChild(link);
}

export default function EnvironmentRuntime() {
  const engine = EnvironmentEngine.getInstance();
  const { shown, revision, running } = useEnvironment();
  const config = useInterface().effective;
  const [mobile, setMobile] = useState(isPhone);
  const [urls, setUrls] = useState<Partial<Record<keyof EnvironmentDefinition["assets"], string>>>({});
  const attributes = useRef<string[]>([]);
  useEffect(connectAuthor, []);
  useEffect(() => ThemeShowRunner.getInstance().start(), []);
  useBrowserThemeStyle(mobile);
  const light = useSyncExternalStore(watchWeight, isLight, () => true);
  // Asked for when a change begins, so the letters are there when the windows turn (both slots).
  useEffect(() => { for (const d of [config.environment, config.browserEnvironment]) if (d) loadFonts([d.typography.body, d.typography.heading, d.typography.mono]); }, [config.environment, config.browserEnvironment]);

  useEffect(() => {
    // Round 13: one clock drives every living world: growth and season move, the palette follows, and the stage
    // gets its distort (ripple, bend, stretch, shear) and invert (turned colours and light) from the same state.
    const alive = AliveEngine.getInstance(), root = document.documentElement;
    alive.still = reducedMotion();
    let raf = 0, lastPaint = 0, lastPalette = 0, lastFilter = 0, lastPresence = 0, paletteKey = "", filterKey = "";
    const keep = (on: HTMLElement | null, value: string, prop: string) => { if (on && on.style.getPropertyValue(prop) !== value) on.style.setProperty(prop, value); };
    // Round 14: the breath and the warp belong to the stage and are written on IT. On the document they restyled the
    // whole interface eleven times a second in every world.
    let stage: HTMLElement | null = null, turning = -1;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (!document.hidden) alive.advance(t);
      if (t - lastPresence > 500) { lastPresence = t; try { alive.setActivity(PresenceCore.getInstance().get().activity); } catch { /* before presence starts */ } }
      // Ten small steps a second: a heavy software renderer must not restyle the whole interface every frame.
      if (t - lastPaint < 90) return;
      lastPaint = t;
      const eng = EnvironmentEngine.getInstance(), shownNow = eng.getView().shown;
      if (!shownNow) { if (root.hasAttribute("data-alive-cosmos") || root.hasAttribute("data-alive-browsers")) { root.removeAttribute("data-alive-cosmos"); root.removeAttribute("data-alive-browsers"); } return; }
      const form = shownNow.geometry.form, life = alive.life("cosmos", form), a = alive.alter.cosmos, tr = ALTER[form];
      const warp = a.warp, bShown = BrowserThemeEngine.getInstance().getView().shown, bSlot = bShown ? "browsers" : "cosmos", bForm = (bShown ?? shownNow).geometry.form, ba = alive.alter[bSlot], bt = ALTER[bForm], bw = ba.warp;
      const fk = [shownNow.id, bShown?.id ?? "", warp[0].toFixed(4), warp[1].toFixed(4), warp[2].toFixed(4), warp[3].toFixed(4), (alive.still ? 0 : life.breath * life.traits.breath[1] * 0.3).toFixed(4), a.invert.toFixed(3), bw[0].toFixed(4), ba.invert.toFixed(3)].join("|");
      if (fk !== filterKey && t - lastFilter >= 90) {
        filterKey = fk; lastFilter = t;
        if (!stage?.isConnected) stage = document.querySelector<HTMLElement>(".cosmos-theme");
        keep(stage, warp[0].toFixed(4), "--alive-ripple"); keep(stage, warp[1].toFixed(4), "--alive-bend"); keep(stage, warp[2].toFixed(4), "--alive-stretch"); keep(stage, warp[3].toFixed(4), "--alive-shear");
        keep(stage, (alive.still ? 0 : life.breath * life.traits.breath[1] * 0.3).toFixed(4), "--alive-breath"); keep(stage, a.invert.toFixed(3), "--alive-invert");
        const filters: string[] = [];
        if (warp[0] > 0.004) filters.push("url(#alive-warp)");
        if (a.invert > 0.001) filters.push(`invert(${a.invert.toFixed(3)}) hue-rotate(${(a.invert * tr.hue).toFixed(1)}deg) saturate(${(1 + a.invert * (tr.chroma - 1)).toFixed(2)})`);
        keep(stage, filters.length ? filters.join(" ") : "none", "--alive-cosmos-filter");
        const on = filters.length ? "on" : "off";
        if (root.getAttribute("data-alive-cosmos") !== on) root.setAttribute("data-alive-cosmos", on);
        // The browsers: their own theme when they have one, else the cosmos they follow.
        const bf: string[] = [];
        if (bw[0] > 0.004) bf.push("url(#alive-warp-b)");
        if (ba.invert > 0.001) bf.push(`invert(${ba.invert.toFixed(3)}) hue-rotate(${(ba.invert * bt.hue).toFixed(1)}deg) saturate(${(1 + ba.invert * (bt.chroma - 1)).toFixed(2)})`);
        keep(root, bf.length ? bf.join(" ") : "none", "--alive-br-filter");
        if (bf.length) { if (!root.hasAttribute("data-alive-browsers")) root.setAttribute("data-alive-browsers", "on"); } else if (root.hasAttribute("data-alive-browsers")) root.removeAttribute("data-alive-browsers");
        if (warp[0] > 0.004 || bw[0] > 0.004) updateFilters(warp[0], bw[0], a.time, bForm, bt.pace);
      }
      // The sky's colours live: season and inversion, repaired for contrast, only while no transition is running.
      // Every new colour restyles everything that is written on the screen, so a season (it takes minutes) moves in small
      // steps every two and a half seconds; while Invert is turning the colours follow closely.
      const moving = Math.abs(a.invert - turning) > 0.002;
      if (!eng.getView().running && t - lastPalette >= (moving ? 180 : 2500)) {
        lastPalette = t; turning = a.invert;
        const p = alive.palette("cosmos", eng.palette() ?? shownNow.palette), vars = paletteVariables(p), pk = Object.values(vars).join("");
        if (pk !== paletteKey) { paletteKey = pk; for (const [k, v] of Object.entries(vars)) keep(root, v, k); }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  useEffect(() => {
    // Light weight that someone ASKED for means a short fade. A device that was merely measured as light still gets
    // the journey: the crossing is one small 2D canvas, and the clock stretches instead of skipping when frames are late.
    engine.chooseMode = BrowserThemeEngine.getInstance().chooseMode = () => (reducedMotion() || getPerformance().mode === "light" ? "reduced" : "animated");
    const onResize = () => setMobile(isPhone());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [engine]);

  // Generated images live in the local library; a missing one simply leaves its layer out.
  const assetKey = JSON.stringify(shown?.assets ?? {});
  useEffect(() => {
    let live = true;
    const assets = JSON.parse(assetKey) as EnvironmentDefinition["assets"];
    void Promise.all((["texture", "ornament"] as const).map(async (k) => [k, assets[k] ? await imageUrl(assets[k]!).catch(() => null) : null] as const)).then((all) => live && setUrls(Object.fromEntries(all.filter(([, u]) => u))));
    return () => { live = false; };
  }, [assetKey]);

  useEffect(() => {
    const root = document.documentElement;
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    for (const a of attributes.current) root.removeAttribute(a);
    attributes.current = [];
    if (!shown) {
      el?.remove();
      for (const k of Object.keys(engine.coordinator.state.from ? paletteVariables(engine.coordinator.state.from.palette) : {})) root.style.removeProperty(k);
      return;
    }
    const style = environmentStyle(shown, { mobile, reducedMotion: reducedMotion(), families: InterfaceOrchestrator.customFamilies(config), urls });
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = `:root[data-lelu-environment] {\n${Object.entries(style.structure).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`;
    const palette = engine.palette() ?? shown.palette;
    for (const [k, v] of Object.entries(paletteVariables(palette))) root.style.setProperty(k, v);
    for (const [k, v] of Object.entries(style.attributes)) root.setAttribute(k, v);
    attributes.current = Object.keys(style.attributes);
    // Windows that are open re-form once, in the new world's way, at the moment their structure changes.
    if (engine.getView().running && engine.coordinator.state.mode === "animated") {
      const ms = reformMs(engine.coordinator.durationMs);
      root.style.setProperty("--env-reform-ms", `${ms}ms`);
      root.setAttribute("data-env-reform", "");
      const t = window.setTimeout(() => root.removeAttribute("data-env-reform"), ms + 50);
      return () => { window.clearTimeout(t); root.removeAttribute("data-env-reform"); };
    }
  }, [engine, shown, revision, mobile, urls, config]);

  // Colour moves on its own clock; the last frame always lands exactly on the environment's palette.
  useEffect(() => {
    // Twenty steps a second: a new colour on the document restyles everything in it.
    let at = 0;
    return engine.onFrame((state, palette) => {
      const root = document.documentElement;
      if (root.getAttribute("data-env-phase") !== state.phase) root.setAttribute("data-env-phase", state.phase);
      const now = performance.now();
      if (state.running && now - at < 50) return;
      at = now;
      root.style.setProperty("--env-progress", state.progress.toFixed(3));
      if (palette && engine.getView().shown) for (const [k, v] of Object.entries(paletteVariables(palette))) root.style.setProperty(k, v);
    });
  }, [engine]);

  return (
    <>
      {/* The ripple filter for Distort: its scale follows the shown theme's breathe and season (updated by the clock). */}
      <AliveFilters />
      {/* In every weight. A light device holds the 3D space still, so there the falling columns behind the windows are drawn here too. */}
      {shown?.geometry.form === "code" ? <CodeAcross rain={light} /> : null}
      {running && engine.coordinator.state.mode === "animated" ? <Veil key={engine.coordinator.state.id} /> : null}
    </>
  );
}

/** Two displacement filters (cosmos and browsers) whose strength and drift the alive clock moves. */
function AliveFilters() {
  return (
    <svg width="0" height="0" aria-hidden style={{ position: "fixed", pointerEvents: "none" }}>
      <defs>
        {[`alive-warp`, `alive-warp-b`].map((id) => (
          <filter key={id} id={id} x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
            <feTurbulence id={`${id}-turb`} type="fractalNoise" baseFrequency="0.008 0.014" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap id={`${id}-scale`} in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        ))}
      </defs>
    </svg>
  );
}
function updateFilters(ripple: number, bRipple: number, time: number, bForm: string, bPace: number) {
  const set = (id: string, amp: number, t: number, freq: number) => {
    const scale = document.getElementById(`${id}-scale`), turb = document.getElementById(`${id}-turb`);
    if (scale) scale.setAttribute("scale", (Math.max(0, amp) * 30).toFixed(2));
    if (turb) {
      const seed = 1 + (Math.floor(t * (0.35 + freq * 0.4)) % 97);
      if (turb.getAttribute("seed") !== String(seed)) turb.setAttribute("seed", String(seed));
      const alt = bForm === "code" || bForm === "circuit";
      turb.setAttribute("baseFrequency", alt ? "0.004 0.03" : "0.008 0.014");
    }
  };
  set("alive-warp", ripple, time, 1);
  set("alive-warp-b", bRipple, time * bPace, bPace);
}

/** A world of code is also in front of the glass: lines drift behind the windows, columns fall along both edges. Compositor only. */
function CodeAcross({ rain }: { rain: boolean }) {
  const line = (i: number) => CODE_LINES[(i * 5) % CODE_LINES.length];
  const column = (i: number, place: React.CSSProperties) => <b key={`c${i}`} data-falls style={{ ...place, "--d": `${11 + (i * 3.4) % 9}s`, "--o": `${-i * 4.7}s` } as React.CSSProperties}>{[...(line(i + 6) + line(i + 9)).replace(/\s/g, "")].join("\n")}</b>;
  return (
    <>
      <div className="env-code" data-place="behind" aria-hidden>
        {(isPhone() ? [0, 2, 4, 6, 8] : [0, 1, 2, 3, 4, 5, 6, 7, 8]).map((i) => <b key={i} style={{ top: `${23 + i * 8.5}%`, fontSize: 11 + (i % 3) * 2, "--d": `${26 + (i * 7) % 19}s`, "--o": `${-i * 8.3}s` } as React.CSSProperties}>{line(i)}</b>)}
        {rain ? [4, 5, 6, 7, 8].map((i) => column(i, { left: `${(i - 4) * 18 + 13}%`, fontSize: 12 + (i % 2) * 3 })) : null}
      </div>
      <div className="env-code" data-place="edge" aria-hidden>{[0, 1, 2, 3].map((i) => column(i, { [i % 2 ? "right" : "left"]: 3 + (i > 1 ? 13 : 0) }))}</div>
    </>
  );
}

const N = 760;
function Veil() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const engine = EnvironmentEngine.getInstance(), c = ref.current, g = c?.getContext("2d");
    if (!c || !g) return;
    const { from, to } = engine.coordinator.state;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    c.width = w * dpr;
    c.height = h * dpr;
    g.scale(dpr, dpr);
    const formOf = (d: EnvironmentDefinition | null): Form => (d && (FORMS as readonly string[]).includes(d.geometry.form) ? d.geometry.form : "neutral");
    const a = formPoints(formOf(from), N), b = formPoints(formOf(to), N), p = new Float32Array(N * 3);
    // The crossing fills the screen: the form is drawn tall on a phone, wide on a desk.
    const sx = w * 0.56, sy = h * 0.46;
    return engine.onFrame((s, palette) => {
      if (!palette) return;
      const t = s.progress, fade = Math.sin(Math.min(1, Math.max(0, (t - 0.06) / 0.84)) * Math.PI) ** 0.8;
      g.clearRect(0, 0, w, h);
      if (fade <= 0.01) return;
      morphPoints(a, b, Math.min(1, t / 0.86), p);
      g.lineWidth = 1.3;
      g.lineCap = "round";
      for (const pass of [0, 1] as const) {
        g.beginPath();
        g.strokeStyle = g.fillStyle = pass ? palette.accent : palette.accent2;
        g.globalAlpha = fade * 0.85;
        for (let i = pass; i < N; i += 2) {
          const x = w / 2 + p[i * 3] * sx, y = h / 2 - p[i * 3 + 1] * sy, j = Math.min(N - 1, i + 1), x2 = w / 2 + p[j * 3] * sx, y2 = h / 2 - p[j * 3 + 1] * sy;
          if (Math.abs(x2 - x) + Math.abs(y2 - y) < 34) { g.moveTo(x, y); g.lineTo(x2, y2); } else g.rect(x - 0.8, y - 0.8, 1.6, 1.6);
        }
        g.stroke();
      }
      // The moment of change is covered: windows are rebuilt while the front is brightest.
      g.globalAlpha = Math.max(0, 1 - Math.abs(t - SWAP_AT) / 0.16) * 0.34;
      g.fillStyle = palette.paper;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    });
  }, []);
  return <canvas ref={ref} data-environment-veil aria-hidden style={{ position: "fixed", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 8900 }} />;
}
