/** 3D World Expansion: what stands on the engine: library, import, the shared bench, LÉLU's tools, optional backends. */
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { exportScene } from "../src/core/creative/kit/Scene3D";
import { importModel } from "../src/core/world3d/GlbImport";
import * as Library from "../src/core/world3d/Library";
import { makeFromText } from "../src/core/world3d/AssetFactory";
import World3DStore, { explode, filmAt, filmLength } from "../src/core/world3d/World3DStore";
import { WORLD3D_EXECUTORS, WORLD3D_TOOLS, registerWorld3DTools } from "../src/core/world3d/World3DTools";
import { EditableWorld, measure, type Vec3 } from "../src/core/world3d/WorldDocument";
import { backends } from "../src/core/world3d/Backends";
import { capabilityFamiliesFor } from "../src/core/tools/CapabilityFamilies";
import ToolRegistry from "../src/core/tools/ToolRegistry";
import { createWorld3dApi } from "../plugins/world3dApi";

const tool = (id: string, args: Record<string, unknown>) => WORLD3D_EXECUTORS.find((e) => e.id === id)!.run(args, undefined);
const sizeOf = (e: EditableWorld) => { const m = measure(e.program()), s = m.total.getSize(m.total.min.clone()).toArray(); m.free(); return s; };

test("a GLB comes back as the same parts, at the same size, each editable", async () => {
  const w = makeFromText("a robot").world, { bytes } = await exportScene(w.program(), "glb"), m = await importModel(bytes.slice().buffer as ArrayBuffer, "my_robot.glb"), e = EditableWorld.create("i");
  const ground = w.world.objects.filter((o) => !o.hidden).length; assert.equal(m.parts.length, ground); assert.equal(m.name, "my robot");
  assert.ok(e.insertStep(m.parts, "import", "import", "user", { group: m.name }).ok); sizeOf(e).forEach((n, i) => assert.ok(Math.abs(n - sizeOf(w)[i]) < 0.02, `${n} ${sizeOf(w)[i]}`));
  assert.ok(e.apply([{ op: "material", ids: [e.world.objects[0].id], set: { color: "#00ff00" } }]).ok);
  await assert.rejects(importModel(new ArrayBuffer(8), "x.fbx"), /cannot be read/); await assert.rejects(importModel(new TextEncoder().encode("nonsense").buffer as ArrayBuffer, "x.glb"), /could not be read/);
});

test("the library keeps parts, versions, placements and where they came from", async () => {
  const e = makeFromText("a person").world, all = e.world.objects.filter((o) => o.groupId).map((o) => o.id);
  const a = await Library.saveAsset(e, all, { name: "Ada", tags: ["walker"] }); assert.equal(a.kind, "character"); assert.equal(a.version, 1); assert.ok(a.geometry.triangles > 500 && a.materials.length >= 3); assert.match(a.method, /person/);
  e.apply([{ op: "material", ids: all, set: { color: "#123456" } }]); const b = await Library.saveAsset(e, all, { assetId: a.id }); assert.deepEqual([b.version, b.versions.length, b.name], [2, 2, "Ada"]);
  const w = EditableWorld.create("stage"), r = await Library.placeAsset(w, "ada", { at: [3, 0, -2], version: 1 }); assert.equal(r.ids.length, all.length); assert.equal(w.world.placements[0].assetVersion, 1);
  const m = measure(w.program()), c = m.total.getCenter(m.total.min.clone()); m.free(); assert.ok(Math.abs(c.x - 3) < 0.1 && Math.abs(c.z + 2) < 0.1); assert.ok(w.world.objects.some((o) => o.parentId), "joints survive");
  assert.equal((await Library.getAsset(a.id))!.placements[0].worldId, w.world.id); assert.equal((await Library.listAssets("walker person")).length, 1); assert.equal((await Library.listAssets("zebra")).length, 0);
  await Library.saveWorld(w.world); assert.equal((await Library.openWorld("stage")).world.objects.length, all.length); await assert.rejects(Library.openWorld("nowhere"), /no saved world/);
  await Library.removeAsset(a.id); assert.equal(await Library.getAsset(a.id), undefined); assert.equal(await Library.libraryKept(), "memory");
});

test("one bench for the person and for her: sliders are one step, either can undo the other", async () => {
  const s = World3DStore.getInstance(); await s.open(EditableWorld.create("bench")); s.edit([{ op: "add", objects: [{ id: "a", shape: "box" }] }]); const before = s.doc.find("a")!.roughness;
  for (const n of [0.1, 0.2, 0.3, 0.4]) s.live([{ op: "material", ids: ["a"], set: { roughness: n } }], "rough", "r"); assert.equal(s.doc.find("a")!.roughness, 0.4); s.undo(); assert.equal(s.doc.find("a")!.roughness, before); assert.ok(s.doc.find("a"));
  const r = await tool("world3d.edit", { steps: [{ op: "transform", ids: ["a"], move: [1, 0, 0] }] }); assert.ok(r.ok, r.content); assert.equal(s.doc.find("a")!.position[0], 1); s.undo(); assert.equal(s.doc.find("a")!.position[0], 0);
  const bad = await tool("world3d.edit", { steps: [{ op: "remove", ids: ["ghost"] }] }); assert.equal(bad.ok, false); assert.match(bad.content, /Nothing was changed/);
  assert.equal((await tool("world3d.edit", { do: "redo" })).ok, true);
});

