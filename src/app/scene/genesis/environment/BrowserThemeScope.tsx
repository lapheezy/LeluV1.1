/**
 * The scope a browser window's own theme lives in (Mission 47.1, round 2). An element that takes no part in layout;
 * it carries the same attributes and variables the document carries for the cosmos, for the browsers' theme, and
 * the theme's existing rules find them there (plugins/themeScope.ts).
 *
 * It is always there for a browser window, themed or not: adding it later would rebuild the window and reload its pages.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { compositionFor, participationFor } from "../../../../core/interface/CosmosLanguages";
import BrowserThemeEngine from "../../../../core/environment/BrowserThemeEngine";
import AliveEngine from "../../../../core/environment/AliveEngine";
import { environmentStyle, paletteVariables } from "../../../../core/environment/EnvironmentStyle";
import InterfaceOrchestrator from "../../../../core/interface/InterfaceOrchestrator";
import { imageUrl } from "../../worlds/workspaceImages";
import useInterface from "../interface/useInterface";
import { reducedMotion, reformMs } from "./environmentDevice";
import { useBrowserTheme } from "./useEnvironment";

const STYLE_ID = "lelu-browser-theme", SCOPE = "[data-theme-scope]";

export default function BrowserThemeScope({ windowId, children }: { windowId: string; children: ReactNode }) {
  return participationFor(windowId).role === "browser" ? <Scope>{children}</Scope> : <>{children}</>;
}

function Scope({ children }: { children: ReactNode }) {
  const { shown, revision } = useBrowserTheme(), [reform, setReform] = useState<number | null>(null), first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const { state, durationMs } = BrowserThemeEngine.getInstance().coordinator;
    if (!state.running || state.mode !== "animated") return;
    const ms = reformMs(durationMs);
    setReform(ms);
    const t = window.setTimeout(() => setReform(null), ms + 50);
    return () => { window.clearTimeout(t); setReform(null); };
  }, [revision]);
  const attributes = shown ? {
    "data-theme-scope": "browsers", ...environmentStyle(shown, { reducedMotion: reducedMotion() }).attributes,
    "data-cosmos-language": "environment", "data-cosmos-composition": compositionFor(BrowserThemeEngine.getInstance().languageId()).id, "data-cosmos-tone": shown.tone,
    ...(reform !== null ? { "data-env-reform": "" } : {}),
  } : {};
  return <div data-browser-scope style={{ display: "contents", ...(reform !== null ? { "--env-reform-ms": `${reform}ms` } : {}) } as React.CSSProperties} {...attributes}>{children}</div>;
}

/** Writes the variables of the browsers' theme, for every browser window at once. Mounted once (EnvironmentRuntime). */
export function useBrowserThemeStyle(mobile: boolean): void {
  const { shown, revision } = useBrowserTheme(), config = useInterface().effective;
  const [urls, setUrls] = useState<{ texture?: string; ornament?: string }>({}), assetKey = JSON.stringify(shown?.assets ?? {});
  useEffect(() => {
    let live = true;
    const assets = JSON.parse(assetKey) as Record<string, string>;
    void Promise.all((["texture", "ornament"] as const).map(async (k) => [k, assets[k] ? await imageUrl(assets[k]).catch(() => null) : null] as const)).then((all) => live && setUrls(Object.fromEntries(all.filter(([, u]) => u))));
    return () => { live = false; };
  }, [assetKey]);
  const rule = useRef<CSSStyleRule | null>(null);
  useEffect(() => {
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!shown) { el?.remove(); rule.current = null; return; }
    if (!el) { el = document.createElement("style"); el.id = STYLE_ID; document.head.appendChild(el); }
    const s = environmentStyle(shown, { mobile, reducedMotion: reducedMotion(), families: InterfaceOrchestrator.customFamilies(config), urls });
    const palette = BrowserThemeEngine.getInstance().palette() ?? shown.palette;
    el.textContent = `${SCOPE} {\n${Object.entries({ ...s.structure, ...paletteVariables(palette) }).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`;
    rule.current = (el.sheet?.cssRules[0] as CSSStyleRule | undefined) ?? null;
  }, [shown, revision, mobile, urls, config]);
  // Only the colours move during a change, in one rule, twenty times a second; the last frame lands on the theme itself.
  useEffect(() => {
    const engine = BrowserThemeEngine.getInstance();
    let at = 0;
    return engine.onFrame((palette) => {
      const now = performance.now();
      if (!palette || !rule.current || (engine.coordinator.state.running && now - at < 50)) return;
      at = now;
      for (const [k, v] of Object.entries(paletteVariables(palette))) rule.current.style.setProperty(k, v);
    });
  }, []);
  // Round 13: the browser theme is alive too. Season and Invert move its colours; Distort and Invert warp its light.
  useEffect(() => {
    const alive = AliveEngine.getInstance(), engine = BrowserThemeEngine.getInstance();
    let raf = 0, last = 0, turning = -1;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (!rule.current || engine.coordinator.state.running) return;
      const turn = alive.alter.browsers.invert;
      if (t - last < (Math.abs(turn - turning) > 0.002 ? 180 : 2500)) return; // round 14: the season in small steps, a turn closely
      last = t; turning = turn;
      const d = engine.getView().shown;
      if (!d) return;
      const p = alive.palette("browsers", engine.palette() ?? d.palette);
      for (const [k, v] of Object.entries(paletteVariables(p))) if (rule.current.style.getPropertyValue(k) !== v) rule.current.style.setProperty(k, v);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
}
