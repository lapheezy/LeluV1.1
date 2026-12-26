import type { Vec3, Orbit } from "./kinematics";
import { SIM_C, stepSpeed, brakingDistance, orbitPosition, lightSpeed } from "./kinematics";

export type MotionMode = "still" | "cruise" | "orbit" | "drift" | "highspeed" | "lightspeed" | "cinematic";

export interface MotionCommand {
  mode: MotionMode;
  destination?: Vec3;
  direction?: Vec3;
  speed?: number;
  acceleration?: number;
  orbit?: Orbit;
  center?: Vec3;
  beta?: number;
  multiplier?: number;
}

export interface MotionState {
  id: string;
  home: Vec3;
  mode: MotionMode;
  position: Vec3;
  velocity: Vec3;
  speed: number;
  command: MotionCommand;
  paused: boolean;
  timeScale: number;
  elapsed: number;
  arrived: boolean;
  physical: boolean;
}

export interface MotionSnapshot {
  version: number;
  bodies: MotionState[];
}

function cloneVec(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}
function cloneCommand(c: MotionCommand): MotionCommand {
  return { ...c, destination: c.destination ? cloneVec(c.destination) : undefined, direction: c.direction ? cloneVec(c.direction) : undefined, orbit: c.orbit ? { ...c.orbit } : undefined, center: c.center ? cloneVec(c.center) : undefined };
}
function cloneState(s: MotionState): MotionState {
  return {
    ...s,
    position: cloneVec(s.position),
    velocity: cloneVec(s.velocity),
    command: cloneCommand(s.command),
    home: cloneVec(s.home),
  };
}

function isFiniteNumber(n: any): n is number {
  return typeof n === "number" && Number.isFinite(n);
}
function validVec(v: any): v is Vec3 {
  return v && isFiniteNumber(v.x) && isFiniteNumber(v.y) && isFiniteNumber(v.z);
}
function zeroVec(v: Vec3): boolean {
  return v.x === 0 && v.y === 0 && v.z === 0;
}
function validOrbit(o: any): o is Orbit {
  return (
    o &&
    isFiniteNumber(o.semiMajor) && o.semiMajor > 0 &&
    isFiniteNumber(o.eccentricity) && o.eccentricity >= 0 && o.eccentricity <= 0.95 &&
    isFiniteNumber(o.inclination) &&
    isFiniteNumber(o.node) &&
    isFiniteNumber(o.periapsis) &&
    isFiniteNumber(o.period) && o.period > 0 &&
    isFiniteNumber(o.phase)
  );
}

export class MotionEngine {
  private states: Map<string, MotionState> = new Map();

  add(id: string, home: Vec3) {
    if (!this.states.has(id)) {
      const init: MotionState = {
        id,
        home: cloneVec(home),
        mode: "still",
        position: cloneVec(home),
        velocity: { x: 0, y: 0, z: 0 },
        speed: 0,
        command: { mode: "still" },
        paused: false,
        timeScale: 1,
        elapsed: 0,
        arrived: false,
        physical: true,
      };
      this.states.set(id, init);
    }
  }

  remove(id: string) {
    this.states.delete(id);
  }

