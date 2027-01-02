/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS CORE — THE ONE CORE BODY
 *
 * The single surface of the ONE Genesis Core — and its only transform
 * controller. This mesh owns no state and no derivation: every frame it
 * reads the ONE visual state computed by the EngineBus (CoreVisualState)
 * and writes it straight into the surface material's uniforms. The same
 * state drives the emission, the atmosphere light, the life motes and
 * the cosmic field, so the Core can never wear two states at once.
 *
 * Drives (from the shared state):
 * - engine-state morphing (ocean/plasma/electric/crystal/halo/bio)
 * - color + glow
 * - evolution / awareness / mutation / growth / formChange
 * - ocean surface feeds
 * - breathing + rotation (the ONE transform — the old CoreLayer
 *   "LivingCoreController" that rotated/breathed the same core from a
 *   second formula has been removed; this body is the only controller)
 *
 * Children (the internal life-mote layer) are nested inside this same
 * mesh so every internal layer shares the one origin and one transform.
 * ==========================================================
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { Mesh, Quaternion, SRGBColorSpace } from "three";

import { useGenesis } from "../GenesisCore";
import GenesisCoreMaterial from "./GenesisCoreMaterial";
import { useGraphicsLevel } from "../graphicsQuality";
import { solidTexture, streamEarth } from "../render/earthTextures";
import EagleEyeEarth3D from "../eagleEye/EagleEyeEarth3D";
import EarthNavigator from "../eagleEye/EarthNavigator";
import { restingOrientation, sunInWorld } from "../eagleEye/earthFrame";
import EarthCore, { sunDirectionEcef } from "../../../../core/earth/EarthCore";
import { openOnEarth, publishBodyRuntime, tickBodyMorph } from "../body/bodyState";

interface GenesisCoreProps {
  children?: ReactNode;
}

/**
 * Map the invisible-dialogue phase onto a single 0..1 energy value the
 * Core's existing breathing/rotation controller can express. Reading the
 * existing context state — never a second chat system.
 */
function interactionEnergy(phase: string, thinking: boolean, speaking: boolean): number {
  if (phase === "processing" || thinking) {
    return 0.85;
  }
  if (phase === "responding" || speaking) {
    return 0.6;
  }
  if (phase === "typing") {
    return 0.45;
  }
  if (phase === "listening") {
    return 0.3;
  }
  if (phase === "complete") {
    return 0.18;
  }
  return 0;
}

