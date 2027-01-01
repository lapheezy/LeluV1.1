/**
 * LÉLU — what she is doing, as one word every presentation of her shares.
 *
 * Pure. The live reading is `InteractionContext.activity`, published by
 * PresenceCore; `useLeluActivity` hands it to React. The vocabulary lives in
 * core because the core decides it: a body, a Home card and a chat window
 * showing three different answers to "what is she doing?" was the fault.
 */

import type { AgentEvent } from "../agent/AgentEvents";

export type LeluActivity =
  | "IDLE"
  | "LISTENING"
  /** Her own work on the turn: recall, planning, routing. */
  | "THINKING"
  /** A model provider has the request and has not answered yet. */
  | "WAITING"
  | "SPEAKING"
  | "PRESENTING"
  | "SEARCHING"
  | "BROWSING"
  | "WORKING"
  | "BUILDING"
  | "RENDERING"
  | "EXPLORING"
  /** Her own work, with no turn in front of the person. */
  | "BACKGROUND"
  /** Something is being brought to the person. */
  | "OFFERING"
  | "COMPLETED"
  | "ERROR";

export function activityFromAgentEvent(event: AgentEvent): LeluActivity | null {
  switch (event.type) {
    case "tool_started":
      if (event.tool === "creative") {
        const label = (event.label ?? "").toLowerCase();
        if (label.includes("3d") || label.includes("render")) return "RENDERING";
        if (label.includes("video")) return "EXPLORING";
        return "BUILDING";
      }
      if (event.tool === "avatar") return "PRESENTING";
      if (event.tool === "research") return "SEARCHING";
      if (event.tool === "engineering" || event.tool === "sandbox") return "WORKING";
      if (event.tool === "browser") return "BROWSING";
      return "WORKING";
    case "browser_opened":
      return "BROWSING";
    case "tool_progress":
      return "WORKING";
    case "task_completed":
      return "COMPLETED";
    case "task_failed":
      return "ERROR";
    default:
      return null;
  }
}

/** Work she is doing with a tool: shown until the tool reports back. */
export const TOOL_ACTIVITIES: ReadonlySet<LeluActivity> = new Set<LeluActivity>([
  "SEARCHING", "BROWSING", "WORKING", "BUILDING", "RENDERING", "EXPLORING", "PRESENTING",
]);

/**
 * Which reading wins, in order: her voice → a finished/failed beat → live tool
 * work → thinking → listening → idle. Used when no tracked turn says more.
 */
export function deriveActivity(input: {
  speaking: boolean;
  thinking: boolean;
  listening: boolean;
  tool: LeluActivity | null;
  beat: "COMPLETED" | "ERROR" | null;
}): LeluActivity {
  if (input.speaking) return "SPEAKING";
  if (input.beat) return input.beat;
  if (input.tool) return input.tool;
  if (input.thinking) return "THINKING";
  if (input.listening) return "LISTENING";
  return "IDLE";
}
