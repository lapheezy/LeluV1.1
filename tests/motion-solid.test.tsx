import test from 'node:test';
import assert from 'node:assert/strict';
import { describeMotion } from '../src/core/cosmos/motion/motionForm';

test('describeMotion with touching ids', () => {
  const base = {
    id: 'x',
    home: { x: 0, y: 0, z: 0 },
    mode: 'still' as const,
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    speed: 0,
    command: {},
    paused: false,
    timeScale: 1,
    elapsed: 0,
    arrived: false,
    physical: false,
    spin: { axis: { x: 0, y: 0, z: 0 }, rate: 0 },
    angle: 0,
    radius: undefined as any,
  } as any;

  const solar = { ...base, touching: 'solar-system' } as any;
  const core = { ...base, touching: 'core' } as any;
  const zodiac = { ...base, touching: 'zodiac' } as any;
  const other = { ...base, touching: 'foo' } as any;

  assert.equal(describeMotion(solar), 'Stopped at the solar system');
  assert.equal(describeMotion(core), 'Stopped at the LÉLU Core');
  assert.equal(describeMotion(zodiac), 'Stopped at the zodiac');
  assert.equal(describeMotion(other), 'Stopped at foo');
});
