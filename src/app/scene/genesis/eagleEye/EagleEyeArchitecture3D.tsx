/**
 * ==========================================================
 * EAGLE EYE — 3D ARCHITECTURE AROUND THE EXISTING CORE
 *
 * Lives inside the ONE Genesis world canvas, in the same group
 * as the Earth core and its orbital rings. It adds only light
 * geometry: five thin orbital rings, one instanced octahedron
 * mesh for the architecture nodes and two line sets for the
 * connection pathways. No new context, camera or renderer.
 *
 * Node positions are fixed in world space so the DOM overlay's
 * projected markers and the 3D nodes stay together. Rings and
 * live nodes move on their own, driven by real activity.
 * ==========================================================
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  RingGeometry,
} from "three";
import {
  ARCH_LAYERS,
  ARCH_LAYER_ORDER,
  ARCH_NODES,
  getArchitectureSnapshot,
  getArchUi,
  subscribeArchitecture,
  subscribeArchUi,
  type ArchLayerId,
  type ArchNode,
} from "./architecture";

const TILT: Record<ArchLayerId, number> = {
  nucleus: 0.10,
  cognitive: 0.20,
  operational: -0.12,
  observation: 0.28,
  external: -0.20,
};

function buildEdges(): Float32Array {
  const out: number[] = [];
  const byLayer = new Map<ArchLayerId, typeof ARCH_NODES>();
  for (const id of ARCH_LAYER_ORDER) byLayer.set(id, ARCH_NODES.filter((n) => n.layer === id));
  // Each layer is wired in a ring; inner layers also feed the layer outside them.
  for (const id of ARCH_LAYER_ORDER) {
    const list = byLayer.get(id)!;
    for (let i = 0; i < list.length; i += 1) {
      const a = list[i].local;
      const b = list[(i + 1) % list.length].local;
      out.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }
    const innerId = ARCH_LAYER_ORDER[ARCH_LAYER_ORDER.indexOf(id) - 1];
    const inner = innerId ? byLayer.get(innerId)! : [];
    if (inner.length > 0) {
      for (let i = 0; i < list.length; i += 1) {
        const a = list[i].local;
        const b = inner[i % inner.length].local;
        out.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
    }
  }
  return new Float32Array(out);
}

/** Highlighted pathways from a selected node to its neighbours and nucleus. */
function buildSelectedEdges(node: ArchNode | undefined): Float32Array {
  if (!node) return new Float32Array(0);
  const out: number[] = [];
  const a = node.local;
  const same = ARCH_NODES.filter((n) => n.layer === node.layer);
  const index = same.findIndex((n) => n.id === node.id);
  const neighbours = [same[(index + 1) % same.length], same[(index - 1 + same.length) % same.length], same[(index + Math.ceil(same.length / 2)) % same.length]];
  for (const other of neighbours) {
    if (!other) continue;
    out.push(a[0], a[1], a[2], other.local[0], other.local[1], other.local[2]);
  }
  // Pathway to the nucleus centre.
  out.push(a[0], a[1], a[2], 0, 0, 0);
  return new Float32Array(out);
}

function toGeometry(points: Float32Array): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  return geometry;
}

const NODE_ARRAY = ARCH_NODES;
const IDLE = new Color("#475569");
// Parsed once per layer: the frame loop used to build a new Color for every
// idle node on every frame.
const LAYER_COLORS: Record<string, Color> = Object.fromEntries(
  Object.entries(ARCH_LAYERS).map(([id, layer]) => [id, new Color(layer.color)]),
);

