/**
 * LÉLU — 3D Studio: its eleven workspaces. Every button does its work on the open world through the same steps LÉLU's
 * own tools take; what cannot be done here and now says why.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PRESETS, PRIMITIVES } from "../../../../core/creative/kit/Scene3D";
import { MODIFIERS, TEXTURES, pixelsOf, registerImage } from "../../../../core/creative/kit/SceneGeometry";
import { saveFile } from "../../../../core/creative/kit/VisualArtifacts";
import { BUILDERS } from "../../../../core/creative/kit/build";
import { makeFromText } from "../../../../core/world3d/AssetFactory";
import { backends, blenderFinish, blenderRender, modlyAddress, pictureToWorld, setModly, type Backend, type PictureJob } from "../../../../core/world3d/Backends";
import { critique, readReference, refine, suggestions, type Judgement, type Reference, type Round } from "../../../../core/world3d/Critic";
import { importModel } from "../../../../core/world3d/GlbImport";
import * as Library from "../../../../core/world3d/Library";
import { MOTIONS, RECIPES, figure, motionFor, type FigureLook } from "../../../../core/world3d/Recipes";
import { combine, exportSolid, precise } from "../../../../core/world3d/Solids";
import type { Picture } from "../../../../core/world3d/SoftRender";
import type World3DStore from "../../../../core/world3d/World3DStore";
import { filmLength, thumbnail, type StudioView } from "../../../../core/world3d/World3DStore";
import { EditableWorld, type MaterialPatch, type StudioObject, type Vec3, type WorldOp } from "../../../../core/world3d/WorldDocument";
import { B, Color, Note, Pick, Row, Slide, Three, Tick, ups, when, type Clock } from "./kit";
import type { Viewport3D } from "./Viewport3D";

export interface Studio { store: World3DStore; view: StudioView; vp: () => Viewport3D | null; go: (w: Workspace) => void; run: (what: string, job: () => Promise<string | void>) => Promise<void>; say: (t: string) => void; place: (assetId: string, name: string) => void; explode: number; setExplode: (n: number) => void; clock: Clock; playing: boolean; play: (on: boolean) => void; filming: boolean; film: (on: boolean) => void; tree: ReactNode; brush: { amount: number; radius: number }; setBrush: (b: { amount: number; radius: number }) => void }
export const WORKSPACES = [["world", "World"], ["object", "Object"], ["factory", "Make"], ["material", "Material"], ["light", "Light"], ["motion", "Animate"], ["character", "Character"], ["mechanical", "Mechanical"], ["critic", "Check"], ["library", "Library"], ["worlds", "Worlds"]] as const;
export type Workspace = (typeof WORKSPACES)[number][0];
const selectionOf = (s: Studio): StudioObject[] => { const set = new Set(s.view.selected); return s.view.world.objects.filter((o) => set.has(o.id)); };
const edit = (s: Studio, ops: WorldOp[], label?: string) => s.store.edit(ops, label);
const Nothing = ({ s }: { s: Studio }) => <Note>{s.view.world.objects.length ? "Tap a thing in the world to choose it. Tap it again to take just one part of it." : "The world is empty. Make something first."}</Note>;
const url = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(b); });
const keep = (bytes: Uint8Array, name: string, mime: string) => saveFile(bytes, name, mime);

/* ---------- making, used by several workspaces ---------- */

export async function makeText(s: Studio, text: string): Promise<string> {
  const d = s.store.doc, empty = !d.world.objects.length, r = makeFromText(text, { into: empty ? undefined : d }); if (!r.ok) throw new Error(r.reason ?? "that could not be made");
  if (r.world !== d) { const named = d.world.name; if (named !== "My first world" && !/^(Untitled|New) world/.test(named)) r.world.world.name = named; await s.store.open(r.world); } s.store.changed(r.made, `made ${text}`.slice(0, 80));
  const vp = s.vp(); if (vp && !empty) vp.see(r.world.frame(r.made, undefined, Math.min(1, vp.aspect)));
  return `Made with ${r.methods.join("; ")}.${r.understood.unknown.length ? ` Not understood: ${r.understood.unknown.join(", ")}.` : ""}`;
}
export async function takeFile(s: Studio, file: File, at?: Vec3): Promise<string> {
  const d = s.store.doc, empty = !d.world.objects.length, name = file.name.replace(/\.[^.]+$/, "");
  if (file.type.startsWith("image/")) { const r = await pictureToWorld(d, file, { name, at }); if (empty) d.world.camera = d.frame(undefined, [0.5, 0.25, 1]); s.store.changed(r.ids, `made ${name} from a picture`); return `${r.ids.length} parts. ${r.notes.join(" ")}`; }
  if (/\.json$/i.test(file.name)) { const w = EditableWorld.fromJSON(await file.text()); await s.store.open(w); return `Opened “${w.world.name}”.`; }
  const m = await importModel(await file.arrayBuffer(), file.name), r = d.insertStep(m.parts, "import", `import ${m.name}`, "user", { group: m.name, images: m.images, at }); if (!r.ok) throw new Error(r.reason);
  await s.store.open(d); if (empty) d.world.camera = d.frame(); s.store.changed(r.ids, `brought in ${file.name}`); return `${m.parts.length} parts, ${Math.round(m.triangles).toLocaleString()} triangles. ${m.notes.join(". ")}`;
}

/* ---------- 1 World ---------- */

function WorldPanel({ s }: { s: Studio }) {
  const [text, setText] = useState(""), w = s.view.world, go = (t: string) => t.trim() && void s.run("Making it", () => makeText(s, t).then((r) => { setText(""); return r; }));
  return <>
    <h3>What shall stand here?</h3>
    <form onSubmit={(e) => { e.preventDefault(); go(text); }} className="w3-row"><input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="a wooden chest beside two red mushrooms" aria-label="What shall stand here?" data-w3="prompt" /><B main type="submit" disabled={!text.trim()} data-w3="make">Make</B></form>
    <h3>Shapes</h3>
    <Row>{PRIMITIVES.map((p) => <B key={p} data-w3={`shape-${p}`} onClick={() => { const at = s.vp()?.pose().target ?? [0, 0, 0]; const r = edit(s, [{ op: "add", objects: [{ shape: p, name: ups(p), position: [at[0], 1, at[2]] }] }], `added a ${p}`); if (r.ok) edit(s, [{ op: "ground", ids: s.store.doc.made.length ? s.store.doc.made : s.view.selected }]); }}>{ups(p.replace("torusKnot", "knot"))}</B>)}</Row>
    <h3>Start from a place</h3>
    <Row>{Object.keys(PRESETS).map((p) => <B key={p} data-w3={`place-${p}`} onClick={() => void s.run("Building the place", async () => { await s.store.open(EditableWorld.fromPreset(p)); return `A new world: ${ups(p)}. The one before is saved.`; })}>{ups(p)}</B>)}</Row>
    <h3>Air</h3>
    <Color label="Sky" value={w.background} onChange={(c) => s.store.live([{ op: "environment", background: c }], "changed the sky", "sky")} />
    <Slide label="Mist" value={w.fog ? Math.max(0, 1 - w.fog.far / 200) : 0} onChange={(n) => s.store.live([{ op: "environment", fog: n < 0.02 ? null : { color: w.background, near: (1 - n) * 20, far: Math.max(3, (1 - n) * 200) } }], "changed the mist", "fog")} />
    <h3>Weight</h3>
    <Row><B onClick={() => edit(s, [{ op: "settle", ...(s.view.selected.length ? { ids: s.view.selected } : {}) }])} disabled={!w.objects.length} data-w3="settle">{s.view.selected.length ? "Let the chosen fall" : "Let everything fall"}</B></Row>
    <h3>What is here</h3>{s.tree}
  </>;
}

