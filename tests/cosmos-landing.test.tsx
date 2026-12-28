/**
 * Landing in a region — the flight that arrives, stays, and arrives on a
 * phone too.
 *
 * Proves that flyThere claims the cinematic camera (so the idle tour does
 * not fly home after arrival), remembers the pose (so a remounted scene
 * starts where the flight ended) and sends "cosmos-navigate"; that
 * visitSector always lands inside the region it names; that RegionList
 * closes the panel when the scene cannot hear the flight; and that the
 * motion panel's "Camera home" does the same.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { flyThere, sceneOpen } from "../src/app/scene/genesis/cosmos/flyThere";
import { visitSector } from "../src/app/scene/genesis/cosmos/Expanse";
import RegionList from "../src/app/scene/genesis/cosmos/RegionList";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import {
  cameraOwner,
  resetCameraOwnershipForTests,
} from "../src/app/scene/genesis/cameraOwnership";
import {
  forgetCameraPose,
  recallCameraPose,
} from "../src/app/scene/genesis/cameraPoseMemory";
import { Discovery } from "../src/core/cosmos/space/Discovery";
import {
  SECTOR_SIZE,
  sectorAt,
  sectorKeyAt,
  sectorsAround,
  type Sector,
} from "../src/core/cosmos/space/Sectors";
import { motionStore } from "../src/core/cosmos/motion/MotionStore";
import { withWindow } from "./support/pageWindow";

/* ---------------- helpers ---------------- */

function makeDiscovery(): Discovery {
  let t = 1000;
  return new Discovery({ storage: null, now: () => (t += 1) });
}

/** A dispatcher good enough to call a component outside a renderer. */
function dispatcherSlot(): { current: unknown } | null {
  const R = React as unknown as Record<string, any>;
  const legacy = R.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED?.ReactCurrentDispatcher;
  if (legacy) return legacy;
  const modern = R.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  if (modern && "H" in modern) {
    return {
      get current() {
        return modern.H;
      },
      set current(v: unknown) {
        modern.H = v;
      },
    };
  }
  return null;
}

function callComponent(
  Component: unknown,
  props: Record<string, unknown>,
): React.ReactElement | null {
  const slot = dispatcherSlot();
  if (!slot) return null;
  const prev = slot.current;
  slot.current = {
    useCallback: (f: unknown) => f,
    useMemo: (f: () => unknown) => f(),
    useRef: (v: unknown) => ({ current: v }),
    useState: (v: unknown) => [v, () => {}],
    useEffect: () => {},
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  };
  try {
    return (Component as (p: unknown) => React.ReactElement)(props);
  } finally {
    slot.current = prev;
  }
}

function buttons(node: unknown, out: React.ReactElement[] = []): React.ReactElement[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const c of node) buttons(c, out);
    return out;
  }
  const el = node as React.ReactElement<{ children?: unknown }>;
  if (el.type === "button") out.push(el);
  if (el.props && el.props.children !== undefined) buttons(el.props.children, out);
  return out;
}

function text(node: unknown): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return text((node as React.ReactElement<{ children?: unknown }>).props?.children);
}

function press(el: React.ReactElement) {
  (el.props as { onClick: () => void }).onClick();
}

/* ---------------- flyThere ---------------- */

test("flyThere claims the camera, remembers the pose and sends the event", async () => {
  resetCameraOwnershipForTests();
  forgetCameraPose();
  const heard: unknown[] = [];
  await withWindow((page) => {
    page.addEventListener("cosmos-navigate", (e) => {
      heard.push((e as CustomEvent).detail);
    });
    flyThere({ x: 10, y: 20, z: 30 }, { x: 1, y: 2, z: 3 });
  });
  assert.equal(cameraOwner(), "cinematic", "the idle tour must not fly home");
  const pose = recallCameraPose();
  assert.ok(pose, "the pose is remembered");
  assert.deepEqual(pose!.position, [10, 20, 30]);
  assert.deepEqual(pose!.target, [1, 2, 3]);
  assert.equal(heard.length, 1, "one navigate event");
  assert.deepEqual(heard[0], {
    pos: { x: 10, y: 20, z: 30 },
    lookAt: { x: 1, y: 2, z: 3 },
  });
});

test("flyThere without a window does not throw and still remembers the pose", () => {
  resetCameraOwnershipForTests();
  forgetCameraPose();
  assert.doesNotThrow(() => flyThere({ x: 5, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }));
  assert.equal(cameraOwner(), "cinematic");
  assert.deepEqual(recallCameraPose()!.position, [5, 0, 0]);
});

/* ---------------- sceneOpen ---------------- */

test("sceneOpen is true only while the scene has set window.__cosmosCamera", async () => {
  assert.equal(sceneOpen(), false, "no window, no scene");
  await withWindow((page) => {
    assert.equal(sceneOpen(), false, "a window without a scene is closed");
    (page as unknown as { __cosmosCamera?: unknown }).__cosmosCamera = {};
    assert.equal(sceneOpen(), true, "the mounted scene is open");
    delete (page as unknown as { __cosmosCamera?: unknown }).__cosmosCamera;
    assert.equal(sceneOpen(), false, "unmounted again");
  });
});

/* ---------------- visitSector ---------------- */

