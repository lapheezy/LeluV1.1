import type * as THREE from "three";

/**
 * React Three Fiber copies each uniform when it makes a material (applyProps, "stable target reference"), so an
 * object that is updated every frame is never read again: skies, rain and auroras stood still. This hands the
 * material the shared objects themselves.
 */
export const share = (shared: Record<string, { value: unknown }>) => (m: THREE.ShaderMaterial | null): void => { if (m) for (const k of Object.keys(shared)) m.uniforms[k] = shared[k]; };
