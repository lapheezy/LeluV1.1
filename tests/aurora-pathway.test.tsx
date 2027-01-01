import { test } from 'node:test';
import { strict as assert } from 'node:assert/strict';
import { mount } from './support/fiberStage';
import AuroraPathwayMesh from '../src/app/scene/genesis/cosmos/AuroraPathway';
import { MotionStore } from '../src/core/cosmos/motion/MotionStore';

const makeEntity = (id: string, pos: { x: number; y: number; z: number }) => ({ id, position: pos });

test('geometry and array are reused, updated only when an end moved', async () => {
  const pathway = { id: 'p1', fromId: 'a', toId: 'b', type: 'hierarchy', energy: 0.5 };
  const entities = [makeEntity('a', { x: 0, y: 0, z: 0 }), makeEntity('b', { x: 1, y: 1, z: 1 })];
  const stage = await mount(<AuroraPathwayMesh pathway={pathway} entities={entities} />);
  const group = stage.scene.getObjectByName('pathway:p1') as any;
  assert.ok(group, 'group exists');
  const line = group.getObjectByName('pathway-line') as any;
  assert.ok(line, 'line exists');
  assert.equal(line.frustumCulled, false);
  const geom = line.geometry;
  const attr = geom.getAttribute('position') as any;
  // the first frame writes the two ends into the array
  await stage.frames(1);
  const written = Array.from(attr.array as Float32Array);
  assert.deepEqual(written, [0, 0, -25, 1, 1, -24], 'ends written with 25 units of depth');
  // nothing moved: the array is left alone
  await stage.frames(1);
  assert.deepEqual(Array.from(attr.array as Float32Array), written, 'array unchanged when entities same');
  // a re-render keeps the same geometry and array
  await stage.update(<AuroraPathwayMesh pathway={pathway} entities={entities} />);
  const line2 = (stage.scene.getObjectByName('pathway:p1') as any).getObjectByName('pathway-line') as any;
  assert.equal(line2.geometry, geom, 'geometry reused across renders');
  assert.equal(line2.geometry.getAttribute('position').array, attr.array, 'array reused across renders');
  // an end really moved: the array is rewritten
  const entities2 = [makeEntity('a', { x: 0, y: 0, z: 0 }), makeEntity('b', { x: 2, y: 2, z: 2 })];
  await stage.update(<AuroraPathwayMesh pathway={pathway} entities={entities2} />);
  await stage.frames(1);
  assert.deepEqual(Array.from(attr.array as Float32Array), [0, 0, -25, 2, 2, -23], 'array updated when entity moved');
  await stage.unmount();
});

test('core end follows the core body offset', async () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  store.body('core', { x: 0, y: 0, z: -25 });
  const cmd = store.command('core', { mode: 'drift', direction: { x: 1, y: 0, z: 0 }, speed: 5 });
  assert.equal(cmd.ok, true, 'drift accepted');
  // the first tick only records the clock; the second one advances it
  store.tick(0);
  store.tick(1000);
  const core = store.engine.get('core')!;
  assert.ok(core.position.x > 0, 'core body actually moved');
  const pathway = { id: 'p2', fromId: 'lelu-core', toId: 'b', type: 'memory', energy: 0.3 };
  const entities = [makeEntity('lelu-core', { x: 0, y: 0, z: 0 }), makeEntity('b', { x: 1, y: 1, z: 1 })];
  const stage = await mount(<AuroraPathwayMesh pathway={pathway} entities={entities} store={store} />);
  const group = stage.scene.getObjectByName('pathway:p2') as any;
  const line = group.getObjectByName('pathway-line') as any;
  const attr = line.geometry.getAttribute('position') as any;
  await stage.frames(1);
  const arr = Array.from(attr.array as Float32Array);
  assert.equal(arr[2], -25, 'from z has the 25 units of depth');
  assert.equal(arr[5], -24, 'to z has the 25 units of depth');
  assert.ok(Math.abs(arr[0] - core.position.x) < 1e-4, 'from x follows the core body');
  assert.equal(arr[3], 1, 'the other end is untouched by the core offset');
  // the travelling particle also rides the moved end
  const particle = group.getObjectByName('pathway-particle') as any;
  assert.ok(particle, 'particle group exists');
  assert.ok(particle.position.x >= Math.min(arr[0], arr[3]) - 1e-4, 'particle sits between the ends');
  await stage.unmount();
});