/* ---------- 2 Object ---------- */

function ObjectPanel({ s }: { s: Studio }) {
  const sel = selectionOf(s), one = sel.length === 1 ? sel[0] : null, ids = s.view.selected, [mod, setMod] = useState<(typeof MODIFIERS)[number]>("twist"), [amount, setAmount] = useState(0.5), [axis, setAxis] = useState("y"), [grab, setGrab] = useState("");
  if (!sel.length) return <><Nothing s={s} />{s.tree}</>;
  const op = (o: WorldOp) => edit(s, [o]), group = s.view.world.groups.find((g) => sel.every((o) => o.groupId === g.id)), scale: Record<string, [number, number]> = { twist: [-360, 360], bend: [-180, 180], taper: [-0.95, 2], stretch: [0.2, 3], inflate: [-0.5, 0.5], noise: [0, 0.5], push: [-1, 1], subdivide: [1, 3] };
  return <>
    <input type="text" key={one?.id ?? group?.id ?? "many"} defaultValue={one?.name ?? group?.name ?? `${sel.length} things`} disabled={!one && !group} aria-label="Name" onBlur={(e) => { const to = e.currentTarget.value.trim(), id = one?.id ?? group?.id; if (id && to && to !== (one?.name ?? group?.name)) op({ op: "rename", id, name: to }); }} />
    <Row>
      <B data-w3="duplicate" onClick={() => op({ op: "duplicate", ids, offset: [0.8, 0, 0.4] })}>Copy</B><B data-w3="ground" onClick={() => op({ op: "ground", ids })}>To the ground</B>
      {group && !one ? <B onClick={() => op({ op: "ungroup", ids })}>Take apart</B> : sel.length > 1 ? <B data-w3="group" onClick={() => op({ op: "group", ids, name: "Group" })}>Group</B> : null}
      <B onClick={() => op({ op: sel.every((o) => o.locked) ? "unlock" : "lock", ids })}>{sel.every((o) => o.locked) ? "Unlock" : "Lock"}</B><B data-w3="remove" onClick={() => op({ op: "remove", ids })}>Delete</B>
    </Row>
    {one ? <>
      <Three label="Place" value={one.position} onChange={(position) => one.parentId ? op({ op: "transform", ids, move: position.map((n, i) => n - one.position[i]) as Vec3 }) : op({ op: "transform", ids, position })} />
      <Three label="Turn °" step={5} value={one.rotation} onChange={(rotation) => op({ op: "transform", ids, rotation })} />
      <Three label="Scale" value={one.scale} onChange={(v) => op({ op: "transform", ids, scale: v })} />
      {Object.entries(one.size).filter(([k]) => !["detail", "seed"].includes(k)).length ? <h3>Its own measures</h3> : null}
      {Object.entries(one.size).filter(([k]) => !["detail", "seed"].includes(k)).map(([k, v]) => <Slide key={k} label={ups(k)} value={v} min={/segments|sides/i.test(k) ? 3 : 0.01} max={/segments|sides/i.test(k) ? 96 : Math.max(4, v * 2)} step={/segments|sides/i.test(k) ? 1 : 0.01} onChange={(n) => s.store.live([{ op: "size", ids, size: { [k]: n } }], `changed its ${k}`, `size-${one.id}-${k}`)} />)}
    </> : <><h3>Line up</h3><Row>{(["x", "y", "z"] as const).map((a) => <B key={a} onClick={() => op({ op: "align", ids, axis: a, to: "center" })}>{{ x: "Side to side", y: "Same height", z: "Front to back" }[a]}</B>)}<B onClick={() => op({ op: "align", ids, axis: "x", to: "spread" })}>Spread out</B></Row></>}
    <h3>Reshape</h3>
    <Row><Pick label="Way to reshape" value={mod} options={MODIFIERS.filter((m) => m !== "push")} onChange={(v) => { setMod(v as typeof mod); setAmount(v === "subdivide" ? 1 : v === "stretch" ? 1.4 : v === "twist" || v === "bend" ? 45 : 0.2); }} /></Row>
    <Slide label="How much" value={amount} min={scale[mod][0]} max={scale[mod][1]} step={mod === "subdivide" ? 1 : mod === "twist" || mod === "bend" ? 5 : 0.05} onChange={setAmount} />
    <Row>{["x", "y", "z"].map((a) => <B key={a} on={axis === a} onClick={() => setAxis(a)}>{a.toUpperCase()}</B>)}<B main data-w3="reshape" onClick={() => edit(s, [...(["twist", "bend", "taper", "noise"].includes(mod) && sel.some((o) => o.shape === "box" && !o.modifiers?.length) ? [{ op: "modify", ids: sel.filter((o) => o.shape === "box" && !o.modifiers?.length).map((o) => o.id), modifier: { type: "subdivide", amount: 3 } } as WorldOp] : []), { op: "modify", ids, modifier: { type: mod, amount, axis: axis as "y" } }], `${mod} ${one?.name ?? "them"}`)}>Apply</B>{sel.some((o) => o.modifiers?.length) ? <B onClick={() => op({ op: "unmodify", ids })}>Undo all reshaping</B> : null}</Row>
    <h3>Sculpt</h3><Note>Choose the clay tool beside the world, then stroke the chosen thing. Below zero presses in.</Note>
    <Slide label="Strength" value={s.brush.amount} min={-0.4} max={0.4} onChange={(n) => s.setBrush({ ...s.brush, amount: n })} /><Slide label="Brush" value={s.brush.radius} min={0.05} max={1.5} onChange={(n) => s.setBrush({ ...s.brush, radius: n })} />
    {one ? <><h3>Joint</h3><Row><Pick label="Hangs on" value={one.parentId ?? grab} options={[["", "stands free"], ...s.view.world.objects.filter((o) => o.id !== one.id).slice(0, 200).map((o) => [o.id, `hangs on ${o.name}`] as const)]} onChange={(v) => { setGrab(v); op({ op: "joint", id: one.id, parentId: v || null }); }} /></Row></> : null}
    <Row><B data-w3="save-asset" onClick={() => void s.run("Keeping it", async () => { const a = await Library.saveAsset(s.store.doc, ids, { preview: thumbnail(alone(s.store.doc, ids)) }); return `“${a.name}” is in the library.`; })}>Keep in the library</B></Row>
    <h3>What is here</h3>{s.tree}
  </>;
}
/** The chosen things by themselves, framed: for a library picture. */
function alone(d: EditableWorld, ids: string[]): EditableWorld { const e = EditableWorld.create("one"), { parts, images } = Library.partsOf(d, ids); e.world.lights = d.world.lights; e.insertStep(parts, "manual", "one", "user", { images }); e.world.background = "#20273a"; e.world.camera = e.frame(undefined, [0.7, 0.45, 1]); return e; }

/* ---------- 3 Make: the factory ---------- */