export default function GenesisCore({ children }: GenesisCoreProps) {
  const { engineRuntime, openPanel, state } = useGenesis();

  const mesh = useRef<Mesh>(null);
  const scene = useThree((s) => s.scene);
  const runtimePublish = useRef({ at: -1 });

  const material = useMemo(() => new GenesisCoreMaterial(), []);
  const gl = useThree((s) => s.gl);
  const level = useGraphicsLevel();
  // ONE body, three looks. The Earth look samples real satellite maps on this
  // mesh's own material; there is no second globe anywhere in the scene. The
  // first frame draws an ocean-coloured globe, then the maps sharpen in place.
  useEffect(() => {
    openOnEarth();
    const earthTexture = solidTexture(9, 27, 58);
    earthTexture.colorSpace = SRGBColorSpace;
    material.uniforms.uEarthMap.value = earthTexture;
    const steps: Array<{ kind: string; size: number; ms: number }> = [];
    (window as unknown as { __leluEarthImagery?: typeof steps }).__leluEarthImagery = steps;
    const stop = streamEarth(
      gl,
      {
        day: (t) => void (material.uniforms.uEarthMap.value = t),
        data: (t) => void (material.uniforms.uEarthData.value = t),
      },
      (step) => steps.push(step),
    );
    return () => {
      stop();
      material.uniforms.uEarthMap.value = earthTexture;
      earthTexture.dispose();
    };
  }, [material, gl]);
  useEffect(() => {
    material.cloudShadows(level >= 3);
  }, [material, level]);
  // Roundness is quality, not layout. Lighting is per pixel, so this only has
  // to keep the outline round; the living core also swells through it.
  const detail = level >= 2 ? 36 : 18;
  const resting = useRef(new Quaternion());
  const sunAt = useRef({ at: -1e9, swayFrom: 0 });

  useFrame((_, delta) => {
    if (!mesh.current) {
      return;
    }

    // ---- ONE body look: ease the Earth mix and write it to the surface ----
    const earthMix = tickBodyMorph(delta);
    material.uniforms.uEarthMix.value = earthMix;
    material.settleOnEarth(earthMix > 0.999);
    material.depthWrite = earthMix > 0.01;
    const nowMs = typeof performance !== "undefined" ? performance.now() : 0;
    if (nowMs - runtimePublish.current.at > 150) {
      runtimePublish.current.at = nowMs;
      let bodyMeshes = 0;
      scene.traverse((object) => {
        if ((object.userData as { planetBody?: boolean }).planetBody) bodyMeshes += 1;
      });
      publishBodyRuntime({
        bodyMeshes,
        world: scene.getObjectByName("GenesisWorld")?.name ?? "GenesisWorld",
        activeScene: state.activeScene,
        bodyNode: mesh.current.name,
      });
    }

    const visualState = engineRuntime?.getEngineBus().getVisualState();
    if (!visualState) {
      return;
    }

    const uniforms = material.uniforms;

    /* ---- as the Earth: north up, lit by the real Sun ----
       At rest it sways a few degrees around the composed view. While Eagle
       Eye is exploring, the ground must hold still, so it keeps its heading
       and only the sunlight moves on. */
    if (earthMix > 0.001) {
      const exploring = EarthCore.getInstance().getState().active;
      if (!exploring) restingOrientation(Date.now(), Math.sin(nowMs / 23_000) * 0.16, resting.current);
      const pull = earthMix >= 1 && !exploring ? 1 - Math.exp(-delta * 1.6) : 1 - Math.exp(-delta * 5 * earthMix);
      if (sunAt.current.at < 0) mesh.current.quaternion.copy(resting.current);
      else if (!exploring || earthMix < 1) mesh.current.quaternion.slerp(resting.current, pull);
      sunAt.current.at = nowMs;
      const sun = sunDirectionEcef(Date.now());
      uniforms.uSunLocal.value.set(sun.x, sun.y, sun.z).normalize();
      sunInWorld(Date.now(), mesh.current.quaternion, uniforms.uSunDir.value);
    }

    // ---- ONE authoritative state → surface uniforms ----
    uniforms.uTime.value = visualState.time;
    uniforms.uActivity.value = visualState.activity;
    uniforms.uEvolution.value = visualState.evolutionFeed;
    uniforms.uAwareness.value = visualState.awarenessFeed;
    uniforms.uMutation.value = visualState.mutationFeed;
    uniforms.uGrowth.value = visualState.growthFeed;
    uniforms.uFormChange.value = visualState.formChange;
    uniforms.uInstability.value = visualState.instability;
    uniforms.uPlasma.value = visualState.plasmaFeed;
    uniforms.uOceanBlend.value = visualState.oceanFeed.blend;
    uniforms.uOceanFlow.value = visualState.oceanFeed.flow;
    uniforms.uOceanDepth.value = visualState.oceanFeed.depth;
    uniforms.uOceanFoam.value = visualState.oceanFeed.foam;
    uniforms.uOceanCurrent.value = visualState.oceanFeed.current;
    uniforms.uColorShift.value = visualState.colorShift;
    uniforms.uStateOcean.value = visualState.stateWeights.ocean;
    uniforms.uStatePlasma.value = visualState.stateWeights.plasma;
    uniforms.uStateElectric.value = visualState.stateWeights.electric;
    uniforms.uStateCrystal.value = visualState.stateWeights.crystal;
    uniforms.uStateHalo.value = visualState.stateWeights.halo;
    uniforms.uStateBio.value = visualState.stateWeights.bio;
    uniforms.uCoreColor.value.copy(visualState.stateColor);
    uniforms.uGlowColor.value.copy(visualState.stateGlow);

    // ---- ONE transform on the ONE Core ----
    // The dialogue interaction adds energy to the SAME breathing/rotation
    // formula the idle Core already uses — the conversation is expressed
    // through the Core's existing living behavior, never a separate layer.
    const interaction = Math.max(
      interactionEnergy(state.dialogue, state.thinking, state.speaking),
      // Voice conversation speaks through the SAME breathing system:
      // listening → gentle hum, processing → swell, speaking → bright pulse.
      state.voice === "processing"
        ? 0.85
        : state.voice === "speaking"
          ? 0.6
          : state.voice === "listening"
            ? 0.35
            : 0,
    );
    const responsePulse = interaction > 0
      ? 0.5 + 0.5 * Math.sin(visualState.time * (3 + interaction * 2.5))
      : 0;

    const core = 1 - earthMix;
    if (core > 0.001) {
      mesh.current.rotation.y += core * delta * (0.12 + visualState.activity * 0.25 + interaction * 0.35);
      mesh.current.rotation.x += core * delta * (0.03 + visualState.activity * 0.08 + interaction * 0.1);
    }

    // Plasma breathing — the same pulse every other layer breathes with.
    // While the dialogue is live, the breathing deepens and quickens;
    // while LÉLU is processing, the Core swells slightly on the response
    // pulse so the whole system visibly "listens".
    const breathing =
      1 +
      Math.sin(visualState.time * (1.4 + interaction * 0.9)) * (0.04 + interaction * 0.045) +
      visualState.activity * 0.12 +
      interaction * 0.07 +
      responsePulse * interaction * 0.05;
    // A planet does not breathe; the core does.
    mesh.current.scale.setScalar(1 + (breathing - 1) * core);
  });

  return (
    <mesh
      ref={mesh}
      name="GenesisCoreBody"
      userData={{ planetBody: true }}
      renderOrder={201}
      material={material}
      onClick={(event) => {
        /*
         * INPUT ROUTING: the Core body is a large sphere at the centre of the
         * view, so it is hit before anything standing behind it — including a
         * portal's interactive mouth. Measured: a press aimed at
         * `scene:studio` intersected `GenesisCoreBody` at 2.418 and the portal
         * disc at 3.290, and the panel opened instead of the portal travelling.
         *
         * A press that also hits a portal belongs to the portal. Return without
         * stopping propagation so the portal's own handler still runs, and so
         * the sphere keeps its normal behaviour when no portal is involved.
         */
        const portalUnderPointer = event.intersections.some(
          (hit) => (hit.object.userData as { portalId?: string } | undefined)?.portalId,
        );
        if (portalUnderPointer) return;
        openPanel(state.activePanel === "chat" ? "none" : "chat");
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "default";
      }}
    >
      <icosahedronGeometry args={[0.9, detail]} />
      {children}
      {/* Eagle Eye on the SAME body: activity markers on the surface, planes
          and ships moving round it. It fades in with the Earth mix, so the
          pure core look stays the core and Earth / merged carry the layer. */}
      <EagleEyeEarth3D radius={0.9} />
      <EarthNavigator radius={0.9} material={material} />
    </mesh>
  );
}
