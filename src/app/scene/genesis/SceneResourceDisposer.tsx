/**
 * Scene resource cleanup for every Genesis R3F canvas.
 *
 * On unmount (scene switch, workspace swap) walk the scene once and dispose
 * every geometry, material and texture it still holds, then release the
 * renderer. R3F's own unmount calls `forceContextLoss()`, which fires a
 * `webglcontextlost` event even on a planned switch; we replace that with a
 * no-op so a scene switch is not recorded as a context loss.
 */
import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import type * as THREE from "three";

export function suppressForceContextLoss(gl: { forceContextLoss?: () => void }): void {
  if (typeof gl.forceContextLoss === "function") gl.forceContextLoss = () => {};
}

export default function SceneResourceDisposer() {
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);

  useLayoutEffect(
    () => () => {
      const textures = new Set<THREE.Texture>();
      const materials = new Set<THREE.Material>();
      let geometries = 0;
      const add = (value: unknown): void => {
        const texture = value as THREE.Texture | null;
        if (texture && (texture as { isTexture?: boolean }).isTexture) textures.add(texture);
      };
      try {
        scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (mesh.geometry) {
            geometries += 1;
            mesh.geometry.dispose?.();
          }
          const raw = mesh.material;
          const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
          for (const material of list) {
            if (!material || materials.has(material)) continue;
            materials.add(material);
            for (const value of Object.values(material)) add(value);
            const uniforms = (material as THREE.ShaderMaterial).uniforms;
            if (uniforms) {
              for (const uniform of Object.values(uniforms)) {
                const value = (uniform as { value?: unknown })?.value;
                if (Array.isArray(value)) value.forEach(add);
                else add(value);
              }
            }
            material.dispose?.();
          }
        });
        add(scene.background);
        add(scene.environment);
        textures.forEach((texture) => texture.dispose?.());
        console.info("[lelu] scene resources disposed", {
          geometries,
          materials: materials.size,
          textures: textures.size,
        });
        gl.dispose?.();
      } catch (error) {
        console.warn("[lelu] scene disposal error", error);
      }
    },
    [scene, gl],
  );

  return null;
}
