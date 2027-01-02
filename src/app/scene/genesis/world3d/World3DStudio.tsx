/**
 * LÉLU — 3D STUDIO. One window, opened from Work like every other studio: the world in the middle, what is in it at the
 * left, eleven workspaces at the right; on a phone the world above and the workspaces as a sheet you can pull.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { Brush, Camera, Copy, Eye, EyeOff, Grid3x3, Maximize, Move, Play, Redo2, Rotate3d, Scaling, Square, SquareStack, Trash2, Undo2, View } from "lucide-react";
import GenesisWindowFrame from "../GenesisWindowFrame";
import { placeAsset } from "../../../../core/world3d/Library";
import { preloadImages } from "../../../../core/creative/kit/SceneGeometry";
import { saveFile } from "../../../../core/creative/kit/VisualArtifacts";
import World3DStore from "../../../../core/world3d/World3DStore";
import type { Vec3 } from "../../../../core/world3d/WorldDocument";
import { B, Clock } from "./kit";
import { WORKSPACES, WorkspacePanel, takeFile, type Studio, type Workspace } from "./panels";
import { Viewport3D, type Tool } from "./Viewport3D";
import "./world3d.css";

const TOOLS: Array<[Tool, string, typeof Move]> = [["look", "Look round", View], ["move", "Move", Move], ["turn", "Turn", Rotate3d], ["size", "Size", Scaling], ["sculpt", "Clay", Brush]];

export default function World3DStudio({ onClose }: { onClose: () => void }) {
  const store = World3DStore.getInstance(), view = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const host = useRef<HTMLDivElement>(null), vp = useRef<Viewport3D | null>(null), root = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Workspace>("world"), [tool, setTool] = useState<Tool>("look"), [snap, setSnap] = useState(false), [multi, setMulti] = useState(false), [toast, setToast] = useState(""), [drop, setDrop] = useState(false), [clock] = useState(() => new Clock()), [playing, setPlaying] = useState(false), [filming, setFilming] = useState(false), [explode, setExplode] = useState(0), [brush, setBrush] = useState({ amount: 0.12, radius: 0.35 }), [placing, setPlacing] = useState<{ id: string; name: string } | null>(null), [sheet, setSheet] = useState(46);
  const placingRef = useRef(placing); placingRef.current = placing;
  const say = useCallback((t: string) => setToast(t), []);
  const [said, setSaid] = useState(""); useEffect(() => { if (toast.length > 110) setSaid(toast); }, [toast]); useEffect(() => setSaid(""), [tab]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), Math.min(9000, 2600 + toast.length * 45)); return () => clearTimeout(t); }, [toast]);
  const run = useCallback(async (what: string, job: () => Promise<string | void>) => { store.setBusy(what); try { const r = await job(); setToast(r || ""); } catch (e) { const m = e instanceof Error ? e.message : String(e); setToast(m === "stopped" ? "Stopped." : m.replace(/^./, (c) => c.toUpperCase())); } finally { store.setBusy(null); } }, [store]);
  const putAt = useCallback((id: string, name: string, at: Vec3) => void run("Placing it", async () => { const r = await placeAsset(store.doc, id, { at }); await preloadImages(store.doc.world.images); store.changed(r.ids, `placed ${name}`); await new Promise((ok) => setTimeout(ok, 120)); const v = vp.current; if (v && !v.holds(r.ids)) v.see(store.doc.frame(r.ids, undefined, Math.min(1, v.aspect))); /* a large thing set down right before the eye */ return `${name} is placed.`; }), [run, store]);

  useEffect(() => {
    void store.ready(); if (!host.current) return;
    const v = (vp.current = new Viewport3D(host.current, { pick: (ids, add) => store.select(ids, add ? "toggle" : "set"), edit: (ops, label) => { const r = store.edit(ops, label); if (!r.ok) setToast(r.reason); }, place: (at) => { const p = placingRef.current; if (p) { setPlacing(null); putAt(p.id, p.name, at); } }, time: clock.set, filmEnd: () => setFilming(false) }));
    void preloadImages(store.doc.world.images).then(() => v.show(store.doc, store.getSnapshot().selected)); if (v.software) setToast("This browser gives no WebGL, so the world is drawn with the processor: simpler, and slower to turn.");
    return () => { vp.current = null; v.dispose(); void store.saveNow(); };
  }, [store, putAt]);
  useEffect(() => { vp.current?.show(store.doc, view.selected); }, [store, view.world, view.world.version, view.world.updatedAt, view.world.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { vp.current?.choose(view.selected); }, [view.selected]);
  useEffect(() => { vp.current?.setTool(tool); }, [tool]); useEffect(() => { vp.current?.setSnap(snap ? 0.25 : 0); }, [snap]); useEffect(() => { vp.current?.setMulti(multi); }, [multi]); useEffect(() => { vp.current?.setBrush(brush.amount, brush.radius); }, [brush]); useEffect(() => { vp.current?.setExplode(explode); }, [explode]); useEffect(() => { if (vp.current) vp.current.placing = !!placing; }, [placing]);

  const play = (on: boolean) => { setPlaying(on); vp.current?.play(on); if (!on) clock.set(0); }, film = (on: boolean) => { setFilming(on); vp.current?.startFilm(on); };
  const photo = () => void run("Taking the picture", async () => { const b = await vp.current!.picture(); const url = URL.createObjectURL(b); store.doc.world.preview = undefined; if (root.current) root.current.dataset.photo = String(b.size); URL.revokeObjectURL(url); await saveFile(new Uint8Array(await b.arrayBuffer()), `${view.world.name.replace(/[^\w-]+/g, "-") || "world"}.png`, "image/png"); store.changed(); return `The picture is saved (${Math.round(b.size / 1024)} KB).`; });
  const edit = (op: "duplicate" | "remove") => { const r = store.edit([op === "duplicate" ? { op, ids: view.selected, offset: [0.8, 0, 0.4] } : { op, ids: view.selected }]); if (!r.ok) setToast(r.reason); };

  const keys = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey; let did = true;
    if (cmd && k === "z") { if (e.shiftKey) store.redo(); else store.undo(); } else if (cmd && k === "y") store.redo(); else if (cmd && k === "d" && view.selected.length) edit("duplicate"); else if (cmd && k === "a") store.select(view.world.objects.map((o) => o.id)); else if (cmd) did = false;
    else if ((k === "delete" || k === "backspace") && view.selected.length) edit("remove"); else if (k === "escape" && (view.selected.length || placing)) { setPlacing(null); store.select([]); } else if (k === "q") setTool("look"); else if (k === "w") setTool("move"); else if (k === "e") setTool("turn"); else if (k === "r") setTool("size"); else if (k === "f") vp.current?.see(store.doc.frame(view.selected.length ? view.selected : undefined, undefined, Math.min(1, vp.current.aspect))); else did = false;
    if (did) { e.preventDefault(); e.stopPropagation(); }
  };
  const onDrop = (e: React.DragEvent) => { e.preventDefault(); setDrop(false); const at = vp.current?.spotAt(e.clientX, e.clientY) ?? [0, 0, 0], id = e.dataTransfer.getData("text/lelu-asset"), f = e.dataTransfer.files[0]; if (id) putAt(id, "It", at); else if (f) void run("Reading the file", () => takeFile(studio, f, store.doc.world.objects.length ? at : undefined)); };

  const tree = useMemo(() => {
    const w = view.world, chosen = new Set(view.selected);
    const row = (ids: string[], name: string, hidden: boolean, key: string, kids?: React.ReactNode) => <li key={key}><div className="w3-node" data-on={ids.every((i) => chosen.has(i))} data-off={hidden}><button type="button" onClick={(e) => store.select(ids, multi || e.shiftKey || e.metaKey || e.ctrlKey ? "toggle" : "set")}>{name}</button><button type="button" className="eye" aria-label={`${hidden ? "Show" : "Hide"} ${name}`} onClick={() => store.edit([{ op: hidden ? "show" : "hide", ids }])}>{hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button></div>{kids}</li>;
    // Jointed parts under the part they hang on.
    const under = (list: typeof w.objects, parent: string | undefined, inside: Set<string>, depth = 0): React.ReactNode => { const mine = list.filter((o) => (o.parentId && inside.has(o.parentId) ? o.parentId : undefined) === parent); return mine.length && depth < 12 ? <ul>{mine.slice(0, 200).map((o) => row([o.id], o.name, !!o.hidden, o.id, under(list, o.id, inside, depth + 1)))}</ul> : null; };
    return <nav aria-label="What is in the world" data-w3="tree"><ul>{w.groups.map((g) => { const list = w.objects.filter((o) => o.groupId === g.id), ids = list.map((o) => o.id), inGroup = ids.some((i) => chosen.has(i)); return list.length ? row(ids, `${g.name} (${list.length})`, list.every((o) => o.hidden), g.id, inGroup ? under(list, undefined, new Set(ids)) : null) : null; })}</ul>{under(w.objects.filter((o) => !o.groupId), undefined, new Set(w.objects.filter((o) => !o.groupId).map((o) => o.id)))}{w.objects.length ? null : <p className="w3-note">Nothing yet.</p>}</nav>;
  }, [view, multi, store]);
  const studio: Studio = { store, view, vp: () => vp.current, go: setTab, run, say, place: (id, name) => { setPlacing({ id, name }); setSheet((h) => Math.min(h, 46)); }, explode, setExplode, clock, playing, play, filming, film, tree: <div className="w3-tree inline">{tree}</div>, brush, setBrush: (b) => { setBrush(b); setTool("sculpt"); } };
  const pull = (e: ReactPointerEvent<HTMLButtonElement>) => { const h = root.current?.clientHeight ?? 600, y = e.clientY, from = sheet; let moved = false; const el = e.currentTarget; el.setPointerCapture(e.pointerId); const mv = (x: PointerEvent) => { if (Math.abs(x.clientY - y) > 4) moved = true; setSheet(Math.max(14, Math.min(72, from + ((y - x.clientY) / h) * 100))); }, up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); if (!moved) setSheet(from > 20 ? 14 : 46); }; el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); };
  const message = view.busy ?? (placing ? `Tap where ${placing.name} shall stand` : toast || view.trouble || "");

  return <GenesisWindowFrame eyebrow="Work" title="3D Studio" onClose={onClose} closeLabel="Close" width="min(96vw, 1240px)" maxHeight="92svh" zoomable={false}>
    <div className="w3" ref={root} data-w3-studio data-tool={tool} style={{ ["--w3-sheet" as string]: `${sheet}%` }} onKeyDown={keys}>
      <div className="w3-bar">
        <input className="w3-name" key={view.world.id + view.world.name} defaultValue={view.world.name} aria-label="Name of the world" onBlur={(e) => { const n = e.currentTarget.value.trim(); if (n && n !== store.doc.world.name) { store.doc.world.name = n.slice(0, 80); store.changed(); } }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        <span className="w3-state" role="status">{{ saved: "Saved on this device", saving: "Saving…", memory: "Kept until you close the page", failed: "Not saved" }[view.saved]}</span>
        <B label="Undo" data-w3="undo" disabled={!view.canUndo} onClick={() => store.undo()}><Undo2 size={16} /></B><B label="Redo" data-w3="redo" disabled={!view.canRedo} onClick={() => store.redo()}><Redo2 size={16} /></B><B label={playing ? "Stop" : "Play"} on={playing} data-w3="bar-play" onClick={() => play(!playing)}>{playing ? <Square size={15} /> : <Play size={16} />}</B><B label="Take a picture" data-w3="photo" disabled={!view.world.objects.length} onClick={photo}><Camera size={16} /></B>
      </div>
      <div className="w3-tree">{tree}</div>
      <div className="w3-view" data-drop={drop} data-busy={view.busy ?? undefined} onDragOver={(e) => { e.preventDefault(); setDrop(true); }} onDragLeave={() => setDrop(false)} onDrop={onDrop}>
        <div ref={host} style={{ position: "absolute", inset: 0 }} />
        <div className="w3-tools" role="toolbar" aria-label="Tools">{TOOLS.map(([id, name, Icon]) => <B key={id} label={name} on={tool === id} data-w3={`tool-${id}`} onClick={() => setTool(id)}><Icon size={17} /></B>)}</div>
        <div className="w3-tools right"><B label="See everything" data-w3="see-all" onClick={() => vp.current?.see(store.doc.frame(view.selected.length ? view.selected : undefined, undefined, Math.min(1, vp.current.aspect)))}><Maximize size={16} /></B><B label="Choose several" on={multi} data-w3="multi" onClick={() => setMulti(!multi)}><SquareStack size={16} /></B><B label="Snap to a grid" on={snap} data-w3="snap" onClick={() => setSnap(!snap)}><Grid3x3 size={16} /></B></div>
        {!view.world.objects.length && !view.busy ? <p className="w3-empty">An empty world. Say what shall stand here, add a shape, or drop a picture or a model in.</p> : null}
        {view.selected.length && !playing && !placing ? <div className="w3-context" role="toolbar" aria-label="For what is chosen"><B onClick={() => setTab("object")} on={tab === "object"}>{view.selected.length === 1 ? store.doc.find(view.selected[0])?.name : `${view.selected.length} parts`}</B><B onClick={() => setTab("material")} on={tab === "material"} data-w3="ctx-material">Surface</B><B onClick={() => setTab("motion")} on={tab === "motion"}>Movement</B><B label="Copy it" onClick={() => edit("duplicate")}><Copy size={16} /></B><B label="Delete it" data-w3="ctx-remove" onClick={() => edit("remove")}><Trash2 size={16} /></B></div> : null}
        {message ? <div className="w3-toast" role="status" data-w3="toast"><span>{message}</span></div> : null}
      </div>
      <div className="w3-side">
        <button type="button" className="w3-grip" aria-label="Pull to make the tools larger or smaller" data-w3="grip" onPointerDown={pull} />
        <div className="w3-tabs" role="tablist" aria-label="Workspaces">{WORKSPACES.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} data-w3={`tab-${id}`} onClick={(e) => { setTab(id); if (sheet < 30) setSheet(46); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest" }); }}>{name}</button>)}</div>
        <div className="w3-panel" role="tabpanel" data-w3-panel={tab}><WorkspacePanel id={tab} s={studio} />{said ? <p className="w3-note w3-said">{said}</p> : null}</div>
      </div>
    </div>
  </GenesisWindowFrame>;
}
