/**
 * Eagle Eye live layers drawn ON the one 3D Earth.
 *
 * Mounted inside the "EagleEyeEarthLayer" group (a child of the body mesh),
 * so it shares the Earth's rotation, camera and WebGL context. It draws the
 * enabled EarthCore layers (aircraft, vessels, satellites, earthquakes, fires,
 * weather, ALPR) as small coloured points on the sphere. The old flat tile
 * map that used to carry these is gone.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, SphereGeometry, Vector3 } from "three";
import EarthCore from "../../../../core/earth/EarthCore";
import type { EarthState, SpatialEntity } from "../../../../core/earth/EarthTypes";
import { latLonToUnit } from "./earthRoutes";

const MAX_ENTITIES = 400;

const TYPE_COLOR: Record<string, string> = {
  aircraft: "#67e8f9",
  vessel: "#86efac",
  satellite: "#c4b5fd",
  earthquake: "#fca5a5",
  fire: "#fdba74",
  weather: "#a5f3fc",
  alpr: "#f472b6",
};

function visible(state: EarthState): SpatialEntity[] {
  return state.entities
    .filter((e) => Object.values(state.layers).find((l) => l.entityType === e.type)?.enabled ?? false)
    .slice(-MAX_ENTITIES);
}

export default function EarthEntityLayer3D({ radius }: { radius: number }) {
  const { camera } = useThree();
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => new SphereGeometry(1, 8, 6), []);
  const material = useMemo(() => new MeshBasicMaterial({ transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false }), []);
  const dummy = useMemo(() => new Object3D(), []);
  const color = useMemo(() => new Color(), []);
  const world = useMemo(() => new Vector3(), []);
  const scale = useMemo(() => new Vector3(), []);
  const entities = useRef<SpatialEntity[]>([]);
  const dirty = useRef(true);

  useEffect(() => {
    const earth = EarthCore.getInstance();
    const sync = () => {
      entities.current = visible(earth.getState());
      dirty.current = true;
    };
    sync();
    return earth.subscribe(sync);
  }, []);
  useEffect(() => {
    mesh.current?.instanceMatrix.setUsage(DynamicDrawUsage);
    return () => { geometry.dispose(); material.dispose(); };
  }, [geometry, material]);

  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    m.getWorldPosition(world);
    m.parent?.getWorldScale(scale);
    const ws = Math.max(0.0001, scale.x);
    // Sized by height above the ground, so a point stays a point up close.
    const size = (Math.max(0.004, camera.position.distanceTo(world) - radius * ws) * 0.0072) / ws;
    const list = entities.current;
    // Re-place every frame: the size follows the camera distance. 400 sphere
    // matrices is trivial.
    const n = Math.min(list.length, MAX_ENTITIES);
    for (let i = 0; i < MAX_ENTITIES; i += 1) {
      if (i < n) {
        const e = list[i];
        const u = latLonToUnit(e.location.lat, e.location.lon);
        // Lifted no more than the viewer: a fixed lift would put an aircraft
        // behind the camera at city height.
        const room = Math.max(0.0006, (size * ws) / radius);
        const lift = 1 + Math.min(e.type === "satellite" ? 0.12 : e.type === "aircraft" ? 0.03 : 0.008, room * 1.4);
        dummy.position.set(u[0] * radius * lift, u[1] * radius * lift, u[2] * radius * lift);
        dummy.scale.setScalar(size);
        if (dirty.current) m.setColorAt(i, color.set(TYPE_COLOR[e.type] ?? "#fef08a"));
      } else {
        dummy.position.set(0, 0, 0);
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    if (dirty.current && m.instanceColor) m.instanceColor.needsUpdate = true;
    dirty.current = false;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, MAX_ENTITIES]} frustumCulled={false} renderOrder={181} />;
}
