/**
 * LÉLU — THE 3D LIBRARY (3D World Expansion)
 *
 * Worlds and reusable things, kept on this device (IndexedDB) so they outlast the page. An asset keeps its parts whole,
 * every version of them, where it came from, what it needs, where it was placed, how it was exported and what the critic
 * found. Where a browser refuses storage the library works in memory and says so.
 */
import * as THREE from "three";
import type { SceneObject } from "../creative/kit/Scene3D";
import { EditableWorld, measure, newId, round, type ExportInfo, type NewObject, type Source, type StudioObject, type StudioWorld, type Validation, type Vec3 } from "./WorldDocument";

export type AssetKind = "object" | "character" | "mechanism" | "material" | "environment";
export interface AssetVersion { version: number; at: number; label: string; parts: NewObject[]; images: Record<string, string>; preview?: string }
export interface WorldAsset {
  id: string; name: string; kind: AssetKind; tags: string[]; createdAt: number; updatedAt: number; version: number; versions: AssetVersion[];
  /** How it came to be, in words: the sentence, the picture's file name, the imported file, the tool. */
  source: Source; method: string;
  geometry: { parts: number; triangles: number; vertices: number; size: Vec3; shapes: string[] };
  materials: Array<{ color: string; metalness: number; roughness: number; texture?: string; parts: number }>;
  /** What it needs to be whole: pictures it carries, and assets it was built with. */
  dependencies: { images: string[]; assets: string[] };
  placements: Array<{ worldId: string; worldName: string; groupId?: string; at: number }>;
  exports: ExportInfo[]; validation?: Validation;
}
export interface WorldEntry { id: string; name: string; updatedAt: number; createdAt: number; objects: number; version: number; preview?: string; copyOf?: string; validation?: { passed: boolean; score: number } }

const DB = "lelu-world3d", STORES = ["assets", "worlds"] as const, VERSIONS = 12;
type Store = (typeof STORES)[number];
const memory: Record<Store, Map<string, unknown>> = { assets: new Map(), worlds: new Map() };
let db: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  db ??= new Promise((ok) => {
    if (typeof indexedDB === "undefined") return ok(null);
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: "id" }); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); };
      r.onerror = () => ok(null); r.onblocked = () => ok(null);
    } catch { ok(null); }
  });
  return db;
}
/** "device" when things outlast the page; "memory" when the browser gives no storage. */
export const libraryKept = async (): Promise<"device" | "memory"> => ((await open()) ? "device" : "memory");
async function run<T>(store: Store, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>, mem: () => T): Promise<T> {
  const d = await open(); if (!d) return mem();
  return new Promise((ok, fail) => { const t = d.transaction(store, mode), r = f(t.objectStore(store)); if (mode === "readonly") r.onsuccess = () => ok(r.result); else t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => fail(new Error(/quota/i.test(t.error?.name ?? "") ? "this device has no room left for 3D work; delete something from the library" : (t.error?.message ?? "the library could not be written"))); });
}
const put = async <T extends { id: string }>(s: Store, v: T) => { await run(s, "readwrite", (o) => o.put(v) as IDBRequest<unknown>, () => memory[s].set(v.id, structuredClone(v))); for (const l of listeners) l(); };
const get = <T>(s: Store, id: string) => run<T | undefined>(s, "readonly", (o) => o.get(id) as IDBRequest<T | undefined>, () => structuredClone(memory[s].get(id)) as T | undefined);
const all = <T>(s: Store) => run<T[]>(s, "readonly", (o) => o.getAll() as IDBRequest<T[]>, () => [...memory[s].values()] as T[]);
const drop = async (s: Store, id: string) => { await run(s, "readwrite", (o) => o.delete(id) as IDBRequest<unknown>, () => memory[s].delete(id)); for (const l of listeners) l(); };
const listeners = new Set<() => void>();
export const onLibrary = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/* ---------- worlds ---------- */

