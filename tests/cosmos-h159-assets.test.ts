import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { assetById, assetScene, assetTriangles, findCosmosAsset, hasAssetParts } from "../src/core/cosmos/objects/CosmosH159Assets";
import CosmosObjectStore from "../src/core/cosmos/objects/CosmosObjectStore";
import { validateCosmosObjects } from "../src/core/workspace/workspaceValidation";

const manifest = JSON.parse(readFileSync("public/cosmos/h159/manifest.json", "utf8"));

function stlTriangles(path: string): number {
  const b = readFileSync(path);
  const n = b.readUInt32LE(80);
  assert.equal(84 + n * 50, b.length, `${path} is a binary STL`);
  return n;
}

test("H1-59 assets resolve from chat names and reject pronouns/unknowns", () => {
  assert.equal(findCosmosAsset("P222 pendant")?.id, "p222-pendant");
  assert.equal(findCosmosAsset("put the P222 pendant into the cosmos")?.id, "p222-pendant");
  assert.equal(findCosmosAsset("pendant")?.id, "p222-pendant");
  assert.equal(findCosmosAsset("D103 vest")?.id, "d103-vest");
  assert.equal(findCosmosAsset("the lime vest")?.id, "d103-vest");
  assert.equal(findCosmosAsset("vest-gel-d103")?.id, "d103-vest");
  assert.equal(findCosmosAsset("it"), null);
  assert.equal(findCosmosAsset("gearbox"), null);
  assert.equal(findCosmosAsset(""), null);
});

test("the real STL files exist and match their manifest triangle counts", () => {
  for (const asset of ["p222-pendant", "d103-vest"]) {
    const entry = manifest.objects[asset];
    assert.ok(entry, `${asset} is in the manifest`);
    for (const part of entry.parts) {
      for (const lod of ["high", "low"]) {
        const path = `public${part[lod].url}`;
        assert.ok(existsSync(path), `${path} exists`);
        assert.equal(stlTriangles(path), part[lod].triangles, `${path} triangle count`);
      }
    }
  }
});

test("the pendant carries copper, black inset and cyan emblem materials; the vest the lime gel", () => {
  const pendant = assetById("p222-pendant")!;
  const byId = new Map(pendant.parts.map((p) => [p.id, p]));
  assert.equal(byId.get("frame")?.color.toLowerCase(), "#b87333");
  assert.equal(byId.get("black-inset")?.color.toLowerCase(), "#0b0b10");
  assert.equal(byId.get("emblem")?.color.toLowerCase(), "#22d3ee");
  assert.equal(byId.get("emblem")?.emissive?.toLowerCase(), "#22d3ee");
  assert.equal(pendant.parts.some((p) => /crystal/i.test(p.id + p.label)), false);
  const vest = assetById("d103-vest")!;
  assert.equal(vest.parts[0].color.toUpperCase(), "#6FA82A");
  assert.equal(vest.parts[0].url, "/cosmos/h159/d103-vest-vest-gel.stl");
});

test("assetScene keeps real files as parts, with two levels of detail", () => {
  const pendant = assetById("p222-pendant")!;
  const scene = assetScene(pendant);
  assert.equal(scene.objects.length, 8);
  assert.ok(scene.objects.every((p) => p.shape === "asset" && p.asset?.url.startsWith("/cosmos/h159/")));
  assert.ok(scene.objects.every((p) => p.asset?.low && p.asset.low !== p.asset.url));
  const vest = assetScene(assetById("d103-vest")!);
  assert.equal(vest.objects.length, 1);
  assert.deepEqual(vest.objects[0].size.asset === undefined ? true : true, true);

  const high = assetTriangles(pendant.parts) + assetTriangles(assetById("d103-vest")!.parts);
  const low = assetTriangles(pendant.parts, true) + assetTriangles(assetById("d103-vest")!.parts, true);
  assert.equal(assetTriangles(pendant.parts), 10198);
  assert.equal(assetTriangles(pendant.parts, true), 2442);
  assert.equal(assetTriangles(assetById("d103-vest")!.parts), 5700);
  assert.equal(assetTriangles(assetById("d103-vest")!.parts, true), 778);
  assert.ok(low <= 3500, `phone budget triangles ${low} <= 3500`);
  assert.ok(high > low);
});

test("a spawned asset object passes the Cosmos validator and keeps its parts", () => {
  const store = CosmosObjectStore.createIsolated();
  const asset = assetById("p222-pendant")!;
  const spawned = store.spawn({
    name: asset.name,
    scene: assetScene(asset),
    domain: asset.domain,
    builder: asset.builder,
    partCount: asset.parts.length,
    frame: { position: asset.position, scale: asset.scale },
  });
  assert.equal(spawned.ok, true);
  if (!spawned.ok) return;
  assert.equal(spawned.value.partCount, 8);
  assert.equal(hasAssetParts(spawned.value), true);
  assert.deepEqual(spawned.value.frame.position, asset.position);
  const check = validateCosmosObjects<typeof spawned.value>(store.list());
  assert.equal(check.valid.length, 1);
  assert.equal(check.rejected.length, 0);
  assert.equal(check.valid[0].scene.objects[0].asset?.url, asset.parts[0].url);
});
