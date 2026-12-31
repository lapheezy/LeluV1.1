/**
 * THE PAGES (Mission 47.1). One element per open page, always in the same order in the document: changing the
 * form moves and scales those elements and never remounts them, so every page keeps running, with its scroll
 * position and whatever was typed into it, through every transformation.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { pageLayout, type ArrangeOp, type Arrangement, type Pane } from "../../../../core/browser/BrowserArrangement";
import type { BrowserForm } from "../../../../core/environment/EnvironmentSchema";
import type { Form } from "../../../../core/environment/forms";
import FlatForm from "../../worlds/FlatForm";
import { useWindowEnvironment } from "../environment/useEnvironment";
import "./browserForms.css";

export interface FieldPage { id: string; title: string; url: string }
interface Props { pages: FieldPage[]; active: string; recent: string[]; form: BrowserForm; shape: Form; a: Arrangement; apply: (op: ArrangeOp) => void; onSelect: (id: string) => void; onClose: (id: string) => void; render: (id: string, pane: Pane) => ReactNode }

export default function BrowserField({ pages, active, recent, form, shape, a, apply, onSelect, onClose, render }: Props) {
  const ref = useRef<HTMLDivElement>(null), world = useWindowEnvironment()?.world ?? null;
  const [size, setSize] = useState({ w: 390, h: 560 });
  const [drag, setDrag] = useState<{ id: string; mode: "move" | "size" | "ratio"; dx: number; dy: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { const w = el.clientWidth, h = el.clientHeight; if (w && h) setSize((s) => (s.w === w && s.h === h ? s : { w, h })); };
    read();
    const o = typeof ResizeObserver !== "undefined" ? new ResizeObserver(read) : null;
    o?.observe(el);
    return () => o?.disconnect();
  }, []);
  const ids = pages.map((p) => p.id).join("|");
  const { panes, tray, divider } = useMemo(() => pageLayout({ ids: ids.split("|"), active, recent, w: size.w, h: size.h, form, a, shape }), [ids, active, recent, size, form, a, shape]);

  // Dragging moves the element directly; the arrangement is written once, when the finger lifts.
  const begin = (e: ReactPointerEvent, p: Pane | null, mode: "move" | "size" | "ratio") => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY, id = p?.id ?? "", target = e.currentTarget as HTMLElement;
    try { target.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    if (p) { onSelect(id); apply({ op: "front", id }); }
    let last = { dx: 0, dy: 0 };
    const move = (ev: PointerEvent) => { last = { dx: ev.clientX - x0, dy: ev.clientY - y0 }; setDrag({ id, mode, ...last }); };
    const end = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
      setDrag(null);
      const { dx, dy } = last;
      if (Math.abs(dx) + Math.abs(dy) < 4) return;
      if (mode === "ratio" && divider) { const pair = panes.filter((q) => q.shown && q.bar).slice(0, 2).map((q) => q.id); const ratio = divider.vertical ? (divider.x + dx) / size.w : (divider.y + dy) / size.h; apply({ op: "split", ids: a.split.length > 1 ? a.split : pair, ratio }); return; }
      if (!p) return;
      const at = { x: p.x / size.w, y: p.y / size.h, w: p.w / size.w, h: p.h / size.h };
      if (mode === "size") { apply({ op: "place", id, ...at, w: (p.w + dx) / size.w, h: (p.h + dy) / size.h }); return; }
      // Let go at an edge: the page docks there.
      const px = ev0.x + dx, py = ev0.y + dy;
      if (px < 14) apply({ op: "dock", id, side: "left" });
      else if (px > size.w - 14) apply({ op: "dock", id, side: "right" });
      else if (py > size.h - 14) apply({ op: "dock", id, side: "bottom" });
      else apply({ op: "place", id, ...at, x: (p.x + dx) / size.w, y: Math.max(0, p.y + dy) / size.h });
    };
    const box = ref.current!.getBoundingClientRect(), ev0 = { x: x0 - box.left, y: y0 - box.top };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  };

  // The document order never changes, whatever the tab order is: moving an iframe in the document reloads it.
  const stable = [...panes].sort((p, q) => (p.id < q.id ? -1 : 1));
  const title = (id: string) => { const p = pages.find((x) => x.id === id); return p?.title || p?.url || "New tab"; };
  return (
    <div ref={ref} className="lbf" data-form={form} data-dragging={drag ? "" : undefined} data-pages={pages.length}>
      {/* A window that covers a phone puts the 3D stage to rest, so this form draws the galaxy it stands in. */}
      {form === "galaxy" && world ? <div className="lbf-sky" style={{ background: `linear-gradient(${world.palette.sky.join(", ")})` }}><FlatForm world={world} /></div> : null}
      {stable.map((p) => {
        const moved = drag?.id === p.id && drag.mode === "move", sized = drag?.id === p.id && drag.mode === "size";
        return (
          <section
            key={p.id} className="lbf-pane" data-page={p.id} data-live={p.live} data-shown={p.shown} data-bar={p.bar} data-round={p.round} data-mini={(!p.live && p.w < 300) || undefined} aria-hidden={!p.shown} aria-label={title(p.id)}
            style={{ width: p.w + (sized ? Math.max(120 - p.w, drag!.dx) : 0), height: p.h + (sized ? Math.max(110 - p.h, drag!.dy) : 0), zIndex: p.z, opacity: p.opacity, transform: `translate(${p.x + (moved ? drag!.dx : 0)}px, ${Math.max(0, p.y + (moved ? drag!.dy : 0))}px) perspective(1400px) rotateY(${p.rotateY}deg) scale(${p.scale})`, "--fit": p.w / 390 } as CSSProperties}
          >
            {p.bar ? (
              <header className="lbf-bar" onPointerDown={p.free ? (e) => begin(e, p, "move") : undefined} onDoubleClick={() => apply({ op: a.places[p.id]?.max ? "restore" : "maximize", id: p.id })} data-free={p.free}>
                <b>{title(p.id)}</b>
                <button type="button" aria-label={`Minimise ${title(p.id)}`} onClick={() => { apply({ op: "minimize", id: p.id }); const next = pages.find((x) => x.id !== p.id && !a.places[x.id]?.min); if (p.live && next) onSelect(next.id); }} disabled={pages.length < 2}><Mark d="M3 11h8" /></button>
                <button type="button" aria-label={`${a.places[p.id]?.max ? "Restore" : "Maximise"} ${title(p.id)}`} onClick={() => { onSelect(p.id); apply({ op: a.places[p.id]?.max ? "restore" : "maximize", id: p.id }); }}><Mark d={a.places[p.id]?.max ? "M4.5 4.5h6v6h-6z" : "M2.5 2.5h9v9h-9z"} /></button>
                <button type="button" aria-label={`Close ${title(p.id)}`} onClick={() => onClose(p.id)}><Mark d="M3 3l8 8M11 3l-8 8" /></button>
              </header>
            ) : null}
            <div className="lbf-view">{render(p.id, p)}</div>
            {p.round ? <span className="lbf-name">{title(p.id)}</span> : null}
            {!p.live && p.shown ? <div role="button" tabIndex={0} className="lbf-front" aria-label={`Bring ${title(p.id)} forward`} onClick={() => onSelect(p.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(p.id)} /> : null}
            {p.free && p.live ? <i className="lbf-grip" onPointerDown={(e) => begin(e, p, "size")} aria-hidden /> : null}
          </section>
        );
      })}
      {divider ? <i className="lbf-divider" role="separator" aria-label="Move the split" data-vertical={divider.vertical} style={{ left: divider.x + (drag?.mode === "ratio" && divider.vertical ? drag.dx : 0), top: divider.y + (drag?.mode === "ratio" && !divider.vertical ? drag.dy : 0), width: divider.w, height: divider.h }} onPointerDown={(e) => begin(e, null, "ratio")} /> : null}
      {tray.length ? <div className="lbf-tray" aria-label="Minimised pages">{tray.map((id) => <button key={id} type="button" data-tray={id} onClick={() => { apply({ op: "restore", id }); onSelect(id); }}>{title(id)}</button>)}</div> : null}
    </div>
  );
}
export function Mark({ d }: { d: string }) { return <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden fill="none" stroke="currentColor" strokeWidth="var(--env-icon-w, 1.6)" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>; }
