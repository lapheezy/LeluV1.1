/**
 * ==========================================================
 * MOTION FOLLOW — the camera travels with a body
 *
 * Draws nothing. Every frame it ticks the motion store and, while a
 * body is followed, carries the camera along with it:
 *
 *   1. the step the body made since the last frame is added to the
 *      camera and to the controls' target, so the body stands still
 *      in the picture at any speed;
 *   2. the rest of the way is closed smoothly (miss * (1 - e^-4dt)),
 *      so a body that was not centred drifts to the centre.
 *
 * Both the camera and the target move by the same vector, so the
 * distance and angle the person chose between them never change.
 * Without controls the camera only makes the first step.
 *
 * When following starts or changes to another body there is no first
 * step (the jump would be a teleport), only the smooth part, and the
 * cinematic camera is claimed once so the ambient camera rests.
 * ==========================================================
 */

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { motionStore, type MotionStore } from "../../../../core/cosmos/motion/MotionStore";
import {
  followBody,
  followedBody,
  followedDistance,
  keepFollow,
  subscribeFollow,
  type KeyValue,
} from "../../../../core/cosmos/motion/follow";
import { claimCinematicCamera } from "../cameraOwnership";
import { cancelCameraFlight } from "../cameraFlight";

interface FollowControls {
  target: Vector3;
  update?(): void;
}

export interface MotionFollowProps {
  store?: MotionStore;
}

export default function MotionFollow({ store = motionStore() }: MotionFollowProps = {}) {
  // Reused every frame: no Vector3 is allocated in the loop.
  const lastPos = useRef(new Vector3());
  const hasLast = useRef(false);
  const lastId = useRef<string | null>(null);
  const needClaim = useRef(false);
  const delta = useRef(new Vector3());
  const miss = useRef(new Vector3());
  const dir = useRef(new Vector3());
  const closing = useRef(false);
  // The body the follow listener last heard about, so a change of body
  // is answered once and a later flight is never mistaken for an old one.
  // Seeded with what is followed now, so a mere change of distance on the
  // body already followed is not mistaken for a new hand on the camera.
  const heardId = useRef<string | null>(followedBody());

  // A change of followed body (or stopping) resets the step memory at
  // once, so the next frame never applies a stale jump.
  useEffect(() => {
    return subscribeFollow(() => {
      const id = followedBody();
      hasLast.current = false;
      needClaim.current = id !== null;
      closing.current = id !== null && followedDistance() !== null;
      // Following takes the camera: no older flight may go on pulling it.
      // Only when a body is newly followed — a change of distance is not
      // a new hand on the camera.
      if (id !== null && id !== heardId.current) cancelCameraFlight();
      heardId.current = id;
    });
  }, []);

  // Once, after subscribing: remember the followed body in the browser's
  // own store, and pick up what was saved before the reload. Nothing here
  // runs in useFrame, so no frame ever reads or writes it.
  useEffect(() => {
    let kv: KeyValue | null = null;
    try {
      if (typeof window !== "undefined") {
        const local = (window as unknown as { localStorage?: KeyValue }).localStorage;
        kv = local ?? null;
      }
    } catch {
      kv = null;
    }
    keepFollow(kv);
  }, []);

  // Somebody flying somewhere else ends the following.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onNavigate = () => followBody(null);
    window.addEventListener("cosmos-navigate", onNavigate);
    return () => window.removeEventListener("cosmos-navigate", onNavigate);
  }, []);

  useFrame((state, dt) => {
    store.tick(Date.now());

    const id = followedBody();
    if (id !== lastId.current) {
      lastId.current = id;
      hasLast.current = false;
      needClaim.current = id !== null;
      closing.current = id !== null && followedDistance() !== null;
      // Only on a change of body, never every frame.
      if (id !== null) cancelCameraFlight();
    }
    if (id === null) return;

    const body = store.engine.get(id);
    if (!body) return;

    const controls = (state as unknown as { controls?: FollowControls | null }).controls ?? null;
    const camera = state.camera;

    if (needClaim.current) {
      needClaim.current = false;
      claimCinematicCamera();
    }

    const p = body.position;

    // 1. the step the body made since the last frame
    if (hasLast.current) {
      delta.current.set(p.x - lastPos.current.x, p.y - lastPos.current.y, p.z - lastPos.current.z);
      camera.position.add(delta.current);
      if (controls) controls.target.add(delta.current);
    }
    lastPos.current.set(p.x, p.y, p.z);
    hasLast.current = true;

    // 2. the rest of the way, smoothly — needs a target to close on
    if (!controls) return;
    if (!(dt > 0)) return;
    const k = 1 - Math.exp(-4 * dt);
    miss.current.set(p.x - controls.target.x, p.y - controls.target.y, p.z - controls.target.z);
    miss.current.multiplyScalar(k);
    camera.position.add(miss.current);
    controls.target.add(miss.current);

    // 3. the distance the camera would like, closed the same way and
    //    along the same direction from the target; it ends once the
    //    camera is within one percent, so the person may zoom freely.
    if (closing.current) {
      const want = followedDistance();
      if (want === null || !(want > 0)) {
        closing.current = false;
      } else {
        dir.current.copy(camera.position).sub(controls.target);
        const dist = dir.current.length();
        if (dist > 1e-9) {
          const next = dist + (want - dist) * k;
          const done = Math.abs(next - want) <= want * 0.01;
          dir.current.multiplyScalar((done ? want : next) / dist);
          camera.position.copy(controls.target).add(dir.current);
          if (done) closing.current = false;
        }
      }
    }

    controls.update?.();
  });

  return null;
}
