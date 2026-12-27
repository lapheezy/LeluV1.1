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
  adjectives,
  nouns,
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

test('every sector has a name of two words from the lists', () => {
  const keys: { x: number; y: number; z: number }[] = [];
  const far = 1_000_000;
  for (const x of [-far, -12345, -1, 0, 1, 7, 12345, far]) {
    for (const y of [-far, -3, 0, 2, far]) {
      for (const z of [-far, -1, 0, 5, far]) {
        keys.push({ x, y, z });
      }
    }
  }
  for (const key of keys) {
    if (key.x === 0 && key.y === 0 && key.z === 0) continue; // home keeps its own name
    const s = sectorAt(key);
    assert.ok(!s.name.includes('undefined'), `undefined in name for ${s.id}: ${s.name}`);
    const words = s.name.split(' ');
    assert.equal(words.length, 2, `not two words for ${s.id}: ${s.name}`);
    assert.ok(adjectives.includes(words[0]), `bad adjective for ${s.id}: ${s.name}`);
    assert.ok(nouns.includes(words[1]), `bad noun for ${s.id}: ${s.name}`);
    // a name follows from the key alone
    assert.equal(sectorAt({ x: key.x, y: key.y, z: key.z }).name, s.name);
  }
});

test('a thousand neighbours have many different names', () => {
  const names = new Set<string>();
  for (let i = 0; i < 1000; i++) {
    names.add(sectorAt({ x: i, y: (i * 7) % 31, z: (i * 13) % 17 }).name);
  }
  assert.ok(names.size >= 300, `only ${names.size} different names`);
});
