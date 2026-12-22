/**
 * ==========================================================
 * EAGLE EYE — IN-CANVAS PROJECTION PROBE
 *
 * Mounted inside the ONE Genesis world canvas. It draws nothing
 * and creates no geometry, context or scene: it projects the
 * activity items onto points around the Earth core using the
 * existing camera, so the DOM markers follow the user's own
 * drag / wheel / touch camera and stay on or near the core.
 * ==========================================================
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { Vector3, type PerspectiveCamera } from "three";
import { getActivitySnapshot } from "./activity";
import { coreDirection, setProjectedMarkers, type ProjectedMarker } from "./projection";

const CORE_CENTER = new Vector3(0, 1.15, 0);
const MAX_MARKERS = 32;
const REFRESH_MS = 90;

const worldPoint = new Vector3();
const projected = new Vector3();
const centerNdc = new Vector3();
const limbNdc = new Vector3();
const rightAxis = new Vector3();
const toCore = new Vector3();
const toCam = new Vector3();

export default function EagleEyeProbe() {
  const { camera, size } = useThree();
  const lastRun = useRef(0);
  const hidden = useRef(false);

  useFrame((state) => {
    const now = state.clock.elapsedTime * 1000;
    const stamp = typeof performance !== "undefined" ? performance.now() : now;
    if (stamp - lastRun.current < REFRESH_MS) return;
    lastRun.current = stamp;

    const items = getActivitySnapshot().slice(0, MAX_MARKERS);
    if (items.length === 0) {
      if (!hidden.current) {
        hidden.current = true;
        setProjectedMarkers([]);
      }
      return;
    }
    hidden.current = false;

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
    const persp = camera as PerspectiveCamera;
    void persp;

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

      toCore.copy(worldPoint).sub(CORE_CENTER);
      const front = toCore.dot(toCam) > 0;

      projected.copy(worldPoint).project(camera);
      let x = (projected.x * 0.5 + 0.5) * width;
      let y = (-projected.y * 0.5 + 0.5) * height;

      if (!front) {
        // Far side: pin the marker to the core limb in its own direction so
        // every activity stays visible near the core from any camera angle.
        let dx = x - centerX;
        let dy = y - centerY;
        const length = Math.hypot(dx, dy);
        if (length < 0.001) {
          dx = Math.cos(lonRad);
          dy = -Math.sin(latRad);
        }
        const norm = Math.hypot(dx, dy) || 1;
        x = centerX + (dx / norm) * limbPx;
        y = centerY + (dy / norm) * limbPx;
      }

      const visible =
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        x > -40 &&
        x < width + 40 &&
        y > -40 &&
        y < height + 40;
      next.push({ id: item.id, x, y, behind: !front, visible });
    }
    setProjectedMarkers(next);
  });

  return null;
}