function FactoryPanel({ s }: { s: Studio }) {
  const [text, setText] = useState(""), [pic, setPic] = useState<File | null>(null), [seen, setSeen] = useState(""), [depth, setDepth] = useState<PictureJob["solidity"]>("auto"), [by, setBy] = useState<NonNullable<PictureJob["backend"]>>("here"), [match, setMatch] = useState(false), [list, setList] = useState<Backend[] | null>(null), [modly, setM] = useState(modlyAddress() ?? ""), [step, setStep] = useState<[string, number] | null>(null), stop = useRef<AbortController | null>(null);
  const look = () => void backends().then((r) => setList(r.list)); useEffect(look, []); useEffect(() => { if (!pic) return; const u = URL.createObjectURL(pic); setSeen(u); return () => URL.revokeObjectURL(u); }, [pic]);
  const make = (t: string) => void s.run("Making it", () => makeText(s, t));
  const fromPicture = () => void s.run("Reading the picture", async () => {
    const d = s.store.doc, empty = !d.world.objects.length; stop.current = new AbortController();
    try {
      const r = await pictureToWorld(d, pic!, { name: ups(pic!.name.replace(/\.[^.]+$/, "")), solidity: depth, backend: by, signal: stop.current.signal, onStep: (t, k) => setStep([t, k]) }); if (empty) d.world.camera = d.frame(undefined, [0.5, 0.25, 1]); s.store.changed(r.ids, `made ${pic!.name} from a picture`);
      let more = ""; if (match) { setStep(["comparing with the picture", 0.9]); const f = await refine(d, { reference: readReference(await pixelsOf(pic!, 192)), stop: () => !!stop.current?.signal.aborted, onRound: (x) => setStep([x.tried, 0.9]) }); s.store.changed(); more = ` ${Math.round((f.last.similarity ?? 0) * 100)}% like the picture after ${f.kept} correction${f.kept === 1 ? "" : "s"}.`; } s.vp()?.see(d.world.camera); return `${r.ids.length} parts, each your own to change. ${r.notes.join(" ")}${more}`;
    } finally { setStep(null); stop.current = null; }
  });
  return <>
    <h3>From words</h3>
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) make(text); }} className="w3-row"><input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="a gold crown on a cake" aria-label="Make from words" data-w3="factory-prompt" /><B main type="submit" disabled={!text.trim()}>Make</B></form>
    <h3>From a picture</h3>
    <label className="w3-b" data-w3="picture-label">{pic ? pic.name : "Choose a picture"}<input type="file" accept="image/*" hidden data-w3="picture" onChange={(e) => setPic(e.target.files?.[0] ?? null)} /></label>
    {pic ? <><img src={seen} alt="The picture to work from" style={{ maxHeight: 130, objectFit: "contain", borderRadius: 8, alignSelf: "flex-start" }} />
      <Pick label="Depth" value={depth ?? "auto"} options={[["auto", "Decide the depth part by part"], ["turned", "Round, as from a lathe"], ["soft", "Soft and full"], ["slab", "Flat, cut from a board"]]} onChange={(v) => setDepth(v as PictureJob["solidity"])} />
      <Pick label="Made by" value={by} options={[["here", "Made on this device"], ...(list ?? []).filter((b) => ["hunyuan3d", "modly"].includes(b.id) && b.state !== "off").map((b) => [b.id, `${b.label} (${b.state})`] as const)]} onChange={(v) => setBy(v as "here")} />
      <label className="w3-row"><input type="checkbox" checked={match} onChange={(e) => setMatch(e.target.checked)} /> Then compare with the picture and correct</label>
      <Row><B main data-w3="picture-make" disabled={!!step} onClick={fromPicture}>Make it 3D</B>{step ? <B onClick={() => stop.current?.abort()}>Stop</B> : null}</Row>{step ? <><Note>{step[0]}</Note><div className="w3-progress"><i style={{ width: `${step[1] * 100}%` }} /></div></> : null}</> : <Note>One thing on a plain background works best. The picture shows one side; the back is a guess.</Note>}
    <h3>From a file</h3>
    <label className="w3-b">Bring in GLB, glTF, OBJ or STL<input type="file" accept=".glb,.gltf,.obj,.stl,.json" hidden data-w3="import" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void s.run("Reading the file", () => takeFile(s, f)); }} /></label>
    <h3>Things she knows</h3><Row>{RECIPES.map((r) => <B key={r.id} data-w3={`recipe-${r.id}`} onClick={() => make({ ring: "a diamond ring", plane: "an airplane", chess: "a chess piece", chest: "a treasure chest" }[r.id] ?? `a ${r.id}`)}>{ups(r.label.replace(/^(a|an) /, ""))}</B>)}</Row>
    <h3>Detailed builds</h3><Row>{BUILDERS.map((b) => <B key={b.id} onClick={() => make(`a ${b.id}`)}>{ups(b.id)}</B>)}</Row>
    <h3>What can make 3D here</h3>
    {list ? <ul className="w3-checks" data-w3="backends">{list.map((b) => <li key={b.id}><span>{b.state === "ready" ? "✓" : "·"}</span><span>{b.label} <small>{b.where}. {b.detail}{b.instead ? `. Used instead: ${b.instead}` : ""}</small></span></li>)}</ul> : <Note>Looking…</Note>}
    <div className="w3-row"><input type="url" value={modly} placeholder="Modly on this computer: http://127.0.0.1:8765" aria-label="Address of Modly" onChange={(e) => setM(e.target.value)} /><B onClick={() => void s.run("Asking Modly", async () => { setModly(modly.trim() || null); look(); return modly.trim() ? "Kept. It is asked only when you choose it." : "Modly is off."; })}>{modly.trim() ? "Use it" : "Off"}</B><B onClick={look}>Look again</B></div>
  </>;
}

/* ---------- 4 Material ---------- */