export const saveWorld = (w: StudioWorld) => put("worlds", w);
export async function listWorlds(): Promise<WorldEntry[]> { return (await all<StudioWorld>("worlds")).map((w) => ({ id: w.id, name: w.name, updatedAt: w.updatedAt, createdAt: w.createdAt, objects: w.objects.length, version: w.version, preview: w.preview, copyOf: w.copyOf, ...(w.validation ? { validation: { passed: w.validation.passed, score: w.validation.score } } : {}) })).sort((a, b) => b.updatedAt - a.updatedAt); }
export async function openWorld(idOrName: string): Promise<EditableWorld> {
  let w = await get<StudioWorld>("worlds", idOrName);
  if (!w) { const hit = (await listWorlds()).find((x) => x.name.toLowerCase() === idOrName.toLowerCase()); if (hit) w = await get<StudioWorld>("worlds", hit.id); }
  if (!w) throw new Error(`there is no saved world “${idOrName}”`);
  return EditableWorld.fromJSON(w);
}
export const removeWorld = (id: string) => drop("worlds", id);

/* ---------- assets ---------- */

/** The chosen parts, taken out of their world and stood at the middle of their own ground. */
export function partsOf(e: EditableWorld, ids: string[]): { parts: NewObject[]; images: Record<string, string>; size: Vec3; triangles: number } {
  const chosen = new Set<string>(); for (const o of e.resolve(ids)) { chosen.add(o.id); for (const b of e.below(o.id)) chosen.add(b); }
  const list = e.world.objects.filter((o) => chosen.has(o.id)); if (!list.length) throw new Error("choose the things to keep first");
  const m = measure(e.program()), box = new THREE.Box3(); let triangles = 0;
  for (const o of list) { const b = m.box.get(o.id); if (b) box.union(b); triangles += m.triangles.get(o.id) ?? 0; } m.free();
  const c = box.getCenter(new THREE.Vector3()), off = [c.x, box.min.y, c.z], images: Record<string, string> = {};
  const parts = list.map((o): NewObject => {
    const { locked: _l, source: _s, assetId: _a, groupId: _g, ...rest } = o as StudioObject; if (o.texture?.image && e.world.images[o.texture.image]) images[o.texture.image] = e.world.images[o.texture.image];
    if (o.parentId && chosen.has(o.parentId)) return rest;
    // A part whose parent stays behind keeps where it stood.
    const w = e.matrixOf(o), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); w.decompose(p, q, s); const r = new THREE.Euler().setFromQuaternion(q);
    return { ...rest, parentId: undefined, position: p.toArray().map((n, i) => round(n - off[i])) as Vec3, ...(o.parentId ? { rotation: [r.x, r.y, r.z].map((a) => round((a * 180) / Math.PI, 100)) as Vec3, scale: s.toArray().map((n) => round(n, 1e4)) as Vec3 } : {}) };
  });
  return { parts, images, size: box.getSize(new THREE.Vector3()).toArray().map((n) => round(n)) as Vec3, triangles };
}
function describe(parts: NewObject[], size: Vec3, triangles: number): Pick<WorldAsset, "geometry" | "materials"> {
  const mats = new Map<string, WorldAsset["materials"][number]>();
  for (const o of parts as SceneObject[]) { const k = `${o.color}|${o.metalness}|${o.roughness}|${o.texture?.kind ?? ""}`, had = mats.get(k); if (had) had.parts++; else mats.set(k, { color: o.color, metalness: o.metalness ?? 0, roughness: o.roughness ?? 0.7, ...(o.texture ? { texture: o.texture.kind } : {}), parts: 1 }); }
  return { geometry: { parts: parts.length, triangles: Math.round(triangles), vertices: parts.reduce((s, o) => s + (o.mesh ? o.mesh.positions.length / 3 : 0), 0), size, shapes: [...new Set(parts.map((o) => String(o.shape)))] }, materials: [...mats.values()] };
}

