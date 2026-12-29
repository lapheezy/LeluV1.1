/**
 * ==========================================================
 * LÉLU SOCIETY — RELATIONSHIPS AND AFFECT
 *
 * A relationship exists only because something happened between two
 * agents: the runtime calls `recordInteraction` when it routes work,
 * hands over a result, reviews, audits or teaches, and at no other
 * time. Affect is computed from outcomes, load and waiting, and always
 * comes with the numbers behind it.
 * ==========================================================
 */

import {
  RELATION_ID,
  type Affect,
  type AgentRecord,
  type Interaction,
  type RelationKind,
  type Relationship,
  type SocietyState,
  type WorkItem,
} from "./contract";

const KEEP_INTERACTIONS = 40;
const KEEP_CHANGES = 24;

export function recordInteraction(relationships: Record<string, Relationship>, input: Interaction): Relationship | null {
  if (input.from === input.to) return null;
  const id = RELATION_ID(input.from, input.to);
  const [a, b] = id.split("~");
  const current: Relationship = relationships[id] ?? { id, a, b, firstAt: input.at, lastAt: input.at, counts: {}, total: 0, trust: null, positive: 0, negative: 0, interactions: [], changes: [] };
  const change = (text: string) => current.changes.push({ at: input.at, text });
  if (current.total === 0) change(`Began with ${input.kind}: ${input.text}`);
  else if (!current.counts[input.kind]) change(`First ${input.kind}: ${input.text}`);
  const trustBefore = current.trust;

  current.counts[input.kind] = (current.counts[input.kind] ?? 0) + 1;
  current.total += 1;
  current.lastAt = input.at;
  if (input.outcome === "positive") current.positive += 1;
  if (input.outcome === "negative") current.negative += 1;
  const judged = current.positive + current.negative;
  current.trust = judged ? Math.round((current.positive / judged) * 100) / 100 : null;
  if (trustBefore !== null && current.trust !== null) {
    if (trustBefore >= 0.7 && current.trust < 0.7) change(`Reliability between them fell to ${Math.round(current.trust * 100)}%`);
    if (trustBefore < 0.7 && current.trust >= 0.7) change(`Reliability between them recovered to ${Math.round(current.trust * 100)}%`);
  }
  if ([10, 25, 50, 100, 250, 500].includes(current.total)) change(`${current.total} interactions together`);
  current.interactions = [...current.interactions, input].slice(-KEEP_INTERACTIONS);
  if (current.changes.length > KEEP_CHANGES) current.changes = [current.changes[0], ...current.changes.slice(-(KEEP_CHANGES - 1))];
  relationships[id] = current;
  return current;
}

/** The kind a pair of agents working on the same thing amounts to, from who they are and what the work is. */
export function kindForWork(state: SocietyState, from: string, to: string, work: Pick<WorkItem, "requires" | "tool">): RelationKind {
  const a = state.agents[from]?.identity;
  const b = state.agents[to]?.identity;
  if (from === "maat" || to === "maat") return "governance oversight";
  if (work.requires === "work.review" && (a?.rank !== "agent" || b?.rank !== "agent")) return "supervision";
  if (work.requires === "engineering.isolated") return "engineering partnership";
  if (a && b && a.rank !== "agent" && b.rank !== "agent") return "departmental coordination";
  if (work.tool.startsWith("study") || work.tool.startsWith("survey")) return "shared research";
  return "collaboration";
}

export function computeAffect(record: AgentRecord, open: readonly WorkItem[], now: number): Affect {
  const recent = record.recent.slice(-10);
  const ok = recent.filter((r) => r.ok).length;
  const rate = recent.length ? ok / recent.length : null;
  const mine = open.filter((w) => w.assignedTo === record.identity.key);
  const waiting = mine.filter((w) => w.status === "delegated").length;
  const queued = mine.filter((w) => w.status === "queued" && w.nextAttemptAt <= now).length;
  const drivers = [
    rate === null ? "no finished work yet" : `${ok} of the last ${recent.length} pieces of work succeeded`,
    `${queued} waiting to start, ${waiting} waiting on others`,
    ...(record.failureStreak ? [`${record.failureStreak} failure${record.failureStreak === 1 ? "" : "s"} in a row`] : []),
  ];
  const valence = Math.max(-1, Math.min(1, (rate === null ? 0 : rate * 2 - 1) - record.failureStreak * 0.25));
  const busy = !["Idle", "Suspended", "Waiting"].includes(record.activity);
  const arousal = Math.max(0, Math.min(1, (busy ? 0.4 : 0.1) + queued * 0.12 + record.failureStreak * 0.15));
  let label: Affect["label"] = "steady";
  if (record.suspended || record.activity === "Blocked") label = "blocked";
  else if (record.failureStreak >= 2) label = "concerned";
  else if (queued >= 4) label = "strained";
  else if (record.activity === "Observing" || record.activity === "Thinking") label = "curious";
  else if (busy) label = "focused";
  else if (record.lastWorkAt && now - record.lastWorkAt < 10 * 60_000 && record.recent.at(-1)?.ok) label = "satisfied";
  else if (record.quietCycles >= 3) label = "resting";
  return { label, valence: Math.round(valence * 100) / 100, arousal: Math.round(arousal * 100) / 100, drivers };
}
