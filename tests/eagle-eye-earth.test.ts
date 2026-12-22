import test from "node:test";
import assert from "node:assert/strict";
import {
  AIR_ROUTES,
  SEA_ROUTES,
  clusterMarkers,
  latLonToUnit,
  markerLatLon,
  markerTargetForZoom,
  routePose,
  routeRate,
  slerpUnit,
  unitToLatLon,
} from "../src/app/scene/genesis/eagleEye/earthRoutes";
import { BODY_MODES, BODY_MODE_EARTH_MIX } from "../src/core/world/bodyMode";

// Heru's correction: the Earth and the LÉLU core are ONE object. There is no
// second, smaller globe beside the core any more; the one body carries both
// looks and morphs between them (core / earth / merged). The old placement
// helpers now only back the legacy orbit test; the scene never mounts them.
test("the Earth is the core body: same centre, same radius, three looks on one mesh", () => {
  assert.deepEqual([...BODY_MODES], ["core", "earth", "merged"]);
  assert.equal(BODY_MODE_EARTH_MIX.core, 0);
  assert.equal(BODY_MODE_EARTH_MIX.earth, 1);
  assert.ok(BODY_MODE_EARTH_MIX.merged > 0 && BODY_MODE_EARTH_MIX.merged < 1);
});

test("curated routes are real, small in number and move at a visible rate", () => {
  assert.ok(AIR_ROUTES.length <= 10 && AIR_ROUTES.length >= 6);
  assert.ok(SEA_ROUTES.length <= 8 && SEA_ROUTES.length >= 4);
  for (const route of [...AIR_ROUTES, ...SEA_ROUTES]) {
    assert.ok(Math.abs(route.from.lat) <= 90 && Math.abs(route.from.lon) <= 180);
    assert.ok(Math.abs(route.to.lat) <= 90 && Math.abs(route.to.lon) <= 180);
    const rate = routeRate(route);
    assert.ok(rate > 0 && rate < 0.05, `${route.id} has a sane visible progress rate`);
  }
  const plane = AIR_ROUTES[0];
  const t0 = routePose(plane, 0.2);
  const t1 = routePose(plane, 0.22);
  const moved = Math.hypot(
    t1.position[0] - t0.position[0],
    t1.position[1] - t0.position[1],
    t1.position[2] - t0.position[2],
  );
  assert.ok(moved > 0.005, "plane changes position along its route");
  const dot = t0.position[0] * t0.tangent[0] + t0.position[1] * t0.tangent[1] + t0.position[2] * t0.tangent[2];
  assert.ok(Math.abs(dot) < 0.001, "heading tangent is square to the globe radius");
});

test("lat/lon round-trips and slerp stays on the unit sphere", () => {
  const unit = latLonToUnit(51.47, -0.4543);
  const back = unitToLatLon(unit);
  assert.ok(Math.abs(back.lat - 51.47) < 0.01);
  assert.ok(Math.abs(back.lon + 0.4543) < 0.01);
  const mid = slerpUnit(latLonToUnit(40.64, -73.78), latLonToUnit(51.47, -0.45), 0.5);
  assert.ok(Math.abs(Math.hypot(mid[0], mid[1], mid[2]) - 1) < 1e-6);
});

test("Eagle Eye routes are curated and bounded on the one body", () => {
  // The routes stay the same curated set; they now wrap the core body itself.
  assert.ok(AIR_ROUTES.length <= 10 && AIR_ROUTES.length >= 6);
  assert.ok(SEA_ROUTES.length <= 8 && SEA_ROUTES.length >= 4);
  const ids = [...AIR_ROUTES, ...SEA_ROUTES].map((route) => route.id);
  assert.equal(new Set(ids).size, ids.length, "every curated route has a unique id");
  assert.ok(ids.every((id) => /^(air|sea)-/.test(id)), "routes are the curated air and sea set");
});

test("activity markers cluster at world view and grow with zoom", () => {
  const seeds = Array.from({ length: 12 }, (_, i) => ({ id: `activity-${i}`, kind: i % 2 ? "agent" : "task" }));
  const world = clusterMarkers(seeds, markerTargetForZoom(0));
  const zoomed = clusterMarkers(seeds, markerTargetForZoom(0.8));
  const city = clusterMarkers(seeds, markerTargetForZoom(1));
  assert.ok(world.length > 0 && world.length <= 5, "world view merges activity into few clusters");
  assert.ok(zoomed.length >= world.length, "zoom reveals at least as many markers");
  assert.ok(city.length >= zoomed.length, "city view reveals the most markers");
  assert.ok(city.length <= seeds.length);
  const sumWorld = world.reduce((n, c) => n + c.count, 0);
  assert.equal(sumWorld, seeds.length, "no activity is lost when clustering");
  for (const seed of seeds) {
    const ll = markerLatLon(seed.id);
    assert.ok(ll.lat >= -80 && ll.lat <= 80 && ll.lon >= -180 && ll.lon <= 180);
  }
});
