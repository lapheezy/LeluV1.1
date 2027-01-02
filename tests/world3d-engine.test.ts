/** 3D World Expansion: the engine under the Studio. Real geometry, real pixels (the software renderer), real files. */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { buildScene, exportScene, inspectGlb, normalizeScene } from "../src/core/creative/kit/Scene3D";
import { registerImage } from "../src/core/creative/kit/SceneGeometry";
import { EditableWorld, measure } from "../src/core/world3d/WorldDocument";
import { makeFromText } from "../src/core/world3d/AssetFactory";
import { RECIPES } from "../src/core/world3d/Recipes";
import { pictureToParts } from "../src/core/world3d/ImageTo3D";
import { checkExport, critique, readReference, refine } from "../src/core/world3d/Critic";
import { softRender } from "../src/core/world3d/SoftRender";
import { combine, exportSolid, precise } from "../src/core/world3d/Solids";

const two = () => { const e = EditableWorld.create("t"); e.apply([{ op: "add", objects: [{ id: "a", shape: "box", position: [0, 3, 0] }, { id: "b", shape: "sphere", position: [2, 1, 0] }] }]); return e; };
const near = (a: number, b: number, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);

test("one list of operations changes a world, as single steps that can be undone and redone", () => {
  const e = two();
  assert.equal(e.apply([{ op: "transform", ids: ["a"], move: [1, 0, 0] }, { op: "material", ids: ["a"], set: { color: "#ff0000", metalness: 0.9 } }]).ok, true);
  assert.deepEqual([e.find("a")!.position[0], e.find("a")!.color, e.find("a")!.metalness], [1, "#ff0000", 0.9]);
  e.undo(); assert.equal(e.find("a")!.position[0], 0); assert.notEqual(e.find("a")!.color, "#ff0000");
  e.redo(); assert.equal(e.find("a")!.color, "#ff0000");
  const before = JSON.stringify(e.world.objects), bad = e.apply([{ op: "transform", ids: ["a"], move: [5, 0, 0] }, { op: "material", ids: ["a"], set: { color: "red" } }]);
  assert.equal(bad.ok, false); assert.equal(JSON.stringify(e.world.objects), before, "a step that fails changes nothing");
});

test("selection, groups, joints, snapping, alignment, copies and locks", () => {
  const e = two();
  e.apply([{ op: "group", ids: ["a", "b"], name: "Pair" }]);
  assert.equal(e.resolve(["pair"]).length, 2);
  e.apply([{ op: "transform", ids: ["a"], position: [1.13, 3.07, 0.4], snap: 0.25 }]);
  assert.deepEqual(e.find("a")!.position, [1.25, 3, 0.5]);
  e.apply([{ op: "align", ids: ["a", "b"], axis: "y", to: "center" }]);
  const m = measure(e.program()), y = (id: string) => m.box.get(id)!.getCenter(new THREE.Vector3()).y; near(y("a"), y("b")); m.free();
  const at = new THREE.Vector3().setFromMatrixPosition(e.matrixOf(e.find("b")!));
  e.apply([{ op: "joint", id: "b", parentId: "a" }]);
  near(new THREE.Vector3().setFromMatrixPosition(e.matrixOf(e.find("b")!)).distanceTo(at), 0);
  e.apply([{ op: "transform", ids: ["a"], rotate: [0, 90, 0] }]);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(e.matrixOf(e.find("b")!)).distanceTo(at) > 0.3, "a jointed part follows its parent");
  assert.equal(e.apply([{ op: "joint", id: "a", parentId: "b" }]).ok, false, "no circular joints");
  e.apply([{ op: "duplicate", ids: ["pair"], offset: [4, 0, 0] }]);
  assert.equal(e.world.objects.length, 4); assert.equal(e.world.groups.length, 2);
  const c = e.world.objects.find((o) => o.id === "b-copy")!; assert.equal(c.parentId, "a-copy");
  e.apply([{ op: "lock", ids: ["a"] }]); assert.equal(e.apply([{ op: "remove", ids: ["a"] }]).ok, false);
});

test("things fall under gravity and come to rest", () => {
  const e = two(), r = e.apply([{ op: "settle" }]); assert.ok(r.ok, JSON.stringify(r));
  const m = measure(e.program()); near(m.box.get("a")!.min.y, 0, 0.03); m.free();
  e.undo(); assert.equal(e.find("a")!.position[1], 3);
});