export default function EagleEyeArchitecture3D() {
  const snapshot = useSyncExternalStore(subscribeArchitecture, getArchitectureSnapshot, getArchitectureSnapshot);
  const ui = useSyncExternalStore(subscribeArchUi, getArchUi, getArchUi);

  const nodeMesh = useRef<InstancedMesh>(null);
  const rings = useRef<Array<Mesh | null>>([]);
  const dummy = useMemo(() => new Object3D(), []);
  const color = useMemo(() => new Color(), []);
  const statusById = useMemo(() => new Map(snapshot.nodes.map((n) => [n.id, n.status])), [snapshot]);

  const nodeGeometry = useMemo(() => new OctahedronGeometry(0.062, 0), []);
  const nodeMaterial = useMemo(() => new MeshBasicMaterial({ transparent: true, opacity: 0.96, depthWrite: false }), []);
  const ringGeometry = useMemo(() => new Map(ARCH_LAYER_ORDER.map((id) => [id, new RingGeometry(ARCH_LAYERS[id].radius - 0.01, ARCH_LAYERS[id].radius + 0.01, 96, 1)])), []);

  const edges = useMemo(() => toGeometry(buildEdges()), []);
  const selectedNode = ui.selectedId ? ARCH_NODES.find((n) => n.id === ui.selectedId) : undefined;
  const selectedEdges = useMemo(() => toGeometry(buildSelectedEdges(selectedNode)), [selectedNode]);
  const edgeMaterial = useMemo(
    () => new MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false }),
    [],
  );
  const selectedMaterial = useMemo(
    () => new MeshBasicMaterial({ color: "#fef3c7", transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false }),
    [],
  );

  useEffect(() => {
    if (nodeMesh.current) nodeMesh.current.instanceMatrix.setUsage(DynamicDrawUsage);
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const hidden = ui.hiddenLayers;

    let nucleusLive = false;
    for (const n of snapshot.nodes) {
      if (n.layer === "nucleus" && n.status === "live") {
        nucleusLive = true;
        break;
      }
    }

    // Rotating orbital structures: faster on layers with current activity.
    ARCH_LAYER_ORDER.forEach((id, i) => {
      const ring = rings.current[i];
      if (!ring) return;
      const isHidden = hidden.includes(id);
      ring.visible = !isHidden;
      if (isHidden) return;
      const active = id === "nucleus" && nucleusLive;
      ring.rotation.z += delta * (active ? 0.22 : 0.055) * (i % 2 === 0 ? 1 : -1);
      const material = ring.material as MeshBasicMaterial;
      material.opacity = ui.selectedId && selectedNode?.layer === id ? 0.55 : 0.22;
    });

    const mesh = nodeMesh.current;
    if (!mesh) return;
    for (let i = 0; i < NODE_ARRAY.length; i += 1) {
      const node = NODE_ARRAY[i];
      const status = statusById.get(node.id) ?? "idle";
      const isHidden = hidden.includes(node.layer);
      const isSelected = ui.selectedId === node.id;
      const pulse = status === "live" ? 1 + 0.14 * Math.sin(t * 3.2 + i) : 1;
      const scale = isHidden ? 0 : (isSelected ? 1.85 : status === "unavailable" ? 0.78 : 1) * pulse;
      dummy.position.set(node.local[0], node.local[1] + (status === "live" ? Math.sin(t * 1.4 + i) * 0.015 : 0), node.local[2]);
      dummy.rotation.set(t * 0.25 + i, t * 0.4 + i * 0.5, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (isSelected) color.set("#ffffff");
      else if (status === "unavailable") color.set("#64748b");
      else if (status === "history") color.set("#fde68a");
      else if (status === "idle") color.copy(IDLE).lerp(LAYER_COLORS[node.layer], 0.35);
      else color.copy(LAYER_COLORS[node.layer]);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group name="EagleEyeArchitecture">
      {ARCH_LAYER_ORDER.map((id, i) => (
        <mesh
          key={id}
          ref={(el) => {
            rings.current[i] = el;
          }}
          geometry={ringGeometry.get(id)}
          rotation={[-Math.PI / 2 + TILT[id], 0, 0]}
          renderOrder={3}
        >
          <meshBasicMaterial
            color={ARCH_LAYERS[id].color}
            transparent
            opacity={0.22}
            side={DoubleSide}
            blending={AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}

      <lineSegments geometry={edges} material={edgeMaterial} renderOrder={4} />
      {selectedNode ? <lineSegments geometry={selectedEdges} material={selectedMaterial} renderOrder={5} /> : null}

      <instancedMesh
        ref={nodeMesh}
        args={[nodeGeometry, nodeMaterial, NODE_ARRAY.length]}
        frustumCulled={false}
        renderOrder={6}
      />
    </group>
  );
}