const SURFACES: Array<[string, MaterialPatch & { color: string }]> = [["Gold", { color: "#e0ab38", metalness: 1, roughness: 0.22, texture: null }], ["Chrome", { color: "#dfe5ec", metalness: 1, roughness: 0.05, texture: null }], ["Copper", { color: "#c46f45", metalness: 1, roughness: 0.3, texture: null }], ["Glass", { color: "#cfeaf2", metalness: 0, roughness: 0.05, transmission: 0.9, opacity: 0.45, ior: 1.5, texture: null }], ["Wood", { color: "#9a6537", metalness: 0, roughness: 0.65, texture: { kind: "wood", scale: 1.5, bump: 0.4 } }], ["Marble", { color: "#eeeae4", metalness: 0, roughness: 0.18, clearcoat: 0.6, texture: { kind: "marble", scale: 1.2, bump: 0 } }], ["Brick", { color: "#a4523c", metalness: 0, roughness: 0.9, texture: { kind: "brick", scale: 2, bump: 0.8 } }], ["Velvet", { color: "#6a2150", metalness: 0, roughness: 0.95, sheen: 1, texture: { kind: "fabric", scale: 4, bump: 0.3 } }], ["Pearl", { color: "#f3ece6", metalness: 0.1, roughness: 0.2, iridescence: 0.9, clearcoat: 0.8, texture: null }], ["Lacquer", { color: "#b3182b", metalness: 0.1, roughness: 0.25, clearcoat: 1, texture: null }], ["Rubber", { color: "#2c2f36", metalness: 0, roughness: 0.95, texture: null }], ["Neon", { color: "#1be7ff", emissive: "#1be7ff", emissiveIntensity: 1.6, texture: null }]];
function MaterialPanel({ s }: { s: Studio }) {
  const sel = selectionOf(s), o = sel[0]; if (!o) return <Nothing s={s} />; const ids = s.view.selected, set = (m: MaterialPatch, key: string) => s.store.live([{ op: "material", ids, set: m }], `changed the surface`, `mat-${key}-${ids[0]}`);
  const val = (k: "metalness" | "roughness" | "clearcoat" | "transmission" | "sheen" | "iridescence" | "opacity") => o[k] ?? 0, one = (k: Parameters<typeof val>[0], label: string) => <Slide key={k} label={label} value={val(k)} min={k === "opacity" ? 0.02 : 0} onChange={(n) => set({ [k]: n }, k)} />;
  return <>
    <Note>{sel.length === 1 ? o.name : `${sel.length} parts, all at once`}</Note>
    <Row>{SURFACES.map(([n, m]) => <button key={n} type="button" className="w3-swatch" title={n} aria-label={n} data-w3={`surface-${n}`} style={{ background: `radial-gradient(circle at 32% 28%, #fff 0 6%, ${m.color} 34%, color-mix(in srgb, ${m.color} 45%, #000) 100%)` }} onClick={() => edit(s, [{ op: "material", ids, set: { clearcoat: 0, transmission: 0, sheen: 0, iridescence: 0, opacity: 1, emissive: undefined, emissiveIntensity: 0, ...m } }], `${n.toLowerCase()} on ${sel.length === 1 ? o.name : "them"}`)} />)}</Row>
    <Color label="Colour" value={o.color} onChange={(c) => set({ color: c }, "color")} />
    {one("metalness", "Metal")}{one("roughness", "Rough")}{one("clearcoat", "Lacquer")}{one("transmission", "Glass")}{one("sheen", "Cloth sheen")}{one("iridescence", "Shimmer")}{one("opacity", "Solid")}
    <Color label="Glow" value={o.emissive ?? "#000000"} onChange={(c) => set({ emissive: c, emissiveIntensity: o.emissiveIntensity || 1 }, "glow")} /><Slide label="Glow power" value={o.emissiveIntensity ?? 0} max={5} onChange={(n) => set({ emissive: o.emissive ?? o.color, emissiveIntensity: n }, "glowk")} />
    <h3>Pattern</h3>
    <Pick label="Pattern" value={o.texture?.kind ?? ""} options={[["", "none"], ...TEXTURES.filter((t) => t !== "image" || o.texture?.kind === "image").map((t) => [t, ups(t)] as const)]} onChange={(v) => edit(s, [{ op: "material", ids, set: { texture: v ? { ...(o.texture ?? { scale: 2, bump: 0.3 }), kind: v as "wood", scale: o.texture?.scale ?? 2, bump: o.texture?.bump ?? 0.3 } : null } }], v ? `${v} pattern` : "no pattern")} />
    {o.texture ? <><Slide label="Fineness" value={o.texture.scale} min={0.2} max={12} step={0.1} onChange={(n) => set({ texture: { ...o.texture!, scale: n } }, "ts")} /><Slide label="Relief" value={o.texture.bump} max={2} onChange={(n) => set({ texture: { ...o.texture!, bump: n } }, "tb")} /></> : null}
    <label className="w3-b">Use a picture as its surface<input type="file" accept="image/*" hidden data-w3="texture" onChange={(e) => { const f = e.target.files?.[0]; if (f) void s.run("Reading the picture", async () => { const px = await pixelsOf(f, 512, true), key = `surface-${Date.now().toString(36)}`; registerImage(key, { data: new Uint8Array(px.data.buffer), width: px.width, height: px.height }); s.store.doc.world.images = { ...s.store.doc.world.images, [key]: await url(f) }; edit(s, [{ op: "material", ids, set: { color: "#ffffff", texture: { kind: "image", image: key, scale: 1, bump: 0 } } }], "a picture as its surface"); }); }} /></label>
  </>;
}

/* ---------- 5 Light ---------- */

const MOODS: Array<[string, string, Array<{ type: "hemisphere" | "directional" | "point"; color: string; ground?: string; intensity: number; position: Vec3 }>]> = [
  ["Studio", "#20273a", [{ type: "hemisphere", color: "#dfe9ff", ground: "#3a3144", intensity: 1.3, position: [0, 20, 0] }, { type: "directional", color: "#fff1dc", intensity: 2.8, position: [5, 9, 6] }, { type: "directional", color: "#9db8ff", intensity: 0.9, position: [-7, 5, -5] }]],
  ["Morning", "#cfe4f5", [{ type: "hemisphere", color: "#f2f8ff", ground: "#9aa889", intensity: 1.7, position: [0, 20, 0] }, { type: "directional", color: "#ffe9c4", intensity: 3, position: [8, 7, 4] }]],
  ["Sunset", "#e79a6b", [{ type: "hemisphere", color: "#ffc79c", ground: "#5b3a52", intensity: 1.1, position: [0, 20, 0] }, { type: "directional", color: "#ff9a52", intensity: 3.6, position: [-9, 3, 3] }, { type: "directional", color: "#8a7bff", intensity: 0.8, position: [7, 5, -5] }]],
  ["Night", "#0d1326", [{ type: "hemisphere", color: "#8aa6ff", ground: "#131a30", intensity: 1.2, position: [0, 20, 0] }, { type: "directional", color: "#b9cbff", intensity: 2, position: [-5, 9, 5] }]],
  ["Neon", "#140c24", [{ type: "hemisphere", color: "#6a5cff", ground: "#2a0f33", intensity: 1, position: [0, 20, 0] }, { type: "directional", color: "#ff4fd8", intensity: 2.6, position: [6, 5, 4] }, { type: "directional", color: "#25e0ff", intensity: 2.6, position: [-6, 5, 3] }]],
];
function LightPanel({ s }: { s: Studio }) {
  const w = s.view.world, cam = w.camera;
  return <>
    <h3>Moods</h3><Row>{MOODS.map(([n, bg, l]) => <B key={n} data-w3={`mood-${n}`} onClick={() => edit(s, [...w.lights.map((): WorldOp => ({ op: "light", index: 0, remove: true })), ...l.map((set): WorldOp => ({ op: "light", set })), { op: "environment", background: bg, ...(w.fog ? { fog: { ...w.fog, color: bg } } : {}) }], `${n.toLowerCase()} light`)}>{n}</B>)}</Row>
    <h3>Lights</h3>
    {w.lights.map((l, i) => <div key={i} className="w3-card"><div>
      <Row><Pick label={`Light ${i + 1}`} value={l.type} options={[["ambient", "Even light"], ["hemisphere", "Sky and ground"], ["directional", "Sun"], ["point", "Lamp"], ["spot", "Spotlight"]]} onChange={(v) => edit(s, [{ op: "light", index: i, set: { type: v as "point" } }])} /></Row>
      <Color label="Colour" value={l.color} onChange={(c) => s.store.live([{ op: "light", index: i, set: { color: c } }], "changed a light", `lc${i}`)} /><Slide label="Power" value={l.intensity} max={l.type === "point" || l.type === "spot" ? 200 : 8} step={0.1} onChange={(n) => s.store.live([{ op: "light", index: i, set: { intensity: n } }], "changed a light", `li${i}`)} />
      {l.type === "ambient" || l.type === "hemisphere" ? null : <Three label="From" step={0.5} value={l.position} onChange={(position) => edit(s, [{ op: "light", index: i, set: { position } }])} />}<Row><B onClick={() => edit(s, [{ op: "light", index: i, remove: true }])}>Remove</B></Row></div></div>)}
    <Row><B data-w3="add-lamp" onClick={() => edit(s, [{ op: "light", set: { type: "point", color: "#ffe2b0", intensity: 40, position: (s.vp()?.pose().target ?? [0, 0, 0]).map((n, i) => n + [1.5, 2.5, 1.5][i]) as Vec3 } }], "added a lamp")}>Add a lamp</B></Row>
    <h3>Camera</h3>
    <Slide label="Lens" value={cam.fov} min={15} max={90} step={1} show={(n) => `${Math.round(n)}°`} onChange={(n) => s.store.live([{ op: "camera", set: { ...(s.vp()?.pose() ?? cam), fov: n } }], "changed the lens", "fov")} />
    <Row><B data-w3="keep-view" onClick={() => { const p = s.vp()?.pose(); if (p) { s.vp()!.keepPose(p); edit(s, [{ op: "camera", set: p }], "kept this view"); } }}>Keep this view</B><B data-w3="frame" onClick={() => s.vp()?.see(s.store.doc.frame(s.view.selected.length ? s.view.selected : undefined, undefined, Math.min(1, s.vp()!.aspect)))}>See {s.view.selected.length ? "the chosen" : "everything"}</B><B onClick={() => s.vp()?.see(cam)}>Back to the kept view</B></Row>
  </>;
}

