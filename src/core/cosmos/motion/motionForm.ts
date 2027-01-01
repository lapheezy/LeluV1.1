/**
 * ==========================================================
 * MOTION FORM — the plain-language side of MotionStore
 *
 * Pure functions: a form of numbers (degrees, seconds) becomes
 * a MotionCommand, and a MotionState becomes one sentence a
 * person can read. No React, no three.js, no clock.
 * ==========================================================
 */

import type { MotionCommand, MotionMode, MotionState } from "./MotionEngine";
import type { Vec3 } from "./kinematics";
import { SIM_C, travelTime } from "./kinematics";

export interface MotionForm {
  mode: MotionMode;
  speed: number;
  acceleration: number;
  heading: number;
  climb: number;
  distance: number;
  semiMajor: number;
  eccentricity: number;
  inclination: number;
  period: number;
  beta: number;
  multiplier: number;
}

export const DEFAULT_FORM: MotionForm = {
  mode: "cruise",
  speed: 5,
  acceleration: 2,
  heading: 0,
  climb: 0,
  distance: 0,
  semiMajor: 20,
  eccentricity: 0.1,
  inclination: 0,
  period: 60,
  beta: 0.5,
  multiplier: 1,
};

const DEG = Math.PI / 180;

/** heading 0 = -z, 90 = +x; climb 90 = +y. Always a unit vector. */
export function directionFromAngles(headingDeg: number, climbDeg: number): Vec3 {
  const h = headingDeg * DEG;
  const c = climbDeg * DEG;
  const flat = Math.cos(c);
  return {
    x: Math.sin(h) * flat,
    y: Math.sin(c),
    z: -Math.cos(h) * flat,
  };
}

function targetFrom(
  form: MotionForm,
  state: MotionState,
): { destination?: Vec3; direction?: Vec3 } {
  const dir = directionFromAngles(form.heading, form.climb);
  if (form.distance > 0) {
    return {
      destination: {
        x: state.position.x + dir.x * form.distance,
        y: state.position.y + dir.y * form.distance,
        z: state.position.z + dir.z * form.distance,
      },
    };
  }
  return { direction: dir };
}

export function commandFromForm(form: MotionForm, state: MotionState): MotionCommand {
  switch (form.mode) {
    case "still":
      return { mode: "still" };
    case "cruise":
      return {
        mode: "cruise",
        ...targetFrom(form, state),
        speed: form.speed,
        acceleration: form.acceleration,
      };
    case "highspeed":
      return {
        mode: "highspeed",
        ...targetFrom(form, state),
        speed: form.speed,
        acceleration: form.acceleration,
      };
    case "drift":
      return {
        mode: "drift",
        direction: directionFromAngles(form.heading, form.climb),
        speed: form.speed,
      };
    case "lightspeed":
      return {
        mode: "lightspeed",
        ...targetFrom(form, state),
        beta: form.beta,
      };
    case "cinematic":
      return {
        mode: "cinematic",
        direction: directionFromAngles(form.heading, form.climb),
        multiplier: form.multiplier,
      };
    case "orbit":
      return {
        mode: "orbit",
        center: { x: state.home.x, y: state.home.y, z: state.home.z },
        orbit: {
          semiMajor: form.semiMajor,
          eccentricity: form.eccentricity,
          inclination: form.inclination * DEG,
          node: 0,
          periapsis: 0,
          period: form.period,
          phase: 0,
        },
        entry: 3,
      };
    default:
      return { mode: "still" };
  }
}

function num(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Number(n.toFixed(digits));
  return String(rounded);
}

export function describeMotion(state: MotionState): string {
  if (state.touching) {
    const names: Record<string, string> = {
      "solar-system": "the solar system",
      "great-core": "the great Core",
      core: "the LÉLU Core",
      "zodiac-signs": "the zodiac wheel",
      zodiac: "the zodiac",
    };
    const neighbour = /^solar-system-(\d+)$/.exec(state.touching);
    const name =
      names[state.touching] ??
      (neighbour ? `solar system ${neighbour[1]}` : state.touching);
    return `Stopped at ${name}`;
  }
  const speed = `${num(state.speed)} units per second`;
  const mode = state.mode;
  let lead: string;
  if (state.paused) lead = "Paused";
  else if (mode === "still") lead = "Resting";
  else lead = "Moving";

  let tail = "";
  if (mode === "lightspeed") {
    const beta = state.command.beta ?? 0;
    tail = `, ${num(beta * 100, 1)}% of light speed`;
  } else if (mode === "cinematic") {
    tail = " (camera effect, not physics)";
  }
  return `${lead} in ${mode} mode at ${speed}${tail}.`;
}

export function travelEstimate(state: MotionState): number | null {
  if (state.paused) return null;
  if (state.mode === "still") return null;
  const dest = state.command.destination;
  if (!dest) return null;
  const d = Math.hypot(
    dest.x - state.position.x,
    dest.y - state.position.y,
    dest.z - state.position.z,
  );
  if (!(d > 0)) return null;
  const speed = state.speed > 0 ? state.speed : state.command.speed ?? 0;
  if (!(speed > 0)) return null;
  return travelTime(d, speed);
}

/**
 * One line about the way that is still to go: how far, and how long at the
 * present speed. "Arrived" once the body is there, "" when there is no
 * destination or no movement.
 */
export function describeArrival(state: MotionState): string {
  if (state.arrived) return "Arrived";
  const dest = state.command.destination;
  if (!dest) return "";
  if (state.mode === "still") return "";
  const seconds = travelEstimate(state);
  if (seconds === null) return "";
  const d = Math.hypot(
    dest.x - state.position.x,
    dest.y - state.position.y,
    dest.z - state.position.z,
  );
  if (!(d > 0)) return "";
  return `${num(d, 1)} units left, ${num(seconds, 1)} seconds at this speed`;
}

/** Light speed in units per second, for the panel's readout. */
export const LIGHT_SPEED = SIM_C;
