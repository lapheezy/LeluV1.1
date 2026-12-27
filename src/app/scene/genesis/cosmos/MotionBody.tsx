/**
 * ==========================================================
 * MOTION BODY — one traveller in the cosmos
 *
 * Wraps a piece of the scene and lets the MotionStore move it.
 * The body is registered at its home; every frame the store is
 * ticked and the group is placed at the body's position.
 *
 * With `offset`, the group is placed at (position - home) instead:
 * for children that already draw themselves at their absolute
 * place, so that at rest (position === home) the offset is zero
 * and nothing moves.
 *
 * No React state is touched per frame: the group is moved
 * directly, so a moving body never re-renders.
 * ==========================================================
 */

import React, { useEffect, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { motionStore, type MotionStore } from "../../../../core/cosmos/motion/MotionStore";
import type { Vec3 } from "../../../../core/cosmos/motion/kinematics";

// Scratch objects, reused every frame: nothing is allocated while moving.
const tmpAxis = new Vector3();
const tmpHome = new Vector3();

export interface MotionBodyProps {
  id: string;
  home: Vec3;
  offset?: boolean;
  radius?: number;
  store?: MotionStore;
  children?: ReactNode;
}

export default function MotionBody({
  id,
  home,
  offset = false,
  radius,
  store = motionStore(),
  children,
}: MotionBodyProps) {
  const groupRef = React.useRef<Group>(null);

  // Register the body once (the home objects are plain constants, so this
  // runs once per mount). `engine.add` is idempotent, so a re-run is harmless.
  useEffect(() => {
    store.body(id, home);
    if (radius !== undefined) store.engine.setRadius(id, radius);
  }, [store, id, home, radius]);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    store.tick(Date.now());
    const state = store.engine.get(id) ?? store.body(id, home);
    const p = state.position;

    // The body turns around its own place: the turn by state.angle about
    // state.spin.axis. A zero axis means no turn at all.
    const axis = state.spin.axis;
    tmpAxis.set(axis.x, axis.y, axis.z);
    if (tmpAxis.lengthSq() > 0) {
      tmpAxis.normalize();
      group.quaternion.setFromAxisAngle(tmpAxis, state.angle);
    } else {
      group.quaternion.identity();
    }

    if (offset) {
      // Children draw at their absolute place, so the group stands at
      // position - (home turned by the quaternion): what is drawn at home
      // is always exactly at position, and at angle 0 this is position - home.
      tmpHome.set(home.x, home.y, home.z).applyQuaternion(group.quaternion);
      group.position.set(p.x - tmpHome.x, p.y - tmpHome.y, p.z - tmpHome.z);
    } else {
      group.position.set(p.x, p.y, p.z);
    }
  });

  // Before the first frame the body is at its home: the group sits at the
  // home itself, or at zero when the children already draw at their place.
  const initial: [number, number, number] = offset ? [0, 0, 0] : [home.x, home.y, home.z];

  return (
    <group ref={groupRef} name={`motion:${id}`} position={initial}>
      {children}
    </group>
  );
}