/* ---------- 6 Animate ---------- */

const MOVES = [["spin", "Spin"], ["bob", "Float"], ["orbit", "Circle"], ["pulse", "Breathe"], ["swing", "Swing"]] as const;
function MotionPanel({ s }: { s: Studio }) {
  const sel = selectionOf(s), a = sel[0]?.animate, ids = s.view.selected, w = s.view.world, one = sel.length === 1 ? sel[0] : null, [out, setOut] = useState<number | null>(null), stop = useRef(false);
  const keyHere = () => { if (!one) return; const t = Math.round((s.clock.now / w.duration) * 100) / 100, rest = a?.type === "keys" ? a.keys ?? [] : []; const keys = [...rest.filter((k) => Math.abs(k.t - t) > 0.02), { t, ...pose }].sort((x, y) => x.t - y.t); if (keys.length === 1) keys.push({ t: t < 0.5 ? 1 : 0, position: [0, 0, 0] as Vec3, rotation: [0, 0, 0] as Vec3 }); edit(s, [{ op: "animate", ids, animation: { type: "keys", speed: 1, amount: 1, keys: keys.sort((x, y) => x.t - y.t) } }], `a pose at ${(t * w.duration).toFixed(1)} s`); };
  const [pose, setPose] = useState<{ position: Vec3; rotation: Vec3 }>({ position: [0, 0, 0], rotation: [0, 0, 0] });
  return <>
    <Row><B main data-w3="play" on={s.playing} onClick={() => s.play(!s.playing)}>{s.playing ? "Stop" : "Play the world"}</B><Note>{s.playing ? "Tap things that answer a tap." : `${w.objects.filter((o) => o.animate).length} things move`}</Note></Row>
    <Tick clock={s.clock}>{(now) => <Slide label="Moment" value={now} max={w.duration} onChange={(t) => { if (s.playing) s.play(false); s.vp()?.scrub(t); }} show={(t) => `${t.toFixed(1)} s`} />}</Tick><Slide label="Length" value={w.duration} min={1} max={60} step={1} show={(n) => `${n} s`} onChange={(n) => s.store.live([{ op: "environment", duration: n }], "changed the length", "dur")} />
    {sel.length ? <>
      <h3>{one?.name ?? `${sel.length} things`}</h3>
      <Row>{MOVES.map(([k, n]) => <B key={k} on={a?.type === k} data-w3={`move-${k}`} onClick={() => edit(s, [{ op: "animate", ids, animation: { type: k, speed: 1, amount: k === "swing" ? 25 : k === "pulse" ? 0.15 : 0.4, axis: "z" } }], `${n.toLowerCase()} ${one?.name ?? "them"}`)}>{n}</B>)}<B on={!a} onClick={() => edit(s, [{ op: "animate", ids, animation: null }])}>Still</B></Row>
      {a && a.type !== "keys" ? <><Slide label="Speed" value={a.speed} min={0.1} max={6} step={0.1} onChange={(n) => s.store.live([{ op: "animate", ids, animation: { ...a, speed: n } }], "changed its speed", "sp")} /><Slide label="How far" value={a.amount} max={a.type === "swing" ? 180 : 4} step={a.type === "swing" ? 1 : 0.05} onChange={(n) => s.store.live([{ op: "animate", ids, animation: { ...a, amount: n } }], "changed its reach", "am")} /></> : null}
      {one ? <><h3>Poses in time</h3><Note>Set the moment above, say how far it has moved and turned by then, and keep the pose.</Note><Three label="Moved" value={pose.position} onChange={(position) => setPose({ ...pose, position })} /><Three label="Turned °" step={5} value={pose.rotation} onChange={(rotation) => setPose({ ...pose, rotation })} /><Row><B data-w3="key" onClick={keyHere}>Keep this pose at <Tick clock={s.clock}>{(t) => t.toFixed(1)}</Tick> s</B></Row>{a?.type === "keys" ? <Row>{a.keys?.map((k) => <B key={k.t} onClick={() => s.vp()?.scrub(k.t * w.duration)}>{(k.t * w.duration).toFixed(1)} s</B>)}</Row> : null}</> : null}
      <h3>When it is tapped while playing</h3><Row>{(["spin", "jump", "glow", "hide", "color"] as const).map((d) => <B key={d} on={sel[0].interact?.do === d} data-w3={`tap-${d}`} onClick={() => edit(s, [{ op: "interact", ids, action: sel[0].interact?.do === d ? null : d, ...(d === "color" ? { color: "#ffd166" } : {}) }])}>{ups(d)}</B>)}</Row>
    </> : <Nothing s={s} />}
    <h3>Apart</h3><Slide label="Exploded" value={s.explode} onChange={s.setExplode} show={(n) => `${Math.round(n * 100)}%`} />
    <h3>Film</h3>
    {w.shots.map((x, i) => <Row key={x.id}><B onClick={() => s.vp()?.see(x)}>{x.name}</B>{i ? <Note>{x.seconds.toFixed(1)} s to get there</Note> : <Note>begins here</Note>}<B label={`Remove ${x.name}`} onClick={() => edit(s, [{ op: "shot", remove: x.id }])}>✕</B></Row>)}
    <Row><B data-w3="shot" onClick={() => { const p = s.vp()?.pose(); if (p) edit(s, [{ op: "shot", add: p }]); }}>Add this view</B><B data-w3="film" disabled={w.shots.length < 2} on={s.filming} onClick={() => s.film(!s.filming)}>{s.filming ? "Stop" : "Show the film"}</B></Row>
    <Row><B data-w3="record" disabled={out !== null || !w.objects.length} onClick={() => void s.run("Drawing the film", async () => { stop.current = false; setOut(0); try { const f = await s.vp()!.record(6, setOut, () => stop.current); await keep(f.bytes, f.name, f.mime); return `${f.name}, ${Math.round(f.bytes.length / 1024)} KB, ${w.shots.length > 1 ? `${filmLength(w.shots).toFixed(1)} s from your views` : "one turn round the world"}.`; } finally { setOut(null); } })}>Save as a film</B>{out !== null ? <B onClick={() => { stop.current = true; }}>Stop</B> : null}</Row>{out !== null ? <div className="w3-progress"><i style={{ width: `${out * 100}%` }} /></div> : null}
  </>;
}

/* ---------- 7 Character ---------- */

