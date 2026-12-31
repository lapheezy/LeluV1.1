/**
 * THE ISOLATED PREVIEW (Mission 47.1). Builds a design for real, away from the app, and measures it.
 *
 * A hidden frame of its own document gets the app's stylesheets and the DESIGN's attributes and variables, so the
 * same rules that would dress the app dress the preview, and nothing leaks either way. In it: the real notice, the
 * real browser tabs, a window, reading text and a chat box. Beside it the design's 3D world draws for about a
 * second. The live app is not touched, and everything is removed again.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense } from "react";
import { createRoot } from "react-dom/client";
import { emptyArrangement } from "../../../../../core/browser/BrowserArrangement";
import type { EnvironmentDefinition } from "../../../../../core/environment/EnvironmentSchema";
import { environmentStyle } from "../../../../../core/environment/EnvironmentStyle";
import type { Trial } from "../../../../../core/environment/evaluate";
import { BUILTIN_ENVIRONMENTS } from "../../../../../core/environment/worlds";
import { contrastRatio } from "../../../../../core/interface/DesignTokens";
import { getFont, googleFontsUrl } from "../../../../../core/interface/FontLibrary";
import ImportedFonts from "../../../../../core/interface/ImportedFonts";
import type { WorldConfig } from "../../../../../core/worlds/WorldSchema";
import { getPerformance } from "../../../../../core/performance/PerformanceMode";
import { WorldScene } from "../../../worlds/World3D";
import BrowserTabs from "../../browser/BrowserTabs";
import { NoticeCard } from "../../GenesisNotificationCenter";
import "../../browser/browserForms.css";

const W = 390, H = 780;
/** The app's own window buttons and tabs are 32 to 46px high; the accessibility minimum (WCAG 2.2) is 24px. */
const MIN_TOUCH = 32;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const within = <T,>(p: Promise<T>, ms: number, otherwise: T): Promise<T> => Promise.race([p, wait(ms).then(() => otherwise)]);

function Sample({ d }: { d: EnvironmentDefinition }) {
  const pages = ["Tide tables", "Field notes", "Letters", "Maps"].map((title, i) => ({ id: `p${i}`, title, url: `https://example.org/${i}`, active: i === 0 }));
  const none = () => {};
  return (
    <div style={{ position: "absolute", inset: 0, padding: 12, display: "grid", gap: 12, alignContent: "start", fontFamily: "var(--cl-font)", color: "var(--env-ink)" }}>
      <NoticeCard n={{ id: "trial", title: "Your study is ready", body: "Eleven sources agreed and two did not.", type: "proactive", priority: 1, created: 0 } as unknown as Parameters<typeof NoticeCard>[0]["n"]} entry={d.notifications.entry} leaving={false} onLeave={none} onMinimize={none} />
      <div data-lelu-module-window="trial" data-trial="window" style={{ position: "relative" }}>
        <div className="genesis-window-frame" style={{ background: "var(--env-paper)" }}>
          <div className="cl-chrome" style={{ height: 40 }}><strong className="clc-label" data-fit="window title">Workspace notes</strong><span className="clc-controls"><button type="button" className="clc-btn" aria-label="Close">×</button></span></div>
          <div data-lelu-module-content="trial" style={{ padding: 14 }}>
            <h2 data-fit="heading" style={{ fontFamily: "var(--cl-font-head)", fontWeight: "var(--cl-head-weight)" as never, textTransform: "var(--cl-head-case)" as never, letterSpacing: "var(--cl-head-track)", fontSize: `${d.typography.size * d.typography.ratio ** 2}px`, margin: "0 0 6px" }}>What the tide leaves behind</h2>
            <p data-read style={{ fontSize: `${d.typography.size}px`, lineHeight: d.typography.lineHeight, margin: 0, background: "var(--env-paper)", color: "var(--env-ink)" }}>Reading text has to stay comfortable for a whole page, at the size and in the type this design asks for.</p>
            <button type="button" data-touch style={{ marginTop: 10 }}>Open the notes</button>
          </div>
        </div>
      </div>
      <div className="lbr" data-trial="browser" style={{ position: "relative", background: "var(--env-paper)" }}><BrowserTabs pages={pages as never} active="p0" form={d.browser.tabs} a={emptyArrangement()} apply={none} onSelect={none} onClose={none} extra={null} /></div>
    </div>
  );
}

