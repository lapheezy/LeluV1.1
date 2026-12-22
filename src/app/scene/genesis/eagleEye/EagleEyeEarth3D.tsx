/**
 * ==========================================================
 * EAGLE EYE EARTH — REAL 3D GRAPHICS ON THE SECONDARY EARTH
 *
 * Lives inside the ONE Genesis world canvas, as a child of the
 * secondary Earth group (same camera, same renderer, no new
 * WebGL context). It adds:
 *
 *   markers   activity items as 3D cluster markers: a ring on
 *             the globe surface and an octahedron in the space
 *             above it, grouped into fewer clusters at world
 *             view and split into more markers as the camera
 *             comes closer. Links join nearby markers as arcs.
 *   planes    real 3D aeroplanes flying curated real air
 *             routes with correct heading and a fading trail.
 *   ships     real 3D ships sailing curated real sea lanes
 *             with correct heading and a fading trail.
 *
 * Both the marker count and marker size grow with zoom; the
 * traffic stays the same small set (8 planes, 6 ships) at every
 * zoom, scaled to stay readable in pixels. Routes are curated,
 * not live traffic — the source label is published for the DOM.
 * ==========================================================
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getActivitySnapshot, KIND_COLOR } from "./activity";
import {
  AIR_ROUTES,
  EARTH_ROUTE_FRESHNESS,
  EARTH_ROUTE_SOURCE,
  EARTH_TIME_LABEL,
  SEA_ROUTES,
  clusterMarkers,
  latLonToUnit,
  markerTargetForZoom,
  routePose,
  routeRate,
  slerpUnit,
  type RouteDef,
} from "./earthRoutes";
import { setEarthViewState, setEarthWorld } from "./earthView";
import { earthApproachDir } from "./earthPlacement";
import { claimCinematicCamera } from "../cameraOwnership";

const MAX_MARKERS = 32;
const TRAIL_SEGMENTS = 10;
const LINK_SEGMENTS = 10;
const WORLD_ALTITUDE = 14.2;
const CITY_ALTITUDE = 2.2;

function makePlaneGeometry(): BufferGeometry {
  // Forward is +Z, up is +Y. A low-poly airliner: fuselage, main wing,
  // tailplane and vertical fin.
  const fuselage = new BoxGeometry(0.14, 0.1, 1.0);
  const wing = new BoxGeometry(1.05, 0.045, 0.22).translate(0, 0.0, -0.04);
  const tailplane = new BoxGeometry(0.42, 0.04, 0.14).translate(0, 0.02, -0.42);
  const fin = new BoxGeometry(0.04, 0.22, 0.18).translate(0, 0.13, -0.4);
  const merged = mergeGeometries([fuselage, wing, tailplane, fin], false);
  fuselage.dispose();
  wing.dispose();
  tailplane.dispose();
  fin.dispose();
  return merged ?? new BoxGeometry(0.14, 0.1, 1.0);
}

function makeShipGeometry(): BufferGeometry {
  // Forward is +Z, up is +Y. A low-poly cargo ship: hull, bridge, funnel.
  const hull = new BoxGeometry(0.24, 0.14, 1.0);
  const bridge = new BoxGeometry(0.16, 0.16, 0.26).translate(0, 0.14, -0.18);
  const funnel = new BoxGeometry(0.05, 0.2, 0.08).translate(0, 0.3, -0.28);
  const merged = mergeGeometries([hull, bridge, funnel], false);
  hull.dispose();
  bridge.dispose();
  funnel.dispose();
  return merged ?? new BoxGeometry(0.24, 0.14, 1.0);
}

const PLANE_COLOR = new Color("#bae6fd");
const SHIP_COLOR = new Color("#5eead4");

function markerColor(kinds: string[]): Color {
  for (const kind of kinds) {
    const color = (KIND_COLOR as Record<string, string | undefined>)[kind];
    if (color) return new Color(color);
  }
  return new Color("#67e8f9");
}

interface MoverPlan {
  route: RouteDef;
  rate: number;
  offset: number;
  /** Route angular span in radians (for trail length in route fraction). */
  omega: number;
}

function planFor(routes: RouteDef[]): MoverPlan[] {
  const tmpA = new Vector3();
  const tmpB = new Vector3();
  return routes.map((route, index) => {
    const a = latLonToUnit(route.from.lat, route.from.lon);
    const b = latLonToUnit(route.to.lat, route.to.lon);
    tmpA.set(a[0], a[1], a[2]);
    tmpB.set(b[0], b[1], b[2]);
    const omega = Math.acos(Math.max(-1, Math.min(1, tmpA.dot(tmpB))));
    return {
      route,
      rate: routeRate(route),
      offset: (0.12 + index * 0.117) % 1,
      omega: Math.max(0.05, omega),
    };
  });
}

