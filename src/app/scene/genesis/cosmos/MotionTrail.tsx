import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, AdditiveBlending } from "three";
import { motionStore, type MotionStore } from "../../../../core/cosmos/motion/MotionStore";

// Full colours per mode, values 0..1. Kept as plain tuples so the frame loop
// can read them without allocating anything.
const WARM: [number, number, number] = [1.0, 0.2, 0.2];
const MODE_COLORS: Record<string, [number, number, number]> = {
  // bluish: more blue than red
  lightspeed: [0.2, 0.2, 1.0],
  // magenta-like: red and blue high, green low
  cinematic: [1.0, 0.2, 1.0],
};

// Helper: colour for a given motion mode, values 0..1
export function trailColor(mode: string): [number, number, number] {
  const c = MODE_COLORS[mode] ?? WARM;
  return [c[0], c[1], c[2]];
}

export interface MotionTrailProps {
  id: string;
  store?: MotionStore;
  points?: number;
}

export default function MotionTrail({ id, store = motionStore(), points = 64 }: MotionTrailProps) {
  const { scene } = useThree();
  const lineRef = useRef<Line>(null!);
  const geometryRef = useRef<BufferGeometry | null>(null);
  const materialRef = useRef<LineBasicMaterial | null>(null);

  // mutable refs for trail state
const posArrayRef = useRef<Float32Array>(new Float32Array(points * 3));
const colorArrayRef = useRef<Float32Array>(new Float32Array(points * 3));
const countRef = useRef<number>(0);
// const writeIdxRef = useRef<number>(0);
// Last point added, as plain numbers: no object is created per frame.
const lastPosRef = useRef({ x: 0, y: 0, z: 0, has: false });

  useEffect(() => {
    // create geometry
    const geometry = new BufferGeometry();
    // BufferAttribute keeps the array we hand it (Float32BufferAttribute would
    // copy it), so the per-frame writes below reach the GPU buffer.
    geometry.setAttribute("position", new BufferAttribute(posArrayRef.current, 3));
    geometry.setAttribute("color", new BufferAttribute(colorArrayRef.current, 3));
    geometry.setDrawRange(0, 0);
    geometryRef.current = geometry;

    // material
    // depthWrite off: the trail only adds light, so whatever lies behind it
    // (see-through layers included) is drawn as if the line were not there.
    const material = new LineBasicMaterial({
      vertexColors: true,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    materialRef.current = material;

    // line
    const line = new Line(geometry, material);
    line.name = `trail:${id}`;
    line.frustumCulled = false;
    lineRef.current = line;
    scene.add(line);

    return () => {
      scene.remove(line);
      geometry.dispose();
      material.dispose();
    };
  }, [scene, id]);

  useFrame(() => {
    const now = Date.now();
    store.tick(now);
    const state = store.engine.get(id);
    if (!state) return;

    const mode = state.mode;
    const speed = state.speed;
    const pos = state.position;
    const fullColor = trailColor(mode);

    const moving = ["cruise", "highspeed", "lightspeed", "cinematic"].includes(mode) && speed > 5;

    const geometry = geometryRef.current;
    const material = materialRef.current;
    const line = lineRef.current;
    if (!geometry || !material || !line) return;

    if (moving) {
      // distance check
      const last = lastPosRef.current;
      let add = false;
      if (last.has) {
        const dx = pos.x - last.x;
        const dy = pos.y - last.y;
        const dz = pos.z - last.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq >= (speed * 0.02) * (speed * 0.02)) add = true;
      } else {
        add = true;
      }
      if (add) {

        const cnt = countRef.current;

        const posArr = posArrayRef.current;

        if (cnt < points) {

          // append at the end (newest is last)

          const i3 = cnt * 3;

          posArr[i3] = pos.x;

          posArr[i3 + 1] = pos.y;

          posArr[i3 + 2] = pos.z;

          countRef.current = cnt + 1;

        } else {

          // full: drop oldest (shift left by one), write newest at end

          for (let i = 0; i < (points - 1) * 3; i++) {

            posArr[i] = posArr[i + 3];

          }

          const i3 = (points - 1) * 3;

          posArr[i3] = pos.x;

          posArr[i3 + 1] = pos.y;

          posArr[i3 + 2] = pos.z;

        }

        last.x = pos.x;
        last.y = pos.y;
        last.z = pos.z;
        last.has = true;

      }

    } else {

      // not moving: drop one point per frame until none is left

      if (countRef.current > 0) {

        const cnt = countRef.current;

        const posArr = posArrayRef.current;

        const drop = 3;

        for (let i = 0; i < (cnt - 1) * 3; i++) {

          posArr[i] = posArr[i + drop];

        }

        countRef.current = cnt - 1;
        if (countRef.current === 0) {
          lastPosRef.current.has = false;
        }
      }
    }

    // update colors: oldest (index 0) black, newest (last) full colour
    const cnt = countRef.current;
    const colorArr = colorArrayRef.current;
    for (let i = 0; i < cnt; i++) {
      const t = cnt > 1 ? i / (cnt - 1) : 1;
      const ci = i * 3;
      colorArr[ci] = fullColor[0] * t;
      colorArr[ci + 1] = fullColor[1] * t;
      colorArr[ci + 2] = fullColor[2] * t;
    }

    geometry.setDrawRange(0, cnt);
    line.visible = cnt > 0;
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.color.needsUpdate = true;
  });

  return null;
}