export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Orbit {
  semiMajor: number;
  eccentricity: number;
  inclination: number;
  node: number;
  periapsis: number;
  period: number;
  phase: number;
}

export const SIM_C = 300;

export function stepSpeed(
  speed: number,
  target: number,
  acceleration: number,
  dt: number
): number {
  if (dt <= 0 || acceleration <= 0) return speed;
  const delta = target - speed;
  const maxStep = acceleration * dt;
  if (Math.abs(delta) <= maxStep) return target;
  return speed + Math.sign(delta) * maxStep;
}

export function brakingDistance(speed: number, acceleration: number): number {
  if (acceleration <= 0) return Infinity;
  return (speed * speed) / (2 * acceleration);
}

function solveKepler(M: number, e: number): number {
  if (e === 0) return M;
  let E: number;
  if (e < 0.8) {
    E = M + e * Math.sin(M);
  } else {
    E = Math.PI;
  }
  for (let i = 0; i < 50; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const dE = f / fp;
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

export function orbitPosition(orbit: Orbit, t: number): Vec3 {
  const { semiMajor: a, eccentricity: e, inclination: inc, node, periapsis: peri, period, phase } = orbit;
  let frac = (t / period + phase) % 1;
  if (frac < 0) frac += 1;
  const M = 2 * Math.PI * frac;
  const E = solveKepler(M, e);
  const nu = 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(E / 2),
    Math.sqrt(1 - e) * Math.cos(E / 2)
  );
  const r = a * (1 - e * Math.cos(E));
  const xOrb = r * Math.cos(nu);
  const yOrb = 0;
  const zOrb = r * Math.sin(nu);
  function rotateY(v: Vec3, theta: number): Vec3 {
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    // Positive rotation follows right‑hand rule around Y axis (counter‑clockwise when looking from +Y)
    return { x: v.x * cos - v.z * sin, y: v.y, z: v.x * sin + v.z * cos };
  }
  function rotateX(v: Vec3, phi: number): Vec3 {
    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    return { x: v.x, y: v.y * cos - v.z * sin, z: v.y * sin + v.z * cos };
  }
  let vec: Vec3 = { x: xOrb, y: yOrb, z: zOrb };
  // Apply periapsis rotation within orbital plane first, then inclination, then node
  vec = rotateY(vec, peri);
  vec = rotateX(vec, inc);
  vec = rotateY(vec, node);
  return vec;
}

export function lightSpeed(beta: number): { speed: number; gamma: number } {
  if (typeof beta !== 'number' || Number.isNaN(beta) || beta < 0 || beta >= 1) {
    throw new RangeError('beta must be in [0, 1)');
  }
  const speed = beta * SIM_C;
  const gamma = 1 / Math.sqrt(1 - beta * beta);
  return { speed, gamma };
}

export function travelTime(distance: number, speed: number): number {
  if (speed === 0) return Infinity;
  return distance / speed;
}
