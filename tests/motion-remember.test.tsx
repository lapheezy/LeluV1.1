import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mount } from "./support/fiberStage";
import { withWindow } from "./support/pageWindow";
import { MotionStore } from "../src/core/cosmos/motion/MotionStore";
import {
  FOLLOW_KEY,
  followBody,
  followedBody,
  followedDistance,
  keepFollow,
} from "../src/core/cosmos/motion/follow";
import MotionFollow from "../src/app/scene/genesis/cosmos/MotionFollow";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";

function makeKv(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  const writes: string[] = [];
  return {
    writes,
    map,
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      writes.push(`${key}=${value}`);
      map.set(key, value);
    },
  };
}

function freshStore(): MotionStore {
  return new MotionStore({ storage: null, now: () => 0 });
}

test("every real change is written under FOLLOW_KEY, and nothing else is", () => {
  const kv = makeKv();
  keepFollow(kv);
  assert.equal(kv.writes.length, 0, "attaching alone writes nothing");

  followBody("core", 12);
  assert.equal(kv.writes.length, 1);
  assert.equal(kv.writes[0], `${FOLLOW_KEY}=${JSON.stringify({ id: "core", distance: 12 })}`);

  // The same wish again changes nothing, so nothing is written.
  followBody("core", 12);
  assert.equal(kv.writes.length, 1);

  // A new distance is a real change.
  followBody("core", 20);
  assert.equal(kv.writes.length, 2);
  assert.equal(kv.writes[1], `${FOLLOW_KEY}=${JSON.stringify({ id: "core", distance: 20 })}`);

  // Stopping is a real change too.
  followBody(null);
  assert.equal(kv.writes.length, 3);
  assert.equal(kv.writes[2], `${FOLLOW_KEY}=${JSON.stringify({ id: null, distance: null })}`);

  // Clearing when nothing is followed writes nothing.
  followBody(null);
  assert.equal(kv.writes.length, 3);

  keepFollow(null);
  followBody(null);
});

test("keepFollow reads a saved body and its distance back", () => {
  const kv = makeKv({ [FOLLOW_KEY]: JSON.stringify({ id: "ship", distance: 30 }) });
  keepFollow(kv);
  assert.equal(followedBody(), "ship");
  assert.equal(followedDistance(), 30);
  keepFollow(null);
  followBody(null);
});

test("a saved distance that is not a finite number over zero is dropped", () => {
  for (const bad of [0, -5, "12", null, undefined, 1e999]) {
    const kv = makeKv({ [FOLLOW_KEY]: JSON.stringify({ id: "ship", distance: bad }) });
    keepFollow(kv);
    assert.equal(followedBody(), "ship", `id kept for ${String(bad)}`);
    assert.equal(followedDistance(), null, `distance dropped for ${String(bad)}`);
    keepFollow(null);
    followBody(null);
  }
});

test("damaged data, a missing entry and a throwing store never throw", () => {
  for (const raw of ["", "{", "null", "42", '"ship"', "[]", JSON.stringify({ id: "" }), JSON.stringify({ id: 7 })]) {
    const kv = makeKv({ [FOLLOW_KEY]: raw });
    keepFollow(kv);
    assert.equal(followedBody(), null, `nothing followed from ${raw}`);
    keepFollow(null);
    followBody(null);
  }

  // A missing entry.
  keepFollow(makeKv());
  assert.equal(followedBody(), null);
  keepFollow(null);

  // A store that throws on both calls.
  const angry = {
    getItem(): string | null {
      throw new Error("no reading");
    },
    setItem(): void {
      throw new Error("no writing");
    },
  };
  keepFollow(angry);
  followBody("core", 9);
  assert.equal(followedBody(), "core");
  followBody(null);
  keepFollow(null);
  followBody(null);
});

test("keepFollow(null) stops the writing", () => {
  const kv = makeKv();
  keepFollow(kv);
  followBody("core", 5);
  assert.equal(kv.writes.length, 1);
  keepFollow(null);
  followBody("other", 7);
  followBody(null);
  assert.equal(kv.writes.length, 1);
  followBody(null);
});

test("the scene picks the saved body up on mount, and no frame touches it", async () => {
  await withWindow(async (page) => {
    const kv = makeKv({ [FOLLOW_KEY]: JSON.stringify({ id: "ship", distance: 25 }) });
    (page as unknown as { localStorage?: unknown }).localStorage = kv;
    followBody(null);
    const store = freshStore();
    store.body("ship", { x: 0, y: 0, z: 0 });

    const stage = await mount(<MotionFollow store={store} />);
    assert.equal(followedBody(), "ship");
    assert.equal(followedDistance(), 25);
    const afterMount = kv.writes.length;

    await stage.frames(5, 0.1);
    assert.equal(kv.writes.length, afterMount, "frames write nothing");
    assert.equal(followedBody(), "ship");

    await stage.unmount();
    keepFollow(null);
    followBody(null);
  });
});

test("without a window the scene still mounts and follows nothing new", async () => {
  followBody(null);
  const store = freshStore();
  store.body("ship", { x: 0, y: 0, z: 0 });
  const stage = await mount(<MotionFollow store={store} />);
  assert.equal(followedBody(), null);
  await stage.frames(2, 0.1);
  await stage.unmount();
  keepFollow(null);
  followBody(null);
});

test("the panel leaves 96 px at the bottom and 12 px on the other sides", () => {
  const store = freshStore();
  const html = renderToStaticMarkup(<MotionPanel store={store} />);
  assert.match(html, /padding:\s*12px/);
  assert.match(html, /padding-bottom:\s*96px/);
});
