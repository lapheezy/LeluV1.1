/**
 * LÉLU — 3D WORLD DOCUMENT (3D World Expansion)
 *
 * The editable form of a 3D world: the existing Scene3D program plus what an editor needs (names, groups, joints,
 * camera shots, versions, validation, where each part came from). It always turns back into a Scene3D program, so the
 * renderer, the GLB exporter and every older viewer read it unchanged.
 *
 * A person's hand and LÉLU's tools change a world through the same list of operations (`WorldOp`), so whatever can be
 * done in the Studio can be done in chat, and both can be undone.
 */
import * as THREE from "three";
import { ADVANCED, COMPOUNDS, LIMITS3D, PRESETS, PRIMITIVES, buildScene, disposeScene, normalizeScene, type Scene3DProgram, type SceneAnimation, type SceneLight, type SceneObject, type Shape } from "../creative/kit/Scene3D";
import type { Modifier, SceneTexture } from "../creative/kit/SceneGeometry";
import { lch, hexToLab, chroma, hueOf } from "../environment/color";
import { PhysicsWorld, type Body } from "../world/Physics";

export type Vec3 = [number, number, number];
export type Source = "preset" | "text" | "picture" | "builder" | "manual" | "import" | "duplicate" | "library" | "refine";
/** What a tap does to an object while the world is being played. */
export interface Interaction { on: "tap"; do: "spin" | "jump" | "glow" | "hide" | "color"; color?: string }
export interface StudioObject extends SceneObject { name: string; locked?: boolean; source?: Source; assetId?: string; interact?: Interaction }
export interface StudioGroup { id: string; name: string; parentId?: string }
/** One camera pose in a film of the world; `seconds` is how long the move to it takes. */
export interface CameraShot { id: string; name: string; position: Vec3; target: Vec3; fov: number; seconds: number }
export interface Check { id: string; area: "geometry" | "material" | "light" | "placement" | "composition" | "structure" | "animation" | "texture" | "export" | "reference"; label: string; ok: boolean; score: number; detail: string; objects?: string[]; /** Shown, but does not stop a result from passing. */ advice?: boolean }
export interface Validation { passed: boolean; score: number; at: number; checks: Check[]; similarity?: number }
export interface ExportInfo { format: "glb" | "gltf" | "json"; bytes: number; sha256: string; ok: boolean; at: number; note?: string }
export interface Placement { assetId: string; assetVersion: number; groupId: string; at: number }

/** Everything undo and versions bring back. Arrays and mesh data inside are never changed in place. */
export interface WorldState {
  background: string; fog?: Scene3DProgram["fog"]; camera: Scene3DProgram["camera"]; lights: SceneLight[];
  objects: StudioObject[]; groups: StudioGroup[]; duration: number; shots: CameraShot[]; placements: Placement[];
}
export interface WorldVersion { version: number; at: number; label: string; state: WorldState }
export interface StudioWorld extends WorldState {
  kind: "world3d"; id: string; name: string; version: number; createdAt: number; updatedAt: number; seed: number;
  /** What was asked for, so the critic knows what should be there. */
  brief?: { text: string; parts: string[]; /** Groups meant to hang in the air. */ aloft?: string[] };
  images: Record<string, string>; versions: WorldVersion[]; history: Array<{ at: number; by: "user" | "lelu"; label: string }>;
  validation?: Validation; exports: ExportInfo[]; preview?: string; copyOf?: string;
}

export const SHAPES: readonly string[] = [...PRIMITIVES, ...COMPOUNDS, ...ADVANCED];
export type NewObject = Partial<SceneObject> & { name?: string; interact?: Interaction };
export type MaterialPatch = Partial<Pick<SceneObject, "color" | "metalness" | "roughness" | "emissive" | "emissiveIntensity" | "opacity" | "wireframe" | "flat" | "clearcoat" | "transmission" | "sheen" | "iridescence" | "ior">> & { texture?: SceneTexture | null };

export type WorldOp =
  | { op: "add"; objects: NewObject[]; group?: string }
  | { op: "remove" | "ungroup" | "hide" | "show" | "lock" | "unlock" | "ground"; ids: string[] }
  | { op: "duplicate"; ids: string[]; offset?: Vec3 }
  | { op: "transform"; ids: string[]; move?: Vec3; position?: Vec3; rotate?: Vec3; rotation?: Vec3; scaleBy?: Vec3 | number; scale?: Vec3; snap?: number }
  | { op: "align"; ids: string[]; axis: "x" | "y" | "z"; to: "min" | "center" | "max" | "spread" }
  | { op: "material"; ids: string[]; set: MaterialPatch }
  | { op: "modify"; ids: string[]; modifier: Modifier }
  | { op: "unmodify"; ids: string[] }
  | { op: "size"; ids: string[]; size: Record<string, number> }
  | { op: "replace"; id: string; with: NewObject }
  | { op: "rename"; id: string; name: string }
  | { op: "group"; ids: string[]; name?: string }
  | { op: "joint"; id: string; parentId: string | null }
  | { op: "animate"; ids: string[]; animation: Partial<SceneAnimation> | null }
  | { op: "interact"; ids: string[]; action: Interaction["do"] | null; color?: string }
  | { op: "light"; index?: number; remove?: boolean; set?: Partial<SceneLight> }
  | { op: "camera"; set: Partial<Scene3DProgram["camera"]> }
  | { op: "environment"; background?: string; fog?: Scene3DProgram["fog"] | null; duration?: number }
  | { op: "shot"; add?: Partial<CameraShot>; remove?: string }
  | { op: "settle"; ids?: string[] };

