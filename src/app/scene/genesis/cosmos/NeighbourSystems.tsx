/**
 * ==========================================================
 * NEIGHBOUR SYSTEMS — three solar systems of their own
 *
 * Each neighbour is a MotionBody at its own home, so it travels
 * only by its own command. Inside it a scaled group holds a
 * full SolarSystem (without its own light, to save drawing
 * time) tilted a little so the systems do not all lie flat.
 * ==========================================================
 */

import MotionBody from "./MotionBody";
import SolarSystem from "./SolarSystem";
import { motionStore, type MotionStore } from "../../../../core/cosmos/motion/MotionStore";
import type { Vec3 } from "../../../../core/cosmos/motion/kinematics";

export interface NeighbourSystemDef {
  id: string;
  home: Vec3;
  scale: number;
  tilt: number;
}

export const NEIGHBOUR_SYSTEMS: NeighbourSystemDef[] = [
  // Three neighbours, each far from the existing homes and from each other.
  { id: "solar-system-2", home: { x: -140, y: 20, z: 60 }, scale: 0.6, tilt: 0.35 },
  { id: "solar-system-3", home: { x: 40, y: -60, z: 150 }, scale: 0.45, tilt: -0.6 },
  { id: "solar-system-4", home: { x: 180, y: 40, z: 40 }, scale: 0.8, tilt: 1.1 },
];

export default function NeighbourSystems({
  store = motionStore(),
  clock = Date.now,
}: {
  store?: MotionStore;
  clock?: () => number;
}) {
  return (
    <>
      {NEIGHBOUR_SYSTEMS.map((system) => (
        <MotionBody key={system.id} id={system.id} home={system.home} radius={4 * system.scale} store={store}>
          <group name={`system:${system.id}`} scale={system.scale}>
            <SolarSystem light={false} tilt={system.tilt} clock={clock} />
          </group>
        </MotionBody>
      ))}
    </>
  );
}
