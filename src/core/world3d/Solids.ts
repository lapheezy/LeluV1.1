/**
 * LÉLU — PRECISION SOLIDS (3D World Expansion)
 *
 * What three.js has no answer for: cutting one solid with another and getting a whole solid back, rounding and hollowing,
 * threads, exact clearances, STEP and 3MF files. Sculta (MIT, Rust compiled to WebAssembly, 3 MB) does it on this
 * device. It is fetched only when a person or LÉLU first asks for one of these, never at start; without it everything
 * else keeps working. Its results come back as ordinary editable parts of the world.
 */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ScultaEngine, ScultaSession } from "sculta-3d";
import { buildScene, disposeScene } from "../creative/kit/Scene3D";
import type { MeshData } from "../creative/kit/SceneGeometry";
import type { EditableWorld, NewObject, StudioObject, Vec3 } from "./WorldDocument";

let engine: Promise<ScultaEngine> | null = null;
/** Load the engine once. A failed load is forgotten, so a later try can succeed. */
export function solidEngine(): Promise<ScultaEngine> {
  engine ??= (async () => {
    const lib = await import("sculta-3d");
    if (typeof window === "undefined" || typeof document === "undefined") return lib.loadSculta();
    const { default: url } = await import("sculta-3d/sculta.wasm?url");
    return lib.loadSculta(await (await fetch(url as unknown as string)).arrayBuffer());
  })().catch((e) => { engine = null; throw new Error(`the precision engine could not be loaded (${e instanceof Error ? e.message : String(e)})`); });
  return engine;
}

/** The object as it stands in the world, as one welded surface. */
function surfaceOf(e: EditableWorld, o: StudioObject): { positions: number[]; indices: number[] } {
  const built = buildScene({ ...e.program(), objects: e.program().objects.map((x) => ({ ...x, hidden: false })) }, THREE), node = built.scene.getObjectByName(o.id), P: number[] = [], I: number[] = [];
  built.scene.updateMatrixWorld(true);
  const walk = (n: THREE.Object3D) => {
    if (n !== node && n.userData.objectId) return; // a jointed part is its own object
    const m = n as THREE.Mesh;
    if (m.isMesh) {
      const bare = new THREE.BufferGeometry(); bare.setAttribute("position", m.geometry.getAttribute("position").clone()); if (m.geometry.index) bare.setIndex(m.geometry.index.clone());
      const box = new THREE.Box3().setFromObject(m), g = mergeVertices(bare, Math.max(1e-6, box.getSize(new THREE.Vector3()).length() * 1e-5)); g.applyMatrix4(m.matrixWorld);
      const pos = g.getAttribute("position"), idx = g.index!, from = P.length / 3, flip = m.matrixWorld.determinant() < 0;
      for (let i = 0; i < pos.count; i++) P.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; if (flip) t.reverse(); I.push(...t.map((x) => x + from)); }
    }
    for (const c of n.children) walk(c);
  };
  if (node) walk(node);
  disposeScene(built.scene);
  if (!I.length) throw new Error(`${o.name} has no surface to work on`);
  return { positions: P, indices: I };
}
const toObj = (s: { positions: number[]; indices: number[] }) => { const out: string[] = ["o part"]; for (let i = 0; i < s.positions.length; i += 3) out.push(`v ${s.positions[i].toFixed(6)} ${s.positions[i + 1].toFixed(6)} ${s.positions[i + 2].toFixed(6)}`); for (let i = 0; i < s.indices.length; i += 3) out.push(`f ${s.indices[i] + 1} ${s.indices[i + 1] + 1} ${s.indices[i + 2] + 1}`); return new TextEncoder().encode(`${out.join("\n")}\n`); };

