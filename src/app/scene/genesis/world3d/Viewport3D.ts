/**
 * LÉLU — THE 3D STUDIO'S WINDOW INTO THE WORLD
 *
 * Draws the open world, lets a finger or a mouse look round, choose, move, turn, size and sculpt it, plays its movement
 * and its film, and takes pictures and films of it. It draws only when something changed, so a resting Studio costs a
 * phone nothing. Where the browser gives no WebGL it draws with the processor instead; looking and choosing still work.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildScene, disposeScene, type BuiltScene } from "../../../../core/creative/kit/Scene3D";
import { softRender, type Picture } from "../../../../core/world3d/SoftRender";
import { explode, filmAt, filmLength } from "../../../../core/world3d/World3DStore";
import type { EditableWorld, Interaction, Vec3, WorldOp } from "../../../../core/world3d/WorldDocument";

export type Tool = "look" | "move" | "turn" | "size" | "sculpt";
export interface ViewportHooks { pick: (ids: string[], add: boolean) => void; edit: (ops: WorldOp[], label: string) => void; place: (at: Vec3) => void; time: (t: number) => void; filmEnd: () => void }
const MODE = { move: "translate", turn: "rotate", size: "scale" } as const;
const SCENERY = new Set(["terrain", "water", "stars", "plane"]);

/** How much of the full sharpness is drawn while something moves, step by step on a slow device. */
const PACE = [1, 0.7, 0.5, 0.36], REST = 1.5;

