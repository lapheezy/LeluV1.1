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
      {/* In every weight. A light device holds the 3D space still, so there the falling columns behind the windows are drawn here too. */}
      {shown?.geometry.form === "code" ? <CodeAcross rain={light} /> : null}
      {running && engine.coordinator.state.mode === "animated" ? <Veil key={engine.coordinator.state.id} /> : null}
    </>
  );
}

/** A world of code is also in front of the glass: lines drift behind the windows, columns fall along both edges. Compositor only. */
function CodeAcross({ rain }: { rain: boolean }) {
  const line = (i: number) => CODE_LINES[(i * 5) % CODE_LINES.length];
  const column = (i: number, place: React.CSSProperties) => <b key={`c${i}`} data-falls style={{ ...place, "--d": `${11 + (i * 3.4) % 9}s`, "--o": `${-i * 4.7}s` } as React.CSSProperties}>{[...(line(i + 6) + line(i + 9)).replace(/\s/g, "")].join("\n")}</b>;
  return (
    <>
      <div className="env-code" data-place="behind" aria-hidden>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <b key={i} style={{ top: `${23 + i * 8.5}%`, fontSize: 11 + (i % 3) * 2, "--d": `${26 + (i * 7) % 19}s`, "--o": `${-i * 8.3}s` } as React.CSSProperties}>{line(i)}</b>)}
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