test("visitSector stands 60 before the landmark, inside the region", async () => {
  resetCameraOwnershipForTests();
  forgetCameraPose();
  const sector = sectorAt({ x: 0, y: 0, z: 0 });
  await withWindow(() => visitSector(sector));
  const pose = recallCameraPose()!;
  const [x, y, z] = pose.position;
  const d = Math.hypot(
    x - sector.landmark.x,
    y - sector.landmark.y,
    z - sector.landmark.z,
  );
  assert.ok(Math.abs(d - 60) < 1e-6, "sixty from the landmark");
  assert.deepEqual(pose.target, [
    sector.landmark.x,
    sector.landmark.y,
    sector.landmark.z,
  ]);
  assert.deepEqual(sectorKeyAt({ x, y, z }), sector.key, "inside its own region");
});

test("visitSector comes in from the region's centre when the stand-off leaves it", async () => {
  resetCameraOwnershipForTests();
  forgetCameraPose();
  // A region away from the origin: its box is [200, 600) on x, so a landmark
  // near its inner edge stands off towards the origin and crosses into the
  // neighbouring region. The fallback must come in from the centre instead.
  const sector: Sector = {
    ...sectorAt({ x: 1, y: 0, z: 0 }),
    key: { x: 1, y: 0, z: 0 },
    center: { x: SECTOR_SIZE, y: 0, z: 0 },
    landmark: { x: SECTOR_SIZE / 2 + 40, y: 0, z: 0 },
  };
  // The plain stand-off would land at x = 180, outside the region.
  assert.deepEqual(sectorKeyAt({ x: 180, y: 0, z: 0 }), { x: 0, y: 0, z: 0 });
  await withWindow(() => visitSector(sector));
  const [x, y, z] = recallCameraPose()!.position;
  assert.deepEqual(sectorKeyAt({ x, y, z }), sector.key, "still inside the region");
  const d = Math.hypot(x - sector.landmark.x, y, z);
  assert.ok(Math.abs(d - 60) < 1e-6, "sixty from the landmark");
  assert.ok(x > sector.landmark.x, "approached from the centre side");
});

test("visitSector lands inside its own region for every region around home", async () => {
  resetCameraOwnershipForTests();
  forgetCameraPose();
  const sectors = sectorsAround({ x: 0, y: 0, z: 0 }, 2);
  assert.ok(sectors.length > 100, "a good sweep of regions");
  for (const sector of sectors) {
    await withWindow(() => visitSector(sector));
    const [x, y, z] = recallCameraPose()!.position;
    assert.deepEqual(
      sectorKeyAt({ x, y, z }),
      sector.key,
      `arrival inside ${sector.id}`,
    );
  }
});

/* ---------------- RegionList ---------------- */

test("RegionList says '1 region found' for a single region", () => {
  const d = makeDiscovery();
  d.visit(null, { x: 0, y: 0, z: 0 }, "test");
  const html = renderToStaticMarkup(<RegionList regions={d} go={() => {}} />);
  assert.match(html, /1 region found/);
  assert.doesNotMatch(html, /1 regions found/);
});

test("RegionList calls onGone after a flight when the scene is closed", async () => {
  const d = makeDiscovery();
  d.visit(null, { x: 0, y: 0, z: 0 }, "test");
  let gone = 0;
  const el = callComponent(RegionList, {
    regions: d,
    go: () => {},
    onGone: () => {
      gone += 1;
    },
  });
  if (!el) return;
  const fly = buttons(el).find((b) => text(b.props.children).startsWith("Fly to "));
  assert.ok(fly, "a region button is there");
  press(fly!);
  assert.equal(gone, 1, "closed the panel because no scene heard the flight");
});

test("RegionList leaves the panel open when the scene is mounted", async () => {
  const d = makeDiscovery();
  d.visit(null, { x: 0, y: 0, z: 0 }, "test");
  let gone = 0;
  const el = callComponent(RegionList, {
    regions: d,
    go: () => {},
    onGone: () => {
      gone += 1;
    },
  });
  if (!el) return;
  const fly = buttons(el).find((b) => text(b.props.children).startsWith("Fly to "));
  await withWindow((page) => {
    (page as unknown as { __cosmosCamera?: unknown }).__cosmosCamera = {};
    press(fly!);
  });
  assert.equal(gone, 0, "the scene heard it, so the panel stays");
});

/* ---------------- MotionPanel ---------------- */

test("Camera home flies home and closes the panel when the scene is closed", async () => {
  resetCameraOwnershipForTests();
  forgetCameraPose();
  let closed = 0;
  const el = callComponent(MotionPanel, {
    store: motionStore(),
    onClose: () => {
      closed += 1;
    },
  });
  if (!el) return;
  const home = buttons(el).find((b) => text(b.props.children) === "Camera home");
  assert.ok(home, "the Camera home button is there");
  press(home!);
  assert.equal(closed, 1, "closed because no scene heard the flight");
  assert.equal(cameraOwner(), "cinematic");
  assert.deepEqual(recallCameraPose()!.position, [0, 0, 6.8]);
});

test("Camera home leaves the panel open when the scene is mounted", async () => {
  resetCameraOwnershipForTests();
  forgetCameraPose();
  let closed = 0;
  const el = callComponent(MotionPanel, {
    store: motionStore(),
    onClose: () => {
      closed += 1;
    },
  });
  if (!el) return;
  const home = buttons(el).find((b) => text(b.props.children) === "Camera home");
  await withWindow((page) => {
    (page as unknown as { __cosmosCamera?: unknown }).__cosmosCamera = {};
    press(home!);
  });
  assert.equal(closed, 0, "the scene heard it, so the panel stays");
});
