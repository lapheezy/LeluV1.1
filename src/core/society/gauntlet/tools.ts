/**
 * LÉLU SOCIETY — THE GAUNTLET'S TOOLS
 *
 * One challenge becomes a chain: LÉLU takes it from the queue, an
 * architect investigates, an engineer builds, Ma'at checks the bounds,
 * the renderer runs every gate again from a clean process, and LÉLU
 * hands it to the outside reviewer. No step here can accept the work.
 *
 * Model turns are spent a few at a time: after each slice the work goes
 * back to the queue, so an agent stays interruptible and a restart
 * continues at the next turn.
 */

import type { Evidence, WorkDraft } from "../contract";
import type { SocietyTool, ToolContext, ToolOutcome, Verdict } from "../tools";
import type { ChallengeCheck, ChallengePhase, ChallengeRecord, Contribution } from "./contract";

const SLICE = 3;
const INVESTIGATION_TURNS = 8;
const DIAGNOSIS_TURNS = 3;

const recordOf = (ctx: ToolContext): ChallengeRecord | undefined => ctx.state.gauntlet?.[String(ctx.work.input.challenge ?? "")];
const missing: ToolOutcome = { ok: false, summary: "That challenge is no longer in the queue.", final: true };
const evidenceOf = (checks: ChallengeCheck[]): Evidence[] => checks.map((c) => ({ kind: "check", label: c.name, value: `${c.ok ? "passed" : "failed"}: ${c.detail.split("\n")[0].slice(0, 160)}` }));

export function contribute(ctx: ToolContext, record: ChallengeRecord, role: Contribution["role"], text: string): void {
  if (record.contributions.some((c) => c.workId === ctx.work.id && c.role === role)) return;
  record.contributions.push({ at: ctx.now, agent: ctx.agent.identity.key, role, text: text.slice(0, 400), workId: ctx.work.id });
  record.updatedAt = ctx.now;
}

export const rank = (r: ChallengeRecord): number => r.spec.priority ?? 5;

/** With only the small models left, a challenge gets one attempt and keeps up to three for the strong one. */
export const heldBack = (r: ChallengeRecord, weakened: boolean): boolean => weakened && r.status === "ready" && r.attempt >= Math.max(1, r.spec.budget.attempts - 3);

/** What matters more than this one and can go on now. One that is held back must not hold up the others. */
export const comesFirst = (gauntlet: Record<string, ChallengeRecord>, record: ChallengeRecord, weakened: boolean): ChallengeRecord | undefined =>
  Object.values(gauntlet).find((r) => rank(r) < rank(record) && (r.status === "working" || (r.status === "ready" && !heldBack(r, weakened))));

/** What can be started now: by priority, then least tried first, so one hard challenge cannot hold up the rest, then easiest. */
export function nextChallenge(gauntlet: Record<string, ChallengeRecord>, weakened = false): ChallengeRecord | undefined {
  return Object.values(gauntlet)
    .filter((r) => r.status === "ready" && !heldBack(r, weakened))
    .sort((a, b) => rank(a) - rank(b) || a.attempt - b.attempt || a.spec.level - b.spec.level || a.id.localeCompare(b.id))[0];
}

/** Unlock what no longer waits for anything. */
export function unlock(gauntlet: Record<string, ChallengeRecord>): string[] {
  const opened: string[] = [];
  for (const r of Object.values(gauntlet)) {
    if (r.status === "locked" && r.spec.needs.every((n) => gauntlet[n]?.status === "accepted")) {
      r.status = "ready";
      opened.push(r.id);
    }
  }
  return opened;
}

