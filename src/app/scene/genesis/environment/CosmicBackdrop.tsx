/**
 * ==========================================================
 * LÉLUVERSE — COSMIC BACKDROP
 *
 * Full-viewport sky dome rendered in the 3D scene.
 *
 * Deliberately implemented WITHOUT any custom GLSL: a plain
 * MeshBasicMaterial with a real all-sky star map,
 * tinted every frame on the CPU from sampleCosmosAtmosphere().
 * A custom-shader failure is what made the sky render pure
 * black before; a basic material cannot fail to compile, so
 * the atmosphere phases (deep-black-space → core-colors →
 * sunset → static → storm → hurricane → dissipation) are
 * always visible in the 3D scene, with the DOM CosmosSkyBackdrop
 * behind the transparent canvas as the guaranteed fallback.
 * ==========================================================
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BackSide,
  Color,
  type Group,
  LinearFilter,
  MeshBasicMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

import { EARTH_ASSETS, loadPicture, releasePicture } from "../render/earthTextures";
import { sampleCosmosAtmosphere } from "../cosmos/CosmosAtmosphere";

/*
 * The sky is the real Milky Way (NASA SVS, Deep Star Maps 2020), and the
 * phases only tint it. Space is dark: the tints stay near white so stars keep
 * their own colours and the globe in front keeps its contrast.
 */
const BASE_TINT = new Color(0.6, 0.72, 1.0);
const CORE_TINT = new Color(0.56, 0.72, 1.0);
const SUNSET_TINT = new Color(0.86, 0.72, 0.72);
const STATIC_TINT = new Color(0.62, 0.72, 0.92);
const STORM_TINT = new Color(0.74, 0.6, 0.98);
const HURRICANE_TINT = new Color(0.52, 0.78, 1.0);
const RAINBOW_TINT = new Color(0.82, 0.7, 0.86);
const FLASH_COLOR = new Color(1.0, 1.05, 1.25);

export default function CosmicBackdrop() {
  const groupRef = useRef<Group>(null);

  const { material, flashMaterial } = useMemo(() => {
    const material = new MeshBasicMaterial({
      color: BASE_TINT.clone(),
      transparent: true,
      opacity: 0,
      side: BackSide,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    const flashMaterial = new MeshBasicMaterial({
      color: FLASH_COLOR.clone(),
      transparent: true,
      opacity: 0,
      side: BackSide,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    return { material, flashMaterial };
  }, []);

  // After the Earth: the sky fades in behind it and never delays it. A file
  // that does not arrive leaves the star field and the DOM sky.
  useEffect(() => {
    const abort = new AbortController();
    let sky: Texture | null = null;
    const timer = setTimeout(() => {
      loadPicture(`${EARTH_ASSETS}sky-2048.webp`, abort.signal)
        .then((texture) => {
          if (abort.signal.aborted) return releasePicture(texture);
          texture.colorSpace = SRGBColorSpace;
          texture.wrapS = RepeatWrapping;
          texture.minFilter = LinearFilter;
          texture.generateMipmaps = false;
          sky = texture;
          material.map = texture;
          material.needsUpdate = true;
        })
        .catch(() => {});
    }, 900);
    return () => {
      clearTimeout(timer);
      abort.abort();
      material.map = null;
      releasePicture(sky);
      material.dispose();
      flashMaterial.dispose();
    };
  }, [material, flashMaterial]);

  const scratch = useMemo(() => new Color(), []);

  useFrame(({ clock }, delta) => {
    const root = groupRef.current;
    if (!root) return;

    const t = clock.elapsedTime;
    const atmosphere = sampleCosmosAtmosphere(t);

    // Phase mix computed on the CPU — no shader to fail.
    scratch.copy(BASE_TINT);
    scratch.lerp(CORE_TINT, atmosphere.coreColors * 0.85);
    scratch.lerp(SUNSET_TINT, atmosphere.sunset * 0.9);
    scratch.lerp(STATIC_TINT, atmosphere.static * 0.5);
    scratch.lerp(STORM_TINT, atmosphere.storm * 0.8);
    scratch.lerp(HURRICANE_TINT, atmosphere.hurricane * 0.9);
    scratch.lerp(RAINBOW_TINT, atmosphere.rainbow * 0.4);
    material.color.copy(scratch);

    // During static (TV snow) and rainbow (test pattern) the DOM layers
    // carry the look — pull this sphere's additive opacity down so the
    // snow/bars behind the transparent canvas show through crisply.
    const revealDom = Math.max(atmosphere.static * 0.7, atmosphere.rainbow * 0.6);
    const shown = material.map ? 0.5 - revealDom * 0.12 : 0;
    material.opacity += (shown - material.opacity) * Math.min(1, delta * 1.4);

    // Lightning: sharp white-blue pulses during storm/hurricane.
    const flashPulse =
      Math.pow(Math.max(0, Math.sin(t * 11.0)), 6) +
      Math.pow(Math.max(0, Math.sin(t * 17.0 + 2.1)), 10) * 0.6;
    flashMaterial.opacity = Math.min(1, atmosphere.lightning * flashPulse * 0.16);

    // Hurricane visibly spins the whole sky; storm adds turbulence.
    root.rotation.y += delta * (0.0008 + atmosphere.hurricane * 0.006 + atmosphere.storm * 0.003);
    root.rotation.x = Math.sin(t * 0.03) * 0.02;
  });

  return (
    <group ref={groupRef} name="CosmicBackdrop" renderOrder={0}>
      {/* Mirrored in x: the map is drawn as seen from inside. Tilted so the
          galaxy crosses the view as a diagonal behind the globe. */}
      <mesh material={material} scale={[-1, 1, 1]} rotation={[0.5, 2.2, 0.75]} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[500, 32, 24]} />
      </mesh>
      <mesh material={flashMaterial} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[505, 32, 24]} />
      </mesh>
    </group>
  );
}