const HEX = /^#[0-9a-f]{6}$/i;
export const round = (n: number, k = 1000) => Math.round(n * k) / k || 0;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const v3 = (v: unknown, f: Vec3): Vec3 => (Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((n) => Number.isFinite(n)) ? (v.slice(0, 3).map((n) => round(n)) as Vec3) : [...f]);
const title = (s: string) => s.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase()).trim() || "Object";
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "object";
export const newId = (prefix: string) => `${prefix}-${[...globalThis.crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
const free = (base: string, used: { has(k: string): boolean }) => { let id = base, i = 2; while (used.has(id)) id = `${base}-${i++}`; return id; };

/* ---------- measuring: from the built geometry, never from a guess ---------- */

export interface Measured { box: Map<string, THREE.Box3>; triangles: Map<string, number>; total: THREE.Box3; scene: ReturnType<typeof buildScene> }
/** Build the world and measure every object where it really stands. Call `free()` when done. */
export function measure(program: Scene3DProgram): Measured & { free(): void } {
  const scene = buildScene(program, THREE), box = new Map<string, THREE.Box3>(), triangles = new Map<string, number>(), total = new THREE.Box3(), skip = new Set(program.objects.filter((o) => o.shape === "stars" || o.hidden).map((o) => o.id));
  scene.scene.updateMatrixWorld(true);
  const walk = (n: THREE.Object3D, id: string | null) => {
    const own = (n.userData.objectId as string | undefined) ?? id, m = n as THREE.Mesh;
    if (own && m.isMesh) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld), had = box.get(own);
      if (had) had.union(b); else box.set(own, b);
      triangles.set(own, (triangles.get(own) ?? 0) + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute("position").count) / 3);
    }
    for (const c of n.children) walk(c, own);
  };
  walk(scene.scene, null);
  for (const [id, b] of box) if (!skip.has(id)) total.union(b);
  return { box, triangles, total, scene, free: () => disposeScene(scene.scene) };
}

/* ---------- the document ---------- */

const UNDO_LIMIT = 60, VERSION_LIMIT = 24;

export class EditableWorld {
  world: StudioWorld;
  /** Ids made by the last `add` or `duplicate`, so the caller can select them. */
  made: string[] = [];
  private past: Array<{ label: string; state: WorldState }> = [];
  private future: Array<{ label: string; state: WorldState }> = [];

  constructor(world: StudioWorld) { this.world = world; }

  static create(name: string, base: Partial<Scene3DProgram> = {}): EditableWorld {
    const now = Date.now();
    return new EditableWorld({
      kind: "world3d", id: newId("world"), name: name.slice(0, 80) || "Untitled world", version: 1, createdAt: now, updatedAt: now, seed: base.seed ?? 1 + (now % 99_991),
      background: base.background ?? "#1b2233", fog: base.fog, camera: base.camera ?? { position: [4.5, 3.2, 6.5], target: [0, 0.9, 0], fov: 42 },
      lights: base.lights ?? [
        { type: "hemisphere", color: "#dfe9ff", ground: "#3a3144", intensity: 1.3, position: [0, 20, 0] },
        { type: "directional", color: "#fff1dc", intensity: 2.8, position: [5, 9, 6] },
        { type: "directional", color: "#9db8ff", intensity: 0.9, position: [-7, 5, -5] },
      ],
      objects: [], groups: [], duration: base.duration ?? 6, shots: [], placements: [], images: { ...base.images }, versions: [], history: [], exports: [],
    });
  }

  /** Any Scene3D program (a preset, a build, an artifact made earlier) as an editable world. */
  static fromProgram(input: unknown, name: string, source: Source): EditableWorld {
    const p = normalizeScene(input);
    if (typeof p === "string") throw new Error(p);
    const e = EditableWorld.create(name, p);
    e.world.objects = p.objects.map((o) => ({ ...o, name: title(o.id), source }));
    e.world.groups = (p.groups ?? []).map((g) => ({ ...g }));
    return e;
  }
  static fromPreset(preset: string, name = title(preset), seed = 1 + (Date.now() % 9973)): EditableWorld {
    if (!PRESETS[preset]) throw new Error(`there is no “${preset}” environment (${Object.keys(PRESETS).join(", ")})`);
    return EditableWorld.fromProgram({ preset, seed }, name, "preset");
  }

  /** A stored world. Everything drawable passes the same normaliser as any other scene; a damaged file is refused. */
  static fromJSON(data: unknown): EditableWorld {
    const w = (typeof data === "string" ? JSON.parse(data) : data) as StudioWorld;
    if (!w || w.kind !== "world3d" || !Array.isArray(w.objects)) throw new Error("this is not a saved 3D world");
    const e = EditableWorld.create(String(w.name ?? "World"));
    e.world = { ...e.world, ...w, images: w.images ?? {}, shots: w.shots ?? [], placements: w.placements ?? [], versions: w.versions ?? [], history: w.history ?? [], exports: w.exports ?? [], groups: w.groups ?? [] };
    if (w.objects.length) {
      const p = normalizeScene(e.raw()); // no preset: the objects are already whole
      if (typeof p === "string") throw new Error(`this world cannot be opened: ${p}`);
      const old = new Map(w.objects.map((o) => [o.id, o]));
      e.world.objects = p.objects.map((o) => { const was = old.get(o.id); return { ...o, name: was?.name ?? title(o.id), ...(was?.locked ? { locked: true } : {}), ...(was?.source ? { source: was.source } : {}), ...(was?.assetId ? { assetId: was.assetId } : {}), ...(was?.interact ? { interact: was.interact } : {}) }; });
      e.world.camera = p.camera; e.world.lights = p.lights; e.world.background = p.background; e.world.fog = p.fog; e.world.duration = p.duration;
    }
    return e;
  }

  private raw() { const w = this.world; return { background: w.background, fog: w.fog, camera: w.camera, lights: w.lights, objects: w.objects, groups: w.groups, images: w.images, duration: w.duration, seed: w.seed }; }
  /** The Scene3D program every renderer and exporter reads. */
  program(): Scene3DProgram {
    const w = this.world;
    if (!w.objects.length) return { background: w.background, fog: w.fog, camera: w.camera, lights: w.lights, objects: [], duration: w.duration, seed: w.seed };
    const p = normalizeScene(this.raw());
    if (typeof p === "string") throw new Error(p);
    return p;
  }

  /* ---------- history ---------- */

  private state(): WorldState { const w = this.world; return { background: w.background, fog: w.fog, camera: w.camera, lights: w.lights, objects: w.objects, groups: w.groups, duration: w.duration, shots: w.shots, placements: w.placements }; }
  private restore(s: WorldState): void { Object.assign(this.world, { fog: undefined }, s); this.touch(); }
  private touch(): void { this.world.updatedAt = Date.now(); this.world.version += 1; this.world.validation = undefined; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  undo(): string | null { const s = this.past.pop(); if (!s) return null; this.future.push({ label: s.label, state: this.state() }); this.restore(s.state); return s.label; }
  redo(): string | null { const s = this.future.pop(); if (!s) return null; this.past.push({ label: s.label, state: this.state() }); this.restore(s.state); return s.label; }

  /** Keep this moment under a name; it is stored with the world. */
  checkpoint(label: string): number {
    const version = (this.world.versions.at(-1)?.version ?? 0) + 1;
    this.world.versions = [...this.world.versions, { version, at: Date.now(), label: label.slice(0, 80), state: this.state() }].slice(-VERSION_LIMIT);
    return version;
  }
  /** Go back to a version, as a change that can itself be undone. */
  restoreVersion(version: number): boolean {
    const v = this.world.versions.find((x) => x.version === version);
    if (!v) return false;
    this.past.push({ label: `restore v${version}`, state: this.state() });
    this.future = [];
    this.restore(v.state);
    return true;
  }

  /** Apply operations as ONE undoable step. All of them, or (on the first that cannot be done) none. */
  apply(ops: WorldOp[], label?: string, by: "user" | "lelu" = "user"): { ok: true; done: string[] } | { ok: false; reason: string } {
    const before = this.state(), done: string[] = [];
    this.made = [];
    try { for (const op of ops) done.push(this.run(op)); } catch (error) { Object.assign(this.world, { fog: undefined }, before); return { ok: false, reason: error instanceof Error ? error.message : String(error) }; }
    const name = label ?? done.join("; ").slice(0, 120);
    this.past.push({ label: name, state: before });
    if (this.past.length > UNDO_LIMIT) this.past.shift();
    this.future = [];
    this.touch();
    this.world.history = [...this.world.history, { at: Date.now(), by, label: name }].slice(-80);
    return { ok: true, done };
  }

  /* ---------- finding ---------- */

  find(id: string) { return this.world.objects.find((o) => o.id === id); }
  /** Objects named by id, group id or exact name; "*" is everything. */
  resolve(ids: string[]): StudioObject[] {
    const want = new Set(ids.map(String)), lower = new Set(ids.map((i) => String(i).toLowerCase()));
    const groups = new Set(this.world.groups.filter((g) => want.has(g.id) || lower.has(g.name.toLowerCase())).map((g) => g.id));
    for (let grew = true; grew;) { grew = false; for (const g of this.world.groups) if (g.parentId && groups.has(g.parentId) && !groups.has(g.id)) { groups.add(g.id); grew = true; } }
    return this.world.objects.filter((o) => want.has("*") || want.has(o.id) || lower.has(o.name.toLowerCase()) || (o.groupId && groups.has(o.groupId)));
  }
  private need(ids: string[], unlocked = true): StudioObject[] {
    const found = this.resolve(ids);
    if (!found.length) throw new Error(`there is no object called ${ids.join(", ")}`);
    const open = unlocked ? found.filter((o) => !o.locked) : found;
    if (!open.length) throw new Error("everything chosen is locked");
    return open;
  }
  private patch(list: StudioObject[], f: (o: StudioObject) => StudioObject) { const s = new Set(list.map((o) => o.id)); this.world.objects = this.world.objects.map((o) => (s.has(o.id) ? f(o) : o)); }

  /** An object's own transform, through every joint above it. */
  matrixOf(o: StudioObject): THREE.Matrix4 {
    const m = (x: StudioObject) => new THREE.Matrix4().compose(new THREE.Vector3(...x.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(x.rotation.map((d) => (d * Math.PI) / 180) as Vec3))), new THREE.Vector3(...x.scale));
    let out = m(o);
    const seen = new Set([o.id]);
    for (let p = o.parentId ? this.find(o.parentId) : undefined; p && !seen.has(p.id); p = p.parentId ? this.find(p.parentId) : undefined) { seen.add(p.id); out = m(p).multiply(out); }
    return out;
  }
  private above(o: StudioObject): THREE.Matrix4 { const p = o.parentId ? this.find(o.parentId) : undefined; return p ? this.matrixOf(p) : new THREE.Matrix4(); }
  /** Write a world transform back as the object's own numbers. */
  private place(o: StudioObject, world: THREE.Matrix4): StudioObject {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    this.above(o).invert().multiply(world).decompose(p, q, s);
    const e = new THREE.Euler().setFromQuaternion(q);
    return { ...o, position: [round(p.x), round(p.y), round(p.z)], rotation: [e.x, e.y, e.z].map((r) => round((r * 180) / Math.PI, 100)) as Vec3, scale: [s.x, s.y, s.z].map((n) => round(Math.sign(n || 1) * clamp(Math.abs(n), 0.001, 1000), 1e4)) as Vec3 };
  }
  /** Of a selection, only those with no chosen parent: the rest follow through their joint. */
  private roots(list: StudioObject[]) { const s = new Set(list.map((o) => o.id)); return list.filter((o) => { for (let p = o.parentId, n = 0; p && n < 50; p = this.find(p)?.parentId, n++) if (s.has(p)) return false; return true; }); }

  /* ---------- operations ---------- */

  private run(op: WorldOp): string {
    const w = this.world, many = (l: unknown[], n = "object") => `${l.length} ${n}${l.length === 1 ? "" : "s"}`;
    switch (op.op) {
      case "add": {
        if (!Array.isArray(op.objects) || !op.objects.length) throw new Error("there is nothing to add");
        if (w.objects.length + op.objects.length > LIMITS3D.objects) throw new Error(`a world holds at most ${LIMITS3D.objects} objects`);
        return `added ${many(this.insert(op.objects, "manual", op.group))}`;
      }
      case "remove": {
        const gone = new Set(this.need(op.ids).map((o) => o.id));
        // What hung on a removed part stays where it stood.
        const freed = w.objects.filter((o) => !gone.has(o.id) && o.parentId && gone.has(o.parentId)).map((o) => [o.id, this.matrixOf(o)] as const);
        for (const [id, m] of freed) this.patch([this.find(id)!], (o) => this.place({ ...o, parentId: undefined }, m));
        w.objects = w.objects.filter((o) => !gone.has(o.id));
        this.prune();
        return `removed ${many([...gone])}`;
      }
      case "duplicate": {
        const src = this.resolve(op.ids); if (!src.length) throw new Error("there is nothing chosen to copy");
        if (w.objects.length + src.length > LIMITS3D.objects) throw new Error(`a world holds at most ${LIMITS3D.objects} objects`);
        const used = new Set(w.objects.map((o) => o.id)), map = new Map<string, string>(), groups = new Map<string, string>(), off = v3(op.offset, [1, 0, 0]), tops = new Set(this.roots(src).map((o) => o.id));
        for (const o of src) { const id = free(`${o.id.replace(/-copy(-\d+)?$/, "")}-copy`, used); used.add(id); map.set(o.id, id); }
        for (const g of new Set(src.map((o) => o.groupId).filter((g): g is string => !!g))) { const had = w.groups.find((x) => x.id === g); if (!had) continue; const id = newId("group"); groups.set(g, id); w.groups = [...w.groups, { id, name: `${had.name} copy` }]; }
        const copies = src.map((o) => ({ ...o, id: map.get(o.id)!, name: `${o.name} copy`.slice(0, 60), source: "duplicate" as const, locked: undefined, ...(o.parentId ? { parentId: map.get(o.parentId) ?? o.parentId } : {}), ...(o.groupId ? { groupId: groups.get(o.groupId) ?? o.groupId } : {}), position: (tops.has(o.id) ? o.position.map((n, i) => round(n + off[i])) : o.position) as Vec3 }));
        w.objects = [...w.objects, ...copies];
        this.made = copies.map((c) => c.id);
        return `copied ${many(copies)}`;
      }
      case "transform": {
        const list = this.roots(this.need(op.ids)), snap = op.snap && op.snap > 0 ? op.snap : 0, grid = (n: number) => (snap ? Math.round(n / snap) * snap : n), turn = (n: number) => (snap ? Math.round(n / 15) * 15 : n);
        if (op.rotation || op.scale) this.patch(list, (o) => ({ ...o, ...(op.rotation ? { rotation: v3(op.rotation.map(turn), o.rotation) } : {}), ...(op.scale ? { scale: v3(op.scale, o.scale).map((n) => clamp(n, 0.001, 1000)) as Vec3 } : {}) }));
        const mats = new Map(list.map((o) => [o.id, this.matrixOf(this.find(o.id)!)])), centre = new THREE.Vector3();
        for (const m of mats.values()) centre.add(new THREE.Vector3().setFromMatrixPosition(m).divideScalar(mats.size));
        if (op.position || op.move || op.rotate || op.scaleBy !== undefined) {
          const k: Vec3 = op.scaleBy === undefined ? [1, 1, 1] : typeof op.scaleBy === "number" ? [op.scaleBy, op.scaleBy, op.scaleBy] : v3(op.scaleBy, [1, 1, 1]);
          const r = (op.rotate ? v3(op.rotate.map(turn), [0, 0, 0]) : [0, 0, 0]).map((d) => (d * Math.PI) / 180) as Vec3, to = op.position ? new THREE.Vector3(...(op.position.map(grid) as Vec3)).sub(centre) : new THREE.Vector3(...v3(op.move, [0, 0, 0]));
          if (k.some((n) => !(n > 0))) throw new Error("a scale must be above zero");
          // Several objects turn and grow about their common middle, as one thing.
          const M = new THREE.Matrix4().makeTranslation(centre.x + to.x, centre.y + to.y, centre.z + to.z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r))).multiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z));
          for (const o of list) {
            const at = mats.get(o.id)!.clone(), p = new THREE.Vector3().setFromMatrixPosition(at).sub(centre);
            at.setPosition(centre.x + p.x * k[0], centre.y + p.y * k[1], centre.z + p.z * k[2]);
            const next = this.place(this.find(o.id)!, M.clone().multiply(at));
            if (snap) next.position = next.position.map((n) => round(grid(n))) as Vec3;
            this.patch([o], () => ({ ...next, scale: next.scale.map((n, i) => round(n * k[i], 1e4)) as Vec3 }));
          }
        }
        return `${op.rotate || op.rotation ? "turned" : op.scaleBy !== undefined || op.scale ? "resized" : "moved"} ${many(list)}`;
      }
      case "align": {
        const list = this.roots(this.need(op.ids)), i = { x: 0, y: 1, z: 2 }[op.axis];
        if (list.length < 2) throw new Error("aligning needs two or more objects");
        const m = measure(this.program()), at = (o: StudioObject) => { const b = m.box.get(o.id) ?? new THREE.Box3(new THREE.Vector3(...o.position), new THREE.Vector3(...o.position)); return [b.min.getComponent(i), (b.min.getComponent(i) + b.max.getComponent(i)) / 2, b.max.getComponent(i)]; };
        const boxes = list.map((o) => ({ o, b: at(o) })); m.free();
        const sorted = [...boxes].sort((a, b) => a.b[1] - b.b[1]), lo = Math.min(...boxes.map((x) => x.b[0])), hi = Math.max(...boxes.map((x) => x.b[2])), a = sorted[0].b[1], z = sorted.at(-1)!.b[1];
        for (const { o, b } of boxes) {
          const d = op.to === "min" ? lo - b[0] : op.to === "max" ? hi - b[2] : op.to === "center" ? (lo + hi) / 2 - b[1] : a + ((z - a) * sorted.findIndex((x) => x.o.id === o.id)) / (sorted.length - 1) - b[1];
          this.shift(o, [0, 1, 2].map((k) => (k === i ? d : 0)) as Vec3);
        }
        return `${op.to === "spread" ? "spread" : "aligned"} ${many(list)} on ${op.axis}`;
      }
      case "ground": {
        const list = this.roots(this.need(op.ids)), m = measure(this.program()), floor = this.floorAt();
        const low = (o: StudioObject) => Math.min(...[o.id, ...this.below(o.id)].map((id) => m.box.get(id)?.min.y ?? Infinity));
        const moves = list.map((o) => [o, floor - low(o)] as const); m.free();
        // A group keeps its shape: it comes down as one.
        const byGroup = new Map<string, number>();
        for (const [o, d] of moves) if (Number.isFinite(d)) { const g = o.groupId ?? o.id; byGroup.set(g, Math.max(byGroup.get(g) ?? -Infinity, d)); }
        for (const [o] of moves) { const d = byGroup.get(o.groupId ?? o.id); if (d !== undefined) this.shift(o, [0, d, 0]); }
        return `set ${many(list)} on the ground`;
      }
      case "material": {
        const list = this.need(op.ids, false), s = op.set ?? {}, hex = (c: unknown) => { if (typeof c !== "string" || !HEX.test(c)) throw new Error(`“${String(c)}” is not a #rrggbb colour`); return c.toLowerCase(); }, n01 = (k: string, v: unknown, hi = 1) => { if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${k} must be a number`); return clamp(v, 0, hi); };
        const set: Partial<StudioObject> = {};
        for (const k of ["metalness", "roughness", "clearcoat", "transmission", "sheen", "iridescence"] as const) if (s[k] !== undefined) set[k] = n01(k, s[k]);
        if (s.color !== undefined) set.color = hex(s.color);
        if (s.emissive !== undefined) set.emissive = s.emissive ? hex(s.emissive) : undefined;
        if (s.emissiveIntensity !== undefined) set.emissiveIntensity = n01("emissiveIntensity", s.emissiveIntensity, 20);
        if (s.opacity !== undefined) set.opacity = Math.max(0.02, n01("opacity", s.opacity));
        if (s.ior !== undefined) set.ior = clamp(n01("ior", s.ior, 2.4), 1, 2.4);
        for (const k of ["wireframe", "flat"] as const) if (s[k] !== undefined) set[k] = s[k] === true;
        if (s.texture !== undefined) set.texture = s.texture ?? undefined;
        if (!Object.keys(set).length) throw new Error("no material value was given");
        this.patch(list, (o) => ({ ...o, ...set }));
        return `gave ${many(list)} a new surface`;
      }
      case "modify": {
        const list = this.need(op.ids).filter((o) => !(COMPOUNDS as readonly string[]).includes(o.shape));
        if (!list.length) throw new Error("scenery such as trees and terrain cannot be reshaped, only single shapes");
        this.patch(list, (o) => ({ ...o, modifiers: [...(o.modifiers ?? []), { ...op.modifier }].slice(-64) }));
        return `${op.modifier.type} on ${many(list)}`;
      }
      case "unmodify": { const list = this.need(op.ids); this.patch(list, (o) => ({ ...o, modifiers: undefined })); return `cleared the reshaping of ${many(list)}`; }
      case "size": { const list = this.need(op.ids); this.patch(list, (o) => ({ ...o, size: { ...o.size, ...Object.fromEntries(Object.entries(op.size).filter(([, n]) => Number.isFinite(n)).map(([k, n]) => [k, clamp(n, 0, 1000)])) } })); return `changed the size of ${many(list)}`; }
      case "replace": {
        const [o] = this.need([op.id]), made = this.clean(op.with);
        this.patch([o], () => ({ ...made, id: o.id, name: op.with.name ?? o.name, position: o.position, rotation: o.rotation, scale: o.scale, groupId: o.groupId, parentId: o.parentId, source: o.source, ...(op.with.color ? {} : { color: o.color }), animate: o.animate }));
        return `replaced ${o.name} with a ${made.shape}`;
      }
      case "rename": { const name = String(op.name ?? "").trim().slice(0, 60); if (!name) throw new Error("a name cannot be empty"); const g = w.groups.find((x) => x.id === op.id); if (g) w.groups = w.groups.map((x) => (x.id === op.id ? { ...x, name } : x)); else this.patch(this.need([op.id], false), (o) => ({ ...o, name })); return `renamed to ${name}`; }
      case "group": { const list = this.need(op.ids), id = newId("group"); w.groups = [...w.groups, { id, name: (op.name ?? "Group").slice(0, 60) }]; this.patch(list, (o) => ({ ...o, groupId: id })); this.prune(); this.made = list.map((o) => o.id); return `grouped ${many(list)}`; }
      case "ungroup": { const list = this.need(op.ids); this.patch(list, (o) => ({ ...o, groupId: undefined })); this.prune(); return `ungrouped ${many(list)}`; }
      case "hide": case "show": { const list = this.need(op.ids, false); this.patch(list, (o) => ({ ...o, hidden: op.op === "hide" ? true : undefined })); return `${op.op === "hide" ? "hid" : "showed"} ${many(list)}`; }
      case "lock": case "unlock": { const list = this.need(op.ids, false); this.patch(list, (o) => ({ ...o, locked: op.op === "lock" ? true : undefined })); return `${op.op}ed ${many(list)}`; }
      case "joint": {
        const [o] = this.need([op.id]), m = this.matrixOf(o);
        if (op.parentId) { const [p] = this.need([op.parentId], false); if (p.id === o.id || this.below(o.id).includes(p.id)) throw new Error("an object cannot hang on its own part"); this.patch([o], (x) => this.place({ ...x, parentId: p.id }, m)); return `joined ${o.name} to ${p.name}`; }
        this.patch([o], (x) => this.place({ ...x, parentId: undefined }, m));
        return `freed ${o.name}`;
      }
      case "animate": {
        const list = this.need(op.ids, false);
        if (op.animation && normalizeScene({ objects: [{ shape: "box", animate: op.animation }] }) as unknown && !(normalizeScene({ objects: [{ shape: "box", animate: op.animation }] }) as Scene3DProgram).objects[0].animate) throw new Error("that is not a movement: use spin, bob, orbit, pulse, swing, or keys with two or more poses");
        this.patch(list, (o) => ({ ...o, animate: op.animation ? { speed: 1, amount: op.animation.type === "swing" ? 25 : 0.4, ...op.animation } as SceneAnimation : undefined }));
        return op.animation ? `${op.animation.type} on ${many(list)}` : `stopped ${many(list)}`;
      }
      case "interact": { const list = this.need(op.ids, false); this.patch(list, (o) => ({ ...o, interact: op.action ? { on: "tap", do: op.action, ...(op.color ? { color: op.color } : {}) } : undefined })); return op.action ? `a tap makes ${many(list)} ${op.action}` : `a tap does nothing to ${many(list)}`; }
      case "light": {
        if (op.remove) { if (op.index === undefined || !w.lights[op.index]) throw new Error("there is no such light"); w.lights = w.lights.filter((_, i) => i !== op.index); return "removed a light"; }
        const was = op.index === undefined ? undefined : w.lights[op.index], s = op.set ?? {};
        if (op.index !== undefined && !was) throw new Error("there is no such light");
        if (!was && w.lights.length >= 16) throw new Error("a world holds at most 16 lights");
        const l: SceneLight = { ...(was ?? { type: "point", color: "#ffffff", intensity: 30, position: [2, 4, 2] as Vec3 }) };
        if (s.type && ["ambient", "hemisphere", "directional", "point", "spot"].includes(s.type)) l.type = s.type;
        if (s.color && HEX.test(s.color)) l.color = s.color.toLowerCase();
        if (s.ground && HEX.test(s.ground)) l.ground = s.ground.toLowerCase();
        if (typeof s.intensity === "number") l.intensity = clamp(s.intensity, 0, 2000);
        if (s.position) l.position = v3(s.position, l.position);
        w.lights = was ? w.lights.map((x, i) => (i === op.index ? l : x)) : [...w.lights, l];
        return was ? "changed a light" : `added a ${l.type} light`;
      }
      case "camera": w.camera = { position: v3(op.set.position, w.camera.position), target: v3(op.set.target, w.camera.target), fov: typeof op.set.fov === "number" ? clamp(op.set.fov, 10, 110) : w.camera.fov }; return "moved the camera";
      case "environment": {
        if (op.background) { if (!HEX.test(op.background)) throw new Error("the background must be a #rrggbb colour"); w.background = op.background.toLowerCase(); }
        if (op.fog === null) w.fog = undefined; else if (op.fog) w.fog = { color: HEX.test(op.fog.color ?? "") ? op.fog.color : w.background, near: clamp(op.fog.near, 0, 1e4), far: Math.max(op.fog.near + 0.1, op.fog.far) };
        if (typeof op.duration === "number") w.duration = clamp(op.duration, 1, 120);
        return "changed the atmosphere";
      }
      case "shot": {
        if (op.remove) { w.shots = w.shots.filter((s) => s.id !== op.remove); return "removed a camera shot"; }
        if (w.shots.length >= 24) throw new Error("a film holds at most 24 shots");
        const a = op.add ?? {};
        w.shots = [...w.shots, { id: newId("shot"), name: (a.name ?? `Shot ${w.shots.length + 1}`).slice(0, 40), position: v3(a.position, w.camera.position), target: v3(a.target, w.camera.target), fov: clamp(a.fov ?? w.camera.fov, 10, 110), seconds: clamp(a.seconds ?? 2.5, 0.2, 30) }];
        return "kept a camera shot";
      }
      case "settle": return this.settle(op.ids);
      default: throw new Error(`“${String((op as { op?: unknown }).op)}” is not something the world can do`);
    }
  }

  /** Objects let go under gravity (the same solver as her room) until they come to rest on the ground and on each other. */
  private settle(ids?: string[]): string {
    const all = this.roots(this.world.objects.filter((o) => !o.hidden && !o.repeat && !["terrain", "water", "plane", "stars"].includes(o.shape))), pick = new Set((ids?.length ? this.need(ids) : all.filter((o) => !o.locked)).map((o) => o.id));
    const m = measure(this.program()), floorY = this.floorAt(), bodies: Body[] = [], start = new Map<string, Vec3>();
    // A group or a jointed figure falls as one body.
    const units = new Map<string, StudioObject[]>();
    for (const o of all) { const k = o.groupId ?? o.id; units.set(k, [...(units.get(k) ?? []), o]); }
    for (const [id, list] of units) {
      const b = new THREE.Box3();
      for (const o of list) for (const x of [o.id, ...this.below(o.id)]) { const q = m.box.get(x); if (q) b.union(q); }
      if (b.isEmpty()) continue;
      const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), r = Math.max(0.01, s.y / 2);
      bodies.push({ id, position: [c.x, c.y, c.z], velocity: [0, 0, 0], radius: r, mass: Math.max(0.05, s.x * s.y * s.z), restitution: 0.2, friction: 0.7, dynamic: list.some((o) => pick.has(o.id)) });
      start.set(id, [c.x, c.y, c.z]);
    }
    m.free();
    if (!bodies.some((b) => b.dynamic)) throw new Error("there is nothing that can fall");
    const sim = new PhysicsWorld(bodies, { floorY, centre: [0, 0], radius: 500, gravity: 9.81 });
    let t = 0;
    for (; t < 12 && sim.step(1 / 30); t += 1 / 30);
    let moved = 0;
    for (const b of bodies) { const a = start.get(b.id)!, d = b.position.map((n, i) => n - a[i]) as Vec3; if (!b.dynamic || Math.hypot(...d) < 1e-3) continue; moved++; for (const o of units.get(b.id)!) this.shift(o, d); }
    return `let ${moved} thing${moved === 1 ? "" : "s"} fall and settle (${t.toFixed(1)} s)`;
  }

  private shift(o: StudioObject, d: Vec3) { const m = this.matrixOf(this.find(o.id)!), p = new THREE.Vector3().setFromMatrixPosition(m).add(new THREE.Vector3(...d)); this.patch([o], (x) => ({ ...this.place(x, m.clone().setPosition(p)), rotation: x.rotation, scale: x.scale })); }
  /** Everything jointed below an object. */
  below(id: string): string[] { const out: string[] = [], look = (x: string) => { for (const o of this.world.objects) if (o.parentId === x && !out.includes(o.id)) { out.push(o.id); look(o.id); } }; look(id); return out; }
  private floorAt(): number { const f = this.world.objects.find((o) => o.shape === "plane" && Math.abs(Math.abs(o.rotation[0]) - 90) < 1 && !o.hidden); return f ? f.position[1] : 0; }
  private prune() { const used = new Set(this.world.objects.map((o) => o.groupId).filter(Boolean)); for (const g of this.world.groups) if (used.has(g.id) && g.parentId) used.add(g.parentId); this.world.groups = this.world.groups.filter((g) => used.has(g.id)); }
  private clean(raw: NewObject): SceneObject { const p = normalizeScene({ objects: [raw], seed: this.world.seed }); if (typeof p === "string") throw new Error(p.replace(/^object 1: /, "")); return p.objects[0]; }

  /** Put parts in, keeping the joints between them; used by every way of making something. Not undoable alone. */
  insert(raw: NewObject[], source: Source, group?: string, extra: { assetId?: string } = {}): StudioObject[] {
    const used = new Set(this.world.objects.map((o) => o.id)), map = new Map<string, string>(), out: StudioObject[] = [];
    let groupId: string | undefined;
    if (group) { groupId = newId("group"); this.world.groups = [...this.world.groups, { id: groupId, name: group.slice(0, 60) }]; }
    for (const r of raw) {
      const o = this.clean(r), want = String(r.id ?? slug(r.name ?? o.shape)), id = free(slug(want), used);
      used.add(id); map.set(want, id); if (r.id) map.set(String(r.id), id);
      out.push({ ...o, id, name: (r.name ?? title(id)).slice(0, 60), source, ...(groupId ? { groupId } : {}), ...(extra.assetId ? { assetId: extra.assetId } : {}), ...(r.interact ? { interact: r.interact } : {}) });
    }
    for (const o of out) if (o.parentId) o.parentId = map.get(o.parentId) ?? (used.has(o.parentId) ? o.parentId : undefined);
    this.world.objects = [...this.world.objects, ...out];
    this.made = out.map((o) => o.id);
    return out;
  }
  /** `insert` as one undoable step. */
  insertStep(raw: NewObject[], source: Source, label: string, by: "user" | "lelu", opts: { group?: string; assetId?: string; assetVersion?: number; images?: Record<string, string>; at?: Vec3 } = {}): { ok: true; ids: string[]; groupId?: string } | { ok: false; reason: string } {
    if (!raw.length) return { ok: false, reason: "there is nothing to add" };
    if (this.world.objects.length + raw.length > LIMITS3D.objects) return { ok: false, reason: `a world holds at most ${LIMITS3D.objects} objects` };
    const before = this.state();
    try {
      if (opts.images) this.world.images = { ...this.world.images, ...opts.images };
      const made = this.insert(raw, source, opts.group, { assetId: opts.assetId });
      if (opts.at) for (const o of this.roots(made)) this.shift(o, opts.at);
      const groupId = made[0]?.groupId;
      if (opts.assetId && groupId) this.world.placements = [...this.world.placements, { assetId: opts.assetId, assetVersion: opts.assetVersion ?? 1, groupId, at: Date.now() }];
      this.past.push({ label, state: before }); this.future = []; this.touch();
      this.world.history = [...this.world.history, { at: Date.now(), by, label }].slice(-80);
      return { ok: true, ids: made.map((o) => o.id), groupId };
    } catch (error) { Object.assign(this.world, { fog: undefined }, before); return { ok: false, reason: error instanceof Error ? error.message : String(error) }; }
  }

  /** Frame the whole world, or some of it, from where the camera already looks. */
  frame(ids?: string[], direction?: Vec3, aspect = 1): Scene3DProgram["camera"] {
    const m = measure(this.program()), b = new THREE.Box3();
    if (ids?.length) for (const o of this.resolve(ids)) for (const id of [o.id, ...this.below(o.id)]) { const q = m.box.get(id); if (q) b.union(q); }
    if (b.isEmpty()) {
      // Everything, but not the floor it stands on: a wide flat thing under all the rest would make the rest tiny.
      const all = this.world.objects.flatMap((o) => { const q = m.box.get(o.id); return q && !q.isEmpty() && !o.hidden && !["terrain", "water", "stars"].includes(o.shape) ? [q] : []; });
      const floor = (f: THREE.Box3) => { const s = f.getSize(new THREE.Vector3()); return s.y < 0.06 * Math.min(s.x, s.z) && all.every((q) => q === f || (q.min.x >= f.min.x && q.max.x <= f.max.x && q.min.z >= f.min.z && q.max.z <= f.max.z && q.max.y > f.max.y)); };
      const rest = all.filter((q) => !floor(q)); for (const q of rest) b.union(q); if (b.isEmpty()) b.copy(m.total);
    }
    m.free();
    return frameBox(b, direction ?? (this.world.camera.position.map((n, i) => n - this.world.camera.target[i]) as Vec3), this.world.camera.fov, aspect);
  }

  /** The nearest spot on the ground where something this wide can stand without standing in anything else. */
  freeSpot(width = 1): Vec3 {
    const m = measure(this.program()), taken: THREE.Box3[] = [];
    for (const o of this.world.objects) { const q = m.box.get(o.id); if (!q || q.isEmpty() || o.hidden || ["terrain", "water", "stars"].includes(o.shape)) continue; if (q.max.y > 0.12 && q.min.y < 2) taken.push(q); }
    m.free();
    const h = width / 2, free = (x: number, z: number) => taken.every((q) => x + h < q.min.x || x - h > q.max.x || z + h < q.min.z || z - h > q.max.z);
    for (let r = 0; r <= 12; r += 0.3) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, x = Math.round(Math.cos(a) * r * 100) / 100, z = Math.round(Math.sin(a) * r * 100) / 100; if (free(x, z)) return [x, 0, z]; if (!r) break; }
    return [13, 0, 0];
  }

  /** The same world under a new name, or varied: another seed for what is scattered, colours turned round the wheel. */
  copy(name: string, vary?: { seed?: number; hue?: number }): EditableWorld {
    const w = structuredClone(this.world), now = Date.now(), e = new EditableWorld({ ...w, id: newId("world"), name: name.slice(0, 80), copyOf: this.world.id, createdAt: now, updatedAt: now, version: 1, exports: [], validation: undefined, versions: w.versions, history: [{ at: now, by: "user", label: `copied from ${this.world.name}` }] });
    if (vary) {
      const turn = (c: string) => { const l = hexToLab(c); return lch(l[0], chroma(l), hueOf(l) + (vary.hue ?? 0)); }, seed = vary.seed ?? 7;
      e.world.seed = this.world.seed + seed;
      e.world.objects = e.world.objects.map((o) => ({ ...o, color: turn(o.color), ...(o.emissive ? { emissive: turn(o.emissive) } : {}), ...(o.repeat ? { repeat: { ...o.repeat, seed: o.repeat.seed + seed } } : {}) }));
      e.world.background = turn(e.world.background);
      if (e.world.fog) e.world.fog = { ...e.world.fog, color: turn(e.world.fog.color) };
    }
    return e;
  }

  summary(): string {
    const w = this.world, moving = w.objects.filter((o) => o.animate).length, s = (n: number, x: string) => `${n} ${x}${n === 1 ? "" : "s"}`;
    return `“${w.name}” [${w.id}]: ${s(w.objects.length, "object")} in ${s(w.groups.length, "group")}, ${s(w.lights.length, "light")}, ${moving} moving, ${s(w.shots.length, "camera shot")}, ${s(w.versions.length, "saved version")}`;
  }
}

export function frameBox(b: THREE.Box3, direction: Vec3, fov: number, aspect: number): Scene3DProgram["camera"] {
  if (b.isEmpty()) return { position: [4.5, 3.2, 6.5], target: [0, 0.9, 0], fov };
  const c = b.getCenter(new THREE.Vector3()), d = new THREE.Vector3(...direction);
  if (d.lengthSq() < 1e-6) d.set(0.6, 0.45, 1);
  d.normalize();
  // The tightest distance at which all eight corners are inside the picture, with a margin.
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const up = new THREE.Vector3().crossVectors(d, right), tv = Math.tan((fov * Math.PI) / 360), th = tv * aspect;
  let dist = 0.3;
  for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c), z = p.dot(d); dist = Math.max(dist, z + Math.abs(p.dot(right)) / th, z + Math.abs(p.dot(up)) / tv); }
  const at = c.clone().addScaledVector(d, dist * 1.16);
  return { position: [round(at.x), round(at.y), round(at.z)], target: [round(c.x), round(c.y), round(c.z)], fov };
}
export type { Shape };