function CharacterPanel({ s }: { s: Studio }) {
  const [look, setLook] = useState<FigureLook>({ skin: "#b9805a", top: "#7c5cff", bottom: "#27314d", hair: "#2a1a14", shoes: "#f2efe8", height: 1.75 }), set = (k: keyof FigureLook) => (v: string) => setLook({ ...look, [k]: v });
  const sel = selectionOf(s), bones = new Set(["hips", "torso", "head"]), people = s.view.world.groups.filter((g) => { const o = s.view.world.objects.filter((x) => x.groupId === g.id); return o.some((x) => x.parentId) && [...bones].every((b) => o.some((x) => x.id.replace(/(-copy)?(-\d+)?$/, "") === b || x.name.toLowerCase() === b)); }), who = people.find((g) => sel.some((o) => o.groupId === g.id)) ?? people.at(-1);
  const move = (m: (typeof MOTIONS)[number] | null) => { if (!who) return; const o = s.view.world.objects.filter((x) => x.groupId === who.id); if (!m) { edit(s, [{ op: "animate", ids: o.map((x) => x.id), animation: null }], `${who.name} stands still`); return; } const a = motionFor(m, o.map((x) => x.id)), steps = Object.entries(a).map(([id, animation]): WorldOp => ({ op: "animate", ids: [id], animation })); if (steps.length && edit(s, [{ op: "animate", ids: o.map((x) => x.id), animation: null }, ...steps], `${who.name}: ${m}`).ok) s.play(true); };
  return <>
    <h3>Make somebody</h3><Row><B on={!look.robot} onClick={() => setLook({ ...look, robot: false })}>Person</B><B on={!!look.robot} onClick={() => setLook({ ...look, robot: true })}>Robot</B></Row>
    <Color label={look.robot ? "Shell" : "Skin"} value={look.skin} onChange={set("skin")} /><Color label={look.robot ? "Body" : "Top"} value={look.top} onChange={set("top")} /><Color label={look.robot ? "Legs" : "Trousers"} value={look.bottom} onChange={set("bottom")} />{look.robot ? null : <Color label="Hair" value={look.hair} onChange={set("hair")} />}<Color label="Shoes" value={look.shoes} onChange={set("shoes")} /><Slide label="Height" value={look.height ?? 1.75} min={0.6} max={2.6} onChange={(n) => setLook({ ...look, height: n })} show={(n) => `${n.toFixed(2)} m`} />
    <Row><B main data-w3="figure" onClick={() => { const d = s.store.doc, empty = !d.world.objects.length, name = look.robot ? "Robot" : "Person", at = empty ? undefined : d.freeSpot(0.9), r = d.insertStep(figure(look), "manual", `make a ${name.toLowerCase()}`, "user", { group: name, at }); if (!r.ok) { s.say(r.reason); return; } if (empty) d.world.camera = d.frame(); s.store.changed(r.ids, `made a ${name.toLowerCase()}`); setTimeout(() => { const v = s.vp(); if (v && !v.holds(r.ids)) v.see(d.frame(undefined, undefined, Math.min(1, v.aspect))); }, 150); }}>Make {look.robot ? "the robot" : "this person"}</B></Row>
    {who ? <><h3>{who.name} moves</h3><Row>{MOTIONS.map((m) => <B key={m} data-w3={`motion-${m}`} onClick={() => move(m)}>{ups(m)}</B>)}<B onClick={() => move(null)}>Stand still</B></Row><Note>Every limb hangs on its joint: choose an arm with a second tap and turn it, and the hand comes along.</Note></> : <Note>Sixteen jointed parts; they can walk, wave and dance. LÉLU's own body is not touched here.</Note>}
  </>;
}

/* ---------- 8 Mechanical ---------- */

const PART = { gear: 'units("mm")\ngear = gear(24, module=2, h=8, bore=8)', plate: 'units("mm")\nplate = box(80, 50, 6) | bevel(vertical, 5, segs=4) | cut(cyl(3, 20), at=[(-32,-18,0),(-32,18,0),(32,-18,0),(32,18,0)])', pipe: 'units("mm")\npipe = pipe(16, 12, 60)', screw: 'units("mm")\nshank = thread(4, 5, 1.5, 14)\nhead = cyl(8, 5, z0=21)' } as const;
function MechanicalPanel({ s }: { s: Studio }) {
  const sel = selectionOf(s), two = sel.length === 2, [code, setCode] = useState<string>(PART.gear), [teeth, setTeeth] = useState(24), [host, setHost] = useState<Backend | null>(null), ids = s.view.selected; useEffect(() => { void backends().then((r) => setHost(r.list.find((b) => b.id === "blender") ?? null)); }, []);
  const make = (c: string, name: string) => void s.run("Working it out exactly", async () => { const empty = !s.store.doc.world.objects.length, r = await precise(s.store.doc, c, { name }); edit(s, [{ op: "ground", ids: r.ids }]); if (empty) s.store.doc.world.camera = s.store.doc.frame(); s.store.changed(r.ids, `made ${name}`); return r.detail.join(". "); });
  const solid = (op: "cut" | "join" | "overlap") => void s.run("Cutting", async () => { const r = await combine(s.store.doc, op, ids[0], ids[1]); s.store.changed([r.id], op); return r.detail; });
  const out = (f: "step" | "3mf" | "stl") => void s.run("Writing the file", async () => { const r = await exportSolid(s.store.doc, ids.length ? ids : ["*"], f); await keep(r.bytes, `${s.view.world.name.replace(/[^\w-]+/g, "-")}.${f}`, "application/octet-stream"); return `${f.toUpperCase()}: ${r.detail}.`; });
  return <>
    <h3>Two solids</h3>{two ? <Note>{`First ${s.store.doc.find(ids[0])?.name}, then ${s.store.doc.find(ids[1])?.name}.`}</Note> : <Note>Turn on “several” beside the world and choose two things: the first stays, the second is the knife.</Note>}
    <Row><B data-w3="cut" disabled={!two} onClick={() => solid("cut")}>Cut out</B><B data-w3="join" disabled={!two} onClick={() => solid("join")}>Join</B><B disabled={!two} onClick={() => solid("overlap")}>Keep the overlap</B></Row>
    <h3>Exact parts</h3><Slide label="Teeth" value={teeth} min={8} max={80} step={1} onChange={setTeeth} />
    <Row><B data-w3="gear" onClick={() => make(PART.gear.replace("24", String(teeth)), "Gear")}>Gear</B><B onClick={() => make(PART.plate, "Plate")}>Bored plate</B><B onClick={() => make(PART.pipe, "Pipe")}>Pipe</B><B onClick={() => make(PART.screw, "Screw")}>Screw</B></Row>
    <h3>By the script</h3><textarea className="code" aria-label="Sculta script" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} rows={5} /><Row><B onClick={() => make(code, "Precise part")}>Build it</B></Row>
    <h3>For making it real</h3><Row><B data-w3="step" onClick={() => out("step")}>STEP</B><B onClick={() => out("3mf")}>3MF</B><B data-w3="stl" onClick={() => out("stl")}>STL</B></Row>
    <h3>Blender</h3>{host?.state === "ready" ? <Row>{([["tidy", "Tidy and thin", { ratio: 0.5 }], ["remesh", "One even skin", { voxel: 0.04 }], ["round", "Round the edges", { width: 0.02 }]] as const).map(([j, n, o]) => <B key={j} disabled={!ids.length} onClick={() => void s.run("Blender is working", async () => { const r = await blenderFinish(s.store.doc, ids, j, o); await s.store.open(s.store.doc); s.store.changed(r.ids, `${n.toLowerCase()} in Blender`); return r.note; })}>{n}</B>)}</Row> : <Note>{host ? `${host.detail}. Everything above works without it.` : "Looking…"}</Note>}
    <h3>Apart</h3><Slide label="Exploded" value={s.explode} onChange={s.setExplode} show={(n) => `${Math.round(n * 100)}%`} />
  </>;
}