  private validateCommand(cmd: MotionCommand): { ok: boolean; reason: string } {
    const modes: MotionMode[] = ["still", "cruise", "orbit", "drift", "highspeed", "lightspeed", "cinematic"];
    if (!modes.includes(cmd.mode)) return { ok: false, reason: "invalid mode" };
    if (cmd.speed !== undefined && (!isFiniteNumber(cmd.speed) || cmd.speed < 0)) return { ok: false, reason: "invalid speed" };
    if (cmd.acceleration !== undefined && (!isFiniteNumber(cmd.acceleration) || cmd.acceleration <= 0)) return { ok: false, reason: "invalid acceleration" };
    if (cmd.beta !== undefined && (!isFiniteNumber(cmd.beta) || cmd.beta < 0 || cmd.beta >= 1)) return { ok: false, reason: "invalid beta" };
    if (cmd.multiplier !== undefined && (!isFiniteNumber(cmd.multiplier) || cmd.multiplier < 0 || cmd.multiplier > 1000)) return { ok: false, reason: "invalid multiplier" };
    // timeScale is not a command property; ignore if present
if ((cmd.mode === "cruise" || cmd.mode === "highspeed" || cmd.mode === "lightspeed") && !cmd.destination && !cmd.direction) {
        return { ok: false, reason: "missing target" };
      }
if ((cmd.mode === "cruise" || cmd.mode === "highspeed") && (cmd.speed === undefined || cmd.acceleration === undefined)) {
        return { ok: false, reason: "missing speed or acceleration" };
      }
      if (cmd.mode === "lightspeed" && cmd.beta === undefined) {
        return { ok: false, reason: "missing beta" };
      }
      if (cmd.mode === "lightspeed" && !cmd.destination && !cmd.direction) {
        return { ok: false, reason: "missing destination or direction" };
      }
  if (cmd.mode === "orbit" && !cmd.orbit) {
    return { ok: false, reason: "missing orbit" };
  }
  if (cmd.mode === "drift") {
    if (!cmd.direction) return { ok: false, reason: "missing direction" };
    if (cmd.speed === undefined) return { ok: false, reason: "missing speed" };
  }
  if (cmd.direction && !validVec(cmd.direction)) return { ok: false, reason: "invalid direction" };
  if (cmd.destination && !validVec(cmd.destination)) return { ok: false, reason: "invalid destination" };
  if (cmd.direction && zeroVec(cmd.direction)) return { ok: false, reason: "zero direction" };
  if (cmd.orbit && !validOrbit(cmd.orbit)) return { ok: false, reason: "invalid orbit" };
    if (cmd.center && !validVec(cmd.center)) return { ok: false, reason: "invalid center" };
    return { ok: true, reason: "" };
  }

  command(id: string, cmd: MotionCommand): { ok: boolean; reason: string } {
    const state = this.states.get(id);
    if (!state) return { ok: false, reason: "unknown id" };
    const v = this.validateCommand(cmd);
    if (!v.ok) return v;
    // set command, reset arrived flag, keep position/velocity as is
    state.command = cloneCommand(cmd);
    state.mode = cmd.mode;
    state.arrived = false;
    state.physical = cmd.mode !== "cinematic";
    // for cruise/highspeed keep current speed, for others reset speed/velocity as needed
    if (cmd.mode === "drift" && cmd.speed !== undefined) {
      const dir = cmd.direction!;
      const norm = Math.hypot(dir.x, dir.y, dir.z);
      state.velocity = { x: dir.x / norm * cmd.speed, y: dir.y / norm * cmd.speed, z: dir.z / norm * cmd.speed };
      state.speed = cmd.speed;
    } else if (cmd.mode === "still") {
      state.velocity = { x: 0, y: 0, z: 0 };
      state.speed = 0;
    }
    return { ok: true, reason: "" };
  }

  pause(id: string): { ok: boolean; reason: string } {
    const s = this.states.get(id);
    if (!s) return { ok: false, reason: "unknown id" };
    s.paused = true;
    return { ok: true, reason: "" };
  }
  resume(id: string): { ok: boolean; reason: string } {
    const s = this.states.get(id);
    if (!s) return { ok: false, reason: "unknown id" };
    s.paused = false;
    return { ok: true, reason: "" };
  }
  setTimeScale(id: string, scale: number): { ok: boolean; reason: string } {
    if (!isFiniteNumber(scale) || scale < 0 || scale > 100) return { ok: false, reason: "invalid timeScale" };
    const s = this.states.get(id);
    if (!s) return { ok: false, reason: "unknown id" };
    s.timeScale = scale;
    return { ok: true, reason: "" };
  }

  step(dt: number) {
    if (!isFiniteNumber(dt) || dt <= 0) return;
    for (const state of this.states.values()) {
      if (state.paused) continue;
      const dtScaled = dt * state.timeScale;
      this.stepBody(state, dtScaled);
    }
  }

