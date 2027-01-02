/**
 * How the one body is turned and lit while it is the Earth. Pure math on
 * three's own types, so orientation can be tested without a browser.
 *
 * The lighting is always TRUE: the Sun is where it really is over the Earth
 * right now. Only the viewpoint is composed: at rest the globe is turned so
 * that the real day side faces upper left and the night side, with its city
 * lights, falls away to the right.
 */
import { Euler, Quaternion, Vector3 } from "three";
import { sunDirectionEcef } from "../../../../core/earth/EarthCore";
import { latLonToUnit, unitToLatLon } from "./earthRoutes";

/** Where the Sun should stand around the globe, seen from above (radians from +z). */
export const SUN_AZIMUTH = -0.92;
/** North leans toward the viewer: more land, and a pole that is not edge-on. */
export const NORTH_LEAN = 0.3;

export function restingOrientation(now: number, sway: number, out = new Quaternion()): Quaternion {
  const sun = sunDirectionEcef(now);
  const yaw = SUN_AZIMUTH - Math.atan2(sun.x, sun.z) + sway;
  return out.setFromEuler(new Euler(NORTH_LEAN, yaw, 0, "XYZ"));
}

/** World-space direction of the real Sun for a globe turned by `q`. */
export function sunInWorld(now: number, q: Quaternion, out = new Vector3()): Vector3 {
  const s = sunDirectionEcef(now);
  return out.set(s.x, s.y, s.z).applyQuaternion(q).normalize();
}

/** World-space direction of a place on a globe turned by `q`. */
export function placeInWorld(lat: number, lon: number, q: Quaternion, out = new Vector3()): Vector3 {
  const u = latLonToUnit(lat, lon);
  return out.set(u[0], u[1], u[2]).applyQuaternion(q).normalize();
}

const inverse = new Quaternion();
const local = new Vector3();
/** The place under a world-space direction. */
export function placeUnder(direction: Vector3, q: Quaternion): { lat: number; lon: number } {
  local.copy(direction).applyQuaternion(inverse.copy(q).invert()).normalize();
  return unitToLatLon([local.x, local.y, local.z]);
}

/** Height (in radii) at which the whole globe fits the view with air around it. */
export function homeAltitude(fovDegrees: number, aspect: number): number {
  const v = Math.tan((fovDegrees * Math.PI) / 360);
  const half = Math.atan(Math.min(v, v * aspect));
  return 1 / Math.sin(half) * 1.12 - 1;
}

/** Ground distance across the shorter side of the view, in km. */
export function groundSpanKm(altitude: number, fovDegrees: number, aspect: number): number {
  const v = Math.tan((fovDegrees * Math.PI) / 360);
  const half = Math.atan(Math.min(v, v * aspect));
  const s = (1 + altitude) * Math.sin(half);
  // The view reaches past the horizon: what is seen is the visible cap.
  const arc = s >= 1 ? Math.acos(1 / (1 + altitude)) : Math.asin(s) - half;
  return 2 * arc * 6371;
}