/* ---------- 9 Check: the visual critic ---------- */

const pictureUrl = (p: Picture) => { const c = document.createElement("canvas"); c.width = p.width; c.height = p.height; c.getContext("2d")!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0); return c.toDataURL("image/png"); };
function CriticPanel({ s }: { s: Studio }) {
  const [seen, setSeen] = useState<Judgement | null>(null), [ref, setRef] = useState<{ url: string; data: Reference } | null>(null), [rounds, setRounds] = useState(8), [log, setLog] = useState<Round[]>([]), [end, setEnd] = useState(""), [busy, setBusy] = useState(false), [fine, setFine] = useState(""), [blender, setBlender] = useState(false), stop = useRef(false), [ideas, setIdeas] = useState<string[]>([]), w = s.view.world;
  useEffect(() => { void backends().then((r) => setBlender(r.list.some((b) => b.id === "blender" && b.state === "ready"))); }, []);
  const look = () => void s.run("Looking", async () => { await new Promise((ok) => setTimeout(ok, 30)); const j = critique(s.store.doc, { reference: ref?.data, size: 220 }); s.store.keepValidation(j); setSeen(j); setLog([]); setEnd(""); setIdeas(suggestions(s.store.doc, j, ref?.data)); });
  const correct = () => void s.run("Looking and correcting", async () => { stop.current = false; setBusy(true); setLog([]); setEnd(""); try { const r = await refine(s.store.doc, { reference: ref?.data, rounds, stop: () => stop.current, onRound: (x) => { setLog((l) => [...l, x]); s.store.changed(); } }); s.store.changed(undefined, `corrected: ${r.kept} kept`); s.store.keepValidation(r.last); setSeen(r.last); setEnd(`${Math.round(r.first.score * 100)} → ${Math.round(r.last.score * 100)}${r.last.similarity !== undefined ? `, likeness ${Math.round((r.first.similarity ?? 0) * 100)} → ${Math.round(r.last.similarity * 100)}%` : ""}. ${{ accepted: "It passes.", "no-gain": "Nothing more helped.", limit: "The limit of rounds was reached.", stopped: "Stopped by you." }[r.stopped]}`); } finally { setBusy(false); } });
  const checks = seen?.checks ?? w.validation?.checks ?? [], score = seen ?? w.validation;
  return <>
    <Row><B main data-w3="look" disabled={!w.objects.length || busy} onClick={look}>Look at it</B><B data-w3="refine" disabled={!w.objects.length || busy} onClick={correct}>Look and correct</B>{busy ? <B onClick={() => { stop.current = true; }}>Stop</B> : null}</Row>
    <Slide label="At most" value={rounds} min={1} max={16} step={1} show={(n) => `${n} tries`} onChange={setRounds} />
    <label className="w3-b">{ref ? "Another picture to compare with" : "Compare with a picture"}<input type="file" accept="image/*" hidden data-w3="reference" onChange={(e) => { const f = e.target.files?.[0]; if (f) void s.run("Reading the picture", async () => { setRef({ url: await url(f), data: readReference(await pixelsOf(f, 192)) }); return "Ready to compare."; }); }} /></label>
    {score ? <p data-w3="verdict" data-passed={score.passed}><b>{score.passed ? "It passes" : "It does not pass yet"}</b>: {Math.round(score.score * 100)} of 100{score.similarity !== undefined ? `, ${Math.round(score.similarity * 100)}% like the picture` : ""}</p> : null}
    {end ? <Note>{end}</Note> : null}
    {seen ? <div className="w3-pair"><figure><img src={pictureUrl(seen.picture)} alt="What she sees" /><figcaption>What she sees</figcaption></figure>{ref ? <figure><img src={ref.url} alt="The picture" /><figcaption>The picture</figcaption></figure> : null}</div> : null}
    {seen && !busy && !log.length && ideas.length ? <><h3>What she would try</h3><ul className="w3-checks" data-w3="ideas">{ideas.map((t) => <li key={t}><span>→</span><span>{ups(t)}</span></li>)}</ul></> : null}
    {log.length ? <><h3>What was tried</h3><ul className="w3-checks" data-w3="rounds">{log.map((r) => <li key={r.round}><span>{r.kept ? "✓" : "↶"}</span><span>{ups(r.tried)}<small>{r.kept ? "kept" : "taken back"}: {Math.round(r.before * 1000) / 10} → {Math.round(r.after * 1000) / 10}</small></span></li>)}</ul></> : null}
    {checks.length ? <><h3>What was measured</h3><ul className="w3-checks">{checks.map((c) => <li key={c.id}><span>{c.ok ? "✓" : c.advice ? "·" : "✗"}</span><span>{c.label}<small>{c.detail}</small></span></li>)}</ul></> : <Note>She renders the world and measures it: shape, surface, light, placement, framing and, with a picture, likeness. She does not judge taste.</Note>}
    {blender ? <><h3>Fine picture</h3><Row><B onClick={() => void s.run("Blender is drawing", async () => { const r = await blenderRender(s.store.doc, { width: 720, height: 540, samples: 48 }); setFine(r.url); return `${r.note}, ${r.seconds} s.`; })}>Path-traced, by Blender</B></Row>{fine ? <img src={fine} alt="Path-traced picture of the world" style={{ width: "100%", borderRadius: 8 }} /> : null}</> : null}
  </>;
}

/* ---------- 10 Library ---------- */

