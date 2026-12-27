import assert from 'node:assert/strict';
import test from 'node:test';
import type { Vec3 } from '../src/core/motion/kinematics';
import {
  SECTOR_SIZE,
  sectorKeyAt,
  sectorAt,
  sectorsAround,
  sectorPath,
  parseSectorId,
} from '../src/core/cosmos/space/Sectors.ts';

function vec(x: number, y: number, z: number): Vec3 {
  return { x, y, z } as Vec3;
}

test('sectorKeyAt basic', () => {
  assert.deepEqual(sectorKeyAt(vec(0, 0, 0)), { x: 0, y: 0, z: 0 });
  assert.deepEqual(sectorKeyAt(vec(199, 0, 0)), { x: 0, y: 0, z: 0 });
  assert.deepEqual(sectorKeyAt(vec(200, 0, 0)), { x: 1, y: 0, z: 0 });
  // a point exactly on a border belongs to the higher sector
  assert.deepEqual(sectorKeyAt(vec(-200, -200, -200)), { x: 0, y: 0, z: 0 });
});

test('sectorAt deterministic', () => {
  const s = sectorAt({ x: 2, y: -3, z: 1 });
  const s2 = sectorAt({ x: 2, y: -3, z: 1 });
  assert.deepEqual(s, s2);
  assert.equal(s.id, 'sector:2:-3:1');
  assert.equal(s.center.x, 2 * SECTOR_SIZE);
  assert.ok(s.hue >= 0 && s.hue <= 360);
  assert.ok(s.radius >= 20 && s.radius <= 160);
  // landmark inside sector
  const half = SECTOR_SIZE / 2;
  const min = s.center.x - half + 40;
  const max = s.center.x + half - 40;
  assert.ok(s.landmark.x >= min && s.landmark.x <= max);
});

test('home sector overrides', () => {
  const h = sectorAt({ x: 0, y: 0, z: 0 });
  assert.equal(h.name, 'Home Reach');
  assert.equal(h.kind, 'void');
});

test('sectorsAround ordering', () => {
  const pos = vec(10, 10, 10);
  const list = sectorsAround(pos, 1);
  // should contain 27 sectors
  assert.equal(list.length, 27);
  // first should be the sector containing the position
  const first = list[0];
  const key = sectorKeyAt(pos);
  assert.deepEqual(first.key, key);
});

test('sectorPath simple line', () => {
  const from = vec(0, 0, 0);
  const to = vec(SECTOR_SIZE * 2, 0, 0);
  const path = sectorPath(from, to);
  // should go through sectors x=0,1,2
  assert.deepEqual(path.map(k => k.x), [0, 1, 2]);
  assert.ok(path.every(k => k.y === 0 && k.z === 0));
});

test('parseSectorId', () => {
  assert.deepEqual(parseSectorId('sector:5:-2:3'), { x: 5, y: -2, z: 3 });
  assert.equal(parseSectorId('invalid'), null);
});
