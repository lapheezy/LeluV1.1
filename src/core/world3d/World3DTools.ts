/**
 * LÉLU — HER HANDS IN 3D (3D World Expansion)
 *
 * The 3D Studio as tools, in the same registry, dispatcher and permission gate as every other tool. They work on the
 * world that is open in the Studio, through the same steps a person's finger takes, so the person sees it happen and can
 * undo it. The heavy parts are loaded when a tool first runs. Everything here runs on this device and costs nothing.
 */
import ToolRegistry, { type ToolDefinition } from "../tools/ToolRegistry";
import type { ToolExecutionResult } from "../tools/ToolDispatcher";
import type RouterContext from "../router/RouterContext";

type Args = Record<string, unknown>;
interface Executor { id: string; parameters: Record<string, unknown>; run: (args: Args, context: RouterContext | undefined) => Promise<ToolExecutionResult> }
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, ...(required.length ? { required } : {}) });
const str = (description: string, options?: readonly string[]) => ({ type: "string", description, ...(options ? { enum: options } : {}) });
const s = (a: Args, k: string) => (typeof a[k] === "string" ? (a[k] as string).trim() : "");
const list = (a: Args, k: string): string[] => (Array.isArray(a[k]) ? (a[k] as unknown[]).map(String) : s(a, k) ? [s(a, k)] : []);
const n = (a: Args, k: string) => (typeof a[k] === "number" && Number.isFinite(a[k]) ? (a[k] as number) : undefined);
const v3 = (a: Args, k: string) => (Array.isArray(a[k]) && (a[k] as unknown[]).length === 3 && (a[k] as unknown[]).every((x) => Number.isFinite(x)) ? (a[k] as [number, number, number]) : undefined);

const bench = async () => { const { default: Store } = await import("./World3DStore"), st = Store.getInstance(); await st.ready(); return st; };
type Bench = Awaited<ReturnType<typeof bench>>;
const show = async () => { if (typeof window === "undefined") return; const { default: Bus } = await import("../cognition/UIActionBus"); Bus.getInstance().dispatch({ type: "open_panel", target: "world-studio", reason: "the 3D world she works on", initiatedBy: "lelu" }); };
/** The open world in few words, so she knows what she may name next. */
function tell(b: Bench, more = ""): ToolExecutionResult {
  const w = b.doc.world, groups = w.groups.map((g) => `${g.name} [${g.id}] (${w.objects.filter((o) => o.groupId === g.id).length} parts)`), loose = w.objects.filter((o) => !o.groupId).map((o) => `${o.name} [${o.id}]`);
  return { ok: true, content: [more, b.doc.summary(), groups.length ? `Groups: ${groups.slice(0, 30).join("; ")}` : "", loose.length ? `Single objects: ${loose.slice(0, 30).join("; ")}` : ""].filter(Boolean).join("\n"), data: { worldId: w.id, objects: w.objects.length, selected: b.getSnapshot().selected } };
}
const verdict = (j: { passed: boolean; score: number; similarity?: number; checks: Array<{ ok: boolean; label: string; detail: string; advice?: boolean }> }) => `${j.passed ? "Passes" : "Does not pass"}: ${Math.round(j.score * 100)} of 100${j.similarity !== undefined ? `, ${Math.round(j.similarity * 100)}% like the reference` : ""}.\n${j.checks.map((c) => `${c.ok ? "✓" : c.advice ? "·" : "✗"} ${c.label}: ${c.detail}`).join("\n")}`;
async function picture(src: string): Promise<Blob> { if (!/^(data:image\/|blob:|https?:\/\/|\/)/.test(src)) throw new Error("give the picture as a data, blob or web address"); const r = await fetch(src); if (!r.ok) throw new Error(`the picture could not be fetched (${r.status})`); const b = await r.blob(); if (!b.type.startsWith("image/")) throw new Error("that is not a picture"); return b; }