/** Read an OBJ it wrote; faces may have more than three corners. */
export function fromObj(text: string): MeshData {
  const positions: number[] = [], indices: number[] = [];
  for (const line of text.split("\n")) { const t = line.trim().split(/\s+/); if (t[0] === "v") positions.push(...t.slice(1, 4).map((n) => Math.round(Number(n) * 1e5) / 1e5)); else if (t[0] === "f") { const f = t.slice(1).map((x) => { const i = parseInt(x, 10); return i < 0 ? positions.length / 3 + i : i - 1; }); for (let k = 1; k + 1 < f.length; k++) indices.push(f[0], f[k], f[k + 1]); } }
  if (!indices.length) throw new Error("the result is empty");
  return { positions, indices };
}
/** Flat faces stay flat and sharp: corners are split where surfaces meet at an angle. */
function crisp(m: MeshData): { mesh: MeshData; at: Vec3 } {
  const P = m.positions, b = new THREE.Box3(); for (let i = 0; i < P.length; i += 3) b.expandByPoint(new THREE.Vector3(P[i], P[i + 1], P[i + 2]));
  const c = b.getCenter(new THREE.Vector3()), I = m.indices!, N: THREE.Vector3[] = [], use = new Map<number, number[]>();
  for (let f = 0; f < I.length; f += 3) { const v = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(P, I[f + k] * 3)); N.push(v[1].sub(v[0]).cross(v[2].sub(v[0])).normalize()); for (let k = 0; k < 3; k++) { const l = use.get(I[f + k]); if (l) l.push(f / 3); else use.set(I[f + k], [f / 3]); } }
  const positions: number[] = [], indices: number[] = new Array(I.length).fill(0), limit = Math.cos((35 * Math.PI) / 180);
  for (const [v, faces] of use) { const left = new Set(faces); while (left.size) { const q = [left.values().next().value as number], own: number[] = []; left.delete(q[0]); while (q.length) { const f = q.pop()!; own.push(f); for (const g of [...left]) if (N[f].dot(N[g]) > limit) { left.delete(g); q.push(g); } } const at = positions.length / 3; positions.push(...[c.x, c.y, c.z].map((n, k) => Math.round((P[v * 3 + k] - n) * 1e5) / 1e5)); for (const f of own) for (let k = 0; k < 3; k++) if (I[f * 3 + k] === v) indices[f * 3 + k] = at; } }
  return { mesh: { positions, indices }, at: [c.x, c.y, c.z] };
}

export interface SolidResult { ok: true; id: string; detail: string }
type Session = ScultaSession & { free?: () => void; dispose?: () => void };
async function run(code: string, assets: Record<string, Uint8Array>, part = "result"): Promise<{ session: Session; detail: string }> {
  const session = (await solidEngine()).createSession() as Session;
  for (const [name, bytes] of Object.entries(assets)) session.insertAsset(name, bytes);
  const seen = session.eval(code, { strict: true });
  const r = seen.parts[part] ?? Object.values(seen.parts).at(-1);
  if (!seen.ok || !r) throw new Error(seen.text?.split("\n")[0]?.slice(0, 200) || "the solid could not be made");
  return { session, detail: `${r.tris} triangles, ${r.watertight ? "closed" : "open"}, volume ${r.volume.toFixed(4)} m³` };
}

export const SOLID_OPS = ["cut", "join", "overlap"] as const;
/** Cut b out of a, join them, or keep where they overlap. Becomes one new solid in a's place; one undoable step. */
export async function combine(e: EditableWorld, op: (typeof SOLID_OPS)[number], aId: string, bId: string, by: "user" | "lelu" = "user"): Promise<SolidResult> {
  const a = e.resolve([aId])[0], b = e.resolve([bId])[0];
  if (!a || !b || a.id === b.id) throw new Error("two different objects are needed");
  const { session, detail } = await run(`result = load("a.obj", yup=false) | ${{ cut: "cut", join: "add", overlap: "intersect" }[op]}(load("b.obj", yup=false))`, { "a.obj": toObj(surfaceOf(e, a)), "b.obj": toObj(surfaceOf(e, b)) });
  const { mesh, at } = crisp(fromObj(new TextDecoder().decode(session.exportBytes("obj", { part: "result" }))));
  const { id: _i, name: _n, source: _s, points: _p, holes: _h, modifiers: _m, pivot: _v, parentId: _q, mesh: _e, texture, ...look } = a;
  const r = e.insertStep([{ ...look, name: `${a.name} ${{ cut: "minus", join: "with", overlap: "and" }[op]} ${b.name}`.slice(0, 60), shape: "mesh", size: {}, mesh, position: at, rotation: [0, 0, 0], scale: [1, 1, 1], ...(texture && texture.kind !== "image" ? { color: a.color } : {}) }], "manual", `${op} ${a.name} and ${b.name}`, by);
  if (!r.ok) throw new Error(r.reason);
  const gone = new Set([a.id, b.id]);
  e.world.objects = e.world.objects.filter((o) => !gone.has(o.id)).map((o) => (o.parentId && gone.has(o.parentId) ? { ...o, parentId: undefined } : o.id === r.ids[0] && look.groupId ? { ...o, groupId: look.groupId } : o));
  return { ok: true, id: r.ids[0], detail };
}

