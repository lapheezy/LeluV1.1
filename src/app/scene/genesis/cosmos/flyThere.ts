/**
 * ==========================================================
 * FLY THERE — one way to send the camera to a place
 *
 * Three things must happen together whenever the world is asked to fly
 * somewhere, and they used to be spread over the callers:
 *
 *   1. the camera is claimed for the cinematic flight, so the idle tour
 *      does not fly it home a few seconds after arrival;
 *   2. the pose is remembered, so a scene that is unmounted (a phone with
 *      the chat open) and comes back starts where the flight ended;
 *   3. the event is sent, so a mounted scene hears it and flies.
 *
 * Without a window (a server render, a test) nothing throws: the pose is
 * still remembered and the event is simply not sent.
 * ==========================================================
 */

import { claimCinematicCamera } from "../cameraOwnership";
import { rememberCameraPose } from "../cameraPoseMemory";
import type { Vec3 } from "../../../../core/cosmos/motion/kinematics";

function navigateEvent(detail: unknown): Event {
  if (typeof CustomEvent === "function") {
    return new CustomEvent("cosmos-navigate", { detail });
  }
  const event = new Event("cosmos-navigate") as Event & { detail?: unknown };
  event.detail = detail;
  return event;
}

/** Fly the camera to `pos`, looking at `lookAt`. */
export function flyThere(pos: Vec3, lookAt: Vec3): void {
  claimCinematicCamera();
  rememberCameraPose({
    position: [pos.x, pos.y, pos.z],
    target: [lookAt.x, lookAt.y, lookAt.z],
  });

  const page = (typeof window !== "undefined" ? window : null) as
    | (EventTarget & { __cosmosCamera?: unknown })
    | null;
  if (!page || typeof page.dispatchEvent !== "function") return;
  page.dispatchEvent(navigateEvent({ pos, lookAt }));
}

/** True while the scene is mounted and can hear a flight. */
export function sceneOpen(): boolean {
  if (typeof window === "undefined") return false;
  const page = window as unknown as { __cosmosCamera?: unknown };
  return page.__cosmosCamera !== undefined && page.__cosmosCamera !== null;
}
