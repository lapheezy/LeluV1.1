import { useRef, useMemo, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Vector3 } from "three";
import { motionStore, type MotionStore } from "../../../../core/cosmos/motion/MotionStore";

/* Where the Core rests, the same constant CosmosLayer registers the body at. */
const CORE_HOME = { x: 0, y: 0, z: -25 };

/* Scratch vectors, reused every frame: nothing is allocated while moving. */
const tmpFrom = new Vector3();
const tmpTo = new Vector3();
const tmpCore = new Vector3();
const tmpInterp = new Vector3();
interface AuroraPathway {
  id: string;
  fromId: string;
  toId: string;
  type: string;
  energy: number;
}
interface CosmosEntity {
  id: string;
  position: { x: number; y: number; z: number };
}

export default function AuroraPathwayMesh({
  pathway,
  entities,
  store = motionStore(),
}: {
  pathway: AuroraPathway;
  entities: CosmosEntity[];
  store?: MotionStore;
}) {
  const particleRef = useRef<Group>(null);
  const fromEntity = entities.find((e) => e.id === pathway.fromId);
  const toEntity = entities.find((e) => e.id === pathway.toId);

  // memoized geometry and underlying array
  const { geometry, positionArray } = useMemo(() => {
    const arr = new Float32Array(6);
    const geom = new BufferGeometry();
    geom.setAttribute("position", new BufferAttribute(arr, 3));
    return { geometry: geom, positionArray: arr };
  }, []);

  // cleanup on unmount
  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  // The last ends written into the array, as plain numbers: no allocation.
  const prevFrom = useRef({ x: NaN, y: NaN, z: NaN });
  const prevTo = useRef({ x: NaN, y: NaN, z: NaN });

  useFrame(({ clock }) => {
    if (!fromEntity || !toEntity) return;

    // The Core's body, when it exists, has flown away from its home:
    // an end that is the Core follows it by (position - home).
    const coreBody = store.engine.get("core");
    if (coreBody) {
      tmpCore.set(
        coreBody.position.x - CORE_HOME.x,
        coreBody.position.y - CORE_HOME.y,
        coreBody.position.z - CORE_HOME.z,
      );
    } else {
      tmpCore.set(0, 0, 0);
    }

    tmpFrom.set(fromEntity.position.x, fromEntity.position.y, fromEntity.position.z - 25);
    tmpTo.set(toEntity.position.x, toEntity.position.y, toEntity.position.z - 25);
    if (fromEntity.id === "lelu-core") tmpFrom.add(tmpCore);
    if (toEntity.id === "lelu-core") tmpTo.add(tmpCore);

    // Write an end only when it really changed. The last values are kept in
    // the ref objects themselves, so nothing is allocated while moving.
    let changed = false;
    const pf = prevFrom.current;
    if (pf.x !== tmpFrom.x || pf.y !== tmpFrom.y || pf.z !== tmpFrom.z) {
      positionArray[0] = tmpFrom.x;
      positionArray[1] = tmpFrom.y;
      positionArray[2] = tmpFrom.z;
      pf.x = tmpFrom.x;
      pf.y = tmpFrom.y;
      pf.z = tmpFrom.z;
      changed = true;
    }
    const pt = prevTo.current;
    if (pt.x !== tmpTo.x || pt.y !== tmpTo.y || pt.z !== tmpTo.z) {
      positionArray[3] = tmpTo.x;
      positionArray[4] = tmpTo.y;
      positionArray[5] = tmpTo.z;
      pt.x = tmpTo.x;
      pt.y = tmpTo.y;
      pt.z = tmpTo.z;
      changed = true;
    }
    if (changed) {
      (geometry.attributes.position as BufferAttribute).needsUpdate = true;
    }

    // The travelling particle rides the same two ends.
    if (particleRef.current) {
      const progress = (clock.elapsedTime * 0.1 + pathway.energy) % 1;
      tmpInterp.lerpVectors(tmpFrom, tmpTo, progress);
      particleRef.current.position.set(tmpInterp.x, tmpInterp.y, tmpInterp.z);
      particleRef.current.visible = pathway.energy > 0.08;
    }
  });

  if (!fromEntity || !toEntity) return null;

  const pathColor =
    pathway.type === "hierarchy"
      ? "#7dd3fc"
      : pathway.type === "communication"
      ? "#c084fc"
      : pathway.type === "delegation"
      ? "#34d399"
      : pathway.type === "memory"
      ? "#fbbf24"
      : "#94a3b8";

  return (
      <group name={`pathway:${pathway.id}`}>
        <lineSegments name="pathway-line" frustumCulled={false} geometry={geometry}>
          <lineBasicMaterial
            color={pathColor}
            transparent
            opacity={0.08 + pathway.energy * 0.15}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </lineSegments>
        <group ref={particleRef} name="pathway-particle">
          <mesh>
            <sphereGeometry args={[0.03, 6, 6]} />
            <meshStandardMaterial
              color={pathColor}
              emissive={pathColor}
              emissiveIntensity={0.8}
              transparent
              opacity={0.7}
              blending={AdditiveBlending}
            />
          </mesh>
        </group>
      </group>
  );
}
