import CosmosNavigation from "../../../../core/cosmos/CosmosNavigation";
import { MAP_ID } from "../../../../core/cosmos/CosmosLiveMap";
import { ROOMS_Z_OFFSET } from "../../../../core/cosmos/roomHazards";
import WorkspaceAPI from "../../../../core/workspace/WorkspaceAPI";
import type { RegionView } from "../../../../core/society/view";
import { cameraFlightActive } from "../cameraFlight";
import { cameraOwner, claimCinematicCamera } from "../cameraOwnership";

/** Close enough to see the structures, far enough to see the whole region. */
const DISTANCE = 19;

/** Go to a region: the map records the visit, the scene's own camera flies there. */
export function visitRegion(region: Pick<RegionView, "id" | "position">): void {
  if (CosmosNavigation.getInstance().get(MAP_ID.region(region.id))) WorkspaceAPI.getInstance().execute({ action: "navigate", actor: "user", roomId: MAP_ID.region(region.id) });
  const [x, y, z0] = region.position;
  const z = z0 + ROOMS_Z_OFFSET;
  claimCinematicCamera();
  const flight = ++latest;
  const deadline = Date.now() + 15_000;
  const ask = () => {
    if (flight !== latest || cameraOwner() === "user" || Date.now() > deadline) return;
    window.dispatchEvent(new CustomEvent("cosmos-navigate", { detail: { pos: { x: x + 4, y: y + 8, z: z + DISTANCE }, lookAt: { x, y, z } } }));
    // On a phone the window that was just closed had put the scene to sleep;
    // the controller ignores a flight until its controls are back.
    if (!cameraFlightActive()) requestAnimationFrame(ask);
  };
  // After the ring's own framing, which stops much nearer.
  requestAnimationFrame(ask);
}

/** A newer visit ends an older one that is still waiting. */
let latest = 0;