/** Make a solid from a Sculta script (z up, metres), for exact mechanical parts: gears, threads, bored plates, housings. */
export async function precise(e: EditableWorld, code: string, opts: { name?: string; color?: string; by?: "user" | "lelu" } = {}): Promise<{ ids: string[]; detail: string[]; enlarged: number }> {
  if (code.length > 20_000) throw new Error("the script is too long");
  const session = (await solidEngine()).createSession() as Session, seen = session.eval(code, { strict: true });
  if (!seen.ok) throw new Error(seen.text.slice(0, 400));
  // The script says its own units; the world is in metres. Small parts are shown 10, 100 or 1000 times larger and say so.
  const unit = { mm: 0.001, cm: 0.01, in: 0.0254, ft: 0.3048 }[/units\(\s*["'](mm|cm|in|ft)["']/.exec(code)?.[1] ?? ""] ?? 1;
  const largest = unit * Math.max(1e-9, ...Object.values(seen.parts).flatMap((p) => p.size)), enlarged = largest >= 0.3 ? 1 : 10 ** Math.min(4, Math.ceil(Math.log10(0.3 / largest))), k = unit * enlarged;
  const parts: NewObject[] = [], detail: string[] = enlarged > 1 ? [`shown ${enlarged} times larger than real size`] : [];
  for (const [name, inv] of Object.entries(seen.parts).slice(0, 60)) {
    const raw = fromObj(new TextDecoder().decode(session.exportBytes("obj", { part: name }))), P = raw.positions; for (let i = 0; i < P.length; i += 3) { const y = P[i + 1]; P[i] *= k; P[i + 1] = P[i + 2] * k; P[i + 2] = -y * k || 0; } // z up → y up
    const { mesh, at } = crisp(raw);
    parts.push({ name: name.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()), shape: "mesh", mesh, position: at, color: opts.color ?? "#9aa3b0", metalness: 0.85, roughness: 0.35 });
    detail.push(`${name}: ${inv.size.map((n) => Number((n * unit).toPrecision(4))).join(" × ")} m, ${inv.watertight ? "closed" : "open"}, ${inv.tris} triangles`);
  }
  const r = e.insertStep(parts, "text", `make ${opts.name ?? "a precise part"}`, opts.by ?? "user", { group: opts.name ?? "Precise part" });
  if (!r.ok) throw new Error(r.reason);
  return { ids: r.ids, detail, enlarged };
}

/** Solids as files for making real things: STEP (CAD), 3MF or STL (printing). */
export async function exportSolid(e: EditableWorld, ids: string[], format: "step" | "3mf" | "stl", scale = 1): Promise<{ bytes: Uint8Array; detail: string }> {
  const list = e.resolve(ids).filter((o) => !["terrain", "water", "stars", "plane"].includes(o.shape)).slice(0, 40);
  if (!list.length) throw new Error("choose the solids to write");
  const assets: Record<string, Uint8Array> = {}, code: string[] = [];
  list.forEach((o, i) => { const s = surfaceOf(e, o), P = s.positions; for (let k = 0; k < P.length; k += 3) { const y = P[k + 1]; P[k] *= scale; P[k + 1] = -P[k + 2] * scale || 0; P[k + 2] = y * scale; } assets[`p${i}.obj`] = toObj(s); code.push(`part_${i} = load("p${i}.obj", yup=false)`); }); // y up → z up
  const session = (await solidEngine()).createSession() as Session; for (const [n, b] of Object.entries(assets)) session.insertAsset(n, b);
  const seen = session.eval(code.join("\n"), { strict: false }); if (!seen.ok) throw new Error(seen.text.slice(0, 200));
  const open = Object.values(seen.parts).filter((p) => !p.watertight).length;
  return { bytes: session.exportSceneBytes(format), detail: `${list.length} part${list.length === 1 ? "" : "s"}${open ? `; ${open} not closed, so a printer may need it repaired` : ", all closed"}` };
}