export const WORLD3D_EXECUTORS: Executor[] = [
  {
    id: "world3d.create", parameters: obj({
      request: str("What to make, in words: 'a wooden treasure chest beside two red mushrooms', 'a robot in a forest', 'a gearbox'"), into: str("current adds to the open world; new starts another", ["current", "new"]), name: str("Name of the world or the thing"),
      parts: { type: "array", items: { type: "object" }, description: "For something no recipe knows: the parts themselves. Each {name, shape: box|sphere|cylinder|cone|torus|capsule|extrude|lathe|tube|…, position:[x,y,z] metres, rotation degrees, size:{width,height,depth,radius}, color:#hex, metalness, roughness, points for extrude [[x,y]…] or lathe [[radius,height]…], parentId, animate}. y is up, the ground is 0." },
      code: str("An exact mechanical part as a Sculta script (z up), e.g. units(\"mm\")\\nwheel = gear(18, module=2, h=6, bore=5)"),
    }),
    run: async (a) => {
      const b = await bench(), { makeFromText } = await import("./AssetFactory"), { EditableWorld } = await import("./WorldDocument"), name = s(a, "name");
      if (s(a, "into") === "new") await b.open(EditableWorld.create(name || s(a, "request").slice(0, 60) || "New world"));
      if (s(a, "code")) { const { precise } = await import("./Solids"), r = await precise(b.doc, s(a, "code"), { name: name || undefined, by: "lelu" }); b.changed(r.ids, `made ${name || "a precise part"}`, "lelu"); await show(); return tell(b, r.detail.join("\n")); }
      if (Array.isArray(a.parts) && a.parts.length) { const r = b.doc.insertStep(a.parts as never, "text", `make ${name || s(a, "request") || "a thing"}`.slice(0, 90), "lelu", { group: name || s(a, "request").slice(0, 40) || "Made by LÉLU" }); if (!r.ok) return { ok: false, content: r.reason }; if (b.doc.world.objects.length === r.ids.length) b.doc.world.camera = b.doc.frame(); b.changed(r.ids, `made ${name || s(a, "request")}`, "lelu"); await show(); return tell(b, `Built from ${r.ids.length} given parts.`); }
      if (!s(a, "request")) return { ok: false, content: "Say what to make, or give its parts." };
      const r = makeFromText(s(a, "request"), { into: b.doc.world.objects.length ? b.doc : undefined, ...(name ? { name } : {}) }); if (!r.ok) return { ok: false, content: `${r.reason} You can also build it yourself: call again with “parts”.` };
      if (r.world !== b.doc) { const keep = b.doc.world; await b.open(r.world); if (!keep.objects.length && name) b.doc.world.name = name; } b.changed(r.made, `made ${s(a, "request")}`.slice(0, 90), "lelu"); await show();
      return tell(b, `Made with: ${r.methods.join("; ")}.${r.understood.unknown.length ? ` Not understood: ${r.understood.unknown.join(", ")}.` : ""}`);
    },
  },
  {
    id: "world3d.picture", parameters: obj({ picture: str("The picture: a data, blob or web address"), name: str("What it is"), solidity: str("How to give it depth", ["auto", "turned", "soft", "slab"]), height: { type: "number", description: "metres, 1.8 if left out" }, backend: str("here is always there; the others only if the person set them up", ["here", "hunyuan3d", "modly"]), match: { type: "boolean", description: "Then correct it against the picture, within limits" } }, ["picture"]),
    run: async (a) => {
      const b = await bench(), { pictureToWorld } = await import("./Backends"), blob = await picture(s(a, "picture")), r = await pictureToWorld(b.doc, blob, { name: s(a, "name") || undefined, solidity: (s(a, "solidity") || "auto") as "auto", height: n(a, "height"), backend: (s(a, "backend") || "here") as "here", by: "lelu" }); let more = "";
      if (b.doc.world.objects.length === r.ids.length) b.doc.world.camera = b.doc.frame(undefined, [0.5, 0.25, 1]); b.changed(r.ids, `made ${s(a, "name") || "a thing"} from a picture`, "lelu");
      if (a.match === true) { const { readReference, refine } = await import("./Critic"), { pixelsOf } = await import("../creative/kit/SceneGeometry"), f = await refine(b.doc, { reference: readReference(await pixelsOf(blob, 192)) }); b.changed(undefined, "matched it to the picture", "lelu"); more = `\n${f.kept} correction${f.kept === 1 ? "" : "s"} kept (${f.stopped}). ${verdict(f.last)}`; }
      await show(); return tell(b, `Made ${r.ids.length} parts from the picture (${r.used === "here" ? "on this device" : r.used}). ${r.notes.join(" ")}${more}`);
    },
  },
  {
    id: "world3d.edit", parameters: obj({
      steps: { type: "array", items: { type: "object" }, description: "One undoable step of operations, each {op, ids:[id|name|group|\"*\"], …}. transform{move|position|rotate|rotation|scaleBy|scale|snap}, material{set:{color,metalness,roughness,emissive,emissiveIntensity,opacity,clearcoat,transmission,texture:{kind:checker|stripes|noise|wood|brick|marble|fabric|scales,scale,bump}}}, modify{modifier:{type:taper|twist|bend|stretch|inflate|noise|push|subdivide,axis,amount}}, unmodify, size{size}, add{objects,group}, remove, duplicate{offset}, align{axis,to:min|center|max|spread}, ground, settle, group{name}, ungroup, joint{id,parentId}, rename{id,name}, hide, show, lock, unlock, animate{animation:{type:spin|bob|orbit|pulse|swing|keys,speed,amount,axis}|null}, interact{action:spin|jump|glow|hide|color|null,color}, light{index?,set:{type,color,intensity,position},remove}, camera{set:{position,target,fov}}, environment{background,fog,duration}, shot{add:{name,position,target,seconds}}, replace{id,with}" },
      do: str("instead of steps", ["undo", "redo", "checkpoint", "restore"]), label: str("Name of the step or version"), version: { type: "number", description: "for restore" }, motion: str("A whole-body movement for a jointed character", ["walk", "wave", "dance", "idle"]), ids: { type: "array", items: { type: "string" }, description: "for motion, cut, join, overlap" }, solid: str("Cut the second of two objects out of the first, join them, or keep what they share", ["cut", "join", "overlap"]),
    }),
    run: async (a) => {
      const b = await bench(), what = s(a, "do"); await show();
      if (what === "undo") { const l = b.undo(); return l ? tell(b, `Took back: ${l}`) : { ok: false, content: "There is nothing to undo." }; }
      if (what === "redo") { const l = b.redo(); return l ? tell(b, `Done again: ${l}`) : { ok: false, content: "There is nothing to redo." }; }
      if (what === "checkpoint") { const v = b.doc.checkpoint(s(a, "label") || "a version"); b.changed(); return tell(b, `Kept as version ${v}.`); }
      if (what === "restore") { const ok = b.doc.restoreVersion(n(a, "version") ?? -1); if (!ok) return { ok: false, content: `There is no such version. Kept: ${b.doc.world.versions.map((v) => `${v.version} ${v.label}`).join("; ") || "none"}.` }; b.changed([], `back to version ${n(a, "version")}`, "lelu"); return tell(b, "Restored."); }
      if (s(a, "motion")) { const { motionFor } = await import("./Recipes"), o = b.doc.resolve(list(a, "ids").length ? list(a, "ids") : ["*"]), m = motionFor(s(a, "motion") as "walk", o.map((x) => x.id)), steps = Object.entries(m).map(([id, animation]) => ({ op: "animate" as const, ids: [id], animation })); if (!steps.length) return { ok: false, content: "That needs a jointed character: make a person or a robot first." }; const r = b.edit(steps, s(a, "motion"), "lelu"); return r.ok ? tell(b, `${s(a, "motion")}: ${steps.length} joints move.`) : { ok: false, content: r.reason }; }
      if (s(a, "solid")) { const { combine } = await import("./Solids"), [x, y] = list(a, "ids"), r = await combine(b.doc, s(a, "solid") as "cut", x ?? "", y ?? "", "lelu"); b.changed([r.id], s(a, "solid"), "lelu"); return tell(b, r.detail); }
      if (!Array.isArray(a.steps) || !a.steps.length) return { ok: false, content: "Give the steps to take." };
      const r = b.edit(a.steps as never, s(a, "label") || undefined, "lelu"); return r.ok ? tell(b, r.done.join("; ")) : { ok: false, content: `Nothing was changed: ${r.reason}` };
    },
  },
  {
    id: "world3d.inspect", parameters: obj({ ids: { type: "array", items: { type: "string" }, description: "Objects to describe in full; without them the world is judged" }, reference: str("A picture to compare with (data, blob or web address)") }),
    run: async (a) => {
      const b = await bench(); if (!b.doc.world.objects.length) return tell(b, "The world is empty.");
      if (list(a, "ids").length) { const { measure } = await import("./WorldDocument"), m = measure(b.doc.program()), out = b.doc.resolve(list(a, "ids")).slice(0, 40).map((o) => { const q = m.box.get(o.id), { mesh, name, id, ...rest } = o; return `${name} [${id}] ${JSON.stringify({ ...rest, ...(mesh ? { mesh: `${mesh.positions.length / 3} points` } : {}), ...(q ? { from: q.min.toArray().map((x) => +x.toFixed(2)), to: q.max.toArray().map((x) => +x.toFixed(2)) } : {}), triangles: m.triangles.get(id) })}`; }); m.free(); return out.length ? { ok: true, content: out.join("\n") } : { ok: false, content: "Nothing has that name." }; }
      const { critique, readReference, suggestions } = await import("./Critic"), { pixelsOf } = await import("../creative/kit/SceneGeometry"), reference = s(a, "reference") ? readReference(await pixelsOf(await picture(s(a, "reference")), 192)) : undefined, j = critique(b.doc, { reference }), next = suggestions(b.doc, j, reference); b.keepValidation(j); return tell(b, `${verdict(j)}${next.length ? `\nWorth trying: ${next.join("; ")}.` : ""}`);
    },
  },
  {
    id: "world3d.refine", parameters: obj({ reference: str("A picture it should look like (data, blob or web address); optional"), rounds: { type: "number", description: "At most this many corrections, 1 to 16; 8 if left out" } }),
    run: async (a) => {
      const b = await bench(); if (!b.doc.world.objects.length) return { ok: false, content: "The world is empty; make something first." };
      const { readReference, refine } = await import("./Critic"), { pixelsOf } = await import("../creative/kit/SceneGeometry"), reference = s(a, "reference") ? readReference(await pixelsOf(await picture(s(a, "reference")), 192)) : undefined; await show();
      const r = await refine(b.doc, { reference, rounds: n(a, "rounds"), onRound: (x) => b.changed(undefined, `${x.kept ? "kept" : "undone"}: ${x.tried}`, "lelu") }); b.changed();
      return tell(b, `${Math.round(r.first.score * 100)} → ${Math.round(r.last.score * 100)}; stopped because ${{ accepted: "it passes", "no-gain": "nothing more helped", limit: "the limit of rounds was reached", stopped: "it was stopped" }[r.stopped]}.\n${r.rounds.map((x) => `${x.round}. ${x.kept ? "kept" : "undone"}: ${x.tried}`).join("\n")}\n${verdict(r.last)}`);
    },
  },
  {
    id: "world3d.library", parameters: obj({ action: str("what to do", ["list", "save", "place", "open", "duplicate", "vary"]), kind: str("assets or worlds", ["assets", "worlds"]), query: str("words to look for"), id: str("id or name of the asset or world"), ids: { type: "array", items: { type: "string" }, description: "for save: which objects or group" }, name: str("its name"), at: { type: "array", items: { type: "number" }, description: "for place: [x,y,z]" }, version: { type: "number" }, hue: { type: "number", description: "for vary: degrees round the colour wheel" } }, ["action"]),
    run: async (a) => {
      const b = await bench(), L = await import("./Library"), act = s(a, "action");
      if (act === "save") { const x = await L.saveAsset(b.doc, list(a, "ids").length ? list(a, "ids") : ["*"], { name: s(a, "name") || undefined, assetId: s(a, "id") ? (await L.findAsset(s(a, "id")))?.id : undefined }); return { ok: true, content: `Kept “${x.name}” [${x.id}], version ${x.version}: ${x.geometry.parts} parts, ${x.geometry.triangles} triangles.` }; }
      if (act === "place") { const r = await L.placeAsset(b.doc, s(a, "id"), { at: v3(a, "at"), version: n(a, "version"), by: "lelu" }); b.changed(r.ids, `placed ${r.asset.name}`, "lelu"); await show(); return tell(b, `Placed “${r.asset.name}”.`); }
      if (act === "open") { await b.open(await L.openWorld(s(a, "id"))); await show(); return tell(b, "Opened."); }
      if (act === "duplicate" || act === "vary") { await b.open(b.doc.copy(s(a, "name") || `${b.doc.world.name} copy`, act === "vary" ? { hue: n(a, "hue") ?? 90, seed: 11 } : undefined)); await show(); return tell(b, act === "vary" ? "A variation, as its own world." : "A copy, as its own world."); }
      const where = (await L.libraryKept()) === "device" ? "" : "\nThis browser keeps nothing: the library lasts only until the page closes.";
      if (s(a, "kind") === "worlds") { const w = await L.listWorlds(); return { ok: true, content: (w.length ? w.slice(0, 40).map((x) => `“${x.name}” [${x.id}] ${x.objects} objects, changed ${new Date(x.updatedAt).toISOString().slice(0, 16)}`).join("\n") : "No worlds are saved yet.") + where }; }
      const l = await L.listAssets(s(a, "query")); return { ok: true, content: (l.length ? l.slice(0, 40).map((x) => `“${x.name}” [${x.id}] ${x.kind}, version ${x.version}, ${x.geometry.parts} parts, from ${x.source}: ${x.method}`).join("\n") : "Nothing like that is kept yet.") + where };
    },
  },
  {
    id: "world3d.export", parameters: obj({ format: str("glb for other programs, json to keep everything, step/3mf/stl for real parts", ["glb", "gltf", "json", "step", "3mf", "stl"]), ids: { type: "array", items: { type: "string" }, description: "only these; otherwise the whole world" } }, ["format"]),
    run: async (a) => {
      const b = await bench(), f = s(a, "format"), { saveFile } = await import("../creative/kit/VisualArtifacts"); if (!b.doc.world.objects.length) return { ok: false, content: "The world is empty." };
      if (["step", "3mf", "stl"].includes(f)) { const { exportSolid } = await import("./Solids"), r = await exportSolid(b.doc, list(a, "ids").length ? list(a, "ids") : ["*"], f as "step"), to = await saveFile(r.bytes, `${b.doc.world.name.replace(/[^\w-]+/g, "-")}.${f}`, "application/octet-stream"); return { ok: true, content: `${f.toUpperCase()}, ${Math.round(r.bytes.length / 1024)} KB, ${r.detail}; ${to}.` }; }
      if (!["glb", "gltf", "json"].includes(f)) return { ok: false, content: "The formats are glb, gltf, json, step, 3mf and stl." };
      const r = await b.write(f as "glb", list(a, "ids")); if (!r.info.ok) return { ok: false, content: `The file was written but did not read back: ${r.info.note}` }; const to = await saveFile(r.bytes, r.name, f === "glb" ? "model/gltf-binary" : "application/json"); return { ok: true, content: `${r.name}, ${Math.round(r.info.bytes / 1024)} KB, read back whole (${r.info.note}); ${to}.` };
    },
  },
  {
    id: "world3d.backends", parameters: obj({}),
    run: async () => { const { backends } = await import("./Backends"), r = await backends(); return { ok: true, content: `${r.list.map((x) => `${x.state === "ready" ? "✓" : "·"} ${x.label} (${x.where}): ${x.state}, ${x.detail}${x.instead ? `; instead: ${x.instead}` : ""}`).join("\n")}\nThis device: ${r.machine.cores ?? "?"} cores, ${r.machine.webgl ?? "no WebGL"}.`, data: r as unknown as Record<string, unknown> }; },
  },
];

