/**
 * LÉLU — what she says while an answer is still on its way (pure).
 *
 * On a slow machine an open question takes her many seconds: the model writes,
 * then her voice has to be made. Measured 2027-01-01: 27 to 30 s of silence,
 * which sounds like nobody heard. So she says at once that she did. It is not
 * the answer and is never counted as one (VoiceEngine keeps it out of the turn
 * ledger and the latency of the answer).
 *
 * Every line is in services/voxcpm/phrases.txt, so it plays straight away.
 */

/** From the turn being hers to this line, if the answer has not begun. */
export const THINKING_AFTER_MS = 500;

export const THINKING_LINES = ["Let me think about that.", "I hear you.", "Of course.", "One moment."] as const;

export function thinkingLineFor(said: string): (typeof THINKING_LINES)[number] {
  const text = said.trim();
  if (/\b(?:can|do|did) you hear me\b|\bare you (?:there|listening)\b|^(?:hi|hey|hello|good (?:morning|evening|afternoon))\b/i.test(text)) return "I hear you.";
  if (/^(?:ok(?:ay)?,? |great,? |perfect,? )?(?:thanks|thank you|that(?:'s| is) (?:all|everything))\b/i.test(text)) return "Of course.";
  if (/\?\s*$/.test(text) || /^(?:what|why|how|who|when|where|which|is|are|do|does|did|can|could|would|should|explain|tell me)\b/i.test(text)) return "Let me think about that.";
  return "One moment.";
}
