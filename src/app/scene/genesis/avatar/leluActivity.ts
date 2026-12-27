/**
 * LÉLU — what she is doing, for every body she has.
 *
 * The reading itself is PresenceCore's (`InteractionContext.activity`), so the
 * Home, the chat, the companion and the 3D body can never disagree. This file
 * gives it to React and gives each activity its colour.
 */

import { usePresence } from "../presence/usePresence";
import type { AvatarPresenceMode } from "../../../../core/creative/Procedural3DPipeline";
import type { LeluActivity } from "../../../../core/presence/leluActivity";

export { activityFromAgentEvent, deriveActivity, type LeluActivity } from "../../../../core/presence/leluActivity";

export const ACTIVITY_ACCENT: Record<LeluActivity, string> = {
  IDLE: "#4ade80",
  LISTENING: "#38bdf8",
  THINKING: "#a78bfa",
  WAITING: "#93c5fd",
  SPEAKING: "#f0abfc",
  PRESENTING: "#c4b5fd",
  SEARCHING: "#22d3ee",
  BROWSING: "#7dd3fc",
  WORKING: "#fbbf24",
  BUILDING: "#fb923c",
  RENDERING: "#e879f9",
  EXPLORING: "#34d399",
  BACKGROUND: "#5eead4",
  OFFERING: "#f5d0fe",
  COMPLETED: "#4ade80",
  ERROR: "#f87171",
};

export function modeForActivity(activity: LeluActivity): AvatarPresenceMode {
  switch (activity) {
    case "LISTENING":
      return "listening";
    case "PRESENTING":
      return "speaking";
    case "THINKING":
    case "SEARCHING":
    case "BROWSING":
    case "WORKING":
    case "BUILDING":
    case "RENDERING":
    case "EXPLORING":
      return "thinking";
    case "SPEAKING":
      return "speaking";
    default:
      return "idle";
  }
}

/** What she is doing, from the one shared reading. */
export function useLeluActivity(): LeluActivity {
  return usePresence((context) => context.activity);
}