test("reshaping changes the real geometry and can be cleared", () => {
  const e = two(), size = () => { const m = measure(e.program()), s = m.box.get("a")!.getSize(new THREE.Vector3()), n = m.triangles.get("a")!; m.free(); return { s, n }; }, was = size();
  e.apply([{ op: "modify", ids: ["a"], modifier: { type: "subdivide", amount: 2 } }, { op: "modify", ids: ["a"], modifier: { type: "twist", axis: "y", amount: 60 } }]);
  const now = size(); assert.ok(now.n > was.n && now.s.x > was.s.x + 0.05);
  e.apply([{ op: "unmodify", ids: ["a"] }]); near(size().s.x, was.s.x);
});

test("a world is saved whole: versions, shots, groups and interactions come back; damage is refused", () => {
  const e = two();
  e.apply([{ op: "group", ids: ["*"], name: "All" }, { op: "interact", ids: ["a"], action: "spin" }, { op: "shot", add: { name: "Wide" } }]);
  const v = e.checkpoint("first"); e.apply([{ op: "remove", ids: ["b"] }]);
  const back = EditableWorld.fromJSON(JSON.stringify(e.world));
  assert.deepEqual([back.world.objects.length, back.world.shots.length, back.find("a")!.interact?.do, back.world.versions.length], [1, 1, "spin", 1]);
  assert.equal(back.restoreVersion(v), true); assert.equal(back.world.objects.length, 2); back.undo(); assert.equal(back.world.objects.length, 1);
  assert.throws(() => EditableWorld.fromJSON({ kind: "something" }), /not a saved 3D world/);
  const many = two(); for (let i = 0; i < 40; i++) { many.apply([{ op: "transform", ids: ["a"], move: [0.1, 0, 0] }]); many.checkpoint(`v${i}`); }
  assert.ok(many.world.versions.length <= 24 && JSON.stringify(many.world).length < 400_000, "versions do not hold versions");
  const other = e.copy("Blue", { hue: 120, seed: 3 }); assert.notEqual(other.world.id, e.world.id); assert.notEqual(other.find("a")!.color, e.find("a")!.color);
});

test("every recipe is built, has the parts that make it that thing, and passes its own inspection", () => {
  for (const r of RECIPES) {
    const made = makeFromText(`a ${{ ring: "diamond ring", plane: "airplane", chess: "chess piece", chest: "treasure chest" }[r.id] ?? r.id}`);
    assert.ok(made.ok, r.id); const j = critique(made.world, { size: 120 });
    assert.ok(j.passed, `${r.id}: ${j.checks.filter((c) => !c.ok && !c.advice).map((c) => `${c.id} ${c.detail}`).join("; ")}`);
  }
});

test("text becomes counts, colours, materials and places; what she cannot build she says", () => {
  const r = makeFromText("two red mushrooms beside a wooden chest"); assert.ok(r.ok, r.reason);
  const names = r.world.world.groups.map((g) => g.name); assert.equal(names.filter((n) => /mushroom/i.test(n)).length, 2); assert.equal(names.filter((n) => /chest/i.test(n)).length, 1);
  const on = makeFromText("a gold crown on a cake"), m = measure(on.world.program()), box = (n: RegExp) => { const b = new THREE.Box3(), g = on.world.world.groups.find((x) => n.test(x.name))!; for (const o of on.world.resolve([g.id])) b.union(m.box.get(o.id)!); return b; };
  near(box(/crown/i).min.y, box(/cake/i).max.y, 0.25); m.free();
  const no = makeFromText("a dragon"); assert.equal(no.ok, false); assert.match(no.reason!, /dragon/i);
});

test("surfaces: physical values and textures reach the renderer and the file", async () => {
  const e = EditableWorld.create("m"); e.apply([{ op: "add", objects: [{ id: "a", shape: "box" }] }, { op: "material", ids: ["a"], set: { clearcoat: 0.8, transmission: 0.3, texture: { kind: "brick", scale: 2, bump: 0.5 } } }]);
  const b = buildScene(e.program(), THREE); let mat: THREE.MeshPhysicalMaterial | null = null; b.scene.traverse((n) => { if ((n as THREE.Mesh).isMesh) mat = (n as THREE.Mesh).material as THREE.MeshPhysicalMaterial; });
  assert.ok(mat!.isMeshPhysicalMaterial && mat!.map && mat!.normalMap); near(mat!.clearcoat, 0.8);
  const c = await checkExport(e); assert.ok(c.check.ok, c.check.detail);
});

