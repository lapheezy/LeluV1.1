import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { motionStore } from "../../../../core/cosmos/motion/MotionStore";
import type { MotionStore } from "../../../../core/cosmos/motion/MotionStore";
import { discovery } from "../../../../core/cosmos/space/Discovery";
import type { Discovery } from "../../../../core/cosmos/space/Discovery";
import { sectorKeyAt } from "../../../../core/cosmos/space/Sectors";
import type { Vec3 } from "../../../../core/cosmos/motion/kinematics";

/**
 * Watches the camera ("you") and every travelling body, and tells the
 * discovery engine whenever one of them enters a sector it was not in the
 * frame before. Draws nothing and holds no React state.
 */
export default function RegionTracker({
  store = motionStore(),
  regions = discovery(),
}: {
  store?: MotionStore;
  regions?: Discovery;
} = {}) {
  const { camera } = useThree();
  const lastPosition = useRef(new Map<string, Vec3>());
  const lastSector = useRef(new Map<string, string>());

  useFrame(() => {
    const seen = new Set<string>();

    const look = (by: string, position: Vec3) => {
      seen.add(by);
      const key = sectorKeyAt(position);
      const keyId = `${key.x}:${key.y}:${key.z}`;
      const known = lastSector.current.has(by);
      const previous =
        lastPosition.current.get(by) ?? (by === "you" ? null : regions.last(by));
      if (!known || lastSector.current.get(by) !== keyId) {
        regions.visit(previous, position, by);
        lastSector.current.set(by, keyId);
        // The camera did not fly while the page was closed, so only bodies
        // are remembered for the next page load.
        if (by !== "you") regions.reached(by, position);
      }
      lastPosition.current.set(by, { x: position.x, y: position.y, z: position.z });
    };

    look("you", camera.position);
    for (const body of store.engine.list()) look(body.id, body.position);

    // Forget travellers that are gone, so the maps do not grow forever.
    for (const id of Array.from(lastPosition.current.keys())) {
      if (!seen.has(id)) {
        lastPosition.current.delete(id);
        lastSector.current.delete(id);
      }
    }
  });

  return null;
}