export default function EagleEyeEarth3D({ radius }: { radius: number }) {
  const { camera, size } = useThree();
  const anchor = useRef<Group>(null);

  const planesRef = useRef<InstancedMesh>(null);
  const shipsRef = useRef<InstancedMesh>(null);
  const trailRef = useRef<LineSegments>(null);
  const aboveRef = useRef<InstancedMesh>(null);
  const surfaceRef = useRef<InstancedMesh>(null);
  const linksRef = useRef<LineSegments>(null);

  const airPlans = useMemo(() => planFor(AIR_ROUTES), []);
  const seaPlans = useMemo(() => planFor(SEA_ROUTES), []);

  const planeGeometry = useMemo(() => makePlaneGeometry(), []);
  const shipGeometry = useMemo(() => makeShipGeometry(), []);
  const planeMaterial = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  const shipMaterial = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  const markerAboveGeometry = useMemo(() => new OctahedronGeometry(1, 0), []);
  const markerRingGeometry = useMemo(() => new RingGeometry(0.58, 1, 10), []);
  const markerAboveMaterial = useMemo(
    () => new MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }),
    [],
  );
  const markerSurfaceMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        transparent: true,
        opacity: 0.72,
        side: DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const linkMaterial = useMemo(
    () =>
      new LineBasicMaterial({
        color: "#67e8f9",
        transparent: true,
        opacity: 0.34,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  const trailGeometry = useMemo(() => {
    const geometry = new BufferGeometry();
    const count = (airPlans.length + seaPlans.length) * TRAIL_SEGMENTS;
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 2 * 3), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(count * 2 * 3), 3));
    return geometry;
  }, [airPlans.length, seaPlans.length]);
  const trailMaterial = useMemo(
    () =>
      new LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  const linksGeometry = useMemo(() => {
    const geometry = new BufferGeometry();
    const maxSegments = MAX_MARKERS * 2 * LINK_SEGMENTS;
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(maxSegments * 2 * 3), 3));
    geometry.setDrawRange(0, 0);
    return geometry;
  }, []);

  useEffect(
    () => () => {
      planeGeometry.dispose();
      shipGeometry.dispose();
      planeMaterial.dispose();
      shipMaterial.dispose();
      markerAboveGeometry.dispose();
      markerRingGeometry.dispose();
      markerAboveMaterial.dispose();
      markerSurfaceMaterial.dispose();
      linkMaterial.dispose();
      trailGeometry.dispose();
      trailMaterial.dispose();
      linksGeometry.dispose();
    },
    [
      planeGeometry,
      shipGeometry,
      planeMaterial,
      shipMaterial,
      markerAboveGeometry,
      markerRingGeometry,
      markerAboveMaterial,
      markerSurfaceMaterial,
      linkMaterial,
      trailGeometry,
      trailMaterial,
      linksGeometry,
    ],
  );

  useEffect(() => {
    const setUsage = (mesh: InstancedMesh | null) => mesh?.instanceMatrix.setUsage(DynamicDrawUsage);
    setUsage(planesRef.current);
    setUsage(shipsRef.current);
    setUsage(aboveRef.current);
    setUsage(surfaceRef.current);
  }, []);

  // The camera can be asked to frame the Earth (click the globe or use the
  // Earth button in the Eagle Eye panel) or return to the core.
  useEffect(() => {
    const flyToEarth = () => {
      const node = anchor.current;
      if (!node) return;
      const center = new Vector3();
      node.updateWorldMatrix(true, false);
      node.getWorldPosition(center);
      // Frame the Earth at its resting slot, not where the screen-safe
      // placement has currently nudged it: while the camera roams, that nudge
      // can leave the globe beside or inside the core's nebula, so the flight
      // would end with the core haze in front of the globe.
      let host: Object3D | null = node.parent;
      while (host && !host.userData.__earthBase) host = host.parent;
      const baseSlot = host?.userData.__earthBase as [number, number, number] | undefined;
      if (host && host.parent && baseSlot) {
        center.set(baseSlot[0], baseSlot[1], baseSlot[2]);
        host.parent.updateWorldMatrix(true, false);
        host.parent.localToWorld(center);
      }
      const scale = new Vector3();
      node.getWorldScale(scale);
      const worldRadius = radius * scale.x;
      // Approach from the viewer's side along a fixed direction per layout,
      // never from wherever the roaming ambient camera happens to be: from
      // the far side the core sits between the camera and the Earth.
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const wide = aspect > 1.2;
      const dirArr = earthApproachDir(aspect);
      const dir = new Vector3(dirArr[0], dirArr[1], dirArr[2]);
      // Wide screens have less free height between the readout and the chat
      // bar, so stand a little further back; the screen-safe placement keeps
      // the globe centred in the free band on every layout.
      const dist = worldRadius * (wide ? 5.9 : 4.6);
      const pos = center.clone().addScaledVector(dir, dist);
      // A deliberate view of the Earth holds the camera: the autonomous
      // ambient drift must not fly away from it right after arrival.
      claimCinematicCamera();
      window.dispatchEvent(
        new CustomEvent("cosmos-navigate", {
          detail: {
            pos: { x: pos.x, y: pos.y, z: pos.z },
            lookAt: { x: center.x, y: center.y, z: center.z },
          },
        }),
      );
    };
    const flyToCore = () => {
      claimCinematicCamera();
      window.dispatchEvent(
        new CustomEvent("cosmos-navigate", {
          detail: { pos: { x: 0, y: 0, z: 5 }, lookAt: { x: 0, y: 0, z: 0 } },
        }),
      );
    };
    window.addEventListener("eagle-eye-fly-earth", flyToEarth);
    window.addEventListener("eagle-eye-fly-core", flyToCore);
    return () => {
      window.removeEventListener("eagle-eye-fly-earth", flyToEarth);
      window.removeEventListener("eagle-eye-fly-core", flyToCore);
    };
  }, [camera, radius]);

  // Scratch objects — no per-frame allocations.
  const dummy = useMemo(() => new Object3D(), []);
  const basis = useMemo(() => new Matrix4(), []);
  const up = useMemo(() => new Vector3(), []);
  const right = useMemo(() => new Vector3(), []);
  const fwd = useMemo(() => new Vector3(), []);
  const up2 = useMemo(() => new Vector3(), []);
  const quat = useMemo(() => new Quaternion(), []);
  const ringNormal = useMemo(() => new Vector3(0, 0, 1), []);
  const color = useMemo(() => new Color(), []);
  const centerWorld = useMemo(() => new Vector3(), []);
  const coreCenter = useMemo(() => new Vector3(0, 1.15, 0), []);
  const scaleVec = useMemo(() => new Vector3(), []);
  const camRight = useMemo(() => new Vector3(), []);
  const ndcCenter = useMemo(() => new Vector3(), []);
  const ndcEdge = useMemo(() => new Vector3(), []);
  const camSpace = useMemo(() => new Vector3(), []);
  const trafficPoint = useMemo(() => new Vector3(), []);
  const screen = useMemo(() => ({ width: 1, height: 1 }), []);

  const runtime = useRef({
    lastMarkerAt: -1,
    lastSignature: "",
    lastClusters: 0,
    lastPublishAt: -1,
    lastState: {
      zoomT: -1,
      altitude: -1,
      markerCount: -1,
      planeCount: -1,
      shipCount: -1,
      earthRadiusPx: -1,
      earthX: -1,
      earthY: -1,
      coreX: -1,
      coreY: -1,
      coreRadiusPx: -1,
      activityCount: -1,
    },
  });

  /** Projected pixel radius of a sphere at `center` with world `r`. */
  const projectedRadius = (center: Vector3, r: number): number => {
    if (screen.width <= 0 || screen.height <= 0) return 0;
    camSpace.copy(center).applyMatrix4(camera.matrixWorldInverse);
    if (camSpace.z >= 0) return 0;
    camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    ndcCenter.copy(center).project(camera);
    ndcEdge.copy(center).addScaledVector(camRight, r).project(camera);
    const cx = (ndcCenter.x * 0.5 + 0.5) * screen.width;
    const cy = (-ndcCenter.y * 0.5 + 0.5) * screen.height;
    const ex = (ndcEdge.x * 0.5 + 0.5) * screen.width;
    const ey = (-ndcEdge.y * 0.5 + 0.5) * screen.height;
    return Math.hypot(ex - cx, ey - cy);
  };

  const refreshMarkers = (zoomT: number, dist: number, worldScale: number, radiusLocal: number) => {
    const aboveMesh = aboveRef.current;
    const surfaceMesh = surfaceRef.current;
    const links = linksRef.current;
    if (!aboveMesh || !surfaceMesh || !links) return;

    const items = getActivitySnapshot();
    const target = markerTargetForZoom(zoomT);
    const clusters = clusterMarkers(
      items.map((item) => ({ id: item.id, kind: item.kind })),
      target,
    );
    const signature = `${Math.round(zoomT * 40)}:${clusters.map((c) => `${c.lat.toFixed(1)},${c.lon.toFixed(1)}:${c.count}`).join("|")}`;
    if (signature === runtime.current.lastSignature) return;
    runtime.current.lastSignature = signature;
    runtime.current.lastClusters = clusters.length;

    const sizeLocal = (markerWorld: number) => markerWorld / Math.max(0.0001, worldScale);
    const zoomGrow = 1 + 0.4 * zoomT;
    const aboveBase = sizeLocal(dist * 0.013) * zoomGrow;
    const ringBase = sizeLocal(dist * 0.011) * zoomGrow;

    for (let i = 0; i < MAX_MARKERS; i += 1) {
      if (i < clusters.length) {
        const cluster = clusters[i];
        const unit = latLonToUnit(cluster.lat, cluster.lon);
        const grow = 0.72 + 0.17 * Math.min(cluster.count, 6);
        up.set(unit[0], unit[1], unit[2]);
        color.copy(markerColor(cluster.kinds));
        const aboveRadius = radiusLocal * (1.06 + 0.02 * Math.min(cluster.count, 3));
        dummy.position.set(up.x * aboveRadius, up.y * aboveRadius, up.z * aboveRadius);
        dummy.quaternion.identity();
        dummy.scale.setScalar(aboveBase * grow);
        dummy.updateMatrix();
        aboveMesh.setMatrixAt(i, dummy.matrix);
        aboveMesh.setColorAt(i, color);

        const ringRadius = radiusLocal * 1.007;
        dummy.position.set(up.x * ringRadius, up.y * ringRadius, up.z * ringRadius);
        quat.setFromUnitVectors(ringNormal, up);
        dummy.quaternion.copy(quat);
        dummy.scale.setScalar(ringBase * grow * 1.15);
        dummy.updateMatrix();
        surfaceMesh.setMatrixAt(i, dummy.matrix);
        surfaceMesh.setColorAt(i, color);
      } else {
        dummy.position.set(0, 0, 0);
        dummy.quaternion.identity();
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        aboveMesh.setMatrixAt(i, dummy.matrix);
        surfaceMesh.setMatrixAt(i, dummy.matrix);
      }
    }
    aboveMesh.instanceMatrix.needsUpdate = true;
    if (aboveMesh.instanceColor) aboveMesh.instanceColor.needsUpdate = true;
    surfaceMesh.instanceMatrix.needsUpdate = true;
    if (surfaceMesh.instanceColor) surfaceMesh.instanceColor.needsUpdate = true;

    // Links: each marker joins its two nearest neighbours with a raised
    // great-circle arc, so clusters read as a connected network on zoom.
    const units = clusters.map((c) => latLonToUnit(c.lat, c.lon));
    const position = linksGeometry.getAttribute("position") as BufferAttribute;
    let vertex = 0;
    const linkRadius = radiusLocal * 1.035;
    const edges = new Set<string>();
    for (let i = 0; i < units.length; i += 1) {
      const a = units[i];
      const nearest: Array<{ j: number; d: number }> = [];
      for (let j = 0; j < units.length; j += 1) {
        if (i === j) continue;
        const b = units[j];
        const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        nearest.push({ j, d });
      }
      nearest.sort((p, q) => q.d - p.d);
      for (const pick of nearest.slice(0, 2)) {
        const lo = Math.min(i, pick.j);
        const hi = Math.max(i, pick.j);
        const key = `${lo}:${hi}`;
        if (edges.has(key)) continue;
        edges.add(key);
        const b = units[pick.j];
        let prev = slerpUnit(a, b, 0);
        for (let s = 1; s <= LINK_SEGMENTS; s += 1) {
          const next = slerpUnit(a, b, s / LINK_SEGMENTS);
          if ((vertex + 2) * 3 <= position.array.length) {
            position.setXYZ(vertex, prev[0] * linkRadius, prev[1] * linkRadius, prev[2] * linkRadius);
            position.setXYZ(vertex + 1, next[0] * linkRadius, next[1] * linkRadius, next[2] * linkRadius);
            vertex += 2;
          }
          prev = next;
        }
      }
    }
    position.needsUpdate = true;
    linksGeometry.setDrawRange(0, vertex);
  };

  useFrame((state, _delta) => {
    const node = anchor.current;
    if (!node) return;
    node.updateWorldMatrix(true, false);
    node.getWorldPosition(centerWorld);
    node.getWorldScale(scaleVec);
    const worldRadius = radius * scaleVec.x;
    const worldScale = Math.max(0.0001, scaleVec.x);
    setEarthWorld(centerWorld, worldRadius);

    const dist = camera.position.distanceTo(centerWorld);
    const altitude = dist / Math.max(0.0001, worldRadius);
    const zoomT = Math.max(0, Math.min(1, (WORLD_ALTITUDE - altitude) / (WORLD_ALTITUDE - CITY_ALTITUDE)));
    const elapsed = state.clock.elapsedTime;

    /* --------------------------- traffic --------------------------- */
    const planeMesh = planesRef.current;
    const shipMesh = shipsRef.current;
    const trail = trailRef.current;
    const trailPos = trailGeometry.getAttribute("position") as BufferAttribute;
    const trailCol = trailGeometry.getAttribute("color") as BufferAttribute;
    let trailVertex = 0;

    const placeMovers = (
      mesh: InstancedMesh | null,
      plans: MoverPlan[],
      kind: "air" | "sea",
      baseColor: Color,
    ) => {
      if (!mesh) return;
      const sizeWorld = dist * (kind === "air" ? 0.022 : 0.018);
      const sizeLocal = sizeWorld / worldScale;
      const lift = kind === "air" ? 1.045 : 1.004;
      const moverRadius = radius * lift;
      const trailAngular = kind === "air" ? 0.24 : 0.12;
      for (let i = 0; i < plans.length; i += 1) {
        const plan = plans[i];
        const fraction = (((plan.offset + elapsed * plan.rate) % 1) + 1) % 1;
        const pose = routePose(plan.route, fraction);
        const unit = pose.position;
        up.set(unit[0], unit[1], unit[2]);
        fwd.set(pose.tangent[0], pose.tangent[1], pose.tangent[2]);
        right.crossVectors(up, fwd).normalize();
        up2.crossVectors(fwd, right).normalize();
        basis.makeBasis(right, up2, fwd);
        quat.setFromRotationMatrix(basis);

        dummy.position.set(up.x * moverRadius, up.y * moverRadius, up.z * moverRadius);
        dummy.quaternion.copy(quat);
        dummy.scale.setScalar(sizeLocal);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        // Fading trail behind the mover along the same great-circle route.
        const step = trailAngular / plan.omega / TRAIL_SEGMENTS;
        for (let s = 0; s < TRAIL_SEGMENTS; s += 1) {
          const fHead = Math.max(0, fraction - s * step);
          const fTail = Math.max(0, fraction - (s + 1) * step);
          const head = routePose(plan.route, fHead).position;
          const tail = routePose(plan.route, fTail).position;
          const fade = 1 - s / TRAIL_SEGMENTS;
          trailPos.setXYZ(trailVertex, head[0] * moverRadius, head[1] * moverRadius, head[2] * moverRadius);
          trailCol.setXYZ(trailVertex, baseColor.r * fade, baseColor.g * fade, baseColor.b * fade);
          trailVertex += 1;
          trailPos.setXYZ(trailVertex, tail[0] * moverRadius, tail[1] * moverRadius, tail[2] * moverRadius);
          trailCol.setXYZ(trailVertex, baseColor.r * fade * 0.92, baseColor.g * fade * 0.92, baseColor.b * fade * 0.92);
          trailVertex += 1;
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    placeMovers(planeMesh, airPlans, "air", PLANE_COLOR);
    placeMovers(shipMesh, seaPlans, "sea", SHIP_COLOR);
    if (trail) {
      trailPos.needsUpdate = true;
      trailCol.needsUpdate = true;
    }

    /* --------------------------- markers --------------------------- */
    const nowMs = typeof performance !== "undefined" ? performance.now() : elapsed * 1000;
    if (nowMs - runtime.current.lastMarkerAt > 260) {
      runtime.current.lastMarkerAt = nowMs;
      refreshMarkers(zoomT, dist, worldScale, radius);
    }

    /* ------------------------ publish to DOM ------------------------ */
    if (nowMs - runtime.current.lastPublishAt > 120) {
      runtime.current.lastPublishAt = nowMs;
      screen.width = size.width;
      screen.height = size.height;
      const earthRadiusPx = Math.round(projectedRadius(centerWorld, worldRadius));
      ndcCenter.copy(centerWorld).project(camera);
      const earthX = Math.round((ndcCenter.x * 0.5 + 0.5) * size.width);
      const earthY = Math.round((-ndcCenter.y * 0.5 + 0.5) * size.height);
      const coreRadiusPx = Math.round(projectedRadius(coreCenter, 0.9));
      ndcCenter.copy(coreCenter).project(camera);
      const coreX = Math.round((ndcCenter.x * 0.5 + 0.5) * size.width);
      const coreY = Math.round((-ndcCenter.y * 0.5 + 0.5) * size.height);
      // Projected screen positions of every plane and ship, for the proof: two
      // frames a few seconds apart must show them at new coordinates.
      const traffic: Array<{ id: string; kind: string; fraction: number; x: number; y: number }> = [];
      const pushTraffic = (plans: MoverPlan[], kind: "air" | "sea") => {
        const lift = kind === "air" ? 1.045 : 1.004;
        const moverRadius = radius * lift;
        for (const plan of plans) {
          const fraction = (((plan.offset + elapsed * plan.rate) % 1) + 1) % 1;
          const pose = routePose(plan.route, fraction);
          trafficPoint.set(pose.position[0] * moverRadius, pose.position[1] * moverRadius, pose.position[2] * moverRadius);
          node.localToWorld(trafficPoint);
          trafficPoint.project(camera);
          traffic.push({
            id: plan.route.id,
            kind,
            fraction: Math.round(fraction * 10000) / 10000,
            x: Math.round((trafficPoint.x * 0.5 + 0.5) * size.width),
            y: Math.round((-trafficPoint.y * 0.5 + 0.5) * size.height),
          });
        }
      };
      pushTraffic(airPlans, "air");
      pushTraffic(seaPlans, "sea");
      (window as unknown as { __leluEarthTraffic?: typeof traffic }).__leluEarthTraffic = traffic;

      const items = getActivitySnapshot();
      const last = runtime.current.lastState;
      const next = {
        zoomT: Math.round(zoomT * 100) / 100,
        altitude: Math.round(altitude * 10) / 10,
        markerCount: runtime.current.lastClusters,
        planeCount: AIR_ROUTES.length,
        shipCount: SEA_ROUTES.length,
        earthRadiusPx,
        earthX,
        earthY,
        coreX,
        coreY,
        coreRadiusPx,
        activityCount: items.length,
      };
      const changed =
        next.zoomT !== last.zoomT ||
        next.altitude !== last.altitude ||
        next.markerCount !== last.markerCount ||
        next.earthRadiusPx !== last.earthRadiusPx ||
        next.earthX !== last.earthX ||
        next.earthY !== last.earthY ||
        next.coreX !== last.coreX ||
        next.coreY !== last.coreY ||
        next.coreRadiusPx !== last.coreRadiusPx ||
        next.activityCount !== last.activityCount;
      if (changed) {
        runtime.current.lastState = next;
        setEarthViewState({
          ...next,
          source: EARTH_ROUTE_SOURCE,
          freshness: EARTH_ROUTE_FRESHNESS,
          timeLabel: EARTH_TIME_LABEL,
          camera: [
            Math.round(camera.position.x * 100) / 100,
            Math.round(camera.position.y * 100) / 100,
            Math.round(camera.position.z * 100) / 100,
          ],
        });
      }
    }
  });

  return (
    <group ref={anchor} name="EagleEyeEarthLayer">
      <instancedMesh
        ref={planesRef}
        args={[planeGeometry, planeMaterial, airPlans.length]}
        frustumCulled={false}
        renderOrder={180}
      />
      <instancedMesh
        ref={shipsRef}
        args={[shipGeometry, shipMaterial, seaPlans.length]}
        frustumCulled={false}
        renderOrder={180}
      />
      <lineSegments ref={trailRef} geometry={trailGeometry} material={trailMaterial} renderOrder={179} />
      <lineSegments ref={linksRef} geometry={linksGeometry} material={linkMaterial} renderOrder={177} />
      <instancedMesh
        ref={surfaceRef}
        args={[markerRingGeometry, markerSurfaceMaterial, MAX_MARKERS]}
        frustumCulled={false}
        renderOrder={176}
      />
      <instancedMesh
        ref={aboveRef}
        args={[markerAboveGeometry, markerAboveMaterial, MAX_MARKERS]}
        frustumCulled={false}
        renderOrder={178}
      />
    </group>
  );
}
