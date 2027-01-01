import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Mesh, Object3D, Points } from "three";
import Expanse, { visitSector } from "../src/app/scene/genesis/cosmos/Expanse";
import { sectorAt, sectorsAround, type Sector } from "../src/core/cosmos/space/Sectors";
import { mount } from "./support/fiberStage";
const shown = (root: Object3D) => { const out: string[] = []; root.traverse((o) => { if (/^sector:/.test(o.name)) out.push(o.name); }); return out.sort(); };
const print = (o: Object3D) => { const out: string[] = []; o.traverse((c) => { const m = c as Mesh; out.push([c.type, ...c.position.toArray().map((v) => v.toFixed(3)), m.geometry?.type ?? "", m.geometry?.getAttribute?.("position")?.count ?? ""].join(" ")); }); return out.join("\n"); };
const wanted = (p: { x: number; y: number; z: number }, r: number) => sectorsAround(p, r).filter((s) => s.kind !== "void").map((s) => s.id).sort();
test("it shows what is around the camera, follows it, and lets go of the rest", async () => {
  const stage = await mount(<Expanse />); await stage.frames(3); assert.deepEqual(shown(stage.scene), wanted({ x: 0, y: 0, z: 0 }, 1));
  const gone: Array<{ addEventListener(t: "dispose", f: () => void): void }> = []; stage.scene.traverse((o) => { const g = (o as Mesh).geometry; if (g && o.parent) gone.push(g as never); }); let freed = 0; const distinct = [...new Set(gone)]; distinct.forEach((g) => g.addEventListener("dispose", () => { freed += 1; }));
  stage.camera.position.set(8000, -4000, 12000); stage.camera.updateMatrixWorld(); await stage.frames(4); assert.deepEqual(shown(stage.scene), wanted({ x: 8000, y: -4000, z: 12000 }, 1)); await new Promise((r) => setTimeout(r, 60)); await stage.frames(2);
  if (distinct.length) assert.ok(freed > 0, "nothing of the sectors left behind was freed"); await stage.unmount();
});
test("places are repeatable, bounded, different by kind, and in their place", async () => {
  const find = (kind: string): Sector => { for (let x = 1; x < 200; x += 1) { const s = sectorAt({ x, y: 3, z: -2 }); if (s.kind === kind) return s; } throw new Error(`no ${kind}`); }; const looks = new Map<string, string>();
  for (const kind of ["nebula", "cluster", "system", "ruin", "gate"]) { const s = find(kind); const prints: string[] = [];
    for (let i = 0; i < 2; i += 1) { const stage = await mount(<Expanse reach={0} />); stage.camera.position.set(s.center.x, s.center.y, s.center.z); await stage.frames(4 + i); assert.deepEqual(shown(stage.scene), [s.id]); const g = stage.scene.getObjectByName(s.id)!; const w = g.getWorldPosition(g.position.clone()); assert.ok(Math.hypot(w.x - s.center.x, w.y - s.center.y, w.z - s.center.z) < 1, `${kind} is not at its centre`);
      let objects = 0, points = 0; g.traverse((o) => { if ((o as Mesh).geometry) objects += 1; if (o.type === "Points") points += (o as Points).geometry.getAttribute("position").count; }); assert.ok(objects >= 1 && objects <= 13, `${kind}: ${objects} objects`); assert.ok(points <= 2000);
      const mark = stage.scene.getObjectByName(`landmark:${s.id}`); assert.ok(mark, `no landmark in ${s.id}`); const m = mark.getWorldPosition(mark.position.clone()); assert.ok(Math.hypot(m.x - s.landmark.x, m.y - s.landmark.y, m.z - s.landmark.z) < 1, "the beacon is not at the landmark"); if (kind === "system") { let spheres = 0; g.traverse((o) => { if (/Sphere|Icosa/.test((o as Mesh).geometry?.type ?? "")) spheres += 1; }); assert.ok(spheres >= 3, `a star and two planets, ${spheres} spheres found`); } prints.push(print(g)); await stage.unmount(); }
    assert.equal(prints[0], prints[1], `${kind} looks different the second time`); looks.set(kind, prints[0].split("\n").map((l) => l.replace(/ -?[\d.]+/g, "")).join()); }
  assert.equal(new Set(looks.values()).size, 5, "two kinds are built the same way");
});
test("visiting a sector asks the one camera to go there", () => {
  const heard: Array<{ type: string; detail: { pos: Record<"x" | "y" | "z", number>; lookAt: Record<"x" | "y" | "z", number> } }> = []; const g = globalThis as { window?: unknown }; const old = g.window; g.window = { dispatchEvent: (e: never) => heard.push(e) }; const s = sectorAt({ x: 4, y: 1, z: -3 }); try { visitSector(s); } finally { g.window = old; }
  assert.equal(heard[0]?.type, "cosmos-navigate"); const { pos, lookAt } = heard[0].detail; assert.deepEqual({ x: lookAt.x, y: lookAt.y, z: lookAt.z }, s.landmark); const d = Math.hypot(pos.x - lookAt.x, pos.y - lookAt.y, pos.z - lookAt.z); assert.ok(Math.abs(d - 60) < 0.5, `${d} away`); assert.ok(Math.hypot(pos.x, pos.y, pos.z) < Math.hypot(lookAt.x, lookAt.y, lookAt.z));
});
test("mounted in both scenes, without a render per frame", () => { const src = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8"); const cut = src.indexOf("<CosmosCameraBlend />"); assert.match(src.slice(src.indexOf("if (lean)"), cut), /<Expanse reach=\{0\} ?\/>/); assert.match(src.slice(cut), /<Expanse ?\/>/); const e = readFileSync("src/app/scene/genesis/cosmos/Expanse.tsx", "utf8"); assert.doesNotMatch(e, /Math\.random|<Html/); });
test("the camera sees further than a sector", () => assert.match(readFileSync("src/app/scene/genesis/GenesisV2Scene3D.tsx", "utf8"), /far: 1400/));
test("an empty sector shows only its beacon, at its true place", async () => {
  let s = sectorAt({ x: 5, y: 2, z: -4 }); for (let x = 5; s.kind !== "void"; x += 1) s = sectorAt({ x, y: 2, z: -4 });
  const stage = await mount(<Expanse reach={0} />); stage.camera.position.set(s.center.x, s.center.y, s.center.z); await stage.frames(4); assert.deepEqual(shown(stage.scene), []);
  const mark = stage.scene.getObjectByName(`landmark:${s.id}`); if (mark) { const m = mark.getWorldPosition(mark.position.clone()); assert.ok(Math.hypot(m.x - s.landmark.x, m.y - s.landmark.y, m.z - s.landmark.z) < 1, `the beacon of an empty sector stands at ${m.x}, ${m.y}, ${m.z} and not at its landmark ${s.landmark.x}, ${s.landmark.y}, ${s.landmark.z}`); } await stage.unmount();
});
test("a larger sector holds larger things", async () => {
  const find = (kind: string, ok: (r: number) => boolean): Sector => { for (let x = 1; x < 2000; x += 1) { const s = sectorAt({ x, y: 3, z: -2 }); if (s.kind === kind && ok(s.radius)) return s; } throw new Error(kind); };
  const size = async (s: Sector) => { const stage = await mount(<Expanse reach={0} />); stage.camera.position.set(s.center.x, s.center.y, s.center.z); await stage.frames(4); let most = 0; stage.scene.getObjectByName(s.id)!.traverse((o) => { const g = (o as Mesh).geometry; if (!g || /^landmark:/.test(o.name)) return; g.computeBoundingSphere(); most = Math.max(most, g.boundingSphere!.radius * o.scale.x); }); await stage.unmount(); return most; };
  for (const kind of ["system", "gate"]) { const small = await size(find(kind, (r) => r < 50)), large = await size(find(kind, (r) => r > 130)); assert.ok(large > small * 1.5, `${kind}: its largest thing measures ${small.toFixed(1)} in a small sector and ${large.toFixed(1)} in a large one`); }
});