test('the line does not hide see-through layers behind it', async () => {
  const pathway = { id: 'p3', fromId: 'a', toId: 'b', type: 'delegation', energy: 0.4 };
  const entities = [makeEntity('a', { x: 0, y: 0, z: 0 }), makeEntity('b', { x: 1, y: 0, z: 0 })];
  const stage = await mount(<AuroraPathwayMesh pathway={pathway} entities={entities} />);
  const group = stage.scene.getObjectByName('pathway:p3') as any;
  const line = group.getObjectByName('pathway-line') as any;
  const material = line.material;
  assert.equal(material.depthWrite, false, 'the line hides see-through layers behind it');
  assert.equal(material.transparent, true, 'the line is transparent');
  assert.equal(material.opacity, 0.08 + 0.4 * 0.15, 'opacity follows energy');
  await stage.unmount();
});

test('geometry is disposed on unmount', async () => {
  const pathway = { id: 'p4', fromId: 'a', toId: 'b', type: 'hierarchy', energy: 0.5 };
  const entities = [makeEntity('a', { x: 0, y: 0, z: 0 }), makeEntity('b', { x: 1, y: 1, z: 1 })];
  const stage = await mount(<AuroraPathwayMesh pathway={pathway} entities={entities} />);
  const group = stage.scene.getObjectByName('pathway:p4') as any;
  const line = group.getObjectByName('pathway-line') as any;
  const geom = line.geometry;
  let disposed = 0;
  const original = geom.dispose.bind(geom);
  geom.dispose = () => { disposed += 1; original(); };
  await stage.unmount();
  assert.equal(disposed, 1, 'geometry disposed once on unmount');
});

test('the particle rides the segment between the moved ends', async () => {
  const store = new MotionStore({ storage: null, now: () => 0 });
  store.body('core', { x: 0, y: 0, z: -25 });
  store.command('core', { mode: 'drift', direction: { x: 1, y: 0, z: 0 }, speed: 5 });
  store.tick(0);
  store.tick(1000);
  const core = store.engine.get('core')!;
  const pathway = { id: 'p5', fromId: 'lelu-core', toId: 'b', type: 'memory', energy: 0.5 };
  const entities = [makeEntity('lelu-core', { x: 0, y: 0, z: 0 }), makeEntity('b', { x: 1, y: 1, z: 1 })];
  const stage = await mount(<AuroraPathwayMesh pathway={pathway} entities={entities} store={store} />);
  const group = stage.scene.getObjectByName('pathway:p5') as any;
  const line = group.getObjectByName('pathway-line') as any;
  const attr = line.geometry.getAttribute('position') as any;
  await stage.frames(1);
  const arr = Array.from(attr.array as Float32Array);
  const particle = group.getObjectByName('pathway-particle') as any;
  const p = particle.position;
  // P = A + t (B - A) for some t in [0, 1]
  const dx = arr[3] - arr[0], dy = arr[4] - arr[1], dz = arr[5] - arr[2];
  const len2 = dx * dx + dy * dy + dz * dz;
  const t = ((p.x - arr[0]) * dx + (p.y - arr[1]) * dy + (p.z - arr[2]) * dz) / len2;
  assert.ok(t >= -1e-4 && t <= 1 + 1e-4, 'particle lies on the segment');
  assert.ok(Math.abs(p.x - (arr[0] + t * dx)) < 1e-4, 'particle x on the segment');
  assert.ok(Math.abs(p.y - (arr[1] + t * dy)) < 1e-4, 'particle y on the segment');
  assert.ok(Math.abs(p.z - (arr[2] + t * dz)) < 1e-4, 'particle z on the segment');
  assert.ok(Math.abs(arr[0] - core.position.x) < 1e-4, 'core end still follows the body');
  await stage.unmount();
});
