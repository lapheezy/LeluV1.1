/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS CONTROLLER
 *
 * Master Genesis composition layer.
 *
 * Connects:
 * - time
 * - AI bridge
 * - renderer
 * - interface
 * - playground
 * - navigator
 * - workspace
 * ==========================================================
 */


import {
  lazy,
  Suspense,
  useMemo,
} from "react";

import GenesisRenderer
  from "./render/GenesisRenderer";

import GenesisCameraController
  from "./GenesisCameraController";
import EagleEyeProbe
  from "./eagleEye/EagleEyeProbe";

const CosmosLayer = lazy(() => import("./cosmos/CosmosLayer"));
const InterfaceSceneLayer = lazy(() => import("./interface/InterfaceSceneLayer"));

import GenesisPlayground
  from "./GenesisPlayground";

import GenesisWorkspace
  from "./GenesisWorkspace";

import GenesisNavigator
  from "./GenesisNavigator";
import { phoneBudgetActive } from "./phoneBudget";
import { useRenderProfile } from "./SceneRenderManager";

export default function GenesisController() {
  // Same measured profile subscription as the renderer: a slow desktop drops
  // the deep-cosmos layer exactly as a phone already does.
  const renderProfile = useRenderProfile();
  void renderProfile;
  const lean = phoneBudgetActive();

  const navigator =
    useMemo(
      () => new GenesisNavigator(),
      [],
    );  return (
    <>
      <GenesisRenderer />

      {/* Eagle Eye: projects current activity onto the existing core.
          Draws nothing; uses the same canvas and camera. */}
      <EagleEyeProbe />

      <GenesisPlayground navigator={navigator} />
      <GenesisWorkspace navigator={navigator} />
      <GenesisCameraController navigator={navigator} />

      {/* Phone budget: the heavy deep-cosmos decor (galaxies, nebulae,
          rooms, cities) is dropped on a phone-sized measured device, but the
          Cosmos is still mounted in its lean form: the user's real objects
          (H1-59 pendant and vest, low-detail STL) are never hidden. */}
      <Suspense fallback={null}>
        <CosmosLayer lean={phoneBudgetActive()} />
      </Suspense>

      {/* LÉLU-composed environment + 3D objects (interface orchestration) */}
      <Suspense fallback={null}>
        <InterfaceSceneLayer />
      </Suspense>
    </>
  );

}
