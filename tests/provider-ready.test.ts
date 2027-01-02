/**
 * LÉLU — STARTUP WORK STARTS WHEN THE BRAIN IS READY, EVEN IF IT WAS READY FIRST
 *
 * CATEGORY: unit. markPerf() fires `lelu:provider-ready` once. Measured
 * 2027-01-02: it fired at 0.9 s, before the interface listened, so the send
 * engine waited out a 6.4 s fallback and a first message stayed invisible.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { onProviderReady } from "../src/core/runtime/providerReady";

function browser(ready: boolean) {
  const target = new EventTarget();
  const window = Object.assign(target, {
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id: number) => clearTimeout(id),
    performance: { getEntriesByName: (name: string) => (ready && name === "lelu:PROVIDER_READY" ? [{}] : []) },
  });
  (globalThis as { window?: unknown }).window = window;
  return window;
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("ready before anyone listened: runs at once, not after the fallback", async () => {
  browser(true);
  let runs = 0;
  onProviderReady(() => (runs += 1), 60_000);
  assert.equal(runs, 0, "never inside the caller's own effect");
  await wait(20);
  assert.equal(runs, 1);
});

test("ready later: runs on the event, once, and the fallback is dropped", async () => {
  const window = browser(false);
  let runs = 0;
  onProviderReady(() => (runs += 1), 40);
  await wait(10);
  assert.equal(runs, 0);
  window.dispatchEvent(new Event("lelu:provider-ready"));
  window.dispatchEvent(new Event("lelu:provider-ready"));
  await wait(60);
  assert.equal(runs, 1);
});

test("never ready: the fallback runs it; cancelled: nothing does", async () => {
  const window = browser(false);
  let runs = 0;
  onProviderReady(() => (runs += 1), 20);
  const cancel = onProviderReady(() => (runs += 100), 20);
  cancel();
  await wait(50);
  window.dispatchEvent(new Event("lelu:provider-ready"));
  assert.equal(runs, 1);
});
