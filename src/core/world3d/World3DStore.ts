/**
 * LÉLU — THE WORLD ON THE WORKBENCH (3D World Expansion)
 *
 * One world is open at a time. The Studio on the screen and LÉLU's tools in the chat both work on it here, through the
 * same steps, so what she changes moves under the person's eyes and either can undo the other. It is saved by itself a
 * moment after each change and is there again after a reload.
 */
import * as THREE from "three";
import { buildScene, disposeScene, exportScene, inspectGlb } from "../creative/kit/Scene3D";
import { preloadImages } from "../creative/kit/SceneGeometry";
import { libraryKept, openWorld, saveWorld } from "./Library";
import { softRender, type Picture } from "./SoftRender";
import { EditableWorld, type CameraShot, type ExportInfo, type StudioWorld, type Validation, type Vec3, type WorldOp } from "./WorldDocument";

const LAST = "lelu-world3d-last";
export interface Made { at: number; by: "user" | "lelu"; label: string; ids: string[] }
export interface StudioView { rev: number; world: StudioWorld; selected: string[]; canUndo: boolean; canRedo: boolean; saved: "saved" | "saving" | "memory" | "failed"; trouble: string | null; made: Made[]; busy: string | null }

/** Small pictures for cards, without a graphics card. */
export function thumbnail(e: EditableWorld, size = 192, camera = e.world.camera): string | undefined {
  if (typeof document === "undefined" || !e.world.objects.length) return undefined;
  const b = buildScene({ ...e.program(), camera }, THREE); let p: Picture; try { p = softRender(b, size, Math.round(size * 0.75)); } finally { disposeScene(b.scene); }
  const c = document.createElement("canvas"); c.width = p.width; c.height = p.height; c.getContext("2d")!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0); return c.toDataURL("image/jpeg", 0.82);
}

export default class World3DStore {
  private static one: World3DStore | null = null;
  static getInstance(): World3DStore { return (this.one ??= new World3DStore()); }
  doc = EditableWorld.create("My first world");
  private selected: string[] = []; private made: Made[] = []; private saved: StudioView["saved"] = "saved"; private trouble: string | null = null; private busy: string | null = null;
  private listeners = new Set<() => void>(); private timer: ReturnType<typeof setTimeout> | null = null; private rev = 0; private view: StudioView | null = null; private starting: Promise<void> | null = null;

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  getSnapshot = (): StudioView => (this.view ??= { rev: this.rev, world: this.doc.world, selected: this.selected, canUndo: this.doc.canUndo, canRedo: this.doc.canRedo, saved: this.saved, trouble: this.trouble, made: this.made, busy: this.busy });
  private emit() { this.rev++; this.view = null; for (const l of this.listeners) l(); }

  /** Bring back the world that was open last. Safe to call from anywhere, more than once. */
  ready(): Promise<void> {
    return (this.starting ??= (async () => {
      let id: string | null = null; try { id = localStorage.getItem(LAST); } catch { /* no storage */ }
      if (!id || this.doc.world.objects.length) return;
      try { const d = await openWorld(id); await preloadImages(d.world.images); if (!this.doc.world.objects.length) { this.doc = d; this.selected = []; this.emit(); } } catch { /* it was deleted */ }
    })());
  }

  /** Put another world on the bench; the one before is saved first. */
  async open(doc: EditableWorld): Promise<void> { await this.saveNow(); await preloadImages(doc.world.images); this.doc = doc; this.selected = []; this.changed([]); }
  setBusy(text: string | null) { this.busy = text; this.emit(); }

  edit(ops: WorldOp[], label?: string, by: "user" | "lelu" = "user"): ReturnType<EditableWorld["apply"]> {
    this.liveKey = ""; const r = this.doc.apply(ops, label, by); this.trouble = r.ok ? null : r.reason;
    if (r.ok) { if (this.doc.made.length) this.selected = this.doc.made; this.note(label ?? r.done.join("; "), by, this.doc.made); this.changed(); } else this.emit();
    return r;
  }
  private liveKey = ""; private liveAt = 0;
  /** A slider being drawn along: every position shows at once, and together they are one step to undo. */
  live(ops: WorldOp[], label: string, key: string): ReturnType<EditableWorld["apply"]> {
    if (this.liveKey === key && Date.now() - this.liveAt < 1500 && this.doc.canUndo) { this.doc.undo(); this.doc.world.history = this.doc.world.history.slice(0, -1); this.made = this.made.slice(1); }
    const keep = this.selected, r = this.edit(ops, label); this.selected = keep; this.liveKey = r.ok ? key : ""; this.liveAt = Date.now(); this.emit(); return r;
  }
  /** Something changed the document itself (a maker, a refinement): show it, save it. */
  changed(select?: string[], label?: string, by: "user" | "lelu" = "user"): void {
    if (select) this.selected = select; const have = new Set(this.doc.world.objects.map((o) => o.id)); this.selected = this.selected.filter((i) => have.has(i));
    if (label) this.note(label, by, select ?? []);
    this.saved = "saving"; this.emit(); if (this.timer) clearTimeout(this.timer); this.timer = setTimeout(() => { void this.saveNow(); }, 900);
  }
  private note(label: string, by: "user" | "lelu", ids: string[]) { this.made = [{ at: Date.now(), by, label, ids }, ...this.made].slice(0, 60); }
  say(trouble: string | null) { this.trouble = trouble; this.emit(); }
  undo() { const l = this.doc.undo(); if (l) this.changed(); return l; }
  redo() { const l = this.doc.redo(); if (l) this.changed(); return l; }