test("her tools make, look, correct, keep and refuse honestly", async () => {
  const made = await tool("world3d.create", { request: "a lighthouse", into: "new", name: "Coast" }); assert.ok(made.ok, made.content); assert.match(made.content, /Made with/);
  const look = await tool("world3d.inspect", {}); assert.match(look.content, /of 100/); const fix = await tool("world3d.refine", { rounds: 3 }); assert.ok(fix.ok && /stopped because/.test(fix.content));
  const no = await tool("world3d.create", { request: "a dragon" }); assert.equal(no.ok, false); assert.match(no.content, /dragon[\s\S]*parts/i);
  const own = await tool("world3d.create", { name: "Small dragon", parts: [{ id: "body", name: "Body", shape: "capsule", position: [4, 0.6, 0], rotation: [0, 0, 90], color: "#2f9e6e" }, { name: "Head", shape: "sphere", size: { radius: 0.3 }, position: [4.8, 0.9, 0], color: "#2f9e6e" }] }); assert.ok(own.ok, own.content); assert.match(own.content, /2 given parts/);
  const kept = await tool("world3d.library", { action: "save", ids: ["Small dragon"] }); assert.match(kept.content, /2 parts/); assert.match((await tool("world3d.library", { action: "list" })).content, /Small dragon/);
  const gear = await tool("world3d.create", { name: "Gear", code: 'units("mm")\ng = gear(18, module=2, h=6, bore=5)' }); assert.ok(gear.ok, gear.content); assert.match(gear.content, /closed/);
});

test("the tools are registered for the agents that already draw, and never for spending", () => {
  registerWorld3DTools(); const r = ToolRegistry.getInstance(); assert.equal(WORLD3D_TOOLS.length, WORLD3D_EXECUTORS.length);
  for (const t of WORLD3D_TOOLS) { assert.ok(r.get(t.id)); assert.ok(WORLD3D_EXECUTORS.some((e) => e.id === t.id)); assert.deepEqual([...capabilityFamiliesFor(t)].sort(), ["creative", "product"]); assert.ok(t.riskLevel <= 1); }
  for (const f of ["StartupDeferred.ts", "tools/ToolDispatcher.ts"]) assert.match(readFileSync(new URL(`../src/core/${f}`, import.meta.url), "utf8"), /World3DTools/);
  // Dispatch tables load at start: nothing heavy may come with them.
  assert.doesNotMatch(readFileSync(new URL("../src/core/world3d/World3DTools.ts", import.meta.url), "utf8"), /^import (?!type|ToolRegistry).*(three|World3DStore|Scene3D|sculta)/m);
});

test("film and exploded view: from first to last place, and back to nothing", () => {
  const shot = (id: string, x: number) => ({ id, name: id, position: [x, 1, 5] as Vec3, target: [0, 0, 0] as Vec3, fov: 40, seconds: 2 }), shots = [shot("a", 0), shot("b", 4), shot("c", 8)];
  assert.equal(filmLength(shots), 4); assert.equal(filmAt(shots, 0)!.position[0], 0); assert.equal(filmAt(shots, 1)!.position[0], 2); assert.equal(filmAt(shots, 9)!.position[0], 8); assert.equal(filmAt([], 1), null);
  const e = makeFromText("a car").world, m = measure(e.program()), ids = e.world.objects.filter((o) => o.groupId).map((o) => o.id), far = explode(e, ids, 1, m.box), none = explode(e, ids, 0, m.box); m.free();
  assert.ok([...none.values()].every((v) => v.every((n) => Math.abs(n) < 1e-9))); assert.ok([...far.values()].filter((v) => Math.hypot(...v) > 0.05).length > ids.length * 0.7);
});