const def = (id: string, name: string, description: string, riskLevel: 0 | 1, permissions: ToolDefinition["permissions"]): ToolDefinition => ({ id, name, description, category: "3D Studio", permissions, riskLevel, available: true, executionRoute: "front-end:World3DTools", verificationMethod: "the world is rebuilt from its parts and measured; files are read back" });
export const WORLD3D_TOOLS: ToolDefinition[] = [
  def("world3d.create", "3D: Make", "Make real 3D things and whole worlds from words, from parts you define, or exact mechanical parts from a script, in the 3D Studio. Editable, free, on this device.", 1, ["WRITE"]),
  def("world3d.picture", "3D: From a Picture", "Turn a picture into a 3D model of separate editable parts, and correct it against the picture.", 1, ["WRITE"]),
  def("world3d.edit", "3D: Change", "Change the open 3D world: move, turn, size, colour, texture, bend, group, joint, light, camera, movement, physics, cutting, versions, undo. Each call is one undoable step.", 1, ["WRITE"]),
  def("world3d.inspect", "3D: Look", "Render the open 3D world and measure it (shape, surface, light, placement, framing, likeness to a picture), or describe its parts.", 0, ["READ"]),
  def("world3d.refine", "3D: Correct", "Look, judge, correct and look again until the 3D world passes or nothing more helps; only what measurably helps is kept.", 1, ["WRITE"]),
  def("world3d.library", "3D: Library", "Keep 3D things and worlds on this device, list them, place them, open, copy and vary worlds.", 1, ["READ", "WRITE"]),
  def("world3d.export", "3D: Write a File", "Write the 3D world or parts of it as GLB, glTF, JSON, STEP, 3MF or STL and read it back.", 1, ["WRITE"]),
  def("world3d.backends", "3D: What Can Make It", "Which ways of making 3D are there right now, what each needs and what is used instead.", 0, ["READ"]),
];
export function registerWorld3DTools(): void { const r = ToolRegistry.getInstance(); for (const d of WORLD3D_TOOLS) r.register(d); }
