/**
 * ==========================================================
 * LÉLU — HER OWN REVIEW, KEPT VERBATIM (H1.37)
 *
 * The directions in this mission are computed by the engine: parameters
 * in, masses and checks out. The judgement on them is hers, made by the
 * configured provider from the numbers the engine produced. This file
 * holds that answer as it came back, with the provider, the model and the
 * latency, so a reader can see which sentences are hers.
 *
 * There is also a conflict list, computed here rather than written by
 * hand. A direction she would build can fail her own blocking checks; that
 * disagreement is the most useful thing in the record, so it is not
 * smoothed over. She is asked to defend the choice, and the record says
 * where the defence does not match the arithmetic.
 *
 * Source files: docs/missions/h1-37/evidence/directions-review-<id>.json
 * ==========================================================
 */

import type { Direction } from "./Directions";
import type { FlagshipId } from "./Spec";

export interface ReviewEntry {
  id: string;
  rank: number;
  verdict: "build" | "test" | "refuse";
  reason: string;
}

export interface ModelReview {
  product: FlagshipId;
  provider: string;
  model: string;
  latencyMs: number;
  receivedAt: string;
  ranking: ReviewEntry[];
  best: string;
  refusals: Array<{ id: string; because: string }>;
  openQuestion: string;
  defence: string;
  /** Where her ranking disagrees with the arithmetic. Computed, not authored. */
  conflicts: Array<{ id: string; conflict: string }>;
}

const PENDANT_REVIEW: ModelReview = {
  product: "eeg-pendant",
  provider: "Groq",
  model: "openai/gpt-oss-120b",
  latencyMs: 2404,
  receivedAt: "2026-12-10",
  ranking: [
    {
      id: "dir-p-clad",
      rank: 1,
      verdict: "build",
      reason: "Cuts mass enough to meet the target and keeps the copper face for brand identity. The galvanic risk can be mitigated with a thin barrier coating.",
    },
    {
      id: "dir-p-service",
      rank: 2,
      verdict: "test",
      reason: "Adds negligible mass while enabling field service, but deepens the shell and introduces a leak path that needs validation.",
    },
    {
      id: "dir-p-crown",
      rank: 3,
      verdict: "test",
      reason: "Improves ergonomics by moving contacts to the side band, yet adds mass and raises cleaning concerns.",
    },
    {
      id: "dir-p-monoface",
      rank: 4,
      verdict: "refuse",
      reason: "Drops the unique glanceable display, compromising core user value and runtime.",
    },
    {
      id: "dir-p-coreless",
      rank: 5,
      verdict: "refuse",
      reason: "Makes the device disposable and risks total loss on casting defects, contrary to sustainability goals.",
    },
  ],
  best:
    "I would build dir-p-clad first because it directly solves the mass shortfall, preserves the distinctive copper face for brand recognition, and adds only a manageable corrosion mitigation step.",
  refusals: [
    { id: "dir-p-monoface", because: "eliminates glanceable information and reduces runtime below a working day" },
    { id: "dir-p-coreless", because: "makes the product non-serviceable and introduces catastrophic casting risk" },
  ],
  openQuestion: "Can a reliable, thin barrier layer between titanium and copper survive repeated flexing and sweat exposure over the product's lifetime?",
  defence:
    "The titanium-copper hybrid hits the mass budget while keeping the visual cue that defines the pendant. Its weakest point is galvanic corrosion, but a proven PVD coating can neutralize that risk. Even with the coating, the design remains manufacturable and serviceable.",
  conflicts: [],
};

const VEST_REVIEW: ModelReview = {
  product: "slime-vest",
  provider: "Groq",
  model: "openai/gpt-oss-120b",
  latencyMs: 2404,
  receivedAt: "2026-12-10",
  ranking: [
    { id: "dir-v-panel", rank: 1, verdict: "build", reason: "Mass cut of 718 g and tiny time gain; keeps the signature front gel look." },
    { id: "dir-v-rails", rank: 2, verdict: "test", reason: "Moderate mass saving and time reduction, but adds power draw and potential rail digging." },
    { id: "dir-v-thermal", rank: 3, verdict: "test", reason: "Adds active cooling without runtime loss, yet introduces extra mass and recharging logistics." },
    { id: "dir-v-textile", rank: 4, verdict: "refuse", reason: "Mass win is offset by loss of true translucency and a new, unvalidated joint." },
  ],
  best:
    "I would build the dir-v-panel first. It shaves off the most weight, barely changes build time, and preserves the iconic front-gel aesthetic while only sacrificing the back's gel appearance — a trade-off we can accept for a functional prototype.",
  refusals: [
    { id: "dir-v-textile", because: "it abandons the genuine translucency and requires a new textile-node interface that isn't validated." },
  ],
  openQuestion: "How will the tensioned open-weave back panel hold up to repeated flex cycles and edge wear without the gel's protective matrix?",
  defence:
    "The panel direction delivers the biggest weight reduction while keeping the vest's visual identity front-and-centre. Its weakest point is the loss of a uniform gel surface on the back, which could affect perceived quality. Still, the trade-off is justified for an early, buildable iteration.",
  conflicts: [],
};

/** Her ranking checked against the engine's checks, before it is shown. */
function withConflicts(review: ModelReview, directions: Direction[]): ModelReview {
  const conflicts: ModelReview["conflicts"] = [];
  for (const entry of review.ranking) {
    const direction = directions.find((candidate) => candidate.id === entry.id);
    if (!direction) {
      conflicts.push({ id: entry.id, conflict: "She ranked a direction that the engine does not offer." });
      continue;
    }
    if (entry.verdict === "build" && direction.evidence.blockingFailures.length > 0) {
      conflicts.push({
        id: entry.id,
        conflict: `She would build it, but it fails ${direction.evidence.blockingFailures.length} blocking check(s): ${direction.evidence.blockingFailures.join("; ")}.`,
      });
    }
    if (entry.verdict === "build" && direction.verdict === "rejected") {
      conflicts.push({ id: entry.id, conflict: `She would build a direction the engine rejects: ${direction.reason}` });
    }
    if (entry.verdict === "refuse" && direction.verdict === "recommended") {
      conflicts.push({ id: entry.id, conflict: "She refuses a direction that passes every check and stays inside the mass budget." });
    }
  }
  return { ...review, conflicts };
}

export function reviewFor(id: FlagshipId, directions: Direction[]): ModelReview {
  return withConflicts(id === "eeg-pendant" ? PENDANT_REVIEW : VEST_REVIEW, directions);
}

/** One sentence for a record: what she chose, and whether the numbers agree. */
export function reviewLine(review: ModelReview): string {
  const chosen = review.ranking.find((entry) => entry.verdict === "build");
  if (!chosen) return `${review.provider} ranked the directions and would build none of them.`;
  return `${review.provider} (${review.model}, ${review.latencyMs} ms) would build ${chosen.id} first${review.conflicts.length ? `, with ${review.conflicts.length} disagreement(s) against her own checks` : ", and the checks agree"}.`;
}