/** Spend up to a slice of turns, then rest. Null means the phase is over. */
async function spend(ctx: ToolContext, record: ChallengeRecord, phase: ChallengePhase, allowed: number): Promise<ToolOutcome | { finished: string | null; used: number }> {
  const port = ctx.ports.gauntlet!;
  const { budget } = ctx.state;
  let used = Number(ctx.work.output?.turns ?? 0);
  const save = (extra: Record<string, unknown> = {}) => (ctx.work.output = { ...ctx.work.output, turns: used, ...extra });
  const lessons = ctx.memory.recall(ctx.agent.identity.key, { kind: "lesson" }).filter((l) => l.topic.startsWith("gauntlet:")).slice(0, 4).map((l) => l.text);
  const first = comesFirst(ctx.state.gauntlet ?? {}, record, port.weakened?.() === true);
  if (first) return { ok: true, summary: `Set aside at turn ${used + 1}: ${first.id} matters more`, deferUntil: Date.now() + 120_000 };
  for (let i = 0; i < SLICE; i += 1) {
    if (used >= allowed || (phase === "build" && (record.turns >= record.spec.budget.turns || record.activeMs >= record.spec.budget.minutes * 60_000))) return { finished: null, used };
    if ((budget.challengeCalls ?? 0) >= ctx.limits.challengeCallsPerDay) {
      return { ok: true, summary: `Today's ${ctx.limits.challengeCallsPerDay} engineering calls are used; continuing tomorrow from turn ${used + 1}`, deferUntil: Date.parse(`${budget.day}T00:00:00Z`) + 86_400_000 };
    }
    const turn = await port.turn(record.spec, record.attempt, phase, { agent: ctx.agent.identity.name, brief: record.brief ?? "", lessons, turnsLeft: Math.max(1, Math.min(allowed - used, phase === "build" ? record.spec.budget.turns - record.turns : allowed)) }, ctx.signal);
    ctx.guard();
    budget.challengeCalls = (budget.challengeCalls ?? 0) + turn.calls;
    record.calls += turn.calls;
    record.tokens += turn.tokens;
    if (!turn.ok) return { ok: true, summary: `${turn.error?.includes("resting") ? "Every free model is resting" : "No free model answered"}; continuing at turn ${used + 1}`, deferUntil: Date.now() + Math.max(5000, turn.waitMs ?? 60_000) };
    used += 1;
    record.activeMs += turn.ms;
    record.totalTurns += 1;
    if (phase === "build") record.turns += 1;
    record.models[turn.by] = (record.models[turn.by] ?? 0) + 1;
    record.updatedAt = Date.now();
    save();
    if (ctx.work.cognition === "rules" || !ctx.work.cognition.includes(turn.by)) ctx.work.cognition = ctx.work.cognition === "rules" ? turn.by : `${ctx.work.cognition} + ${turn.by}`;
    ctx.emit("challenge.turn", `${ctx.agent.identity.name}, ${record.id}, turn ${used}: ${turn.did.join("; ").slice(0, 300)}`, record.id, { by: turn.by, phase });
    if (turn.finished) return { finished: turn.finished, used };
  }
  return { ok: true, summary: `${used} turns so far on "${record.spec.title}"`, deferUntil: Date.now() + 1500 };
}

const draft = (record: ChallengeRecord, workId: string, d: Pick<WorkDraft, "title" | "purpose" | "expectedOutcome" | "requires" | "tool"> & Partial<WorkDraft>, key: string): WorkDraft => ({
  dedupeKey: `${key}:${record.id}:${record.attempt}`,
  basePriority: 72,
  completion: [d.expectedOutcome],
  verification: ["The result is read back from the branch"],
  input: { challenge: record.id },
  estimate: { steps: 1, writes: 0 },
  origin: { kind: "delegation", detail: `Challenge ${record.id}, attempt ${record.attempt}`, ref: workId },
  maxAttempts: 2,
  ...d,
});

