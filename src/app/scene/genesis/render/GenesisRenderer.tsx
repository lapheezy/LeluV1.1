/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS RENDERER
 *
 * Master visual compositor.
 * ==========================================================
 */

import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { Group } from "three";

import Cosmos from "../environment/Cosmos";
import StarField from "../environment/stars/StarField";
import CoreEmission from "./CoreEmission";
import CoreOrbitalRings from "./CoreOrbitalRings";
import CoreMemoryVeins from "./CoreMemoryVeins";
import CoreAtmosphere from "../systems/CoreAtmosphere";
import CosmosPhaseLight from "../systems/CosmosPhaseLight";
import CosmicField from "./CosmicField";
import LifeEvolutionVisualizer from "./LifeEvolutionVisualizer";
import GenesisCore from "../materials/GenesisCore";

import { TestPlanet } from "./DebugPlanet";
import { EARTH_SCALE, earthLocalCenter } from "../eagleEye/earthPlacement";
import EagleEyeArchitecture3D from "../eagleEye/EagleEyeArchitecture3D";

import { useGenesisScene } from "../useGenesisScene";
import SpatialLayer from "../spatial/SpatialLayer";
import CreativeObjects3D from "../cosmos/CreativeObjects3D";
import SpatialPortals from "../../spatial/SpatialPortals";
import { phoneBudgetActive } from "../phoneBudget";
import { useRenderProfile } from "../SceneRenderManager";

export default function GenesisRenderer() {
  const root = useRef<Group>(null);
  // Re-render the world when the measured render profile changes, so every
  // layer re-reads the low-scene budget instead of keeping heavy geometry.
  const renderProfile = useRenderProfile();
  void renderProfile;
  const low = phoneBudgetActive();
  const coreGroupRef = useRef<Group>(null);
  // Portrait keeps the secondary Earth below the core; wide screens put it
  // to the right. The core stays the main object on every screen.
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const earthCenter = earthLocalCenter(aspect);
  // The SCENE context, which never changes identity.
  //
  // This read `engineRuntime` from useGenesis(), whose value is rebuilt
  // whenever any part of the monolithic Genesis state changes — so the
  // component compositing the whole 3D world re-rendered, and with it
  // StarField, Cosmos, AuroraCosmos and CoreAtmosphere beneath it, for
  // reasons that had nothing to do with the scene. Measured with the
  // render ledger: 12 re-renders each per message, with EngineTick
  // already at zero, which is what pointed here.
  //
  // NOT destructured, for the same reason EngineTick does not: the
  // runtime is created in GenesisCore's own effect, which runs AFTER
  // this component's, so a value captured at render time can be null
  // for good once nothing re-renders this. The getter is read per
  // frame instead.
  const scene = useGenesisScene("GenesisRenderer");

  useFrame((_, delta) => {
    if (root.current) {
      root.current.rotation.y += delta * 0.002;
    }

    // The simulation heartbeat now runs in the app-level EngineTick so
    // the ONE Core keeps evolving while ANY workspace owns the viewport
    // (this v1 canvas unmounts when Genesis v2 or the LÉLU system opens).
    // The canvas only renders the shared state; it no longer advances it.
    if (scene.engineRuntime) {
      scene.engineRuntime.markRendererRead();
    }
  });

  return (
    <>
    <group ref={root} name="GenesisWorld">
      <group name="Universe">
        <StarField />
        <Cosmos />
        {/* The cosmic ring/nodes field and the memory lattice are part of the
            ENVIRONMENT — distributed through the star field with depth —
            never a shell wrapped around the Core. */}
        <CosmicField />
        <CoreMemoryVeins />
      </group>

      <group ref={coreGroupRef} name="BlueGenesisCore" position={[0, 1.15, 0]}>
        {/* The transforming LÉLU Core is the main object of the screen: the
            ONE morphing shader body (ocean/plasma/electric/crystal/halo/bio),
            its internal life motes, glow ring, orbit lines and emission. */}
        <GenesisCore>
          {/* Internal life motes: 24 small meshes, kept off the lower scene
              budget (phone / measured-slow desktop) so the core stays the
              hero inside the triangle and draw-call budget. */}
          {!low && <LifeEvolutionVisualizer />}
        </GenesisCore>
        <CoreOrbitalRings />
        <CoreEmission />
        <CoreAtmosphere />
        {/* Eagle Eye: layered 3D architecture around the existing core.
            Same canvas, same camera, light geometry only. */}
        <EagleEyeArchitecture3D />
        <CosmosPhaseLight />
      </group>

      {/* ═══ EAGLE EYE EARTH — secondary, smaller globe beside the core.
              Zooming in on it shows 3D Eagle Eye markers, planes and ships. ═══ */}
      <TestPlanet center={earthCenter} scale={EARTH_SCALE} secondary />

      {/* Authored spatial objects — the live SpatialSceneGraph drawn with
          this same renderer, in the default Genesis world as well as v2. */}
      <SpatialLayer />

    </group>

    {/* Creative objects render in the default Genesis world too, from the same
        store. A sibling of the rotating world (like the portal ring) so a
        garment stays where the person put it instead of orbiting the Core. */}
    {!low && <CreativeObjects3D />}

    {/* The portal ring: the registry's identities drawn in this same canvas,
        so a portal a person or an agent created is a place in the world — not
        a row in a panel. It consumes the one registry and creates no renderer,
        camera or scene of its own.

        It is a SIBLING of GenesisWorld, not a child: the world root rotates
        slowly on its own axis, and a ring framed from the camera inside a
        rotating parent drifts out of the view axis — measured: eleven portals
        on screen, projected up to 770px to the right of where they were
        framed. Outside that rotation the ring stays where the camera put it. */}
    {!low && <SpatialPortals />}
    </>
  );
}
