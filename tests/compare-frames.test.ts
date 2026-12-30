// tests/compare-frames.test.ts
import { strict as assert } from 'node:assert/strict';
import { test } from 'node:test';
import { compareFrames, verdict } from '../src/core/cosmos/visual/compareFrames';
import type { Box, Frame } from '../src/core/cosmos/visual/compareFrames';

function createFrame(width: number, height: number, fill = 0): Frame {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill;
    data[i + 1] = fill;
    data[i + 2] = fill;
    data[i + 3] = 255;
  }
  return { width, height, data };
}

function setPixel(frame: Frame, x: number, y: number, r: number, g: number, b: number): void {
  const idx = (y * frame.width + x) * 4;
  frame.data[idx] = r;
  frame.data[idx + 1] = g;
  frame.data[idx + 2] = b;
}

test('equal frames', () => {
  const f1 = createFrame(10, 10, 100);
  const f2 = createFrame(10, 10, 100);
  const diff = compareFrames(f1, f2);
  assert.equal(diff.same, true);
  assert.equal(diff.changed, 0);
  assert.equal(diff.compared, 100);
  assert.equal(diff.ratio, 0);
  assert.equal(diff.box, null);
  assert.deepEqual(diff.regions, []);
  assert.equal(diff.largest, 0);
  assert.ok(typeof diff.reason === 'string' && diff.reason.length > 0);
  assert.equal(verdict(diff), 'unchanged');
});

test('tolerance boundary', () => {
  const f1 = createFrame(4, 4, 100);
  const f2 = createFrame(4, 4, 112); // difference exactly 12
  assert.equal(compareFrames(f1, f2).same, true);
  const f3 = createFrame(4, 4, 113); // difference 13
  const diff = compareFrames(f1, f3);
  assert.equal(diff.same, false);
  assert.equal(diff.changed, 16);
  assert.equal(diff.largest, 13);
  assert.equal(compareFrames(f1, f3, { tolerance: 13 }).same, true);
});

test('alpha ignored', () => {
  const f1 = createFrame(10, 10, 100);
  const f2 = createFrame(10, 10, 100);
  f2.data[3] = 50;
  assert.equal(compareFrames(f1, f2).same, true);
});

test('ignore boxes skip pixels entirely', () => {
  const f1 = createFrame(20, 20, 0);
  const f2 = createFrame(20, 20, 0);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) setPixel(f2, x, y, 255, 255, 255);
  const ignore: Box[] = [{ x: 0, y: 0, width: 10, height: 20 }];
  const diff = compareFrames(f1, f2, { ignore });
  assert.equal(diff.compared, 200);
  assert.equal(diff.changed, 200);
  assert.deepEqual(diff.box, { x: 10, y: 0, width: 10, height: 20 });
  // everything ignored -> nothing compared
  const all = compareFrames(f1, f2, { ignore: [{ x: 0, y: 0, width: 20, height: 20 }] });
  assert.equal(all.compared, 0);
  assert.equal(all.changed, 0);
  assert.equal(all.ratio, 0);
  assert.equal(all.box, null);
  assert.equal(verdict(all), 'unchanged');
});

test('box and regions are the smallest box around changed pixels', () => {
  const f1 = createFrame(100, 100, 0);
  const f2 = createFrame(100, 100, 0);
  for (let y = 50; y < 70; y++)
    for (let x = 60; x < 90; x++) setPixel(f2, x, y, 255, 0, 0);
  const diff = compareFrames(f1, f2);
  assert.deepEqual(diff.box, { x: 60, y: 50, width: 30, height: 20 });
  assert.equal(diff.regions.length, 1);
  assert.deepEqual(diff.regions[0], { x: 60, y: 50, width: 30, height: 20 });
  assert.equal(diff.changed, 600);
  assert.equal(diff.compared, 10000);
  assert.equal(diff.ratio, 0.06);
  assert.equal(diff.largest, 255);
});

test('regions join diagonally and sort biggest first', () => {
  const f1 = createFrame(64, 64, 0);
  const f2 = createFrame(64, 64, 0);
  // two pixels in diagonally touching cells -> one region
  setPixel(f2, 1, 1, 255, 255, 255);
  setPixel(f2, 17, 17, 255, 255, 255);
  const joined = compareFrames(f1, f2);
  assert.equal(joined.regions.length, 1);
  assert.deepEqual(joined.regions[0], { x: 1, y: 1, width: 17, height: 17 });

  // a far away block -> second region, sorted by area
  for (let y = 56; y < 64; y++) for (let x = 40; x < 52; x++) setPixel(f2, x, y, 255, 255, 255);
  const two = compareFrames(f1, f2);
  assert.equal(two.regions.length, 2);
  assert.deepEqual(two.regions[0], { x: 1, y: 1, width: 17, height: 17 });
  assert.deepEqual(two.regions[1], { x: 40, y: 56, width: 12, height: 8 });
  assert.deepEqual(two.box, { x: 1, y: 1, width: 51, height: 63 });
});

test('size mismatch and short data are not compared', () => {
  const a = createFrame(10, 10, 0);
  const b = createFrame(12, 10, 0);
  const size = compareFrames(a, b);
  assert.equal(size.same, false);
  assert.equal(size.compared, 0);
  assert.equal(size.box, null);
  assert.deepEqual(size.regions, []);
  assert.ok(size.reason.length > 0);
  assert.equal(verdict(size), 'changed');

  const short: Frame = { width: 10, height: 10, data: new Uint8Array(10) };
  const bad = compareFrames(a, short);
  assert.equal(bad.same, false);
  assert.equal(bad.compared, 0);
  assert.equal(bad.box, null);
  assert.ok(bad.reason.length > 0);
  assert.equal(verdict(bad), 'changed');
});

test('verdict thresholds', () => {
  const f1 = createFrame(100, 100, 0);
  const f2 = createFrame(100, 100, 0);
  setPixel(f2, 5, 5, 255, 255, 255); // 1 of 10000 = 0.0001
  const diff = compareFrames(f1, f2);
  assert.equal(verdict(diff), 'small change');
  assert.equal(verdict(diff, 0.0001), 'small change');
  assert.equal(verdict(diff, 0.00005), 'changed');
  assert.equal(verdict(diff, 0), 'changed');
});

test('1920x1080 is fast', () => {
  const f1 = createFrame(1920, 1080, 10);
  const f2 = createFrame(1920, 1080, 10);
  for (let y = 100; y < 140; y++) for (let x = 200; x < 260; x++) setPixel(f2, x, y, 200, 30, 30);
  const start = Date.now();
  const diff = compareFrames(f1, f2, { ignore: [{ x: 0, y: 0, width: 100, height: 100 }] });
  const ms = Date.now() - start;
  assert.equal(diff.changed, 2400);
  assert.equal(diff.compared, 1920 * 1080 - 10000);
  assert.ok(ms < 500, `took ${ms}ms`);
});
