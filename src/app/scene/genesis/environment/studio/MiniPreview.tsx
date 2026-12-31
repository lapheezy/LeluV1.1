/**
 * An environment in miniature: its galaxy form, a window, browser tabs and a notice, drawn with its own
 * variables and nothing from the live app. It is how a draft is judged before it is tried for real.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { environmentStyle } from "../../../../../core/environment/EnvironmentStyle";
import type { EnvironmentDefinition } from "../../../../../core/environment/EnvironmentSchema";
import { formPoints } from "../../../../../core/environment/forms";
import ImportedFonts from "../../../../../core/interface/ImportedFonts";
import { fontFaceCss, googleFontsUrl } from "../../../../../core/interface/FontLibrary";
import { imageUrl } from "../../../worlds/workspaceImages";

export default function MiniPreview({ d }: { d: EnvironmentDefinition }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [urls, setUrls] = useState<{ texture?: string; ornament?: string }>({});
  const { texture, ornament } = d.assets;
  useEffect(() => {
    let live = true;
    void Promise.all([texture, ornament].map((s) => (s ? imageUrl(s).catch(() => null) : null))).then(([t, o]) => live && setUrls({ ...(t ? { texture: t } : {}), ...(o ? { ornament: o } : {}) }));
    return () => { live = false; };
  }, [texture, ornament]);
  const style = useMemo(() => environmentStyle(d, { mobile: true, reducedMotion: true, families: Object.fromEntries(ImportedFonts.list().map((f) => [f.id, f.family])), urls }), [d, urls]);

  // The draft's own fonts, without touching the live app's.
  const fonts = style.fonts.join(), own = ImportedFonts.usedBy(d), ownKey = own.map((f) => f.id).join();
  useEffect(() => {
    let live = true;
    const added: HTMLElement[] = [], url = googleFontsUrl(fonts.split(",").filter(Boolean));
    if (url) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = url; document.head.appendChild(l); added.push(l); }
    if (own.length) void Promise.all(own.flatMap((f) => [f.url, ...(f.faces ?? []).map((x) => x.url)]).map(async (u) => [u, await imageUrl(u).catch(() => null)] as const)).then((all) => {
      if (!live) return;
      const m = new Map(all), s = document.createElement("style");
      s.textContent = own.map((f) => fontFaceCss(f, (u) => (u.startsWith("img:") ? m.get(u) ?? null : u))).join("\n");
      document.head.appendChild(s);
      added.push(s);
    });
    return () => { live = false; added.forEach((e) => e.remove()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fonts, ownKey]);

  const form = d.geometry.form, { accent, accent2 } = d.palette, sky = d.world.palette.sky.join();
  useEffect(() => {
    const c = ref.current, g = c?.getContext("2d");
    if (!c || !g) return;
    const w = (c.width = 680), h = (c.height = 440), bg = g.createLinearGradient(0, 0, 0, h);
    sky.split(",").forEach((s, i) => bg.addColorStop(i / 2, s));
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const n = 1500, p = formPoints(form, n);
    g.lineWidth = 1.5;
    for (let i = 0; i < n; i++) {
      const x = w / 2 + p[i * 3] * w * 0.34, y = h * 0.36 - p[i * 3 + 1] * h * 0.42, j = Math.min(n - 1, i + 1), x2 = w / 2 + p[j * 3] * w * 0.34, y2 = h * 0.36 - p[j * 3 + 1] * h * 0.42;
      g.strokeStyle = g.fillStyle = i % 2 ? accent : accent2;
      if (Math.hypot(x2 - x, y2 - y) < 20) { g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); } else g.fillRect(x, y, 2, 2);
    }
  }, [form, accent, accent2, sky]);

  return (
    <div className="es-mini" data-mini data-form={form} data-corner={d.geometry.corner} style={{ ...style.structure, ...style.colours } as React.CSSProperties} aria-label={`Preview of ${d.name}`} role="img">
      <canvas ref={ref} />
      {urls.ornament ? <i className="es-mini-ornament" /> : null}
      <div className="es-mini-note" data-place={d.notifications.place}>A notice from LÉLU</div>
      <div className="es-mini-window">
        <div className="es-mini-bar"><b>Notes</b><i /><i /><i /></div>
        <div className="es-mini-tabs" data-tabs={d.browser.tabs}><span data-on>Tides</span><span>Maps</span><span>Letters</span></div>
        <p>Reading text at the size and in the type you chose. <em>Quiet text</em> sits beside it.</p>
        <button type="button" tabIndex={-1}>Open</button>
      </div>
    </div>
  );
}
