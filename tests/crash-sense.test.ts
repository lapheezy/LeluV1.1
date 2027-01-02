/**
 * LÉLU feels a crash coming and acts before it happens (Heru, 2027-01-02).
 * The rules run on a fake clock; the process guard is proven on a real server process.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { CALM_MS, CrashSense, LIMITS, START_GRACE_MS, TICK_MS, judge, type CrashReading, type CrashSenseHost, type CrashSessionMarker } from "../src/core/sentinel/CrashSense.ts";
import { CrashGuard, FAULT_LIMIT } from "../plugins/crashGuard.ts";
import { getPerformance, holdLight, releaseLight, setPerformanceMode } from "../src/core/performance/PerformanceMode.ts";
import { isGraphicsContextLost, markGraphicsContextLost, markGraphicsContextRestored, resetGraphicsContextSignal } from "../src/core/sentinel/graphicsContextSignal.ts";
import { readFileSync } from "node:fs";

test("a lost graphics context is sensed even after the render loop stops publishing stats", () => {
  resetGraphicsContextSignal();
  assert.equal(isGraphicsContextLost(), false);
  markGraphicsContextLost();
  assert.equal(isGraphicsContextLost(), true);
  markGraphicsContextLost();
  markGraphicsContextRestored();
  assert.equal(isGraphicsContextLost(), true, "one of two lost surfaces is still lost");
  markGraphicsContextRestored();
  assert.equal(isGraphicsContextLost(), false);
  const guard = readFileSync(new URL("../src/app/scene/genesis/render/RenderContextGuard.tsx", import.meta.url), "utf8");
  const host = readFileSync(new URL("../src/core/sentinel/crashSenseBrowser.ts", import.meta.url), "utf8");
  assert.match(guard, /markGraphicsContextLost\(\)/);
  assert.match(guard, /markGraphicsContextRestored\(\)/);
  assert.match(host, /isGraphicsContextLost\(\)/);
});

const GB = 1024 ** 3;
const quiet = { heapUsed: 0.2 * GB, heapLimit: 2 * GB, gpuObjects: 200, domNodes: 2000, fps: 58, calls: 4, failedCalls: 0, errors: 0, contextLost: false };

function rig(marker: CrashSessionMarker | null = null) {
  let now = 1_000_000;
  let light = false;
  let visible = true;
  const sent: string[] = [];
  const state = { ...quiet } as Omit<CrashReading, "at" | "lagMs">;
  let saved = marker;
  const host: CrashSenseHost = {
    now: () => now,
    visible: () => visible,
    read: () => ({ ...state }),
    loadMarker: () => saved,
    saveMarker: (m) => void (saved = m),
    goLight: () => (light ? [] : ((light = true), ["light"])),
    goBack: () => (light ? ((light = false), ["usual"]) : []),
    warn: (title) => void sent.push(title),
  };
  const sense = new CrashSense(host);
  const run = (ms: number, each?: () => void) => {
    for (let t = 0; t < ms; t += TICK_MS) {
      now += TICK_MS;
      each?.();
      sense.tick();
    }
  };
  return { sense, state, sent, run, jump: (ms: number) => void (now += ms), isLight: () => light, hide: (v: boolean) => { visible = !v; sense.visibility(!v); }, marker: () => saved };
}

test("a quiet app is never warned about", () => {
  const r = rig();
  r.run(120_000);
  assert.deepEqual(r.sent, []);
  assert.equal(r.sense.snapshot().level, "calm");
});

test("memory that climbs steadily is caught while most of it is still free", () => {
  const r = rig();
  let freed = 0;
  r.sense.onRelief("pictures", () => void (freed += 1));
  r.run(START_GRACE_MS);
  r.run(40_000, () => void (r.state.heapUsed = (r.state.heapUsed ?? 0) + 0.05 * GB));
  const first = r.sense.snapshot().events[0];
  assert.equal(first.findings[0].sign, "memory");
  assert.match(first.findings[0].detail, /climbing: full in about \d+ s/);
  const used = Number(/^(\d+) MB/.exec(first.findings[0].detail)![1]);
  assert.ok(used < LIMITS.heapStrained * 2048, `warned at ${used} MB, before the ${LIMITS.heapStrained} line`);
  assert.equal(freed > 0, true);
  assert.equal(r.isLight(), true);
});

test("the ordinary sawtooth of garbage collection is not a leak", () => {
  const r = rig();
  let i = 0;
  r.run(120_000, () => void (r.state.heapUsed = (0.3 + 0.08 * (i++ % 4)) * GB));
  assert.deepEqual(r.sent, []);
});

test("slow frames make her draw lighter, and she goes back when it is calm", () => {
  const r = rig();
  r.run(START_GRACE_MS);
  r.state.fps = 6;
  r.run(TICK_MS * LIMITS.fpsSamples);
  assert.equal(r.isLight(), true);
  assert.deepEqual(r.sent, ["I feel a strain"]);
  r.state.fps = null; // lightweight: the world no longer paints
  r.run(CALM_MS + TICK_MS * 2);
  assert.equal(r.isLight(), false);
  assert.equal(r.sent.at(-1), "I am steady again");
  // The same strain again: longer calm is asked for, so the picture does not flicker.
  r.state.fps = 6;
  r.run(TICK_MS * LIMITS.fpsSamples);
  r.state.fps = null;
  r.run(CALM_MS + TICK_MS * 2);
  assert.equal(r.isLight(), true);
});

test("a frozen screen is noticed; a phone left in a pocket is not", () => {
  const r = rig();
  r.run(START_GRACE_MS);
  r.jump(5_000);
  r.run(TICK_MS);
  assert.equal(r.sense.snapshot().events[0].findings[0].sign, "freeze");
  assert.equal(r.sense.snapshot().events[0].level, "critical");
  const p = rig();
  p.run(START_GRACE_MS);
  p.hide(true);
  p.jump(600_000);
  p.hide(false);
  p.run(20_000);
  assert.deepEqual(p.sent, []);
});

test("failing server calls are said once, and a few failures are not", () => {
  const r = rig();
  Object.assign(r.state, { calls: 10, failedCalls: 2 });
  r.run(20_000);
  assert.deepEqual(r.sent, []);
  Object.assign(r.state, { calls: 8, failedCalls: 7 });
  r.run(20_000);
  assert.deepEqual(r.sent, ["I feel a strain"]);
  assert.equal(r.isLight(), false, "drawing lighter does not help a server");
});

test("a session that died makes the next one start light; one that closed does not", () => {
  const died = rig({ startedAt: 1, lastBeat: 2, clean: false, level: "strained" });
  assert.equal(died.sense.begin()?.kind, "safe-start");
  assert.equal(died.isLight(), true);
  const closed = rig({ startedAt: 1, lastBeat: 2, clean: true, level: "calm" });
  assert.equal(closed.sense.begin(), null);
  closed.hide(true);
  assert.equal(closed.marker()?.clean, true);
});

test("a cache that fails to empty does not stop the others", () => {
  const r = rig();
  let freed = 0;
  r.sense.onRelief("broken", () => { throw new Error("no"); });
  r.sense.onRelief("good", () => void (freed += 1));
  r.state.contextLost = true;
  r.run(TICK_MS);
  assert.equal(freed, 1);
  assert.deepEqual(r.sense.snapshot().events[0].actions, ["light", "could not free broken", "freed good"]);
});

test("without a heap number (Safari) nothing is invented; graphics objects stand in", () => {
  const at = { ...quiet, at: 0, lagMs: 0, heapUsed: null, heapLimit: null };
  assert.equal(judge([at], 0).level, "calm");
  assert.equal(judge([{ ...at, gpuObjects: LIMITS.gpuObjectsCritical }], 0).level, "critical");
});

test("the lighter mode is a loan: the owner's choice comes back and is never overwritten", () => {
  setPerformanceMode("full", "owner", "mine");
  holdLight("strain");
  assert.equal(getPerformance().mode, "light");
  assert.equal(releaseLight(), true);
  assert.deepEqual([getPerformance().mode, getPerformance().by], ["full", "owner"]);
  holdLight("strain");
  setPerformanceMode("auto", "owner", "changed my mind");
  assert.equal(releaseLight(), false);
  assert.equal(getPerformance().mode, "auto");
});

test("the server guard contains faults, frees memory early and only restarts a process that keeps failing", () => {
  let heap = 0.3;
  const restarts: string[] = [];
  const guard = new CrashGuard({ now: () => 5, heapShare: () => heap, loopLagMs: () => 0, log: () => undefined, restart: (why) => void restarts.push(why) });
  let freed = 0;
  guard.onRelief(() => void (freed += 1));
  assert.equal(guard.tick(), "calm");
  heap = 0.8;
  assert.equal(guard.tick(), "strained");
  assert.equal(freed, 1);
  for (let i = 1; i < FAULT_LIMIT; i += 1) assert.equal(guard.fault("test", new Error("x")), true);
  assert.deepEqual(restarts, []);
  assert.equal(guard.fault("test", new Error("x")), false);
  guard.fault("test", new Error("x"));
  assert.equal(restarts.length, 1);
});

test("a real process survives an unhandled rejection with the guard, and dies without it", async () => {
  const run = (guarded: boolean) =>
    new Promise<{ code: number | null; out: string }>((resolve) => {
      const code = `${guarded ? `const { installCrashGuard } = await import("./plugins/crashGuard.ts"); installCrashGuard(() => process.exit(9));` : ""}
        Promise.reject(new Error("nobody caught this")); setTimeout(() => { console.log("STILL HERE"); process.exit(0); }, 300);`;
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], { stdio: ["ignore", "pipe", "ignore"] });
      let out = "";
      child.stdout.on("data", (d) => void (out += d));
      child.on("close", (exit) => resolve({ code: exit, out }));
    });
  const [bare, guarded] = await Promise.all([run(false), run(true)]);
  assert.notEqual(bare.code, 0);
  assert.doesNotMatch(bare.out, /STILL HERE/);
  assert.equal(guarded.code, 0);
  assert.match(guarded.out, /STILL HERE/);
});
