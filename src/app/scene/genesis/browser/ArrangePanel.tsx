/** Where the browser is reshaped by hand: its form, its tabs, the place of this page, groups, saved layouts. */
import { useState } from "react";
import type { ArrangeOp, Arrangement } from "../../../../core/browser/BrowserArrangement";
import { BROWSER_FORMS, TAB_FORMS, type BrowserForm, type TabForm } from "../../../../core/environment/EnvironmentSchema";
import type { FieldPage } from "./BrowserField";

export const FORM_LABEL: Record<BrowserForm, string> = { conventional: "One page", spatial: "Spatial", floating: "Floating", immersive: "Immersive", research: "Research", split: "Split view", canvas: "Canvas", documents: "Windows", galaxy: "Galaxy", wall: "Poster wall", feathers: "Feather fan", mirror: "Mirror", street: "Street", corridor: "Mirror corridor", };
export const TAB_LABEL: Record<TabForm, string> = { strip: "Strip", bubbles: "Bubbles", branches: "Branches", petals: "Petals", shards: "Shards", nodes: "Nodes", notes: "Notes", vents: "Vents", lines: "Lines", stickers: "Stickers", eyes: "Eyes", seams: "Seams", windows: "Windows", frames: "Frames", };
interface Props { a: Arrangement; form: BrowserForm; tabForm: TabForm; toolbar: "full" | "quiet"; inWorld: boolean; pages: FieldPage[]; active: string; apply: (op: ArrangeOp) => void; onRestore: (name: string) => void; onClose: () => void }
export default function ArrangePanel({ a, form, tabForm, toolbar, inWorld, pages, active, apply, onRestore, onClose }: Props) {
  const [name, setName] = useState(""), here = a.places[active] ?? {}, others = pages.filter((p) => p.id !== active), group = a.groups.find((g) => g.tabs.includes(active));
  const label = (p: FieldPage) => p.title || p.url.replace(/^https?:\/\/(www\.)?/, "") || "New tab";
  return (
    <div className="lba" role="dialog" aria-label="Arrange the browser">
      <header><b>Arrange</b><button type="button" onClick={onClose}>Done</button></header>
      <h4>Pages</h4>
      <div className="lba-row" role="radiogroup" aria-label="Browser form">{inWorld ? <button type="button" role="radio" aria-checked={a.form === null} data-browser-form="world" onClick={() => apply({ op: "form", form: null })}>As the world has it</button> : null}{BROWSER_FORMS.map((f) => <button key={f} type="button" role="radio" aria-checked={(inWorld ? a.form : form) === f} data-browser-form={f} onClick={() => apply({ op: "form", form: f })}>{FORM_LABEL[f]}</button>)}</div>
      <h4>Tabs</h4>
      <div className="lba-row" role="radiogroup" aria-label="Tab structure">{inWorld ? <button type="button" role="radio" aria-checked={a.tabForm === null} onClick={() => apply({ op: "tabs", tabForm: null })}>As the world has it</button> : null}{TAB_FORMS.map((f) => <button key={f} type="button" role="radio" aria-checked={(inWorld ? a.tabForm : tabForm) === f} data-browser-tabs={f} onClick={() => apply({ op: "tabs", tabForm: f })}>{TAB_LABEL[f]}</button>)}<button type="button" aria-pressed={toolbar === "quiet"} onClick={() => apply({ op: "toolbar", toolbar: toolbar === "quiet" ? "full" : "quiet" })}>Fewer buttons</button></div>
      <h4>This page</h4>
      <div className="lba-row">
        <button type="button" data-op="maximize" onClick={() => apply({ op: here.max ? "restore" : "maximize", id: active })}>{here.max ? "Smaller again" : "Maximise"}</button>
        {(["left", "right", "top", "bottom"] as const).map((side) => <button key={side} type="button" data-op={`dock-${side}`} aria-pressed={here.dock === side} disabled={!others.length} onClick={() => { if (form === "conventional" || form === "immersive") apply({ op: "form", form: "documents" }); apply(here.dock === side ? { op: "undock", id: active } : { op: "dock", id: active, side }); }}>Dock {side}</button>)}
      </div>
      {others.length ? <><h4>Split with</h4><div className="lba-row">{others.slice(0, 6).map((p) => <button key={p.id} type="button" data-split={p.id} onClick={() => apply({ op: "split", ids: [active, p.id] })}>{label(p)}</button>)}{form === "split" ? <button type="button" onClick={() => apply({ op: "unsplit" })}>End the split</button> : null}</div></> : null}
      <h4>Group and save</h4>
      <div className="lba-row">
        <input aria-label="Name for a group or layout" placeholder="Name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        <button type="button" data-op="group" disabled={!name.trim()} onClick={() => { apply({ op: "group", ids: [active, ...(group?.tabs ?? [])], name }); setName(""); }}>Group this page</button>
        <button type="button" data-op="save" disabled={!name.trim()} onClick={() => { apply({ op: "save", name, at: Date.now(), pages: pages.map((p) => ({ id: p.id, url: p.url, title: p.title })) }); setName(""); }}>Save layout</button>
      </div>
      {a.groups.length ? <div className="lba-row">{a.groups.map((g) => <span key={g.id}>{g.name}, {g.tabs.length} {g.tabs.length === 1 ? "page" : "pages"} {!g.tabs.includes(active) ? <button type="button" onClick={() => apply({ op: "group", ids: [...g.tabs, active], name: g.name })}>Add this page</button> : null}<button type="button" onClick={() => apply({ op: "ungroup", id: g.id })}>Ungroup</button></span>)}</div> : null}
      {a.saved.length ? <div className="lba-row">{a.saved.map((s) => <span key={s.name}>{s.name} <button type="button" data-restore={s.name} onClick={() => onRestore(s.name)}>Restore</button><button type="button" aria-label={`Delete layout ${s.name}`} onClick={() => apply({ op: "delete", name: s.name })}>Delete</button></span>)}</div> : null}
      <div className="lba-row"><button type="button" onClick={() => apply({ op: "reset" })}>Back to the starting layout</button></div>
    </div>
  );
}