export class Viewport3D {
  readonly canvas: HTMLCanvasElement; readonly software: boolean;
  private gl: THREE.WebGLRenderer | null = null; private pen: CanvasRenderingContext2D | null = null; private soft: Picture | null = null;
  private camera = new THREE.PerspectiveCamera(42, 1, 0.05, 3000); private orbit: OrbitControls; private gizmo: TransformControls | null = null; private pivot = new THREE.Object3D();
  private overlay = new THREE.Scene(); private grid = new THREE.GridHelper(20, 20, 0x8899bb, 0x8899bb); private marks: THREE.Box3Helper[] = [];
  private built: BuiltScene | null = null; private mixer: THREE.AnimationMixer | null = null; private room: THREE.Texture | null = null;
  private doc: EditableWorld | null = null; private selected: string[] = []; private tool: Tool = "look"; private snap = 0; private multi = false; private cameraKey = ""; private worldId = "";
  private dirty = true; private raf = 0; private last = 0; private seen = true; private watch: IntersectionObserver | null = null; private size: ResizeObserver;
  private playing = false; private time = 0; private film = -1; private explodeBy = 0; private tweens: Array<(dt: number) => boolean> = []; private busy = false;
  private start = { pivot: new THREE.Matrix4(), nodes: new Map<string, THREE.Matrix4>() }; private brush = { amount: 0.12, radius: 0.35 }; private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); private ray = new THREE.Raycaster();
  /** The next tap says where a thing from the library goes. */
  placing = false;

  constructor(private host: HTMLElement, private hooks: ViewportHooks) {
    this.canvas = document.createElement("canvas"); this.canvas.className = "w3-canvas"; this.canvas.setAttribute("aria-label", "The 3D world. Drag to look round, tap a thing to choose it."); this.canvas.tabIndex = 0;
    const phone = matchMedia("(pointer: coarse)").matches;
    try {
      this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: "high-performance" }); this.gl.setPixelRatio(Math.min(phone ? 1.75 : 2, (devicePixelRatio || 1) * 1.5)); this.gl.toneMapping = THREE.NeutralToneMapping; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.shadowMap.autoUpdate = false; this.full = this.gl.getPixelRatio(); this.gl.autoClear = false;
      const p = new THREE.PMREMGenerator(this.gl), r = new RoomEnvironment(); this.room = p.fromScene(r, 0.04).texture; p.dispose();
      this.canvas.addEventListener("webglcontextlost", (e) => e.preventDefault()); this.canvas.addEventListener("webglcontextrestored", () => this.rebuild());
    } catch { this.gl = null; const fresh = this.canvas.cloneNode() as HTMLCanvasElement; fresh.tabIndex = 0; (this as { canvas: HTMLCanvasElement }).canvas = fresh; this.pen = fresh.getContext("2d"); }
    this.software = !this.gl; this.canvas.dataset.renderer = this.software ? "software" : "webgl"; host.appendChild(this.canvas);
    (this.grid.material as THREE.Material).transparent = true; (this.grid.material as THREE.Material).opacity = 0.22; this.grid.position.y = 0.002; this.overlay.add(this.grid, this.pivot);
    // Mine first: a drag that begins on the chosen thing moves the thing, not the camera.
    this.canvas.addEventListener("pointerdown", this.down); this.canvas.addEventListener("pointermove", this.move); this.canvas.addEventListener("pointerup", this.up); this.canvas.addEventListener("pointercancel", this.cancel);
    this.orbit = new OrbitControls(this.camera, this.canvas); this.orbit.enableDamping = true; this.orbit.dampingFactor = 0.12; this.orbit.minDistance = 0.3; this.orbit.maxDistance = 600; this.orbit.addEventListener("change", () => { this.dirty = true; });
    for (const t of ["touchstart", "touchmove", "touchend", "wheel"]) this.canvas.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    if (this.gl) {
      const g = (this.gizmo = new TransformControls(this.camera, this.canvas)); g.setSize(phone ? 1.15 : 0.85); g.setSpace("world"); this.overlay.add(g.getHelper());
      g.addEventListener("change", () => { this.dirty = true; }); g.addEventListener("dragging-changed", (e) => { this.orbit.enabled = !e.value; if (e.value) { this.drag = null; /* a handle was taken, not the thing itself */ this.grab(); } else this.drop(); }); g.addEventListener("objectChange", () => this.follow());
    }
    this.size = new ResizeObserver(() => this.fit()); this.size.observe(host); this.fit();
    if (typeof IntersectionObserver !== "undefined") { this.watch = new IntersectionObserver((e) => { this.seen = e.some((x) => x.isIntersecting); this.dirty = true; }); this.watch.observe(host); }
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose() { cancelAnimationFrame(this.raf); this.size.disconnect(); this.watch?.disconnect(); this.orbit.dispose(); this.gizmo?.detach(); this.gizmo?.dispose(); if (this.built) disposeScene(this.built.scene); this.room?.dispose(); for (const m of this.marks) m.dispose(); this.grid.dispose(); if (this.gl) { this.gl.dispose(); this.gl.forceContextLoss(); } this.canvas.remove(); }

  /* ---------- what it shows ---------- */

  show(doc: EditableWorld, selected: string[]) {
    const other = doc !== this.doc || doc.world.id !== this.worldId; this.doc = doc; this.worldId = doc.world.id; this.selected = selected;
    const key = JSON.stringify(doc.world.camera); if (other || key !== this.cameraKey) { this.cameraKey = key; this.lookFrom(doc.world.camera); }
    if (!this.busy) this.rebuild();
  }
  choose(selected: string[]) { this.selected = selected; this.mark(); }
  setTool(t: Tool) { this.tool = t; this.mark(); }
  setSnap(on: number) { this.snap = on; this.gizmo?.setTranslationSnap(on || null); this.gizmo?.setRotationSnap(on ? Math.PI / 12 : null); this.gizmo?.setScaleSnap(on ? 0.1 : null); }
  setMulti(on: boolean) { this.multi = on; }
  setBrush(amount: number, radius: number) { this.brush = { amount, radius }; }
  setExplode(k: number) { this.explodeBy = k; this.rebuild(); }

  private rebuild() {
    const d = this.doc; if (!d) return; let next: BuiltScene;
    try { next = buildScene(d.program(), THREE); } catch { return; }
    if (this.built) disposeScene(this.built.scene); this.built = next; this.mixer = null; next.scene.updateMatrixWorld(true);
    if (this.gl) {
      next.scene.environment = this.room; next.scene.environmentIntensity = 0.45; const box = new THREE.Box3(), by = new Map(d.world.objects.map((o) => [o.id, o]));
      next.scene.traverse((n) => { const m = n as THREE.Mesh; if (!m.isMesh) return; let p: THREE.Object3D | null = n; while (p && !p.userData.objectId) p = p.parent; const o = by.get(String(p?.userData.objectId)); m.receiveShadow = true; m.castShadow = !o || (!SCENERY.has(o.shape) && o.opacity > 0.5); if (m.castShadow && !o?.repeat) box.expandByObject(m); });
      const sun = (() => { let s: THREE.DirectionalLight | null = null; next.scene.traverse((n) => { if (!s && (n as THREE.DirectionalLight).isDirectionalLight) s = n as THREE.DirectionalLight; }); return s as THREE.DirectionalLight | null; })();
      if (sun && !box.isEmpty()) { const r = Math.min(40, box.getSize(new THREE.Vector3()).length() / 2 + 0.5), c = box.getCenter(new THREE.Vector3()), from = sun.position.clone().sub(sun.target.position).normalize(); sun.castShadow = true; sun.position.copy(c).addScaledVector(from, r * 2.5); sun.target.position.copy(c); if (!sun.target.parent) next.scene.add(sun.target); sun.target.updateMatrixWorld(); const s = sun.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 0.05; s.far = r * 5; s.updateProjectionMatrix(); sun.shadow.mapSize.setScalar(1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; }
    }
    this.shade();
    if (next.clips.length) { this.mixer = new THREE.AnimationMixer(next.scene); for (const c of next.clips) this.mixer.clipAction(c).play(); this.mixer.setTime(this.time); }
    if (this.explodeBy > 0) { const boxes = new Map<string, THREE.Box3>(); for (const o of d.world.objects) { const n = next.scene.getObjectByName(o.id); if (n) boxes.set(o.id, new THREE.Box3().setFromObject(n)); } const pick = this.selected.length ? this.selected : d.world.objects.filter((o) => !SCENERY.has(o.shape) && !o.repeat && o.id !== "ground").map((o) => o.id); for (const [id, v] of explode(d, pick, this.explodeBy, boxes)) { const n = next.scene.getObjectByName(id); if (n) { const at = n.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(...v)); n.parent!.worldToLocal(at); n.position.copy(at); n.updateMatrixWorld(true); } } }
    this.grid.visible = !d.world.objects.some((o) => ["terrain", "water"].includes(o.shape) && !o.hidden) && d.world.objects.length < 300;
    this.canvas.dataset.objects = String(d.world.objects.length); this.canvas.dataset.triangles = String(next.stats.triangles); this.mark();
  }

  private mark() {
    for (const m of this.marks) { m.removeFromParent(); m.dispose(); } this.marks = []; const s = this.built?.scene; this.gizmo?.detach(); this.dirty = true; if (!s || !this.doc) return;
    const nodes = this.selected.map((id) => s.getObjectByName(id)).filter((n): n is THREE.Object3D => !!n), whole = new THREE.Box3();
    for (const n of nodes) { const b = new THREE.Box3().setFromObject(n); if (b.isEmpty()) continue; whole.union(b); if (nodes.length <= 24) { const h = new THREE.Box3Helper(b, nodes.length === 1 ? 0xffd166 : 0xb98cff); (h.material as THREE.LineBasicMaterial).depthTest = false; (h.material as THREE.LineBasicMaterial).transparent = true; (h.material as THREE.LineBasicMaterial).opacity = nodes.length === 1 ? 0.95 : 0.35; this.marks.push(h); } }
    if (nodes.length > 1 && !whole.isEmpty()) { const h = new THREE.Box3Helper(whole, 0xffd166); (h.material as THREE.LineBasicMaterial).depthTest = false; this.marks.push(h); }
    for (const m of this.marks) this.overlay.add(m);
    const roots = this.roots(); if (roots.length && this.tool in MODE && this.gizmo && !roots.every((o) => o.locked)) { const c = new THREE.Vector3(); for (const o of roots) c.add(new THREE.Vector3().setFromMatrixPosition(this.doc.matrixOf(o))); c.divideScalar(roots.length); this.pivot.position.copy(c); this.pivot.rotation.set(0, 0, 0); this.pivot.scale.set(1, 1, 1); this.pivot.updateMatrixWorld(true); this.gizmo.setMode(MODE[this.tool as keyof typeof MODE]); this.gizmo.attach(this.pivot); }
  }
  private roots() { const s = new Set(this.selected); return this.doc!.world.objects.filter((o) => s.has(o.id) && !(o.parentId && s.has(o.parentId))); }

  /* ---------- taking hold ---------- */

  private grab() { this.busy = true; this.pivot.updateMatrixWorld(true); this.start.pivot.copy(this.pivot.matrixWorld); this.start.nodes = new Map(this.roots().filter((o) => !o.locked).map((o) => [o.id, this.built!.scene.getObjectByName(o.id)?.matrixWorld.clone() ?? new THREE.Matrix4()])); for (const m of this.marks) m.visible = false; }
  private follow() {
    this.pivot.updateMatrixWorld(true); const d = this.pivot.matrixWorld.clone().multiply(this.start.pivot.clone().invert());
    for (const [id, m] of this.start.nodes) { const n = this.built?.scene.getObjectByName(id); if (!n?.parent) continue; n.parent.updateWorldMatrix(true, false); n.parent.matrixWorld.clone().invert().multiply(d.clone().multiply(m)).decompose(n.position, n.quaternion, n.scale); n.updateMatrixWorld(true); }
    this.dirty = true; this.shade();
  }
  private drop() {
    this.busy = false; const ids = [...this.start.nodes.keys()], a = new THREE.Vector3().setFromMatrixPosition(this.start.pivot), p = this.pivot, snap = this.snap ? { snap: this.snap } : {}; if (!ids.length) return;
    const move = p.position.clone().sub(a), e = p.rotation, k = p.scale; let op: WorldOp | null = null, label = "";
    if (this.tool === "move" && move.length() > 1e-4) { op = { op: "transform", ids, move: move.toArray() as Vec3, ...snap }; label = "moved"; }
    else if (this.tool === "turn" && Math.abs(e.x) + Math.abs(e.y) + Math.abs(e.z) > 1e-3) { op = { op: "transform", ids, rotate: [e.x, e.y, e.z].map((r) => (r * 180) / Math.PI) as Vec3 }; label = "turned"; }
    else if (this.tool === "size" && k.clone().subScalar(1).length() > 1e-3) { op = { op: "transform", ids, scaleBy: k.toArray().map((n) => Math.max(0.02, Math.abs(n))) as Vec3 }; label = "resized"; }
    if (op) this.hooks.edit([op], `${label} ${this.nameOf(ids)}`); else this.rebuild();
  }
  private nameOf(ids: string[]) { const o = this.doc?.find(ids[0]), g = this.doc?.world.groups.find((x) => x.id === o?.groupId); return ids.length === 1 ? (o?.name ?? "it") : (g?.name ?? `${ids.length} things`); }

  private touches = new Map<number, { x: number; y: number }>(); private press: { x: number; y: number; t: number; moved: boolean } | null = null; private drag: { from: THREE.Vector3; y: number } | null = null; private strokes: WorldOp[] = []; private stroke: { x: number; y: number } | null = null;
  private aim(e: { clientX: number; clientY: number }) { const r = this.canvas.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera); return r; }
  /** What lies under the finger: a thing's id and the exact spot on it. */
  private hit(e: { clientX: number; clientY: number }): { id: string; at: THREE.Vector3; mesh: THREE.Object3D | null } | null {
    const r = this.aim(e); if (!this.built || !this.doc) return null;
    if (this.soft) { const x = Math.floor(((e.clientX - r.left) / r.width) * this.soft.width), y = Math.floor(((e.clientY - r.top) / r.height) * this.soft.height), id = this.soft.ids[y * this.soft.width + x]; return id ? { id: this.soft.names[id - 1], at: this.ray.ray.at(3, new THREE.Vector3()), mesh: null } : null; }
    for (const h of this.ray.intersectObject(this.built.scene, true)) { if (!(h.object as THREE.Mesh).isMesh) continue; let n: THREE.Object3D | null = h.object, seen = true; for (let q: THREE.Object3D | null = h.object; q; q = q.parent) if (!q.visible) seen = false; while (n && !n.userData.objectId) n = n.parent; const id = n ? String(n.userData.objectId) : "", o = this.doc.find(id); if (o && seen && o.shape !== "stars") return { id, at: h.point, mesh: h.object }; }
    return null;
  }
  private floorAt(e: { clientX: number; clientY: number }, y = 0): THREE.Vector3 | null { this.aim(e); this.ground.constant = -y; return this.ray.ray.intersectPlane(this.ground, new THREE.Vector3()); }
  /** The spot on the ground or on a thing under a screen point, for dropping something there. */
  spotAt(x: number, y: number): Vec3 { const e = { clientX: x, clientY: y }, h = this.hit(e), p = (h && !this.soft ? h.at : this.floorAt(e)) ?? this.orbit.target; return p.toArray().map((n) => Math.round(Math.max(-200, Math.min(200, n)) * 100) / 100) as Vec3; }

  private down = (e: PointerEvent) => {
    this.flight = null; // a hand on the world stops the camera's own travel
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.touches.size > 1) { this.press = null; if (this.drag) { this.drag = null; this.busy = false; this.rebuild(); } this.stroke = null; this.orbit.enabled = true; return; }
    this.press = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false }; if (e.button !== 0 || this.playing || this.placing || this.gizmo?.axis) return;
    if (this.tool === "sculpt") { const h = this.hit(e); if (h && this.selected.includes(h.id)) { this.orbit.enabled = false; this.strokes = []; this.stroke = null; this.sculptAt(h, e); } return; }
    if (this.tool === "move" && this.selected.length) { const h = this.hit(e); if (h && this.selected.includes(h.id) && !this.doc?.find(h.id)?.locked) { const p = this.floorAt(e, h.at.y); if (p && p.distanceTo(h.at) < 2) { this.orbit.enabled = false; this.grab(); this.drag = { from: p, y: h.at.y }; } } }
  };
  private sculptAt(h: { id: string; at: THREE.Vector3; mesh: THREE.Object3D | null }, e: PointerEvent) { if (!h.mesh || (this.stroke && Math.hypot(e.clientX - this.stroke.x, e.clientY - this.stroke.y) < 16) || this.strokes.length >= 24) return; this.stroke = { x: e.clientX, y: e.clientY }; const at = h.mesh.worldToLocal(h.at.clone()), k = h.mesh.getWorldScale(new THREE.Vector3()).x || 1; this.strokes.push({ op: "modify", ids: [h.id], modifier: { type: "push", amount: this.brush.amount / k, radius: this.brush.radius / k, at: at.toArray().map((n) => Math.round(n * 1000) / 1000) as Vec3 } }); }
  private move = (e: PointerEvent) => {
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 8) this.press.moved = true;
    if (this.strokes.length && this.touches.size === 1) { const h = this.hit(e); if (h && this.selected.includes(h.id)) this.sculptAt(h, e); return; }
    if (!this.drag) return; const p = this.floorAt(e, this.drag.y); if (!p) return; const d = p.sub(this.drag.from), g = (n: number) => (this.snap ? Math.round(n / this.snap) * this.snap : n); if (d.length() > 400) return;
    const a = new THREE.Vector3().setFromMatrixPosition(this.start.pivot); this.pivot.position.set(a.x + g(d.x), a.y, a.z + g(d.z)); this.follow();
  };
  private up = (e: PointerEvent) => {
    this.touches.delete(e.pointerId); const p = this.press; this.press = null;
    if (this.strokes.length) { const s = this.strokes, id = (s[0] as { ids: string[] }).ids[0], n = this.doc?.find(id), few = n && !n.modifiers?.some((m) => m.type === "subdivide") && ["box", "cylinder", "cone", "capsule", "plane", "extrude", "icosahedron", "dodecahedron", "octahedron"].includes(n.shape); this.strokes = []; this.stroke = null; this.orbit.enabled = true; this.hooks.edit([...(few ? [{ op: "modify", ids: [id], modifier: { type: "subdivide", amount: 3 } } as WorldOp] : []), ...s], `sculpted ${n?.name ?? "it"}`); return; }
    if (this.drag) { this.drag = null; this.orbit.enabled = true; if (p?.moved) { this.drop(); return; } this.busy = false; this.mark(); }
    if (!p || p.moved || e.timeStamp - p.t > 600 || this.gizmo?.dragging || e.button !== 0) return;
    if (this.placing) { this.hooks.place(this.spotAt(e.clientX, e.clientY)); return; }
    const h = this.hit(e), o = h ? this.doc?.find(h.id) : undefined;
    if (this.playing) { if (o?.interact) this.act(o.id, o.interact); return; }
    if (!o || (SCENERY.has(o.shape) && !this.multi && this.tool !== "look")) { if (!this.multi) this.hooks.pick([], false); return; }
    // First the whole thing it belongs to; a second tap takes the part itself.
    const mates = o.groupId ? this.doc!.world.objects.filter((x) => x.groupId === o.groupId).map((x) => x.id) : [o.id], whole = mates.every((i) => this.selected.includes(i)) && mates.length > 1, part = this.selected.length === 1 && mates.includes(this.selected[0]);
    this.hooks.pick(whole || part ? [o.id] : mates, this.multi || e.shiftKey || e.ctrlKey || e.metaKey);
  };
  private cancel = (e: PointerEvent) => { this.touches.delete(e.pointerId); this.press = null; this.strokes = []; if (this.drag) { this.drag = null; this.busy = false; this.rebuild(); } this.orbit.enabled = true; };

  /* ---------- camera ---------- */

  private flight: ((dt: number) => boolean) | null = null;
  private lookFrom(c: { position: Vec3; target: Vec3; fov: number }) { this.flight = null; this.camera.position.set(...c.position); this.orbit.target.set(...c.target); this.camera.fov = this.fovFor(c.fov); this.camera.userData.fov = c.fov; this.camera.updateProjectionMatrix(); this.orbit.update(); this.dirty = true; }
  /** On a tall narrow view the same things must still fit from side to side. */
  private fovFor(f: number) { const a = this.camera.aspect; return a >= 1 ? f : Math.min(100, (2 * Math.atan(Math.tan((f * Math.PI) / 360) / Math.max(0.4, a)) * 180) / Math.PI); }
  see(c: { position: Vec3; target: Vec3; fov: number }) { const a = { p: this.camera.position.clone(), t: this.orbit.target.clone(), f: Number(this.camera.userData.fov ?? c.fov) }; let u = 0; this.flight = (dt) => { u = Math.min(1, u + dt / 0.45); const k = u * u * (3 - 2 * u); this.camera.position.lerpVectors(a.p, new THREE.Vector3(...c.position), k); this.orbit.target.lerpVectors(a.t, new THREE.Vector3(...c.target), k); this.camera.fov = this.fovFor(a.f + (c.fov - a.f) * k); this.camera.userData.fov = a.f + (c.fov - a.f) * k; this.camera.updateProjectionMatrix(); this.orbit.update(); return u < 1; }; }
  pose(): { position: Vec3; target: Vec3; fov: number } { const r = (v: THREE.Vector3) => v.toArray().map((n) => Math.round(n * 1000) / 1000) as Vec3; return { position: r(this.camera.position), target: r(this.orbit.target), fov: Math.round(Number(this.camera.userData.fov ?? this.camera.fov)) }; }
  get aspect() { return this.camera.aspect; }
  /** Whether these things stand wholly in the picture (a little over the edge is still fine). */
  holds(ids: string[]) {
    const b = new THREE.Box3(); for (const id of ids) { const n = this.built?.scene.getObjectByName(id); if (n) b.expandByObject(n); } if (b.isEmpty()) return true;
    this.camera.updateMatrixWorld(); const inside = (x: number, y: number, z: number) => { const v = new THREE.Vector3(x, y, z).project(this.camera); return v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15; };
    return [b.min, b.max].every((i) => [b.min, b.max].every((j) => [b.min, b.max].every((k) => inside(i.x, j.y, k.z))));
  }
  /** So a view kept as the world's own does not make the camera jump. */
  keepPose(c: { position: Vec3; target: Vec3; fov: number }) { this.cameraKey = JSON.stringify(c); }

  /* ---------- movement, play, film ---------- */

  play(on: boolean) { this.playing = on; this.last = performance.now(); if (!on) { this.time = 0; this.tweens = []; this.rebuild(); } this.mark(); this.dirty = true; }
  scrub(t: number) { this.time = t; this.hooks.time(t); this.mixer?.setTime(t); this.shade(); this.mark(); this.dirty = true; }
  startFilm(on: boolean) { if (on && this.doc?.world.shots.length) { this.film = 0; this.orbit.enabled = false; } else if (this.film >= 0) { this.film = -1; this.orbit.enabled = true; this.camera.fov = this.fovFor(this.doc?.world.camera.fov ?? 42); } this.dirty = true; }
  private act(id: string, a: Interaction) {
    const n = this.built?.scene.getObjectByName(id); if (!n) return; const q = n.quaternion.clone(), p = n.position.clone(); let u = 0;
    const meshes: THREE.MeshStandardMaterial[] = []; n.traverse((m) => { const x = (m as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (x?.color) meshes.push(x); });
    if (a.do === "hide") { n.visible = false; this.tweens.push((dt) => { u += dt; if (u > 1.5) n.visible = true; return u < 1.5; }); return; }
    if (a.do === "color") { const c = new THREE.Color(a.color ?? "#ffd166"); for (const m of meshes) m.color.copy(c); this.dirty = true; return; }
    const was = meshes.map((m) => [m.emissive?.clone(), m.emissiveIntensity] as const);
    this.tweens.push((dt) => { u = Math.min(1, u + dt / 0.9); const k = Math.sin(u * Math.PI); if (a.do === "spin") n.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), u * u * (3 - 2 * u) * Math.PI * 2)); if (a.do === "jump") n.position.set(p.x, p.y + k * 0.8, p.z); if (a.do === "glow") meshes.forEach((m, i) => { m.emissive?.set(a.color ?? "#ffd166"); m.emissiveIntensity = k * 1.6; if (u >= 1 && was[i][0]) { m.emissive.copy(was[i][0]!); m.emissiveIntensity = was[i][1]; } }); return u < 1; });
  }

  /* ---------- keeping pace ---------- */

  // Edges are smoothed by drawing more points than the screen has, not by the card's own smoothing, which doubles the cost of
  // every frame. A picture that stands still gets the most; a slow device draws fewer while something moves.
  private full = 1; private static known = 0; private level = Viewport3D.known; private floor = 0; private tried = false; private pace = 0; private steady = 0; private drew = false; private still = 0; private told = 0;
  /** Shadows are drawn again only when a thing or a light has moved, not when only the camera has. */
  private shade() { if (this.gl) this.gl.shadowMap.needsUpdate = true; }
  private ratio(k: number) { const g = this.gl, want = this.full * k; if (!g || Math.abs(g.getPixelRatio() - want) < 1e-3) return; g.setPixelRatio(want); this.canvas.dataset.sharpness = String(k); }
  private keepPace(real: number) {
    if (!this.gl) return;
    if (this.dirty) {
      this.still = 0; if (this.drew) { this.pace = this.pace ? this.pace * 0.7 + real * 0.3 : real; this.steady = this.pace < 0.021 ? this.steady + real : 0; }
      if (this.pace > 0.034 && this.level < PACE.length - 1) { this.level = Math.min(PACE.length - 1, this.level + (this.pace > 0.07 ? 2 : 1)); if (this.tried) this.floor = this.level; this.tried = false; this.pace = this.steady = 0; }
      else if (this.steady > 4 && this.level > this.floor) { this.level--; this.tried = true; this.pace = this.steady = 0; } // once sharper again; if that was too much, it stays where it holds
      Viewport3D.known = this.level; this.ratio(PACE[this.level]); this.drew = true; return;
    }
    this.drew = false; if (this.still >= 0 && (this.still += real) > 0.22) { this.still = -1; this.ratio(this.level ? 1 : REST); this.draw(); }
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick); const real = (now - (this.last || now)) / 1000, dt = Math.min(0.1, real); this.last = now; if (!this.seen || document.hidden || this.recording) return;
    if (this.playing && this.mixer) { this.time = (this.time + dt) % Math.max(0.1, this.doc?.world.duration ?? 6); this.mixer.setTime(this.time); if (now - this.told > 120) { this.told = now; this.hooks.time(this.time); } this.dirty = true; if (this.frames % (this.level + 1) === 0) this.shade(); }
    if (this.flight) { if (!this.flight(Math.min(0.4, real))) this.flight = null; this.dirty = true; }
    if (this.tweens.length) { this.tweens = this.tweens.filter((f) => f(dt)); this.dirty = true; this.shade(); }
    if (this.film >= 0) { this.film += dt; const c = filmAt(this.doc!.world.shots, this.film); if (c) { this.camera.position.set(...c.position); this.orbit.target.set(...c.target); this.camera.lookAt(this.orbit.target); this.camera.fov = this.fovFor(c.fov); this.camera.updateProjectionMatrix(); } this.dirty = true; if (this.film > filmLength(this.doc!.world.shots) + 0.2) { this.startFilm(false); this.hooks.filmEnd(); } } else this.orbit.update();
    this.keepPace(real); if (this.dirty) { this.dirty = false; this.draw(); }
  };
  private frames = 0;
  private draw(extras = true) {
    const s = this.built?.scene; this.canvas.dataset.frames = String(++this.frames); const p = this.camera.position; this.canvas.dataset.camera = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`; this.canvas.dataset.pose = JSON.stringify(this.pose()); if (!s) { this.gl?.clear(); return; }
    if (this.gl) { this.gl.clear(); this.gl.render(s, this.camera); if (extras && !this.playing && this.film < 0) { this.gl.clearDepth(); this.grid.visible && this.gl.render(this.overlay, this.camera); if (!this.grid.visible) this.gl.render(this.overlay, this.camera); } return; }
    if (!this.pen || !this.built) return; const h = Math.round(240 / this.camera.aspect); s.updateMatrixWorld(true); this.camera.updateMatrixWorld(); const q = (this.soft = softRender(this.built, 240, h, this.camera)), c = document.createElement("canvas"); c.width = q.width; c.height = q.height; const chosen = new Set(this.selected), data = new Uint8ClampedArray(q.data);
    for (let i = 0; i < q.ids.length; i++) if (q.ids[i] && chosen.has(q.names[q.ids[i] - 1]) && (q.ids[i + 1] !== q.ids[i] || q.ids[i - 1] !== q.ids[i] || q.ids[i + q.width] !== q.ids[i] || q.ids[i - q.width] !== q.ids[i])) data.set([255, 209, 102, 255], i * 4);
    c.getContext("2d")!.putImageData(new ImageData(data, q.width, q.height), 0, 0); this.pen.imageSmoothingEnabled = true; this.pen.drawImage(c, 0, 0, this.canvas.width, this.canvas.height);
  }
  private fit() { const w = Math.max(40, this.host.clientWidth), h = Math.max(40, this.host.clientHeight); if (this.gl) this.gl.setSize(w, h, false); else { this.canvas.width = w; this.canvas.height = h; } const was = Number(this.camera.userData.fov ?? 42); this.camera.aspect = w / h; this.camera.fov = this.fovFor(was); this.camera.updateProjectionMatrix(); this.dirty = true; }

  /* ---------- pictures and films ---------- */

  /** What the camera sees, without handles and lines. */
  async picture(width = 1280, height = Math.round(1280 / this.camera.aspect)): Promise<Blob> {
    const old = this.gl ? this.gl.getPixelRatio() : 1; if (this.gl) { this.gl.setPixelRatio(1); this.gl.setSize(width, height, false); this.shade(); } this.draw(false);
    const copy = document.createElement("canvas"); copy.width = this.gl ? width : this.canvas.width; copy.height = this.gl ? height : this.canvas.height; copy.getContext("2d")!.drawImage(this.canvas, 0, 0, copy.width, copy.height);
    if (this.gl) { this.gl.setPixelRatio(old); this.fit(); this.draw(); } return new Promise((ok, no) => copy.toBlob((b) => (b ? ok(b) : no(new Error("the picture could not be written"))), "image/png"));
  }
  private recording = false;
  /** The film of its shots (or one turn round the world), drawn frame by frame so a slow device still makes a smooth one. */
  async record(seconds: number, onProgress: (k: number) => void, stop: () => boolean): Promise<{ bytes: Uint8Array; mime: string; name: string }> {
    if (!this.gl || !this.doc) throw new Error("films need WebGL, which this browser does not give"); const mb = await import("mediabunny"), wide = this.camera.aspect >= 1, W = wide ? 960 : 540, H = wide ? 540 : 960, fps = 30;
    const avc = await mb.getFirstEncodableVideoCodec(["avc"], { width: W, height: H }).catch(() => null), codec = avc ?? (await mb.getFirstEncodableVideoCodec(["vp9", "vp8", "av1"], { width: W, height: H }).catch(() => null)); if (!codec) throw new Error("this browser cannot write films; take a picture instead");
    const shots = this.doc.world.shots, total = shots.length > 1 ? filmLength(shots) : seconds, page = document.createElement("canvas"); page.width = W; page.height = H; const pen = page.getContext("2d")!, out = new mb.Output({ format: avc ? new mb.Mp4OutputFormat() : new mb.WebMOutputFormat(), target: new mb.BufferTarget() }), video = new mb.CanvasSource(page, { codec, quality: mb.QUALITY_HIGH, keyFrameInterval: 2 }); out.addVideoTrack(video, { frameRate: fps }); await out.start();
    const pose = this.pose(), ratio = this.gl.getPixelRatio(), aspect = this.camera.aspect, n = Math.max(2, Math.round(total * fps)), from = new THREE.Vector3(...pose.position).sub(new THREE.Vector3(...pose.target)); this.recording = true;
    try {
      this.gl.setPixelRatio(1); this.gl.setSize(W, H, false); this.camera.aspect = W / H;
      for (let i = 0; i < n; i++) {
        if (stop()) throw new Error("stopped"); const t = i / fps, c = shots.length > 1 ? filmAt(shots, t)! : { position: from.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i / n) * Math.PI * 2).add(new THREE.Vector3(...pose.target)).toArray() as Vec3, target: pose.target, fov: pose.fov };
        this.mixer?.setTime(t % Math.max(0.1, this.doc.world.duration)); this.camera.position.set(...c.position); this.camera.lookAt(...c.target); this.camera.fov = this.fovFor(c.fov); this.camera.updateProjectionMatrix(); this.shade(); this.draw(false); pen.drawImage(this.canvas, 0, 0, W, H); await video.add(t, 1 / fps); if (i % 5 === 0) { onProgress(i / n); await new Promise((ok) => setTimeout(ok, 0)); }
      }
      await out.finalize();
    } finally { this.recording = false; this.gl.setPixelRatio(ratio); this.camera.aspect = aspect; this.fit(); this.lookFrom(pose); this.mixer?.setTime(this.time); }
    return { bytes: new Uint8Array(out.target.buffer!), mime: avc ? "video/mp4" : "video/webm", name: `${this.doc.world.name.replace(/[^\w-]+/g, "-") || "world"}.${avc ? "mp4" : "webm"}` };
  }
}
