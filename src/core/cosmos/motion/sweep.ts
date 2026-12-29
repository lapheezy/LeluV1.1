import type { Vec3 } from "./kinematics";

/**
 * First contact of two moving balls during one step.
 *
 * Ball a (radius ra) moves straight from a0 to a1, ball b (radius rb) moves
 * straight from b0 to b1. Returns the fraction of the step (0..1) at which the
 * centres first reach the distance ra + rb, or null when they never touch.
 *
 * Seen from b only the difference of the two motions matters:
 *   d(t) = (a0 - b0) + t * ((a1 - b1) - (a0 - b0))
 * and touching means |d(t)|^2 = (ra + rb)^2, one quadratic in t.
 */
export function firstContact(
  a0: Vec3,
  a1: Vec3,
  ra: number,
  b0: Vec3,
  b1: Vec3,
  rb: number
): number | null {
  const r = ra + rb;
  if (!Number.isFinite(r) || r < 0) return null;

  // relative position at the start and relative displacement over the step
  const dx = a0.x - b0.x;
  const dy = a0.y - b0.y;
  const dz = a0.z - b0.z;
  const vx = (a1.x - b1.x) - dx;
  const vy = (a1.y - b1.y) - dy;
  const vz = (a1.z - b1.z) - dz;

  const c = dx * dx + dy * dy + dz * dz - r * r;
  const b = 2 * (dx * vx + dy * vy + dz * vz);
  const a = vx * vx + vy * vy + vz * vz;

  // already touching or overlapping at the start
  if (c <= 0) {
    // coming closer means the distance shrinks: d/dt |d|^2 = b < 0
    return b < 0 ? 0 : null;
  }

  // no relative motion (or only moving apart) can never close the gap
  if (a <= 0) return null;
  if (b >= 0) return null;

  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;

  const t = (-b - Math.sqrt(disc)) / (2 * a);
  if (!Number.isFinite(t)) return null;
  if (t < 0 || t > 1) return null;
  return t;
}