function LibraryPanel({ s }: { s: Studio }) {
  const [q, setQ] = useState(""), [list, setList] = useState<Library.WorldAsset[]>([]), [open, setOpen] = useState(""), [sure, setSure] = useState(""), [kept, setKept] = useState("device"), ids = s.view.selected;
  const [read, setRead] = useState(false);
  useEffect(() => { let on = true; const load = () => void Library.listAssets(q).then((l) => { if (on) { setList(l); setRead(true); } }); load(); void Library.libraryKept().then((k) => on && setKept(k)); const off = Library.onLibrary(load); return () => { on = false; off(); }; }, [q]);
  const save = (assetId?: string) => void s.run("Keeping it", async () => { const a = await Library.saveAsset(s.store.doc, ids, { assetId, preview: thumbnail(alone(s.store.doc, ids)) }); return `“${a.name}”, version ${a.version}.`; });
  return <>
    <Row><B main data-w3="keep" disabled={!ids.length} onClick={() => save()}>Keep the chosen</B></Row><input type="search" placeholder="Search" aria-label="Search the library" value={q} onChange={(e) => setQ(e.target.value)} />
    {kept === "memory" ? <Note>This browser keeps nothing here; the library lasts until the page closes.</Note> : null}{!read || list.length ? null : <Note>{q ? "Nothing like that is kept." : "Nothing is kept yet. Choose a thing in the world and keep it; then you can place it in any world."}</Note>}
    {read ? null : <Note>Reading what is kept on this device…</Note>}<div className="w3-cards" data-w3="assets">{list.map((a) => { const pic = a.versions.at(-1)?.preview; return <div key={a.id} className="w3-card" draggable onDragStart={(e) => { e.dataTransfer.setData("text/lelu-asset", a.id); e.dataTransfer.effectAllowed = "copy"; }}>{pic ? <img src={pic} alt="" draggable={false} /> : <span className="blank" />}<div><b title={a.name}>{a.name}</b><small>{a.geometry.parts} part{a.geometry.parts === 1 ? "" : "s"}, v{a.version}</small><Row><B data-w3="place" onClick={() => s.place(a.id, a.name)}>Place</B><B label={`More about ${a.name}`} on={open === a.id} onClick={() => setOpen(open === a.id ? "" : a.id)}>…</B></Row></div></div>; })}</div>
    {list.filter((a) => a.id === open).map((a) => <div key={a.id} className="w3-card"><div><b>{a.name}</b><small>{ups(a.kind)} from {a.source}: {a.method}. {a.geometry.size.join(" × ")} m, {a.geometry.triangles.toLocaleString()} triangles, {a.materials.length} surface{a.materials.length === 1 ? "" : "s"}{a.dependencies.images.length ? `, carries ${a.dependencies.images.length} picture${a.dependencies.images.length === 1 ? "" : "s"}` : ""}. Placed {a.placements.length} time{a.placements.length === 1 ? "" : "s"}{a.validation ? `; ${a.validation.passed ? "passed" : "did not pass"} her check` : ""}.</small>
      <input type="text" defaultValue={a.name} aria-label="Name of the asset" onBlur={(e) => { const n = e.currentTarget.value.trim(); if (n && n !== a.name) void Library.updateAsset(a.id, { name: n.slice(0, 60) }); }} />
      <Row>{a.versions.map((v) => <B key={v.version} label={`${v.label}, ${when(v.at)}`} onClick={() => void s.run("Placing it", async () => { const r = await Library.placeAsset(s.store.doc, a.id, { version: v.version, at: s.vp()?.pose().target.map((n, i) => (i === 1 ? 0 : n)) as Vec3 }); await s.store.open(s.store.doc); s.store.changed(r.ids, `placed ${a.name} v${v.version}`); })}>v{v.version}</B>)}<B disabled={!ids.length} onClick={() => save(a.id)}>Keep the chosen as v{a.version + 1}</B></Row>
      <Row><B data-w3="asset-delete" className={`w3-b${sure === a.id ? " bad" : ""}`} onClick={() => { if (sure !== a.id) { setSure(a.id); return; } void Library.removeAsset(a.id); setSure(""); setOpen(""); }}>{sure === a.id ? "Yes, delete it for good" : "Delete"}</B></Row></div></div>)}
  </>;
}

/* ---------- 11 Worlds ---------- */

function WorldsPanel({ s }: { s: Studio }) {
  const [list, setList] = useState<Library.WorldEntry[]>([]), [sure, setSure] = useState(""), [hue, setHue] = useState(120), w = s.view.world;
  const [read, setRead] = useState(false);
  useEffect(() => { let on = true; const load = () => void Library.listWorlds().then((l) => { if (on) { setList(l); setRead(true); } }); load(); const off = Library.onLibrary(load); return () => { on = false; off(); }; }, []);
  const file = (f: "glb" | "gltf" | "json") => void s.run("Writing the file", async () => { const r = await s.store.write(f, f !== "json" && s.view.selected.length ? s.view.selected : undefined); if (!r.info.ok) throw new Error(`it did not read back: ${r.info.note}`); await keep(r.bytes, r.name, f === "glb" ? "model/gltf-binary" : "application/json"); return `${r.name}, ${Math.round(r.info.bytes / 1024)} KB, read back whole (${r.info.note}).`; });
  return <>
    <Row><B main data-w3="new-world" onClick={() => void s.run("A new world", async () => { await s.store.open(EditableWorld.create(`New world ${list.length + 1}`)); })}>New world</B><B data-w3="copy-world" disabled={!w.objects.length} onClick={() => void s.run("Copying", async () => { await s.store.open(s.store.doc.copy(`${w.name} copy`)); return "You are in the copy now."; })}>Copy this one</B></Row>
    <Slide label="New colours" value={hue} min={10} max={350} step={10} show={(n) => `${n}°`} onChange={setHue} /><Row><B data-w3="vary" disabled={!w.objects.length} onClick={() => void s.run("Varying", async () => { await s.store.open(s.store.doc.copy(`${w.name} variation`, { hue, seed: hue })); return "A variation, as its own world."; })}>Make a variation</B></Row>
    <h3>Versions of this world</h3><Row><B data-w3="checkpoint" onClick={() => { const v = s.store.doc.checkpoint(`version of ${when(Date.now())}`); s.store.changed(undefined, `kept version ${v}`); }}>Keep a version now</B></Row>
    {w.versions.length ? <Row>{[...w.versions].reverse().map((v) => <B key={v.version} data-w3={`version-${v.version}`} label={`Back to version ${v.version}, ${v.label}`} onClick={() => { if (s.store.doc.restoreVersion(v.version)) s.store.changed([], `back to version ${v.version}`); }}>v{v.version}</B>)}</Row> : <Note>None yet. Undo can also take you back step by step.</Note>}
    <h3>Files</h3><Row><B data-w3="export-glb" disabled={!w.objects.length} onClick={() => file("glb")}>GLB{s.view.selected.length ? " of the chosen" : ""}</B><B disabled={!w.objects.length} onClick={() => file("gltf")}>glTF</B><B data-w3="export-json" disabled={!w.objects.length} onClick={() => file("json")}>Whole world</B><label className="w3-b">Open a file<input type="file" accept=".json,.glb,.gltf,.obj,.stl" hidden data-w3="open-file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void s.run("Reading the file", () => takeFile(s, f)); }} /></label></Row>
    <h3>Saved worlds</h3>{read ? null : <Note>Reading what is kept on this device…</Note>}<div className="w3-cards" data-w3="worlds">{list.map((x) => <div key={x.id} className="w3-card">{x.preview ? <img src={x.preview} alt="" /> : <span className="blank" />}<div><b title={x.name}>{x.name}</b><small>{x.objects} things, {when(x.updatedAt)}</small><Row>{x.id === w.id ? <Note>open now</Note> : <><B data-w3="open-world" onClick={() => void s.run("Opening", async () => { await s.store.open(await Library.openWorld(x.id)); })}>Open</B><B className={`w3-b${sure === x.id ? " bad" : ""}`} label={`Delete ${x.name}`} onClick={() => { if (sure !== x.id) setSure(x.id); else { setSure(""); void Library.removeWorld(x.id); } }}>{sure === x.id ? "Sure?" : "✕"}</B></>}</Row></div></div>)}</div>
    <h3>What was done</h3><ul className="w3-checks" data-w3="history">{[...w.history].reverse().slice(0, 30).map((h, i) => <li key={`${h.at}-${i}`}><span>{h.by === "lelu" ? "✦" : "·"}</span><span>{ups(h.label)}<small>{h.by === "lelu" ? "LÉLU" : "you"}, {when(h.at)}</small></span></li>)}</ul>
  </>;
}

const PANELS: Record<Workspace, (p: { s: Studio }) => ReactNode> = { world: WorldPanel, object: ObjectPanel, factory: FactoryPanel, material: MaterialPanel, light: LightPanel, motion: MotionPanel, character: CharacterPanel, mechanical: MechanicalPanel, critic: CriticPanel, library: LibraryPanel, worlds: WorldsPanel };
export function WorkspacePanel({ id, s }: { id: Workspace; s: Studio }) { const P = PANELS[id]; return <P s={s} />; }