function Count({ done }: { done: (ms: number) => void }) {
  const s = { n: 0, t: 0, warm: 0, over: false };
  useFrame((_, dt) => {
    if (s.over) return;
    // The first frames compile shaders and build geometry; on a slow device that takes most of a second.
    if ((s.warm += dt) < 0.9 || s.warm - dt < 0.9) return;
    s.t += dt; s.n++;
    if (s.t > 1 && s.n > 3) { s.over = true; done((s.t / s.n) * 1000); }
  });
  return null;
}
/** Milliseconds a frame for one world at phone size, or null if it could not be drawn in time. */
async function paceOf(world: WorldConfig): Promise<number | null> {
  const host = document.createElement("div");
  // Under the app and see-through: it has to be "on screen" for the browser to draw it.
  host.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;opacity:0;pointer-events:none;z-index:-1`;
  host.setAttribute("aria-hidden", "true");
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    return await within(new Promise<number | null>((ok) => root.render(
      <Canvas dpr={1} frameloop="always" camera={{ position: [0, world.camera.height, world.camera.distance], fov: 55, near: 0.5, far: 1200 }} onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => ok(null))}>
        <Suspense fallback={null}><WorldScene world={world} budget={{ scale: 0.6 * world.density, motion: world.motion }} /></Suspense>
        <Count done={ok} />
      </Canvas>,
    )), 9000, null);
  } finally { root.unmount(); host.remove(); }
}
let ocean: Promise<number | null> | null = null;
const webgl2 = () => { try { const c = document.createElement("canvas"), g = c.getContext("webgl2"); g?.getExtension("WEBGL_lose_context")?.loseContext(); return !!g; } catch { return false; } };

export async function tryInIsolation(d: EnvironmentDefinition, o: { time: boolean } = { time: true }): Promise<Trial> {
  const t0 = performance.now(), frame = document.createElement("iframe");
  frame.title = "Isolated preview";
  frame.setAttribute("aria-hidden", "true");
  frame.dataset.isolatedPreview = d.id;
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:0;top:0;width:${W}px;height:${H}px;border:0;opacity:0;pointer-events:none;z-index:-1`;
  document.body.appendChild(frame);
  const doc = frame.contentDocument!, root = doc.documentElement, own = ImportedFonts.usedBy(d);
  let react: ReturnType<typeof createRoot> | null = null;
  try {
    for (const sheet of document.querySelectorAll('style:not(#lelu-environment), link[rel="stylesheet"]')) doc.head.appendChild(doc.importNode(sheet, true));
    const families = Object.fromEntries(own.map((f) => [f.id, f.family])), style = environmentStyle(d, { mobile: true, reducedMotion: true, families, urls: {} }), url = googleFontsUrl(style.fonts);
    if (url) { const l = doc.createElement("link"); l.rel = "stylesheet"; l.href = url; doc.head.appendChild(l); }
    const vars = doc.createElement("style");
    vars.textContent = `:root{${Object.entries({ ...style.structure, ...style.colours }).map(([k, v]) => `${k}:${v}`).join(";")}} body{margin:0;background:var(--env-paper)}`;
    doc.head.appendChild(vars);
    for (const [k, v] of Object.entries(style.attributes)) root.setAttribute(k, v);
    root.setAttribute("data-env-motion", "still");
    const host = doc.createElement("div");
    doc.body.appendChild(host);
    react = createRoot(host);
    react.render(<Sample d={d} />);
    for (let i = 0; i < 40 && !doc.querySelector("[data-read]"); i++) await wait(25);
    if (!doc.querySelector("[data-read]")) throw new Error("the preview did not draw");
    // Fonts that cannot be reached here fall back; the preview says which.
    const names = [...new Set([d.typography.heading, d.typography.body])].map((id) => getFont(id)?.family ?? families[id] ?? id);
    const loaded = await Promise.all(names.map(async (n) => (await within(doc.fonts.load(`16px "${n}"`).catch(() => []), 5000, [])).length > 0 || getFont(d.typography.body)?.licence === "system"));
    await wait(80);

    const win = frame.contentWindow!, overflow: string[] = [];
    // Against the surface it stands on: a phone's window rules decide how wide a window is, not the design.
    const cut = (el: Element | null, name: string) => { const home = el?.closest("[data-trial], .nt"); if (el && ((el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) || (home && el.getBoundingClientRect().right > home.getBoundingClientRect().right + 1))) overflow.push(name); };
    for (const el of doc.querySelectorAll("[data-fit]")) cut(el, (el as HTMLElement).dataset.fit!);
    cut(doc.querySelector(".nt-body"), "notice");
    for (const n of doc.querySelectorAll('.lbt-tab[data-on="true"] .lbt-name')) if (n.clientWidth < 24) overflow.push("the open tab's name");
    // Small icon keys inside a row are judged as rows; these are the controls a thumb goes for.
    const small = [...doc.querySelectorAll<HTMLElement>('[data-touch], .lbt-tab[data-on="true"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.height < MIN_TOUCH || r.width < MIN_TOUCH; }).length;
    const read = win.getComputedStyle(doc.querySelector("[data-read]")!), hex = (c: string) => { const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]; const k = c.startsWith("color(") ? 255 : 1; return `#${m.slice(0, 3).map((n) => Math.round(Math.min(255, n * k)).toString(16).padStart(2, "0")).join("")}`; };
    const contrast = contrastRatio(hex(read.color), hex(read.backgroundColor));
    const base = { ran: true as const, overflow, smallTargets: small, textPx: parseFloat(read.fontSize), contrast, fontsLoaded: names.filter((_, i) => loaded[i]), fontsMissing: names.filter((_, i) => !loaded[i]), buildMs: Math.round(performance.now() - t0) };

    if (!o.time) return { ...base, stage: null, stageNote: "only the chosen variant is timed" };
    if (getPerformance().mode === "light") return { ...base, stage: null, stageNote: "light weight is on, so the 3D world was not timed" };
    if (!webgl2()) return { ...base, stage: null, stageNote: "this device has no WebGL 2, so the 3D world was not timed" };
    const reference = await (ocean ??= paceOf(BUILTIN_ENVIRONMENTS[0].world)), ms = await paceOf(d.world);
    return ms === null ? { ...base, stage: null, stageNote: "its 3D world did not finish enough frames to be timed" } : { ...base, stage: { ms, baselineMs: reference } };
  } finally { const r = react; r?.unmount(); frame.remove(); }
}
