/** Tabs as the structure their world is made of: bubbles on a current, limbs of a branch, petals, shards, nodes on a trace, notes. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { tabLayout, type ArrangeOp, type Arrangement } from "../../../../core/browser/BrowserArrangement";
import type { TabForm } from "../../../../core/environment/EnvironmentSchema";
import { Mark, type FieldPage } from "./BrowserField";

interface Props { pages: Array<FieldPage & { parent?: string }>; active: string; form: TabForm; a: Arrangement; apply: (op: ArrangeOp) => void; onSelect: (id: string) => void; onClose: (id: string) => void; extra: ReactNode }
export default function BrowserTabs({ pages, active, form, a, apply, onSelect, onClose, extra }: Props) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(390);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => el.clientWidth && setW(el.clientWidth), o = typeof ResizeObserver !== "undefined" ? new ResizeObserver(read) : null;
    read();
    o?.observe(el);
    return () => o?.disconnect();
  }, []);
  // A closed group is one place in the structure; its pages come back when it is opened.
  const closed = a.groups.filter((g) => g.collapsed), inside = new Set(closed.flatMap((g) => g.tabs).filter((t) => t !== active));
  const shown = pages.filter((p) => !inside.has(p.id));
  const t = tabLayout(form, shown.map((p) => p.id), active, w, Object.fromEntries(pages.map((p) => [p.id, p.parent])));
  useEffect(() => { ref.current?.querySelector<HTMLElement>('[data-on="true"]')?.scrollIntoView?.({ block: "nearest", inline: "center" }); }, [active, form]);
  const groupOf = (id: string) => a.groups.findIndex((g) => g.tabs.includes(id));
  return (
    <div className="lbr-tabs lbt" data-tab-form={form}>
      <div className="lbt-scroll" ref={ref}>
      <div className="lbt-field" role="tablist" aria-label="Browser tabs" style={{ width: t.width, height: t.height }}>
        {t.path ? <svg className="lbt-path" width={t.width} height={t.height} aria-hidden><path d={t.path} /></svg> : null}
        {t.nodes.map((n) => {
          const p = pages.find((x) => x.id === n.id)!, name = p.title || p.url || "New tab", g = groupOf(n.id);
          return (
            <div key={n.id} className="lbt-tab" role="tab" tabIndex={0} aria-selected={n.id === active} aria-label={name} data-tab={n.id} data-on={n.id === active} data-named={n.named} data-group={g >= 0 ? g % 4 : undefined} title={g >= 0 ? `${name} (${a.groups[g].name})` : name}
              style={{ width: n.w, height: n.h, transform: `translate(${n.x}px, ${n.y}px) rotate(${n.rotate}deg)` }} onClick={() => onSelect(n.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(n.id); } if (e.key === "Delete") onClose(n.id); if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); apply({ op: "reorder", id: n.id, to: pages.findIndex((x) => x.id === n.id) + (e.key === "ArrowLeft" ? -1 : 1) }); } }}>
              <span className="lbt-mark" style={n.named ? undefined : { rotate: `${-n.rotate}deg` }} aria-hidden>{(p.title || p.url.replace(/^https?:\/\/(www\.)?/, "") || "N").slice(0, 1).toUpperCase()}</span>
              {n.named ? <span className="lbt-name">{name}</span> : null}
              {n.named && n.id === active && pages.length > 1 ? <button type="button" className="lbt-x" aria-label={`Close tab ${name}`} onClick={(e) => { e.stopPropagation(); onClose(n.id); }}><Mark d="M4 4l6 6M10 4l-6 6" /></button> : null}
            </div>
          );
        })}
      </div>
      </div>
      <div className="lbt-extra">
        {a.groups.map((g, i) => <button key={g.id} type="button" className="lbt-group" data-group={i % 4} aria-expanded={!g.collapsed} onClick={() => apply({ op: "collapse", id: g.id, collapsed: !g.collapsed })}>{g.name} {g.tabs.length}</button>)}
        {extra}
      </div>
    </div>
  );
}
