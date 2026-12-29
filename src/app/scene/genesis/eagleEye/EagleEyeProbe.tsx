/**
 * ==========================================================
 * EAGLE EYE — IN-CANVAS PROJECTION PROBE
 *
 * Mounted inside the ONE Genesis world canvas. It draws nothing
 * and creates no geometry, context or scene: it projects the
 * activity items and the Eagle Eye architecture nodes onto
 * points around the Earth core using the existing camera, so
 * the DOM markers follow the user's own drag / wheel / touch
 * camera and stay on or near the core.
 * ==========================================================
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { Vector3 } from "three";
import { getActivitySnapshot } from "./activity";
import { ARCH_NODES, getArchUi } from "./architecture";
import {
  coreDirection,
  setProjectedArchNodes,
  setProjectedMarkers,
  type ProjectedMarker,
} from "./projection";

const CORE_CENTER = new Vector3(0, 1.15, 0);
const MAX_MARKERS = 48;
const REFRESH_MS = 90;

const worldPoint = new Vector3();
const projected = new Vector3();
const centerNdc = new Vector3();
const limbNdc = new Vector3();
const rightAxis = new Vector3();
const toCore = new Vector3();
const toCam = new Vector3();

/** Project one world point; far-side points pin to the core limb. */
function projectPoint(
  world: Vector3,
  camera: Parameters<typeof worldPoint.project>[0],
  width: number,
  height: number,
  centerX: number,
  centerY: number,
  limbPx: number,
): { x: number; y: number; behind: boolean; visible: boolean } {
  toCore.copy(world).sub(CORE_CENTER);
  const front = toCore.dot(toCam) > 0;
  projected.copy(world).project(camera);
  let x = (projected.x * 0.5 + 0.5) * width;
  let y = (-projected.y * 0.5 + 0.5) * height;
  if (!front) {
    let dx = x - centerX;
    let dy = y - centerY;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) {
      dx = toCore.x;
      dy = -toCore.y;
    }
    const norm = Math.hypot(dx, dy) || 1;
    x = centerX + (dx / norm) * limbPx;
    y = centerY + (dy / norm) * limbPx;
  }
  const visible =
    Number.isFinite(x) && Number.isFinite(y) && x > -40 && x < width + 40 && y > -40 && y < height + 40;
  return { x, y, behind: !front, visible };
}

export default function EagleEyeProbe() {
  const { camera, size } = useThree();
  const lastRun = useRef(0);
  const hidden = useRef(false);

  useFrame((state) => {
    const now = state.clock.elapsedTime * 1000;
    const stamp = typeof performance !== "undefined" ? performance.now() : now;
    if (stamp - lastRun.current < REFRESH_MS) return;
    lastRun.current = stamp;

    const width = size.width;
    const height = size.height;
    if (width <= 0 || height <= 0) return;

    // Core centre and limb in screen pixels, from the live camera.
    centerNdc.copy(CORE_CENTER).project(camera);
    const centerX = (centerNdc.x * 0.5 + 0.5) * width;
    const centerY = (-centerNdc.y * 0.5 + 0.5) * height;

    rightAxis.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    limbNdc.copy(CORE_CENTER).addScaledVector(rightAxis, 2.35).project(camera);
    const limbX = (limbNdc.x * 0.5 + 0.5) * width;
    const limbY = (-limbNdc.y * 0.5 + 0.5) * height;
    const limbPx = Math.max(8, Math.hypot(limbX - centerX, limbY - centerY));

    toCam.copy(camera.position).sub(CORE_CENTER);

    /* ------------------------- activity markers ------------------------- */
    const items = getActivitySnapshot().slice(0, MAX_MARKERS);
    if (items.length === 0) {
      if (!hidden.current) {
        hidden.current = true;
        setProjectedMarkers([]);
      }
    } else {
      hidden.current = false;
      const next: ProjectedMarker[] = [];
      for (const item of items) {
        const { lat, lon, radius } = coreDirection(item.id);
        const latRad = (lat * Math.PI) / 180;
        const lonRad = (lon * Math.PI) / 180;
        const horizontal = Math.cos(latRad) * radius;
        worldPoint.set(
          CORE_CENTER.x + horizontal * Math.sin(lonRad),
          CORE_CENTER.y + Math.sin(latRad) * radius,
          CORE_CENTER.z + horizontal * Math.cos(lonRad),
        );
        const p = projectPoint(worldPoint, camera, width, height, centerX, centerY, limbPx);
        next.push({ id: item.id, ...p });
      }
      setProjectedMarkers(next);
    }

    /* ------------------------ architecture nodes ------------------------ */
    const ui = getArchUi();
    const arch: ProjectedMarker[] = [];
    for (const node of ARCH_NODES) {
      if (ui.hiddenLayers.includes(node.layer)) continue;
      worldPoint.set(
        CORE_CENTER.x + node.local[0],
        CORE_CENTER.y + node.local[1],
        CORE_CENTER.z + node.local[2],
      );
      const p = projectPoint(worldPoint, camera, width, height, centerX, centerY, limbPx);
      arch.push({ id: node.id, ...p });
    }
    setProjectedArchNodes(arch);
  });

  return null;
}