test("optional backends: absent ones say so, a server is only reached through the host's own settings", async () => {
  const here = await backends(); for (const id of ["recipes", "builders", "picture", "import", "sculta"]) assert.equal(here.list.find((b) => b.id === id)!.state, "ready", id);
  for (const b of here.list) if (b.state !== "ready") assert.ok(b.instead && b.detail, b.id); assert.ok(!here.list.some((b) => /anthropic|claude/i.test(JSON.stringify(b))));
  const routes: Array<[string, (q: never, r: never, n: () => void) => void]> = []; createWorld3dApi().attach({ use: (p: string, f: never) => { routes.push([p, f]); } } as never);
  const listen = (s: Server) => new Promise<number>((ok) => s.listen(0, "127.0.0.1", () => ok((s.address() as { port: number }).port)));
  const app = createServer((q, r) => { q.url = q.url!.slice(routes[0][0].length) || "/"; routes[0][1](q as never, r as never, () => { r.statusCode = 404; r.end("{}"); }); }), port = await listen(app);
  const stand = createServer((q, r) => { r.setHeader("content-type", "application/json"); if (q.headers.authorization !== "Bearer test") { r.statusCode = 401; r.end("{}"); return; } r.end(q.url === "/health" ? '{"status":"healthy"}' : q.url === "/send" ? '{"uid":"12345678-1234-1234-1234-123456789abc"}' : '{"status":"completed","model_base64":"Z2xURg=="}'); }), other = await listen(stand);
  const ask = async (route: string, body?: unknown, headers: Record<string, string> = {}) => { const x = await fetch(`http://127.0.0.1:${port}/api/world3d${route}`, body ? { method: "POST", body: JSON.stringify(body), headers } : {}); return [x.status, (await x.json()) as Record<string, unknown>] as const; };
  const had = { b: process.env.LELU_BLENDER, u: process.env.LELU_HUNYUAN3D_URL, k: process.env.HY3D_API_KEY };
  try {
    process.env.LELU_BLENDER = "/no/such/blender"; delete process.env.LELU_HUNYUAN3D_URL; const glb = Buffer.from("glTF0000").toString("base64"), image = "x".repeat(200);
    const [, st] = await ask("/status"); assert.equal(st.blender, null); assert.deepEqual(st.generator, { configured: false, up: false }); assert.equal((await ask("/blender", { job: "tidy", glb }))[0], 501); assert.equal((await ask("/blender", { job: "rm -rf", glb }))[0], 400); assert.equal((await ask("/blender", { job: "tidy", glb: "aGk=" }))[0], 400);
    assert.equal((await ask("/generate", { image, url: "http://evil" }))[0], 501); assert.equal((await ask("/generate", { image }, { "sec-fetch-site": "cross-site" }))[0], 403);
    process.env.LELU_HUNYUAN3D_URL = `http://127.0.0.1:${other}`; process.env.HY3D_API_KEY = "test"; assert.deepEqual((await ask("/status"))[1].generator, { configured: true, up: true }); const [, job] = await ask("/generate", { image }); assert.match(String(job.uid), /^1234/); assert.equal((await ask(`/generate?uid=${job.uid}`))[1].file, "Z2xURg=="); assert.equal((await ask("/generate?uid=../x"))[0], 400);
  } finally { for (const [k, v] of [["LELU_BLENDER", had.b], ["LELU_HUNYUAN3D_URL", had.u], ["HY3D_API_KEY", had.k]] as const) if (v === undefined) delete process.env[k]; else process.env[k] = v; app.close(); stand.close(); }
});

test("seeing everything frames the things, not the floor under them", () => {
  const e = EditableWorld.create("a vase on a wide floor");
  e.apply([{ op: "add", objects: [{ shape: "cylinder", name: "Floor", scale: [20, 0.1, 20], position: [0, -0.05, 0] }] }, { op: "add", objects: [{ shape: "box", name: "Vase", scale: [1, 2, 1], position: [0, 1, 0] }] }]);
  const c = e.frame(), far = Math.hypot(...c.position.map((n, i) => n - c.target[i]));
  assert.ok(far < 8, `the camera stands ${far.toFixed(1)} m away from a thing two metres high`); assert.ok(Math.abs(c.target[1] - 1) < 0.3);
  const only = EditableWorld.create("only a floor"); only.apply([{ op: "add", objects: [{ shape: "cylinder", scale: [20, 0.1, 20], position: [0, 0, 0] }] }]); const d = only.frame();
  assert.ok(Math.hypot(...d.position.map((n, i) => n - d.target[i])) > 12, "a floor alone is still seen whole");
});

test("a new person is set down beside the other things, not inside one", () => {
  const e = makeFromText("a wooden treasure chest beside two red mushrooms").world, at = e.freeSpot(0.9), m = measure(e.program());
  for (const o of e.world.objects) { const q = m.box.get(o.id)!; if (q.max.y <= 0.12) continue; assert.ok(at[0] + 0.45 < q.min.x || at[0] - 0.45 > q.max.x || at[2] + 0.45 < q.min.z || at[2] - 0.45 > q.max.z, `it would stand in ${o.name}`); }
  m.free(); assert.ok(Math.hypot(at[0], at[2]) < 4, "and near them"); assert.deepEqual(EditableWorld.create("empty").freeSpot(), [0, 0, 0]);
});
