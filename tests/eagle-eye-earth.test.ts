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
import {
  CORE_RADIUS,
  EARTH_WORLD_RADIUS,
  clampDiscIntoRect,
  earthLocalCenter,
  earthSafeRect,
  isWideEarth,
} from "../src/app/scene/genesis/eagleEye/earthPlacement";

test("secondary Earth is smaller than the core and placed beside it", () => {
  assert.ok(EARTH_WORLD_RADIUS < CORE_RADIUS * 0.6, "Earth radius is clearly secondary to the core");
  const portrait = earthLocalCenter(0.46);
  const wide = earthLocalCenter(1.55);
  // Clear of the core body (core centre [0, 1.15, 0], core radius 0.9).
  for (const center of [portrait, wide]) {
    const distance = Math.hypot(center[0] - 0, center[1] - 1.15, center[2] - 0);
    assert.ok(distance > CORE_RADIUS + EARTH_WORLD_RADIUS, "Earth does not overlap the core body");
    assert.ok(center[2] <= 0, "Earth sits behind or beside the core, not in front");
  }
  assert.equal(isWideEarth(1.55), true);
  assert.equal(isWideEarth(0.46), false);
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

test("secondary Earth stays inside the free screen band (readout / caption / pill / composer)", () => {
  // Measured 390x844 phone layout: readout bottom 163, Earth caption bottom 210,
  // "Your workspace" pill top 566, composer input top 675.
  const rect = earthSafeRect({ width: 390, height: 844, readoutBottom: 163, captionBottom: 210, pillTop: 566, inputTop: 675 });
  assert.equal(rect.left, 14);
  assert.equal(rect.right, 376);
  assert.equal(rect.top, 218);
  assert.equal(rect.bottom, 558);
  // An Earth sitting on the pill (old fault: centre 285,599, r 45, drifted camera) is lifted into the band.
  const [x, y] = clampDiscIntoRect(285, 599, 45, rect);
  assert.ok(y + 45 <= rect.bottom, "disc bottom clears the pill");
  assert.ok(y - 45 >= rect.top, "disc top clears the caption");
  assert.ok(x - 45 >= rect.left && x + 45 <= rect.right, "disc stays inside the viewport");
  // Zoomed Earth (390: centre 188,421, r 152) is lifted so its bottom clears the pill.
  const [zx, zy] = clampDiscIntoRect(188, 421, 152, rect);
  assert.ok(zy + 152 <= rect.bottom && zy - 152 >= rect.top, "zoomed Earth fits between caption and pill");
  assert.ok(Math.abs(zx - 188) < 1, "zoomed Earth keeps its horizontal centre");
  // A disc larger than the band is centred on it instead of escaping the viewport.
  const [ox, oy] = clampDiscIntoRect(10, 20, 400, rect);
  assert.equal(ox, (rect.left + rect.right) / 2);
  assert.equal(oy, (rect.top + rect.bottom) / 2);
  // Without a pill (wide screen) the composer is still the lower limit.
  const wide = earthSafeRect({ width: 1024, height: 659, readoutBottom: 103, pillTop: undefined, inputTop: 398 });
  assert.equal(wide.top, 111);
  assert.equal(wide.bottom, 390);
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