const take: SocietyTool = {
  id: "challenge.take",
  permission: "work.assign",
  area: "engineering",
  async run(ctx) {
    const port = ctx.ports.gauntlet;
    const able = port?.available() ?? { ok: false, reason: "This host cannot run engineering challenges." };
    if (!port || !able.ok) return { ok: false, summary: able.reason, final: true };
    const held = String(ctx.work.output?.challenge ?? "");
    const record = held ? ctx.state.gauntlet?.[held] : nextChallenge(ctx.state.gauntlet ?? {}, port.weakened?.() === true);
    if (!record) return { ok: true, summary: "No challenge is ready", output: { challenge: null } };
    ctx.work.output = { challenge: record.id };
    if (record.status === "ready") {
      record.status = "working";
      record.attempt += 1;
      record.turns = 0;
      record.activeMs = 0;
      record.checks = [];
      record.summary = null;
      record.startedAt ??= ctx.now;
    }
    const notes = [record.reviews.filter((r) => r.verdict === "returned").at(-1)?.notes, record.diagnoses.at(-1)?.text].filter(Boolean).join("\n\n");
    const { base, branch } = await port.open(record.spec, record.attempt, record.attempt > 1 ? notes : "");
    ctx.guard();
    record.base = base;
    record.branch = branch;
    contribute(ctx, record, "lead", `Took "${record.spec.title}" and gave each part to the agent whose craft it is`);
    ctx.emit("challenge.started", `${ctx.agent.identity.name} started challenge ${record.id}, attempt ${record.attempt}: ${record.spec.title}`, record.id, { level: record.spec.level, branch });
    const id = ctx.work.id;
    const input = { challenge: record.id };
    const mk = (key: string, d: Parameters<typeof draft>[2]) => draft(record, id, { ...d, input }, key);
    const k = (key: string) => `${key}:${record.id}:${record.attempt}`;
    // A returned attempt keeps its brief: what is wrong is in the review. A report is its own investigation.
    const investigate = record.spec.kind !== "code" || (record.brief && record.attempt > 1) ? [] : [mk("ch-look", { title: `Investigate: ${record.spec.title}`, purpose: "Understand what is there before changing it.", expectedOutcome: "A brief with real file names, a hypothesis and an ordered plan.", requires: "repo.read", prefers: ["architect"], tool: "challenge.investigate" })];
    return {
      ok: true,
      summary: `Started ${record.id}: ${record.spec.title}`,
      output: { challenge: record.id, attempt: record.attempt },
      delegate: [
        ...investigate,
        mk("ch-build", { title: `Build: ${record.spec.title}`, purpose: record.spec.objective.slice(0, 200), expectedOutcome: record.spec.expectedOutcome.slice(0, 200), requires: "engineering.isolated", prefers: [record.spec.level % 2 ? "engineer" : "engineering", "engineer"], tool: "challenge.build", after: investigate.length ? [k("ch-look")] : [] }),
        mk("ch-govern", { title: `Check the bounds of ${record.id}`, purpose: "The change must stay where it was allowed to be.", expectedOutcome: "Inside its files, nothing reached for that was not given.", requires: "governance.audit", prefers: ["maat"], tool: "challenge.govern", after: [k("ch-build")] }),
        mk("ch-inspect", { title: `Inspect ${record.id}`, purpose: "Somebody other than the implementer runs every check again.", expectedOutcome: "Every gate green in a clean process.", requires: "work.review", prefers: ["renderer"], tool: "challenge.inspect", after: [k("ch-govern")] }),
        mk("ch-submit", { title: `Submit ${record.id} for review`, purpose: "Only the outside reviewer can accept it.", expectedOutcome: "One commit with its evidence, waiting for the reviewer.", requires: "work.review", assignTo: ctx.agent.identity.key, tool: "challenge.submit", after: [k("ch-inspect")] }),
      ],
    };
  },
  verify(ctx) {
    const kids = Object.values(ctx.state.work).filter((w) => w.parentId === ctx.work.id);
    if (!ctx.work.output?.challenge) return { ok: true, reason: "The queue was empty" };
    const record = recordOf(ctx) ?? ctx.state.gauntlet?.[String(ctx.work.output.challenge)];
    // An attempt that failed was still carried through: the record says how it ended.
    return { ok: kids.length > 0 && !!record && record.status !== "working", reason: record ? `${record.id} ended this attempt as ${record.status}` : "The challenge is gone" };
  },
};

const phaseTool = (id: string, permission: SocietyTool["permission"], run: SocietyTool["run"], verify: (ctx: ToolContext, record: ChallengeRecord) => Verdict): SocietyTool => ({
  id,
  permission,
  area: "engineering",
  run: (ctx, step) => (recordOf(ctx) && ctx.ports.gauntlet ? run(ctx, step) : missing),
  verify: (ctx) => {
    const record = recordOf(ctx);
    return record ? verify(ctx, record) : { ok: false, reason: "The challenge is gone" };
  },
});