  private stepBody(state: MotionState, dt: number) {
    state.elapsed += dt;
    const cmd = state.command;
    switch (cmd.mode) {
      case "still":
        // nothing
        break;
      case "drift": {
        if (cmd.direction && cmd.speed !== undefined) {
          const dir = cmd.direction;
          const norm = Math.hypot(dir.x, dir.y, dir.z);
          const vx = dir.x / norm * cmd.speed;
          const vy = dir.y / norm * cmd.speed;
          const vz = dir.z / norm * cmd.speed;
          state.position.x += vx * dt;
          state.position.y += vy * dt;
          state.position.z += vz * dt;
          state.velocity = { x: vx, y: vy, z: vz };
          state.speed = cmd.speed;
          state.velocity = { x: vx, y: vy, z: vz };
          state.speed = cmd.speed;
        }
        break;
      }
      case "orbit": {
        const orbit = cmd.orbit!;
        const center = cmd.center ? cmd.center : state.home;
        const pos = orbitPosition(orbit, state.elapsed);
        state.position = { x: center.x + pos.x, y: center.y + pos.y, z: center.z + pos.z };
        // real orbital velocity via finite difference
        const h = 1e-6;
        const posNext = orbitPosition(orbit, state.elapsed + h);
        const posPrev = orbitPosition(orbit, state.elapsed - h);
        const vx = (posNext.x - posPrev.x) / (2 * h);
        const vy = (posNext.y - posPrev.y) / (2 * h);
        const vz = (posNext.z - posPrev.z) / (2 * h);
        state.velocity = { x: vx, y: vy, z: vz };
        state.speed = Math.hypot(vx, vy, vz);
        break;
      }
      case "cinematic": {
        const mult = cmd.multiplier ?? 1;
        const speed = SIM_C * mult;
        // move along direction if provided else no move
          if (cmd.direction) {
            const dir = cmd.direction;
            const norm = Math.hypot(dir.x, dir.y, dir.z);
            const vx = dir.x / norm * speed;
            const vy = dir.y / norm * speed;
            const vz = dir.z / norm * speed;
            state.position.x += vx * dt;
            state.position.y += vy * dt;
            state.position.z += vz * dt;
            state.velocity = { x: vx, y: vy, z: vz };
          }
          state.speed = speed;
          break;
        }
        case "cruise":
        case "highspeed": {
  // target vector
  let targetPos: Vec3 | undefined;
  if (cmd.destination) targetPos = cmd.destination;
  else if (cmd.direction) {
    const dir = cmd.direction;
    const norm = Math.hypot(dir.x, dir.y, dir.z);
    targetPos = { x: state.position.x + dir.x / norm * 1e9, y: state.position.y + dir.y / norm * 1e9, z: state.position.z + dir.z / norm * 1e9 };
  }
  if (!targetPos) break;
  const toTarget = { x: targetPos.x - state.position.x, y: targetPos.y - state.position.y, z: targetPos.z - state.position.z };
  const distance = Math.hypot(toTarget.x, toTarget.y, toTarget.z);
  const acc = cmd.acceleration ?? 0;
  const maxSpeed = cmd.speed ?? Infinity;
  const brakingDist = brakingDistance(state.speed, acc);
  let targetSpeed = maxSpeed;
  if (brakingDist >= distance) targetSpeed = 0;
  const newSpeed = stepSpeed(state.speed, targetSpeed, acc, dt);
  const moveDist = (state.speed + newSpeed) / 2 * dt;
  const ratio = distance === 0 ? 0 : Math.min(1, moveDist / distance);
  state.position.x += toTarget.x * ratio;
  state.position.y += toTarget.y * ratio;
  state.position.z += toTarget.z * ratio;
  if (distance > 0) {
    const vx = toTarget.x / distance * newSpeed;
    const vy = toTarget.y / distance * newSpeed;
    const vz = toTarget.z / distance * newSpeed;
    state.velocity = { x: vx, y: vy, z: vz };
  }
  state.speed = newSpeed;
  if (ratio === 1 || distance <= 1e-6) {
    state.position = cloneVec(targetPos);
    state.velocity = { x: 0, y: 0, z: 0 };
    state.speed = 0;
    state.mode = "still";
    state.arrived = true;
  }
  break;
}
      case "lightspeed": {
        const ls = lightSpeed(cmd.beta ?? 0);
        const speed = ls.speed;
        let targetPos: Vec3 | undefined;
        if (cmd.destination) targetPos = cmd.destination;
        else if (cmd.direction) {
          const dir = cmd.direction;
          const norm = Math.hypot(dir.x, dir.y, dir.z);
          targetPos = { x: state.position.x + dir.x / norm * 1e9, y: state.position.y + dir.y / norm * 1e9, z: state.position.z + dir.z / norm * 1e9 };
        }
        if (!targetPos) break;
        const toTarget = { x: targetPos.x - state.position.x, y: targetPos.y - state.position.y, z: targetPos.z - state.position.z };
        const distance = Math.hypot(toTarget.x, toTarget.y, toTarget.z);
        const moveDist = speed * dt;
        const ratio = distance === 0 ? 0 : Math.min(1, moveDist / distance);
        state.position.x += toTarget.x * ratio;
        state.position.y += toTarget.y * ratio;
        state.position.z += toTarget.z * ratio;
        if (ratio === 1) {
          state.position = cloneVec(targetPos);
          state.velocity = { x: 0, y: 0, z: 0 };
          state.speed = 0;
          state.mode = "still";
          state.arrived = true;
        } else {
          state.velocity = { x: toTarget.x / distance * speed, y: toTarget.y / distance * speed, z: toTarget.z / distance * speed };
          state.speed = speed;
        }
        break;
      }
    }
  }