const drawn = (w: number, h: number, at: (x: number, y: number) => [number, number, number]) => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...at(x, y), 255], (y * w + x) * 4); return { data, width: w, height: h }; };
const lamp = drawn(128, 128, (x, y) => (Math.hypot(x - 64, y - 44) < 24 ? [225, 60, 50] : Math.abs(x - 64) < 7 && y > 60 && y < 104 ? [60, 90, 200] : Math.abs(x - 64) < 26 && y >= 104 && y < 112 ? [40, 50, 70] : [244, 242, 238]));

test("a picture becomes editable parts with depth, in its own colours", () => {
  const r = pictureToParts(lamp, { key: "lamp" }); registerImage("lamp", r.texture);
  assert.ok(r.parts.length >= 2, `${r.parts.length} parts`);
  const e = EditableWorld.create("p"); e.insert(r.parts, "picture", "Lamp"); const m = measure(e.program()), s = m.total.getSize(new THREE.Vector3()); m.free();
  assert.ok(s.z > 0.1 && s.y > s.x, `${s.toArray()}`);
});

test("the critic finds real faults, corrects them, keeps only what helps, and stops", async () => {
  const e = makeFromText("a green potion bottle").world;
  e.apply([{ op: "remove", ids: ["Cork"] }, { op: "transform", ids: ["*"], move: [0, 1.5, 0] }, { op: "camera", set: { position: [3, 1, 0], target: [20, 0, 0] } }]);
  const r = await refine(e); assert.equal(r.first.passed, false); assert.equal(r.last.passed, true); assert.equal(r.stopped, "accepted");
  assert.ok(r.last.score > r.first.score + 0.1 && r.rounds.length <= 16); assert.ok(e.world.objects.some((o) => o.name === "Cork"));
  for (const x of r.rounds) if (x.kept) assert.ok(x.after > x.before - 0.02);
});

test("with a reference picture the likeness is measured and rises", async () => {
  const ref = readReference(lamp), e = EditableWorld.create("ref"); e.apply([{ op: "add", objects: [{ id: "top", shape: "sphere", position: [0, 1.5, 0], color: "#22aa55" }, { id: "stem", shape: "cylinder", size: { radius: 0.12, height: 1.1 }, position: [0, 0.6, 0], color: "#aaaa22" }, { id: "foot", shape: "cylinder", size: { radius: 0.55, height: 0.15 }, position: [0, 0.07, 0], color: "#eeeeee" }], group: "Lamp" }]);
  const a = critique(e, { reference: ref }), b = critique(e, { reference: ref }); assert.equal(a.similarity, b.similarity, "the same world measures the same");
  const r = await refine(e, { reference: ref, rounds: 8 }); assert.ok((r.last.similarity ?? 0) > (a.similarity ?? 1) + 0.1, `${a.similarity} → ${r.last.similarity}`);
  assert.ok(r.rounds.length <= 8);
});

test("precise solids: cutting, exact parts and CAD files", async () => {
  const e = EditableWorld.create("s"); e.apply([{ op: "add", objects: [{ id: "a", shape: "box", size: { width: 2, height: 1, depth: 1.4 } }, { id: "b", shape: "cylinder", size: { radius: 0.4, height: 3 } }] }]);
  const r = await combine(e, "cut", "a", "b"); assert.match(r.detail, /closed/); near(Number(/volume ([\d.]+)/.exec(r.detail)![1]), 2.8 - Math.PI * 0.16, 0.02);
  assert.equal(e.world.objects.length, 1); e.undo(); assert.equal(e.world.objects.length, 2);
  const g = await precise(e, 'units("mm")\nwheel = gear(18, module=2, h=6, bore=5)', { name: "Gear" }); assert.equal(g.enlarged, 10); near(measureOf(e, g.ids[0]).x, 0.4);
  assert.match(new TextDecoder().decode((await exportSolid(e, g.ids, "step", 1 / g.enlarged)).bytes.slice(0, 20)), /ISO-10303-21/);
  await assert.rejects(precise(e, "x = nothing(1)"), /./);
});
function measureOf(e: EditableWorld, id: string) { const m = measure(e.program()), s = m.box.get(id)!.getSize(new THREE.Vector3()); m.free(); return s; }

test("joints, groups and hidden parts survive the GLB", async () => {
  const e = makeFromText("a robot").world, p = e.program(), out = await exportScene(p, "glb"), i = inspectGlb(out.bytes);
  assert.ok(i.ok && (i.meshes ?? 0) >= 10 && (i.nodes ?? 0) > (i.meshes ?? 0), JSON.stringify(i));
  const pic = softRender(buildScene(p, THREE), 96, 96); assert.ok(new Set(pic.ids).size > 8);
  assert.equal(typeof normalizeScene({ objects: [{ shape: "nonsense" }] }), "string");
});
