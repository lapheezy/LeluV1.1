/**
 * ==========================================================
 * LÉLU — ONE PRESENCE (Step 3)
 *
 * She is one persistent presence: one LeluCharacter (one canvas),
 * positioned by the existing space planner, the home's hero spot,
 * or your hand — never a window, never re-mounted per screen.
 * The placement rules are pure and tested here; the live canvas
 * continuity is measured in docs/acceptance/avatar-step-3.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { blocksSomething, choosePlace, edgeRest, visiblePart } from "../src/app/scene/genesis/avatar/presencePlacement";
import type { SpaceLayout } from "../src/app/scene/genesis/avatar/spatialPresence";

const space = (over: Partial<SpaceLayout> = {}): SpaceLayout => ({
  viewport: { width: 1440, height: 900 },
  safe: { top: 0, right: 0, bottom: 0, left: 0 },
  chat: null,
  panels: [],
  composer: null,
  controls: [],
  reducedMotion: false,
  ...over,
});
const box = (left: number, top: number, width = 200, height = 300) => ({ left, top, width, height });
const plan = (hidden: boolean) => ({ hidden, rect: box(1000, 100) });

test("placement order: world, your spot, the hero spot, the planner, an edge", () => {
  const hero = box(500, 40, 400, 330);
  assert.equal(choosePlace({ inWorld: true, placed: null, onHome: true, hero, plan: plan(false), space: space(), compact: false }).place, "world");
  assert.equal(choosePlace({ inWorld: false, placed: box(50, 50), onHome: true, hero, plan: plan(false), space: space(), compact: false }).place, "placed");
  assert.deepEqual(choosePlace({ inWorld: false, placed: null, onHome: true, hero, plan: plan(false), space: space(), compact: false }), { place: "hero", target: hero });
  assert.equal(choosePlace({ inWorld: false, placed: null, onHome: false, hero: null, plan: plan(false), space: space(), compact: false }).place, "planned");
  assert.equal(choosePlace({ inWorld: false, placed: null, onHome: false, hero: null, plan: plan(true), space: space(), compact: false }).place, "edge");
});

test("a full-screen surface (the standalone Neural Map) sends her away, over every other rule", () => {
  const hero = box(500, 40, 400, 330);
  for (const input of [
    { inWorld: false, placed: box(50, 50), onHome: true, hero, plan: plan(false) },
    { inWorld: false, placed: null, onHome: true, hero, plan: plan(false) },
    { inWorld: false, placed: null, onHome: false, hero: null, plan: plan(true) },
  ]) {
    assert.equal(choosePlace({ ...input, space: space(), compact: false, covered: true }).place, "away");
    // Without the surface, the same input keeps its normal place.
    assert.notEqual(choosePlace({ ...input, space: space(), compact: false, covered: false }).place, "away");
  }
  // The marker is on the standalone map only, not on the map embedded in a composition region.
  const view = readFileSync("src/app/scene/genesis/neural/NeuralMapView.tsx", "utf8");
  assert.match(view, /data-lelu-covers-screen=\{embedded \? undefined : ""\}/);
  const companion = readFileSync("src/app/scene/genesis/avatar/LeluCompanion.tsx", "utf8");
  assert.match(companion, /usePresent\("\[data-lelu-covers-screen\]"\)/);
  assert.match(companion, /place === "away" \? "none"/, "away takes no touches");
});

test("where you put her is kept until it would cover the composer or a control", () => {
  const composer = box(0, 800, 1440, 100);
  const s = space({ composer });
  assert.equal(choosePlace({ inWorld: false, placed: box(600, 700), onHome: false, hero: null, plan: plan(false), space: s, compact: false }).place, "planned", "over the composer: she steps aside");
  assert.equal(blocksSomething(box(600, 700), s), true);
  assert.equal(blocksSomething(box(600, 100), s), false);
});

test("when nothing fits she rests small at the least obstructive edge — not hidden, not over a control", () => {
  // A phone with a full-screen sheet: composer at the bottom, header controls at the top right.
  const s = space({
    viewport: { width: 390, height: 844 },
    chat: box(0, 0, 390, 844),
    composer: box(0, 760, 390, 84),
    controls: [box(300, 0, 90, 60), box(0, 0, 60, 60)],
  });
  const rest = edgeRest(s, true);
  assert.equal(blocksSomething(rest, s, 0), false, "covers neither the composer nor a control");
  assert.ok(rest.width <= 80 && rest.height <= 110, "small");
  assert.ok(rest.left + rest.width <= 390 && rest.left >= 0, "inside the screen");
});

test("one presence: one LeluCharacter, no portals, no window chrome", () => {
  const src = readFileSync("src/app/scene/genesis/avatar/LeluCompanion.tsx", "utf8");
  assert.equal((src.match(/<LeluCharacter\b/g) ?? []).length, 1, "exactly one character in the presence");
  assert.doesNotMatch(src, /createPortal/, "no per-screen portals that re-mount her");
  assert.doesNotMatch(src, /lelu-companion-bar|lelu-companion-resize|nwse-resize/, "no title bar, no resize grip");
  assert.match(src, /transform: `translate3d\(/, "moved by transform, not by re-mounting");
  const scene = readFileSync("src/app/scene/genesis/GenesisScene.tsx", "utf8");
  assert.equal((scene.match(/<LeluCompanion \/>/g) ?? []).length, 1, "mounted once, at app level");
});

test("dropped on a control, she settles in the nearest free spot instead", async () => {
  const { nearestFree, blocksSomething: blocks } = await import("../src/app/scene/genesis/avatar/presencePlacement");
  const s = space({ viewport: { width: 844, height: 390 }, controls: [box(80, 60, 300, 120)] });
  const drop = box(100, 80, 200, 200);
  assert.equal(blocks(drop, s), true);
  const spot = nearestFree(drop, s)!;
  assert.ok(spot, "a free spot exists");
  assert.equal(blocks(spot, s), false);
  assert.ok(Math.hypot(spot.left - drop.left, spot.top - drop.top) < 300, "near where she was dropped");
  const full = space({ viewport: { width: 400, height: 400 }, controls: [box(0, 0, 400, 400)] });
  assert.equal(nearestFree(drop, full), null, "nowhere free: she keeps her own place");
});

test("a field scrolled out of its window is not in her way; a half-shown one is, by the half that shows", () => {
  const settings = box(700, 100, 600, 500);
  assert.equal(visiblePart(box(720, 700, 200, 40), settings), null);
  assert.deepEqual(visiblePart(box(720, 580, 200, 40), settings), box(720, 580, 200, 20));
});

test("chat and Settings side by side: she covers neither window, nor the sign-in boxes", async () => {
  const { planPresence } = await import("../src/app/scene/genesis/avatar/spatialPresence");
  const intent = { mode: "companion" as const, chatOpen: true, workspaceOpen: true, demonstrating: false, speaking: false, listening: false, interacting: false, toolActive: false };
  // As the Workspace Steward tiles them at 1440x900.
  const chat = box(96, 64, 625, 666);
  const settings = box(731, 64, 695, 666);
  const fields = [box(760, 250, 640, 44), box(760, 305, 640, 44), box(760, 360, 120, 44)];
  const s = space({ chat, panels: [settings], controls: fields });
  const plan = planPresence(s, intent);
  assert.equal(plan.hidden, true, "beside the conversation is on Settings, so it is refused");
  const { place, target } = choosePlace({ inWorld: false, placed: null, onHome: false, hero: null, plan, space: s, compact: false });
  assert.equal(place, "edge");
  assert.equal(blocksSomething(target, space({ controls: [chat, settings] }), 0), false, "she rests in the strip beside them");
  // Alone, Settings' fields still count: where you drop her on them she does not stay.
  assert.notEqual(choosePlace({ inWorld: false, placed: box(780, 240), onHome: false, hero: null, plan, space: s, compact: false }).place, "placed");
});

test("resting at an edge she stays put while a window scrolls beside her, and moves only when something needs the spot", () => {
  const base = space({ panels: [box(716, 70, 700, 740)] });
  const first = edgeRest(base, false);
  // Something elsewhere changes: another edge may now score better, hers is still free.
  const elsewhere = { ...base, chat: box(first.left - 300, 70, 310, 740) };
  assert.deepEqual(edgeRest(elsewhere, false, first), first);
  const needed = { ...base, controls: [first] };
  assert.notDeepEqual(edgeRest(needed, false, first), first);
  // A spot from another screen size is not a spot any more.
  assert.deepEqual(edgeRest(base, false, box(3, 3, 120, 170)), first);
});