  get(id: string): MotionState | undefined {
    const s = this.states.get(id);
    return s ? cloneState(s) : undefined;
  }
  list(): MotionState[] {
    return Array.from(this.states.values()).map(cloneState);
  }
  snapshot(): MotionSnapshot {
    return { version: 1, bodies: this.list() };
  }
  restore(snapshot: MotionSnapshot): { ok: boolean; reason: string } {
    if (!snapshot || snapshot.version !== 1) return { ok: false, reason: "invalid version" };
    if (!Array.isArray(snapshot.bodies)) return { ok: false, reason: "invalid bodies" };
    const newMap = new Map<string, MotionState>();
    for (const b of snapshot.bodies) {
      if (!b || typeof b.id !== "string") return { ok: false, reason: "invalid body" };
      if (!validVec(b.position) || !validVec(b.velocity) || !validVec(b.home)) return { ok: false, reason: "invalid body" };
      if (!isFiniteNumber(b.speed) || !isFiniteNumber(b.elapsed) || !isFiniteNumber(b.timeScale)) return { ok: false, reason: "invalid body" };
      if (typeof b.paused !== "boolean" || typeof b.arrived !== "boolean" || typeof b.physical !== "boolean") return { ok: false, reason: "invalid body" };
      if (!b.command || typeof b.command.mode !== "string") return { ok: false, reason: "invalid body" };
      if (b.command.destination !== undefined && !validVec(b.command.destination)) return { ok: false, reason: "invalid body" };
      if (b.command.direction !== undefined && !validVec(b.command.direction)) return { ok: false, reason: "invalid body" };
      if (b.command.center !== undefined && !validVec(b.command.center)) return { ok: false, reason: "invalid body" };
      if (b.command.orbit !== undefined && !validOrbit(b.command.orbit)) return { ok: false, reason: "invalid body" };
      const cmdCheck = this.validateCommand(b.command);
      if (!cmdCheck.ok) return { ok: false, reason: cmdCheck.reason };
      newMap.set(b.id, cloneState(b));
    }
    this.states = newMap;
    return { ok: true, reason: "" };
  }
}