  select(ids: string[], mode: "set" | "toggle" = "set") { const s = new Set(this.selected); if (mode === "toggle") { const on = ids.every((i) => s.has(i)); for (const i of ids) if (on) s.delete(i); else s.add(i); this.selected = [...s]; } else this.selected = ids; this.emit(); }

  async saveNow(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const d = this.doc; if (!d.world.objects.length && !d.world.history.length) { this.saved = "saved"; return; }
    try { d.world.preview = thumbnail(d) ?? d.world.preview; await saveWorld(d.world); try { localStorage.setItem(LAST, d.world.id); } catch { /* no storage */ } if (d === this.doc) this.saved = (await libraryKept()) === "device" ? "saved" : "memory"; }
    catch (error) { this.saved = "failed"; this.trouble = error instanceof Error ? error.message : String(error); }
    this.emit();
  }

  /** Write the world (or the chosen parts of it) as a file, read it back, and keep the record of it. */
  async write(format: "glb" | "gltf" | "json", ids?: string[]): Promise<{ bytes: Uint8Array; info: ExportInfo; name: string }> {
    const d = this.doc, p = d.program(), only = ids?.length ? new Set(d.resolve(ids).flatMap((o) => [o.id, ...d.below(o.id)])) : null; let bytes: Uint8Array, ok = true, note = "";
    if (format === "json") { bytes = new TextEncoder().encode(JSON.stringify(d.world)); ok = EditableWorld.fromJSON(new TextDecoder().decode(bytes)).world.objects.length === d.world.objects.length; note = `${d.world.objects.length} objects, ${d.world.versions.length} versions`; }
    else {
      bytes = (await exportScene(only ? { ...p, objects: p.objects.map((o) => (only.has(o.id) ? o : { ...o, hidden: true })) } : p, format).catch((e: unknown) => { throw new Error(`the file could not be written (${e instanceof Error ? e.message : String(e)})`); })).bytes;
      if (format === "glb") { const i = inspectGlb(bytes); ok = i.ok && (i.meshes ?? 0) > 0; note = i.ok ? `${i.meshes} meshes, ${i.animations} movement${i.animations === 1 ? "" : "s"}` : (i.reason ?? "unreadable"); } else note = "glTF text";
    }
    const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const info: ExportInfo = { format, bytes: bytes.byteLength, sha256: sha, ok, at: Date.now(), note }; d.world.exports = [...d.world.exports, info].slice(-20); this.changed();
    return { bytes, info, name: `${d.world.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "world"}.${format === "json" ? "world.json" : format}` };
  }
  keepValidation(v: Validation) { const { passed, score, at, checks, similarity } = v; this.doc.world.validation = { passed, score, at, checks, ...(similarity !== undefined ? { similarity } : {}) }; this.emit(); }
}

/** Where the camera is at a moment of the film: eased from shot to shot. */
export function filmAt(shots: CameraShot[], seconds: number): { position: Vec3; target: Vec3; fov: number } | null {
  if (!shots.length) return null; let t = Math.max(0, seconds);
  for (let i = 1; i < shots.length; i++) { const s = shots[i]; if (t <= s.seconds) { const u = t / s.seconds, k = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, a = shots[i - 1], mix = (x: Vec3, y: Vec3) => x.map((n, j) => n + (y[j] - n) * k) as Vec3; return { position: mix(a.position, s.position), target: mix(a.target, s.target), fov: a.fov + (s.fov - a.fov) * k }; } t -= s.seconds; }
  const z = shots.at(-1)!; return { position: z.position, target: z.target, fov: z.fov };
}
export const filmLength = (shots: CameraShot[]) => shots.slice(1).reduce((s, x) => s + x.seconds, 0);

/** How far each part moves at a stage of an exploded view (0..1): outward from the middle, near ones first. */
export function explode(doc: EditableWorld, ids: string[], amount: number, boxes: Map<string, THREE.Box3>): Map<string, Vec3> {
  const list = doc.resolve(ids).filter((o) => boxes.has(o.id)), whole = new THREE.Box3(), out = new Map<string, Vec3>(); for (const o of list) whole.union(boxes.get(o.id)!);
  const mid = whole.getCenter(new THREE.Vector3()), size = whole.getSize(new THREE.Vector3()).length(), order = list.map((o) => ({ o, d: boxes.get(o.id)!.getCenter(new THREE.Vector3()).sub(mid) })).sort((a, b) => b.d.length() - a.d.length()), w = 2 / (order.length + 1);
  order.forEach(({ o, d }, i) => { const from = (i / Math.max(1, order.length)) * (1 - w), u = Math.max(0, Math.min(1, (amount - from) / w)), k = u * u * (3 - 2 * u); if (d.length() < size * 0.01) d.set(0, size * 0.2, 0); out.set(o.id, d.multiplyScalar(1.2 * k).toArray() as Vec3); });
  return out;
}
