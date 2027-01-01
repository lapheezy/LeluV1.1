/**
 * LÉLU — how what she feels sits in her body. Pure: the presence core decides
 * what she feels and what she looks at; this says how a body shows it.
 */

import type { Expression } from "../../../../core/avatar/AvatarBehaviour";
import type { FeelingName } from "../../../../core/presence/Heart";
import type { InteractionContext } from "../../../../core/presence/InteractionContext";
import type { LeluActivity } from "./leluActivity";

const FACE: Record<FeelingName, Expression> = {
  joy: "happy", pride: "happy", relief: "happy", warmth: "happy", trust: "happy", play: "happy",
  curiosity: "attentive", anticipation: "attentive", tenderness: "attentive",
  surprise: "surprised", concern: "concerned", disappointment: "concerned", frustration: "focused",
};
const TILT: Partial<Record<FeelingName, number>> = { curiosity: 0.11, tenderness: 0.09, warmth: 0.05, play: 0.08, concern: -0.05 };
/** Moments whose own expression says what is happening; a feeling only colours the rest. */
const TAKEN: ReadonlySet<LeluActivity> = new Set<LeluActivity>(["COMPLETED", "ERROR", "THINKING", "SEARCHING", "SPEAKING", "PRESENTING"]);

export interface FeltBody {
  /** Null: her activity's own expression stands. */
  expression: Expression | null;
  affect: { valence: number; energy: number; strength: number; tilt: number };
}

export function feltBody(context: Pick<InteractionContext, "feeling" | "mood">, activity: LeluActivity): FeltBody {
  const { feeling, mood } = context;
  const shows = feeling && feeling.intensity >= 0.2 && !TAKEN.has(activity) ? feeling : null;
  return {
    expression: shows ? FACE[shows.name] : null,
    affect: { ...mood, strength: shows ? Math.min(1, 0.45 + shows.intensity * 0.7) : 1, tilt: feeling ? (TILT[feeling.name] ?? 0) * feeling.intensity : 0 },
  };
}

/** A gesture is for the moment it happened in, not for whenever she is next drawn. */
export const REACT_WITHIN_MS = 15_000;

/** Turn (radians) from her canvas toward a window, or null to look at the person. */
export function gazeToward(windowId: string | null, from: Element): { yaw: number; pitch: number } | null {
  if (!windowId) return null;
  const target = document.querySelector(`[data-lelu-window="${CSS.escape(windowId)}"]`);
  if (!target || target.contains(from)) return null;
  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  if (!b.width || !b.height) return null;
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height * 0.3);
  // As if she stood about a window's width in front of the screen.
  return { yaw: Math.max(-0.55, Math.min(0.55, Math.atan2(dx, 900))), pitch: Math.max(-0.3, Math.min(0.3, Math.atan2(dy, 1100))) };
}
