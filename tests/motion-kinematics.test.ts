import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stepSpeed,
  brakingDistance,
  orbitPosition,
  lightSpeed,
  travelTime,
  SIM_C,
  Vec3,
  Orbit,
} from '../src/core/cosmos/motion/kinematics.ts';

function approxEqual(actual: number, expected: number, eps = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= eps, `Expected ${expected}, got ${actual}`);
}

function vecApproxEqual(v1: Vec3, v2: Vec3, eps = 1e-6) {
  approxEqual(v1.x, v2.x, eps);
  approxEqual(v1.y, v2.y, eps);
  approxEqual(v1.z, v2.z, eps);
}

test('stepSpeed moves towards target without overshoot', () => {
  assert.strictEqual(stepSpeed(0, 10, 5, 1), 5);
  assert.strictEqual(stepSpeed(0, 10, 20, 1), 10);
  assert.strictEqual(stepSpeed(8, 5, 2, 1), 6);
  assert.strictEqual(stepSpeed(8, 5, 10, 1), 5);
  // No change when dt <= 0 or acceleration <= 0
  assert.strictEqual(stepSpeed(3, 10, 5, 0), 3);
  assert.strictEqual(stepSpeed(3, 10, 0, 1), 3);
});

test('brakingDistance computes correctly', () => {
  approxEqual(brakingDistance(10, 2), 25);
  assert.strictEqual(brakingDistance(10, 0), Infinity);
});

test('orbitPosition circular orbit', () => {
  const orbit: Orbit = {
    semiMajor: 100,
    eccentricity: 0,
    inclination: 0,
    node: 0,
    periapsis: 0,
    period: 10,
    phase: 0,
  };
  // at t=0 should be at periapsis (+x)
  vecApproxEqual(orbitPosition(orbit, 0), { x: 100, y: 0, z: 0 });
  // quarter period -> 90deg -> +z
  vecApproxEqual(orbitPosition(orbit, 2.5), { x: 0, y: 0, z: 100 });
});

test('orbitPosition elliptical eccentricity', () => {
  const orbit: Orbit = {
    semiMajor: 100,
    eccentricity: 0.5,
    inclination: 0,
    node: 0,
    periapsis: 0,
    period: 10,
    phase: 0,
  };
  const pos0 = orbitPosition(orbit, 0);
  // periapsis distance a*(1-e)
  approxEqual(Math.hypot(pos0.x, pos0.z), 100 * (1 - 0.5));
});

test('lightSpeed calculations and errors', () => {
  const { speed, gamma } = lightSpeed(0.5);
  approxEqual(speed, 0.5 * SIM_C);
  approxEqual(gamma, 1 / Math.sqrt(1 - 0.25));
  assert.throws(() => lightSpeed(-0.1), RangeError);
  assert.throws(() => lightSpeed(1), RangeError);
});

test('travelTime simple', () => {
  approxEqual(travelTime(100, 20), 5);
  assert.strictEqual(travelTime(100, 0), Infinity);
});
