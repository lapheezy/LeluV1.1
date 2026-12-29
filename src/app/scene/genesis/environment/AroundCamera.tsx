import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

const tmpVec = new THREE.Vector3();
const tmpMat = new THREE.Matrix4();

export default function AroundCamera({ children }: { children: React.ReactNode }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const group = groupRef.current;
    const parent = group?.parent;
    if (!group || !parent) return;

    // The groups above may be moved, turned and scaled: bring the parent's
    // world matrix up to date, then express the camera's world place in the
    // parent's own coordinates.
    parent.updateWorldMatrix(true, false);
    state.camera.getWorldPosition(tmpVec);
    tmpVec.applyMatrix4(tmpMat.copy(parent.matrixWorld).invert());
    group.position.copy(tmpVec);
  });

  return (
    <group ref={groupRef} name="around-camera">
      {children}
    </group>
  );
}