export async function saveAsset(e: EditableWorld, ids: string[], about: { name?: string; kind?: AssetKind; tags?: string[]; method?: string; label?: string; preview?: string; /** Keep as a new version of this asset. */ assetId?: string } = {}): Promise<WorldAsset> {
  const { parts, images, size, triangles } = partsOf(e, ids), first = e.resolve(ids)[0], group = e.world.groups.find((g) => g.id === first.groupId), now = Date.now(), had = about.assetId ? await getAsset(about.assetId) : undefined;
  if (about.assetId && !had) throw new Error("that asset is no longer in the library");
  const version = (had?.version ?? 0) + 1, step: AssetVersion = { version, at: now, label: about.label ?? (had ? `version ${version}` : "first kept"), parts, images, ...(about.preview ? { preview: about.preview } : {}) };
  const asset: WorldAsset = {
    id: had?.id ?? newId("asset"), name: (about.name ?? had?.name ?? group?.name ?? first.name).slice(0, 60), kind: about.kind ?? had?.kind ?? (parts.some((p) => p.parentId) ? "character" : "object"), tags: (about.tags ?? had?.tags ?? []).slice(0, 12),
    createdAt: had?.createdAt ?? now, updatedAt: now, version, versions: [...(had?.versions ?? []), step].slice(-VERSIONS), source: had?.source ?? first.source ?? "manual", method: about.method ?? had?.method ?? e.world.brief?.text ?? "made by hand", ...describe(parts, size, triangles),
    dependencies: { images: Object.keys(images), assets: [...new Set(e.resolve(ids).map((o) => o.assetId).filter((x): x is string => !!x && x !== had?.id))] }, placements: had?.placements ?? [], exports: had?.exports ?? [], ...(e.world.validation ? { validation: e.world.validation } : {}),
  };
  await put("assets", asset); return asset;
}
export const getAsset = (id: string) => get<WorldAsset>("assets", id);
export async function findAsset(idOrName: string): Promise<WorldAsset | undefined> { return (await getAsset(idOrName)) ?? (await listAssets()).find((a) => a.name.toLowerCase() === idOrName.toLowerCase()); }
export async function listAssets(query = "", kind?: AssetKind): Promise<WorldAsset[]> { const q = query.toLowerCase().split(/\s+/).filter(Boolean); return (await all<WorldAsset>("assets")).filter((a) => (!kind || a.kind === kind) && q.every((w) => `${a.name} ${a.tags.join(" ")} ${a.method} ${a.kind} ${a.source}`.toLowerCase().includes(w))).sort((a, b) => b.updatedAt - a.updatedAt); }
export const removeAsset = (id: string) => drop("assets", id);
export async function updateAsset(id: string, change: Partial<Pick<WorldAsset, "name" | "tags" | "kind" | "validation">> & { exported?: ExportInfo }): Promise<WorldAsset> { const a = await getAsset(id); if (!a) throw new Error("that asset is no longer in the library"); const { exported, ...rest } = change, next = { ...a, ...rest, ...(exported ? { exports: [...a.exports, exported].slice(-20) } : {}), updatedAt: Date.now() }; await put("assets", next); return next; }

/** Put a kept thing into a world, as one undoable step; both remember it. */
export async function placeAsset(e: EditableWorld, idOrName: string, opts: { at?: Vec3; version?: number; by?: "user" | "lelu" } = {}): Promise<{ ids: string[]; asset: WorldAsset }> {
  const a = await findAsset(idOrName); if (!a) throw new Error(`there is no “${idOrName}” in the library`);
  const v = opts.version ? a.versions.find((x) => x.version === opts.version) : a.versions.at(-1); if (!v) throw new Error(`“${a.name}” has no version ${opts.version}`);
  const r = e.insertStep(v.parts, "library", `place ${a.name}`, opts.by ?? "user", { group: a.name, assetId: a.id, assetVersion: v.version, images: v.images, at: opts.at ?? [0, 0, 0] }); if (!r.ok) throw new Error(r.reason);
  await put("assets", { ...a, placements: [...a.placements, { worldId: e.world.id, worldName: e.world.name, groupId: r.groupId, at: Date.now() }].slice(-50) });
  return { ids: r.ids, asset: a };
}