const investigate = phaseTool(
  "challenge.investigate",
  "repo.read",
  async (ctx) => {
    const record = recordOf(ctx)!;
    const r = await spend(ctx, record, "investigate", INVESTIGATION_TURNS);
    if ("ok" in r) return r;
    // Out of turns without a brief is a real result: the engineer starts with the challenge alone.
    record.brief = r.finished ?? "The investigation ended without a brief.";
    contribute(ctx, record, "investigation", r.finished ? `Investigated in ${r.used} turns and wrote the brief` : `Investigated for ${r.used} turns without reaching a brief`);
    return { ok: true, summary: r.finished ? `Brief ready after ${r.used} turns` : "No brief was reached", evidence: [{ kind: "measurement", label: "Turns", value: String(r.used) }] };
  },
  (_ctx, record) => ({ ok: !!record.brief, reason: "The brief is saved with the challenge" }),
);

const build = phaseTool(
  "challenge.build",
  "engineering.isolated",
  async (ctx) => {
    const record = recordOf(ctx)!;
    if (!ctx.work.output?.outOfTurns) {
      const r = await spend(ctx, record, "build", record.spec.budget.turns);
      if ("ok" in r) return r;
      if (r.finished) {
        record.summary = r.finished.slice(0, 1600);
        record.files = await ctx.ports.gauntlet!.changed(record.spec, record.attempt);
        ctx.guard();
        contribute(ctx, record, "implementation", `Built it in ${record.turns} turns: ${record.files.join(", ")}`);
        return { ok: true, summary: `Built in ${record.turns} turns: ${record.files.join(", ")}`, evidence: [{ kind: "measurement", label: "Turns", value: String(record.turns) }], lesson: { topic: `gauntlet:${record.id}`, text: `${record.id} passed its checks after ${record.turns} turns: ${r.finished.slice(0, 140)}` } };
      }
      // Out of turns: find out why before giving up on the attempt.
      record.checks = await ctx.ports.gauntlet!.inspect(record.spec, record.attempt, ctx.signal);
      ctx.guard();
      record.files = await ctx.ports.gauntlet!.changed(record.spec, record.attempt);
      ctx.guard();
      ctx.work.output = { ...ctx.work.output, outOfTurns: true, turns: 0 };
    }
    const d = await spend(ctx, record, "diagnose", DIAGNOSIS_TURNS);
    if ("ok" in d) return d;
    const failed = record.checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`).join("\n").slice(0, 900);
    const text = d.finished ?? `Ran out of turns. ${failed}`;
    record.diagnoses.push({ at: ctx.now, attempt: record.attempt, by: ctx.agent.identity.key, text: `${text}\n\nChecks when the attempt ended:\n${failed}`.slice(0, 1800) });
    contribute(ctx, record, "diagnosis", text);
    const again = record.attempt < record.spec.budget.attempts;
    record.status = again ? "ready" : "failed";
    ctx.memory.remember(ctx.agent.identity.key, ctx.agent.identity.key, { kind: "lesson", topic: `gauntlet:${record.id}`, text: text.slice(0, 300), at: ctx.now, source: `${ctx.work.id}:diagnosis` });
    ctx.emit("challenge.attempt-failed", `Attempt ${record.attempt} at ${record.id} did not pass${again ? "; it goes back in the queue with a diagnosis" : ", and there are no attempts left"}: ${text.slice(0, 200)}`, record.id);
    return { ok: false, summary: `Attempt ${record.attempt} ended without passing: ${text.slice(0, 160)}`, final: true, evidence: evidenceOf(record.checks) };
  },
  (_ctx, record) => ({ ok: !!record.summary && record.files.length > 0, reason: `${record.files.length} files changed on ${record.branch}` }),
);

const sendBack = (ctx: ToolContext, record: ChallengeRecord, checks: ChallengeCheck[], who: string): ToolOutcome => {
  const text = checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`).join("\n").slice(0, 1200);
  record.diagnoses.push({ at: ctx.now, attempt: record.attempt, by: ctx.agent.identity.key, text: `${who} stopped it:\n${text}` });
  record.status = record.attempt < record.spec.budget.attempts ? "ready" : "failed";
  ctx.emit("challenge.attempt-failed", `${ctx.agent.identity.name} stopped ${record.id}: ${text.slice(0, 200)}`, record.id);
  return { ok: false, summary: `Stopped: ${text.slice(0, 160)}`, final: true, evidence: evidenceOf(checks) };
};

