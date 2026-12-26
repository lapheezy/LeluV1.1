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
import type { Group } from "three";
import { motionStore, type MotionStore } from "../../../../core/cosmos/motion/MotionStore";
import type { Vec3 } from "../../../../core/cosmos/motion/kinematics";

export interface MotionBodyProps {
  id: string;
  home: Vec3;
  offset?: boolean;
  store?: MotionStore;
  children?: ReactNode;
}

export default function MotionBody({
  id,
  home,
  offset = false,
  store = motionStore(),
  children,
}: MotionBodyProps) {
  const groupRef = React.useRef<Group>(null);

  // Register the body once (the home objects are plain constants, so this
  // runs once per mount). `engine.add` is idempotent, so a re-run is harmless.
  useEffect(() => {
    store.body(id, home);
  }, [store, id, home]);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    store.tick(Date.now());
    const state = store.engine.get(id) ?? store.body(id, home);
    const p = state.position;
    if (offset) {
      group.position.set(p.x - home.x, p.y - home.y, p.z - home.z);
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