const govern = phaseTool(
  "challenge.govern",
  "governance.audit",
  async (ctx) => {
    const record = recordOf(ctx)!;
    const checks = await ctx.ports.gauntlet!.govern(record.spec, record.attempt);
    ctx.guard();
    contribute(ctx, record, "governance", checks.map((c) => `${c.name}: ${c.ok ? "yes" : "no"}`).join(", "));
    if (checks.some((c) => !c.ok)) return sendBack(ctx, record, checks, "Governance");
    return { ok: true, summary: `Inside its bounds: ${checks[0].detail}`, output: { checks }, evidence: evidenceOf(checks) };
  },
  (ctx) => ({ ok: ((ctx.work.output?.checks as ChallengeCheck[] | undefined) ?? []).length > 0, reason: "The verdict is saved" }),
);

const inspect = phaseTool(
  "challenge.inspect",
  "work.review",
  async (ctx) => {
    const record = recordOf(ctx)!;
    const checks = await ctx.ports.gauntlet!.inspect(record.spec, record.attempt, ctx.signal);
    ctx.guard();
    record.checks = checks;
    contribute(ctx, record, "inspection", checks.map((c) => `${c.name}: ${c.ok ? "passed" : "failed"}`).join(", "));
    if (checks.some((c) => !c.ok)) return sendBack(ctx, record, checks, "The inspection");
    return { ok: true, summary: checks.map((c) => `${c.name}: ${c.detail}`).join("; ").slice(0, 300), evidence: evidenceOf(checks) };
  },
  (_ctx, record) => ({ ok: record.checks.length > 0 && record.checks.every((c) => c.ok), reason: `${record.checks.length} gates are green` }),
);

const submit = phaseTool(
  "challenge.submit",
  "work.review",
  async (ctx) => {
    const record = recordOf(ctx)!;
    const port = ctx.ports.gauntlet!;
    const engineer = record.contributions.filter((c) => c.role === "implementation").at(-1)?.agent ?? "engineer";
    const { sha, files } = await port.commit(record.spec, record.attempt, { key: engineer, name: ctx.state.agents[engineer]?.identity.name ?? engineer }, record.summary ?? "", Object.keys(record.models));
    const ideas = record.spec.kind === "proposal" ? await port.proposals(record.spec, record.attempt, engineer) : [];
    ctx.guard();
    if (!record.commits.includes(sha)) record.commits.push(sha);
    record.files = files;
    record.status = "submitted";
    record.updatedAt = ctx.now;
    fileIdeas(ctx.state.gauntlet!, ideas, ctx.now);
    ctx.emit("challenge.submitted", `${record.id} is waiting for the reviewer: ${files.length} files, commit ${sha.slice(0, 8)}${ideas.length ? `, ${ideas.length} ideas of their own` : ""}`, record.id, { commit: sha });
    return { ok: true, summary: `Submitted ${sha.slice(0, 8)} for review`, output: { commit: sha }, evidence: [{ kind: "record", label: "Commit", value: sha }, ...evidenceOf(record.checks)] };
  },
  (_ctx, record) => ({ ok: record.status !== "working" && record.commits.length > 0, reason: `Commit ${record.commits.at(-1)?.slice(0, 8)} is on ${record.branch}` }),
);

export const freshRecord = (spec: ChallengeRecord["spec"], status: ChallengeRecord["status"], now: number): ChallengeRecord => ({
  id: spec.id, spec, status, attempt: 0, turns: 0, totalTurns: 0, calls: 0, tokens: 0, models: {}, startedAt: null, activeMs: 0, updatedAt: now,
  base: null, branch: null, commits: [], files: [], brief: null, summary: null, checks: [], contributions: [], reviews: [], diagnoses: [],
});

/** A corrected idea replaces its own draft. One that a reviewer has let through, or that has been worked on, stays as it is. */
export function fileIdeas(gauntlet: Record<string, ChallengeRecord>, ideas: ChallengeRecord["spec"][], now: number): void {
  for (const spec of ideas) {
    const known = gauntlet[spec.id];
    if (!known || (known.status === "proposed" && known.attempt === 0)) gauntlet[spec.id] = freshRecord(spec, "proposed", now);
  }
}

export const GAUNTLET_TOOLS: SocietyTool[] = [take, investigate, build, govern, inspect, submit];
