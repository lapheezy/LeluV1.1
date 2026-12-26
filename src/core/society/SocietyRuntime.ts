/**
 * ==========================================================
 * LÉLU — THE AGENT SOCIETY RUNTIME (the supervisor)
 *
 * One loop in the server process that keeps every registered agent
 * going, whether or not anybody has a tab open.
 *
 * WHAT IT GUARANTEES
 *   · ONE SUPERVISOR. A lock with a heartbeat; a second process waits
 *     in standby and takes over when the first one stops beating.
 *   · NOTHING RUNS TWICE. A step is saved as "running" before it runs
 *     and carries a key; the world remembers keys. A step that was cut
 *     off runs again under the SAME key and changes nothing the second
 *     time.
 *   · NOTHING IS LOST. State, world and memory are saved before the
 *     events are written; events wait in an outbox inside the saved
 *     state, so a crash between the two is repaired on the next start.
 *   · NO DURABILITY, NO ACTION. If a save fails, the society stops
 *     acting until one succeeds.
 *   · AUTHORITY IS CHECKED AT THE MOMENT OF THE ACT, for every step.
 *   · IT RESTS. Nothing above a threshold means no objective, and
 *     longer waits between looks.
 *
 * It holds no timer of its own logic: `tick()` does one pass and the
 * host calls it (see boot.ts), which is also how the tests drive it.
 * ==========================================================
 */

import type { ChallengeRecord, ChallengeReview } from "./gauntlet/contract";
import { freshRecord, unlock } from "./gauntlet/tools";
import { computePriority } from "../cognition/Prioritization";
import {
  DEFAULT_LIMITS,
  OPEN_STATUS,
  STAGE_ACTIVITY,
  type AgentRecord,
  type EventInput,
  type LifecycleStage,
  type MessageKind,
  type RelationKind,
  type SocietyIdentity,
  type SocietyLimits,
  type SocietyState,
  type WorkDraft,
  type WorkItem,
  type WorkStep,
} from "./contract";
import { dutiesFor, type Duty } from "./duties";
import { authorize, grantsFor } from "./governance";
import { GENESIS_HASH, sealEvent } from "./ledger";
import { chance, createWorld, hash32, stepCosmos, type CosmosWorld } from "./livingCosmos";
import { SocietyMemory } from "./memory";
import type { SocietyPorts } from "./ports";
import { computeAffect, kindForWork, recordInteraction } from "./social";
import { bestAgentFor, TOOLS, type ToolContext, type ToolOutcome } from "./tools";

export interface SocietyOptions {
  ports: SocietyPorts;
  /** Identifies this process in the lock and in leases. */
  instance: string;
  now?: () => number;
  limits?: Partial<SocietyLimits>;
  /** Multiplies every waiting time. 1 in production; small in a demonstration. */
  pace?: number;
  /** Real time between simulation ticks. */
  simEveryMs?: number;
  lockStaleMs?: number;
  seed?: number;
}

export type SupervisorMode = "leader" | "standby" | "stopped";

/** What one agent has in its head during a cycle. Not saved: a cycle cut off before it formed anything starts again. */
interface Scratch {
  saw: string[];
  drafts: WorkDraft[];
  lessons: Array<{ from: string; topic: string; text: string; workId: string | null; data?: Record<string, number | string | boolean> }>;
  verdict?: { ok: boolean; reason: string };
}

const MIN = 60_000;
const MAX_MESSAGES = 400;
const KEEP_FINISHED = 160;
const ONGOING: readonly LifecycleStage[] = ["PLAN", "EXECUTE", "VERIFY", "REFLECT", "REMEMBER", "COMMUNICATE"];

export class SocietyRuntime {
  public readonly instance: string;
  private readonly ports: SocietyPorts;
  private readonly now: () => number;
  private readonly limits: SocietyLimits;
  private readonly pace: number;
  private readonly simEveryMs: number;
  private readonly lockStaleMs: number;
  private readonly seed: number;

  private mode: SupervisorMode = "stopped";
  private holder: string | null = null;
  private degraded: string | null = null;
  private state!: SocietyState;
  private world!: CosmosWorld;
  private memory: SocietyMemory;
  private readonly scratch = new Map<string, Scratch>();
  private readonly dutyCache = new Map<string, Duty[]>();
  private readonly inflight = new Map<string, { stepId: string; token: number; outcome: ToolOutcome | null; error: string | null; thoughts: string[] }>();
  private abort = new AbortController();
  private dirtyState = false;
  private dirtyWorld = false;
  private pendingLedger = false;
  private lastSimAt = 0;
  private savedAt = 0;
  private rosterChanged = true;
  private unsubscribe: (() => void) | null = null;
  private ticking = false;
  private startedAt = 0;

  constructor(options: SocietyOptions) {
    this.ports = options.ports;
    this.instance = options.instance;
    this.now = options.now ?? Date.now;
    this.limits = { ...DEFAULT_LIMITS, ...options.limits };
    this.pace = options.pace ?? 1;
    this.simEveryMs = options.simEveryMs ?? 10_000;
    this.lockStaleMs = options.lockStaleMs ?? 20_000;
    this.seed = options.seed ?? 20260101;
    this.memory = new SocietyMemory(options.ports.storage.memory);
  }

  /* ------------------------------ starting ------------------------------ */

  public start(): SupervisorMode {
    if (this.mode !== "stopped") return this.mode;
    this.startedAt = this.now();
    this.mode = "standby";
    this.tryLead();
    return this.mode;
  }

  private tryLead(): void {
    const lock = this.ports.storage.acquire(this.instance, this.now(), this.lockStaleMs);
    this.holder = lock.holder;
    if (!lock.held) return;
    this.mode = "leader";
    this.abort = new AbortController();
    this.load();
    this.unsubscribe = this.ports.directory.subscribe(() => {
      this.rosterChanged = true;
    });
  }

  /** Read everything back and put right whatever the last stop left behind. */
  private load(): void {
    const { storage } = this.ports;
    const now = this.now();
    this.memory.reload();
    this.scratch.clear();
    this.inflight.clear();
    this.dutyCache.clear();
    const saved = storage.readState();
    this.world = storage.readWorld() ?? createWorld(this.seed);
    this.state = saved ?? this.freshState(now);
    this.lastSimAt = now;
    this.rosterChanged = true;

    // Events that were decided and saved but never reached the ledger.
    const last = storage.lastEvent();
    const missing = this.state.outbox.filter((e) => e.seq > (last?.seq ?? 0));
    if (missing.length) storage.appendEvents(missing);
    this.state.outbox = [];
    const head = storage.lastEvent();
    if (head) this.state.head = { seq: head.seq, hash: head.hash };

    this.state.boots += 1;
    if (!saved) {
      this.emit({ type: "society.created", actor: "supervisor", subject: null, text: "The society was created", workId: null });
    } else {
      const downMs = Math.max(0, now - this.state.savedAt);
      const clean = this.state.cleanStop;
      const resumed: string[] = [];
      for (const work of Object.values(this.state.work)) {
        if (work.status !== "active") continue;
        const record = work.assignedTo ? this.state.agents[work.assignedTo] : undefined;
        if (!record || record.currentWorkId !== work.id) {
          work.status = "queued";
          work.lease = null;
          continue;
        }
        // The old process's lease died with it; the same agent goes on from its last saved step.
        work.lease = this.lease(record.identity.key, (work.lease?.token ?? 0) + 1);
        // A step that was cut off runs again: count it, so the record shows it.
        for (const step of work.steps) if (step.status === "running") step.runs += 1;
        record.recovered += 1;
        record.activity = "Recovering";
        record.detail = `Picking up "${work.title}" where it stopped`;
        record.since = now;
        this.state.totals.recovered += 1;
        resumed.push(work.id);
        this.timeline(record, `Resumed "${work.title}" after a restart`, `work:${work.id}`);
        this.emit({ type: "work.recovered", actor: record.identity.key, subject: work.id, text: `${record.identity.name} resumed "${work.title}" at ${record.stage.toLowerCase().replace("_", " ")}`, workId: work.id, data: { stage: record.stage, step: work.steps.find((s) => s.status !== "done")?.id ?? null } });
      }
      for (const record of Object.values(this.state.agents)) {
        if (record.currentWorkId && !resumed.includes(record.currentWorkId)) record.currentWorkId = null;
        if (!record.currentWorkId) {
          record.stage = "INITIALIZE";
          if (!record.suspended) this.setActivity(record, "Recovering", "Restoring its memory and schedule after a restart");
        }
      }
      this.state.recoveries = [...this.state.recoveries, { at: now, downMs, clean, resumedWork: resumed, replayedEvents: missing.length }].slice(-30);
      this.emit({ type: "society.recovered", actor: "supervisor", subject: null, text: `Restarted after ${Math.round(downMs / 1000)} s ${clean ? "(clean stop)" : "(it was cut off)"}: ${Object.keys(this.state.agents).length} agents restored, ${resumed.length} pieces of work resumed`, workId: null, data: { downMs, clean, resumed: resumed.length, replayed: missing.length } });
    }
    this.state.cleanStop = false;
    this.syncGauntlet();
    this.syncRoster();
    this.commit();
  }

  private freshState(now: number): SocietyState {
    return {
      version: 1,
      createdAt: now,
      boots: 0,
      cleanStop: true,
      savedAt: now,
      nextId: 1,
      agents: {},
      aliases: {},
      work: {},
      finishedKeys: {},
      messages: [],
      relationships: {},
      decisions: [],
      approvals: [],
      focus: { area: "expansion", because: "nothing has been built yet", at: now, by: "supervisor" },
      budget: { day: this.day(now), cosmosWrites: 0, engineeringRuns: 0, modelCalls: 0 },
      emergency: null,
      paused: null,
      outbox: [],
      head: { seq: 0, hash: GENESIS_HASH },
      audit: { throughSeq: 0, hash: GENESIS_HASH, ok: true, at: 0, findings: 0 },
      chronicle: [],
      forecasts: [],
      recoveries: [],
      totals: { completed: 0, failed: 0, recovered: 0, duplicatesPrevented: 0 },
    };
  }

  /** A clean stop: whatever is running is left where it is and goes on at the next start. */
  public stop(): void {
    if (this.mode === "leader") {
      this.abort.abort();
      this.state.cleanStop = true;
      this.emit({ type: "society.stopped", actor: "supervisor", subject: null, text: "The society was stopped cleanly", workId: null });
      this.commit();
      this.ports.storage.release(this.instance);
    }
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.mode = "stopped";
  }

  private demote(): void {
    this.abort.abort();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.inflight.clear();
    this.mode = "standby";
  }

  /* ------------------------------- roster ------------------------------- */

  /** Bring the society in line with the real registries. New agents are in before the next pass. */
  private syncRoster(): void {
    if (!this.rosterChanged) return;
    this.rosterChanged = false;
    const now = this.now();
    const identities = this.ports.directory.list();
    const seen = new Set<string>();
    for (const identity of identities) {
      seen.add(identity.key);
      const current = this.state.agents[identity.key];
      if (!current) {
        const record = this.newRecord(identity, now);
        this.state.agents[identity.key] = record;
        this.emit({ type: "agent.enrolled", actor: "supervisor", subject: identity.key, text: `${identity.name} joined the society as ${identity.role || identity.rank}`, workId: null, data: { rank: identity.rank, office: identity.office, permissions: [...grantsFor(identity)] } });
        continue;
      }
      const was = current.identity;
      if (JSON.stringify(was) !== JSON.stringify(identity)) {
        current.identity = identity;
        this.dutyCache.delete(identity.key);
        this.dirtyState = true;
        if (was.office !== identity.office) this.timeline(current, `Moved from ${was.office} to ${identity.office}`);
        if (was.enabled && !identity.enabled) this.release(current, "It was disabled in the registry");
        if (!was.enabled && identity.enabled) this.wake(current, "It was enabled again");
      }
    }
    for (const record of Object.values(this.state.agents)) {
      if (seen.has(record.identity.key) || !record.identity.enabled) continue;
      record.identity = { ...record.identity, enabled: false };
      this.dutyCache.delete(record.identity.key);
      this.release(record, "It is no longer in the registry");
      this.emit({ type: "agent.departed", actor: "supervisor", subject: record.identity.key, text: `${record.identity.name} left the registry; its record is kept`, workId: null });
    }
  }

  private newRecord(identity: SocietyIdentity, now: number): AgentRecord {
    // Spread first looks out over a few seconds, the same way every time.
    const offset = hash32(identity.key) % 6000;
    return {
      identity,
      enrolledAt: now,
      activity: "Recovering",
      detail: "Loading its identity, memory and permissions",
      since: now,
      stage: "INITIALIZE",
      cycle: 0,
      heartbeatAt: now,
      lastWorkAt: null,
      wakeAt: now + offset * this.pace,
      wakeReason: "It just joined",
      duties: {},
      quietCycles: 0,
      currentWorkId: null,
      suspended: null,
      objectivesFormed: 0,
      completed: 0,
      failed: 0,
      verifiedOk: 0,
      verifiedBad: 0,
      recovered: 0,
      failureStreak: 0,
      recent: [],
      skill: {},
      timeline: [{ at: now, text: `Joined the society as ${identity.role || identity.rank}` }],
      affect: { label: "steady", valence: 0, arousal: 0.1, drivers: ["no finished work yet"] },
    };
  }

  /** An agent stops being available: its work goes back to be routed again. */
  private release(record: AgentRecord, reason: string): void {
    for (const work of Object.values(this.state.work)) {
      if (work.assignedTo !== record.identity.key || !OPEN_STATUS.includes(work.status) || work.status === "delegated") continue;
      this.unassign(work, `${record.identity.name} is unavailable: ${reason}`);
    }
    record.currentWorkId = null;
    record.stage = "CONTINUE";
    this.setActivity(record, "Suspended", reason);
    this.timeline(record, `Paused: ${reason}`);
  }

  private unassign(work: WorkItem, reason: string): void {
    this.inflight.delete(work.id);
    Object.assign(work, { status: "queued", assignedTo: null, lease: null, routeReason: null, updatedAt: this.now() });
    // Steps already done stay done; one that was running starts over under its own key.
    for (const step of work.steps) if (step.status === "running") step.status = "pending";
    this.emit({ type: "work.proposed", actor: "supervisor", subject: work.id, text: `"${work.title}" needs a new owner: ${reason}`, workId: work.id });
  }

  /* --------------------------------- tick -------------------------------- */

  /** One pass. Returns without doing anything when another process leads. */
  public async tick(): Promise<void> {
    if (this.ticking || this.mode === "stopped") return;
    this.ticking = true;
    try {
      const now = this.now();
      if (this.mode === "standby") {
        this.tryLead();
        if (this.mode === "standby") return;
      }
      if (!this.ports.storage.beat(this.instance, now)) {
        this.demote();
        return;
      }
      // A save that failed has to succeed before anything else happens.
      if (this.degraded && !this.commit()) return;
      this.syncRoster();
      this.rollBudget(now);
      for (const record of Object.values(this.state.agents)) if (record.identity.enabled && !record.suspended) record.heartbeatAt = now;
      if (this.state.emergency || this.state.paused) {
        if (this.dirtyState) this.commit();
        return;
      }
      if (now - this.lastSimAt >= this.simEveryMs) this.simulate(now);
      this.settle(now);
      // Let anything that already finished report in before choosing.
      await Promise.resolve();
      for (const record of this.choose(now)) {
        try {
          this.advance(record);
        } catch (error) {
          this.faulted(record, error);
        }
      }
      for (const record of Object.values(this.state.agents)) record.affect = computeAffect(record, this.openWork(), now);
      if (this.dirtyState || this.dirtyWorld || now - this.savedAt > 30_000) this.commit();
    } finally {
      this.ticking = false;
    }
  }

  private simulate(now: number): void {
    this.lastSimAt = now;
    if (this.world.regions.length === 0) {
      if (!this.state.finishedKeys["cosmos.empty"]) {
        this.state.finishedKeys["cosmos.empty"] = now;
        this.emit({ type: "cosmos.empty", actor: "cosmos", subject: null, text: "The Cosmos has no region of its own yet", workId: null });
      }
      return;
    }
    for (const h of stepCosmos(this.world, now)) this.emit({ type: h.type, actor: "cosmos", subject: h.regionId, text: h.text, workId: null, data: { ...h.data, regionId: h.regionId, tick: this.world.tick } });
    this.dirtyWorld = true;
  }

  private day = (now: number): string => new Date(now).toISOString().slice(0, 10);
  private rollBudget(now: number): void {
    const day = this.day(now);
    if (this.state.budget.day === day) return;
    this.state.budget = { day, cosmosWrites: 0, engineeringRuns: 0, modelCalls: 0, challengeCalls: 0 };
    this.dirtyState = true;
  }

  /** Bring the queue in line with the challenges on disk. What was learned about each one is kept. */
  private syncGauntlet(): void {
    const port = this.ports.gauntlet;
    if (!port) return;
    const all = (this.state.gauntlet ??= {});
    for (const spec of port.specs()) {
      const have = all[spec.id];
      if (have) have.spec = spec;
      else {
        const saved = port.saved(spec.id);
        all[spec.id] = saved ? { ...saved, spec } : freshRecord(spec, "locked", this.now());
        if (saved) this.emit({ type: "challenge.recalled", actor: "supervisor", subject: spec.id, text: `Recalled ${spec.id} from the repository: ${saved.status}, ${saved.attempt} attempts so far`, workId: null });
        else this.emit({ type: "challenge.set", actor: "supervisor", subject: spec.id, text: `${spec.setBy} set a challenge: ${spec.title}`, workId: null, data: { level: spec.level } });
      }
    }
    this.openChallenges();
  }

  private openChallenges(): void {
    for (const id of unlock(this.state.gauntlet ?? {})) this.emit({ type: "challenge.ready", actor: "supervisor", subject: id, text: `Challenge ${id} can be started`, workId: null });
  }

  /** An attempt whose chain ended by a fault, not by a verdict, goes back in the queue. */
  private releaseStrandedChallenges(): void {
    for (const r of Object.values(this.state.gauntlet ?? {})) {
      if (r.status !== "working" || this.openWork().some((w) => w.input.challenge === r.id || w.dedupeKey === `challenge:${r.id}:${r.attempt}`)) continue;
      const why = Object.values(this.state.work).filter((w) => w.status === "failed" && w.input.challenge === r.id).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.error ?? "the work on it was lost";
      r.diagnoses.push({ at: this.now(), attempt: r.attempt, by: "supervisor", text: `The attempt was cut off: ${why}` });
      r.status = r.attempt < r.spec.budget.attempts ? "ready" : "failed";
      r.updatedAt = this.now();
      this.emit({ type: "challenge.attempt-failed", actor: "supervisor", subject: r.id, text: `Attempt ${r.attempt} at ${r.id} was cut off: ${why.slice(0, 200)}`, workId: null });
    }
  }

  /** The outside reviewer's decision. No agent can call this. */
  public review(id: string, decision: { verdict: ChallengeReview["verdict"]; by: string; notes: string; scores?: Record<string, number>; commit?: string; attempts?: number }): { ok: boolean; reason: string } {
    if (this.mode !== "leader") return { ok: false, reason: "Another process is running the society; ask that one." };
    const { verdict, by, notes, scores, commit, attempts } = decision;
    this.syncGauntlet();
    const r = this.state.gauntlet?.[id];
    if (!r) return { ok: false, reason: "There is no such challenge." };
    if (!by.trim() || this.state.agents[by]) return { ok: false, reason: "The reviewer must be somebody outside the society." };
    if (!notes.trim()) return { ok: false, reason: "A review needs its reasons." };
    // Out of attempts is not the end when a reviewer gives another one.
    const from: Record<ChallengeReview["verdict"], ChallengeRecord["status"][]> = { accepted: ["submitted"], returned: ["submitted", "failed"], failed: ["submitted", "ready"], authorised: ["proposed"] };
    if (!from[verdict]?.includes(r.status)) return { ok: false, reason: `It is ${r.status}, so it cannot be ${verdict}.` };
    const now = this.now();
    r.reviews.push({ at: now, by, verdict, notes: notes.slice(0, 4000), ...(scores ? { scores } : {}), ...(commit ? { commit } : {}) });
    if (attempts) r.spec = { ...r.spec, budget: { ...r.spec.budget, attempts: Math.min(8, r.attempt + attempts) } };
    if (verdict === "returned" && r.attempt >= r.spec.budget.attempts) r.spec = { ...r.spec, budget: { ...r.spec.budget, attempts: r.attempt + 1 } };
    r.status = verdict === "accepted" ? "accepted" : verdict === "failed" ? "failed" : "ready";
    r.updatedAt = now;
    this.emit({ type: `challenge.${verdict}`, actor: by, subject: id, text: `${by} ${verdict === "authorised" ? "authorised" : verdict === "returned" ? "sent back" : verdict} "${r.spec.title}": ${notes.slice(0, 240)}`, workId: null, data: { verdict, ...(commit ? { commit } : {}) } });
    // Whoever worked on it learns what the reviewer said.
    for (const agent of new Set(r.contributions.filter((c) => c.role !== "governance").map((c) => c.agent))) {
      if (this.state.agents[agent]) this.memory.remember(agent, agent, { kind: "lesson", topic: `gauntlet:${id}`, text: `The reviewer ${verdict} ${id}: ${notes.slice(0, 260)}`, at: now, source: `${id}:review:${r.reviews.length}` });
    }
    this.openChallenges();
    const lelu = this.state.agents.lelu;
    if (lelu) this.wake(lelu, `A review of ${id} arrived`);
    return this.commit() ? { ok: true, reason: `${id} is now ${r.status}.` } : { ok: false, reason: this.degraded ?? "It could not be saved." };
  }

  private openWork = (): WorkItem[] => Object.values(this.state.work).filter((w) => OPEN_STATUS.includes(w.status));

  /** Things that change because time passed or because other work ended. */
  private settle(now: number): void {
    const { work } = this.state;
    for (const item of this.openWork()) {
      if (item.status === "active" && item.lease && item.lease.expiresAt < now && !this.inflight.has(item.id)) {
        const record = item.assignedTo ? this.state.agents[item.assignedTo] : undefined;
        if (record?.currentWorkId === item.id) record.currentWorkId = null;
        item.status = "queued";
        item.lease = null;
        this.emit({ type: "work.lease-expired", actor: "supervisor", subject: item.id, text: `The lease on "${item.title}" ran out; it is open again`, workId: item.id });
      }
      if (item.status === "delegated") {
        const kids = Object.values(work).filter((w) => w.parentId === item.id);
        if (kids.every((k) => !OPEN_STATUS.includes(k.status))) {
          item.status = "queued";
          item.nextAttemptAt = now;
          item.updatedAt = now;
          this.dirtyState = true;
          const owner = item.assignedTo ? this.state.agents[item.assignedTo] : undefined;
          if (owner) this.wake(owner, `The work it handed out for "${item.title}" has come back`);
        }
      }
      if (item.status === "queued" && item.dependsOn.length) {
        const bad = item.dependsOn.map((id) => work[id]).find((d) => !d || ["failed", "cancelled", "blocked"].includes(d.status));
        if (bad !== undefined || item.dependsOn.some((id) => !work[id])) this.finish(item, "cancelled", `Something it depended on did not finish: ${bad?.title ?? "missing work"}`);
      }
    }
    // Work nobody could take: try again when the roster may have changed.
    for (const item of Object.values(work)) {
      if (item.status === "blocked" && now - item.updatedAt > 10 * MIN * this.pace && bestAgentFor(this.state, item)) {
        item.status = "queued";
        item.error = null;
        this.unassign(item, "somebody can take it now");
      }
    }
    // SHAMAN routes. If SHAMAN itself cannot, the supervisor places the work so nothing is stranded.
    const shaman = this.state.agents.shaman;
    if (!shaman || shaman.suspended || !shaman.identity.enabled) {
      for (const item of this.openWork()) {
        if (item.status !== "queued" || item.assignedTo) continue;
        const best = bestAgentFor(this.state, item);
        if (best) this.assign(item, best.key, `SHAMAN is unavailable; ${best.reason}`, "supervisor");
      }
    }
    this.releaseStrandedChallenges();
    this.prune();
  }

  private prune(): void {
    const finished = Object.values(this.state.work).filter((w) => !OPEN_STATUS.includes(w.status));
    if (finished.length > KEEP_FINISHED + 20) {
      const live = new Set(this.openWork().flatMap((w) => [w.chainId, w.parentId, ...w.dependsOn]));
      const pending = new Set(this.state.approvals.filter((a) => a.decision === null).map((a) => this.state.work[a.workId]?.chainId));
      for (const w of finished.sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0)).slice(0, finished.length - KEEP_FINISHED)) {
        if (!live.has(w.chainId) && !live.has(w.id) && !pending.has(w.chainId)) delete this.state.work[w.id];
      }
    }
    if (this.state.messages.length > MAX_MESSAGES) this.state.messages = this.state.messages.slice(-MAX_MESSAGES);
    if (this.state.decisions.length > 120) this.state.decisions = this.state.decisions.slice(-120);
    const keys = Object.entries(this.state.finishedKeys);
    if (keys.length > 600) this.state.finishedKeys = Object.fromEntries(keys.sort((a, b) => b[1] - a[1]).slice(0, 400));
  }

  /* ------------------------------ scheduling ----------------------------- */

  private dutiesOf(record: AgentRecord): Duty[] {
    let duties = this.dutyCache.get(record.identity.key);
    if (!duties) {
      duties = dutiesFor(record.identity);
      this.dutyCache.set(record.identity.key, duties);
    }
    return duties;
  }

  private readyFor(record: AgentRecord, now: number): WorkItem[] {
    return Object.values(this.state.work)
      .filter((w) => w.assignedTo === record.identity.key && w.status === "queued" && w.nextAttemptAt <= now && w.dependsOn.every((id) => this.state.work[id]?.status === "done"))
      .sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt);
  }

  private choose(now: number): AgentRecord[] {
    const able = Object.values(this.state.agents).filter((r) => r.identity.enabled && !r.suspended);
    // Loading an identity costs nothing, so nobody queues behind working agents for it.
    const starting = able.filter((r) => r.stage === "INITIALIZE" && r.wakeAt <= now);
    const busy = able.filter((r) => r.stage !== "CONTINUE" && r.stage !== "INITIALIZE");
    const chosen = busy.sort((a, b) => a.since - b.since).slice(0, Math.max(this.limits.concurrentAgents, busy.filter((r) => r.currentWorkId).length));
    const slots = this.limits.concurrentAgents - chosen.length;
    if (slots <= 0) return [...starting, ...chosen];
    const due = able
      .filter((r) => r.stage === "CONTINUE" && (r.wakeAt <= now || this.readyFor(r, now).length > 0))
      // The router first, or everybody else waits for it; then whoever has waited longest.
      .sort((a, b) => Number(b.identity.rank === "shaman") - Number(a.identity.rank === "shaman") || a.wakeAt - b.wakeAt);
    return [...starting, ...chosen, ...due.slice(0, slots)];
  }

  private wake(record: AgentRecord, reason: string, at = this.now()): void {
    if (record.suspended || !record.identity.enabled) return;
    if (at < record.wakeAt || record.wakeAt <= this.now()) {
      record.wakeAt = Math.min(record.wakeAt, at);
      record.wakeReason = reason;
      this.dirtyState = true;
    }
  }

  private setActivity(record: AgentRecord, activity: AgentRecord["activity"], detail: string): void {
    if (record.activity !== activity || record.detail !== detail) {
      if (record.activity !== activity) record.since = this.now();
      record.activity = activity;
      record.detail = detail;
      this.dirtyState = true;
    }
  }

  private enter(record: AgentRecord, stage: LifecycleStage, detail: string): void {
    record.stage = stage;
    this.setActivity(record, STAGE_ACTIVITY[stage], detail);
    this.dirtyState = true;
  }

  private timeline(record: AgentRecord, text: string, ref?: string): void {
    record.timeline = [...record.timeline, { at: this.now(), text, ...(ref ? { ref } : {}) }].slice(-60);
    this.dirtyState = true;
  }

  /* ------------------------------- the cycle ------------------------------ */

  /** Move one agent one stage forward. */
  private advance(record: AgentRecord): void {
    const now = this.now();
    const { key, name } = record.identity;
    const scratch = this.scratch.get(key) ?? { saw: [], drafts: [], lessons: [] };
    this.scratch.set(key, scratch);
    const work = record.currentWorkId ? this.state.work[record.currentWorkId] : undefined;
    if (work && ONGOING.includes(record.stage) && work.lease) work.lease.expiresAt = now + this.limits.leaseMs;

    switch (record.stage) {
      case "INITIALIZE": {
        this.memory.remember(key, key, { kind: "identity", topic: "self", text: `${name}: ${record.identity.purpose}`, at: now, source: `boot-${this.state.boots}` });
        if (record.recovered) this.memory.remember(key, key, { kind: "operational", topic: "recovery", text: "Work continues after a restart from the last saved step", at: now, source: `boot-${this.state.boots}` });
        this.enter(record, "CONTINUE", "Ready");
        record.wakeAt = Math.max(now, Math.min(record.wakeAt, now + 2000 * this.pace));
        return;
      }
      case "CONTINUE": {
        record.cycle += 1;
        this.scratch.set(key, { saw: [], drafts: [], lessons: [] });
        this.enter(record, "AWAKEN", record.wakeReason);
        return;
      }
      case "AWAKEN":
        this.enter(record, "OBSERVE", "Reading its messages and looking at its own area");
        return;
      case "OBSERVE": {
        for (const message of this.state.messages) {
          if (message.to !== key || message.readAt) continue;
          message.readAt = now;
          if (message.kind === "knowledge") scratch.lessons.push(JSON.parse(message.body) as Scratch["lessons"][number]);
        }
        for (const duty of this.dutiesOf(record)) {
          if ((record.duties[duty.id] ?? 0) > now) continue;
          const seen = duty.assess({ state: this.state, world: this.world, memory: this.memory, ports: this.ports, limits: this.limits, me: record, now });
          scratch.saw.push(seen.saw);
          scratch.drafts.push(...seen.drafts);
          const calm = seen.drafts.length ? 1 : Math.min(4, 1 + record.quietCycles * 0.5);
          record.duties[duty.id] = now + duty.everyMs * this.pace * calm;
        }
        this.enter(record, "INTERPRET", scratch.saw[0] ?? (scratch.lessons.length ? "Thinking about what a colleague sent" : "Looking at the work it was given"));
        return;
      }
      case "INTERPRET": {
        for (const [i, lesson] of scratch.lessons.entries()) {
          this.memory.remember(key, key, { kind: "lesson", topic: lesson.topic, text: lesson.text, at: now, source: `${lesson.workId ?? "message"}:${i}`, learnedFrom: lesson.from, ...(lesson.data ? { data: lesson.data } : {}) });
          this.dirtyState = true;
        }
        this.enter(record, "FORM_OBJECTIVES", scratch.drafts.length ? `Deciding whether this is worth doing: ${scratch.drafts[0].title}` : "Choosing what to do next");
        return;
      }
      case "FORM_OBJECTIVES": {
        for (const draft of scratch.drafts) this.propose(draft, key, null);
        const next = this.readyFor(record, now)[0];
        if (!next) {
          this.rest(record, scratch);
          return;
        }
        record.quietCycles = 0;
        record.currentWorkId = next.id;
        next.status = "active";
        next.lease = this.lease(key, (next.lease?.token ?? 0) + 1);
        next.updatedAt = now;
        if (next.steps.length && next.steps.every((s) => s.status === "done")) this.enter(record, "VERIFY", `Checking what came back for "${next.title}"`);
        else this.enter(record, "PLAN", `Planning "${next.title}"`);
        return;
      }
      default:
    }

    if (!work) {
      this.enter(record, "CONTINUE", "Ready");
      return;
    }
    const tool = TOOLS[work.tool];
    if (!tool) {
      this.fail(record, work, `There is no tool "${work.tool}".`, true);
      return;
    }

    switch (record.stage) {
      case "PLAN": {
        const allowed = this.permitted(record, work, tool.permission);
        if (!allowed) return;
        if (!work.steps.length) {
          const steps = tool.plan?.(this.context(record, work, [])) ?? [{ id: "do", title: work.title, input: {} }];
          if (!steps.length) {
            this.fail(record, work, "There is nothing to do: the plan is empty.", true);
            return;
          }
          work.steps = steps.map((s): WorkStep => ({ ...s, tool: tool.id, status: "pending", runs: 0 }));
          work.estimate = { ...work.estimate, steps: steps.length };
        }
        this.emit({ type: "work.started", actor: key, subject: work.id, text: `${name} started "${work.title}"`, workId: work.id, data: { steps: work.steps.length, attempt: work.attempts + 1 } });
        this.enter(record, "EXECUTE", work.steps[0].title);
        return;
      }
      case "EXECUTE":
        this.execute(record, work);
        return;
      case "VERIFY": {
        const verdict = tool.verify(this.context(record, work, []));
        if (verdict.evidence) work.evidence.push(...verdict.evidence);
        work.evidence.push({ kind: "check", label: "Verified", value: verdict.reason });
        if (!verdict.ok) {
          record.verifiedBad += 1;
          this.fail(record, work, `Verification failed: ${verdict.reason}`, work.output?.accepted === false);
          return;
        }
        record.verifiedOk += 1;
        scratch.verdict = verdict;
        this.enter(record, "REFLECT", `Verified: ${verdict.reason}`);
        return;
      }
      case "REFLECT": {
        const took = now - (work.steps[0]?.startedAt ?? work.createdAt);
        const skill = record.skill[work.tool] ?? { ok: 0, bad: 0 };
        this.enter(record, "REMEMBER", work.attempts ? `It worked on attempt ${work.attempts + 1}; noting why` : `Done in ${Math.max(1, Math.round(took / 1000))} s, ${skill.ok + 1} time${skill.ok ? "s" : ""} so far`);
        return;
      }
      case "REMEMBER": {
        this.memory.remember(key, key, { kind: "task", topic: `tool:${work.tool}`, text: `${work.title}: ${work.outcome ?? "done"}`, at: now, source: work.id, data: { attempts: work.attempts + 1 } });
        const lesson = work.output?.lesson as ToolOutcome["lesson"];
        if (lesson) this.memory.remember(key, key, { kind: "lesson", topic: lesson.topic, text: lesson.text, at: now, source: work.id, ...(lesson.data ? { data: lesson.data } : {}) });
        const region = typeof work.input.regionId === "string" ? work.input.regionId : null;
        if (region) this.memory.remember(key, key, { kind: "environmental", topic: `region:${region}`, text: work.outcome ?? work.title, at: now, source: work.id });
        if (work.tool.startsWith("study.") && work.outcome) this.memory.remember(key, key, { kind: "knowledge", topic: `tool:${work.tool}`, text: work.outcome, at: now, source: work.id });
        for (const d of this.state.decisions.filter((x) => x.by === key && x.at >= (work.steps[0]?.startedAt ?? now))) this.memory.remember(key, key, { kind: "decision", topic: d.ref ? `work:${d.ref}` : "decision", text: `${d.decision}, because ${d.because}`, at: d.at, source: d.id });
        if (work.createdBy !== key) this.memory.remember(key, key, { kind: "collaboration", topic: `agent:${work.createdBy}`, text: `Did "${work.title}" for ${this.nameOf(work.createdBy)}`, at: now, source: work.id });
        this.enter(record, "COMMUNICATE", work.createdBy === key ? "Recording the result" : `Telling ${this.nameOf(work.createdBy)}`);
        return;
      }
      case "COMMUNICATE":
        this.complete(record, work);
        return;
      default:
    }
  }

  private rest(record: AgentRecord, scratch: Scratch): void {
    const now = this.now();
    const { key } = record.identity;
    record.quietCycles += 1;
    record.stage = "CONTINUE";
    const mine = this.openWork().filter((w) => w.assignedTo === key);
    const waiting = mine.find((w) => w.status === "delegated");
    const later = mine.filter((w) => w.status === "queued" && w.nextAttemptAt > now).sort((a, b) => a.nextAttemptAt - b.nextAttemptAt)[0];
    const held = mine.find((w) => w.status === "queued" && w.dependsOn.length > 0);
    const duties = this.dutiesOf(record);
    const nextDuty = duties.length ? Math.min(...duties.map((d) => record.duties[d.id] ?? now)) : now + 15 * MIN * this.pace;
    record.wakeAt = Math.max(now + 1000 * this.pace, Math.min(nextDuty, later?.nextAttemptAt ?? Number.POSITIVE_INFINITY));
    record.wakeReason = later && later.nextAttemptAt <= nextDuty ? `Time to try "${later.title}" again` : "Time for its regular round";
    if (waiting) this.setActivity(record, "Waiting", `Waiting for the others on "${waiting.title}"`);
    else if (later) this.setActivity(record, "Waiting", `${later.error ?? "Waiting"}. Trying again later`);
    else if (held) this.setActivity(record, "Waiting", `"${held.title}" cannot start until ${held.dependsOn.map((id) => this.state.work[id]).find((w) => w && w.status !== "done")?.title ?? "other work"} is done`);
    else this.setActivity(record, "Idle", scratch.saw[0] ?? "Nothing asked of it right now");
  }

  /* ------------------------------ execution ------------------------------ */

  private lease = (owner: string, token: number) => ({ owner, instance: this.instance, token, expiresAt: this.now() + this.limits.leaseMs });

  /** Checked before planning and again before every step. */
  private permitted(record: AgentRecord, work: WorkItem, permission: WorkItem["requires"]): boolean {
    const verdict = authorize(record.identity, permission);
    if (verdict.allowed) return true;
    this.emit({ type: "governance.refused", actor: record.identity.key, subject: work.id, text: `Refused "${work.title}": ${verdict.reason}`, workId: work.id, data: { permission } });
    if (verdict.ownerOnly) {
      this.requestApproval(record, work, { title: work.title, detail: verdict.reason, permission, ref: null });
      this.fail(record, work, verdict.reason, true);
      return false;
    }
    // Not this agent's to do: hand it back to be routed to somebody who may.
    record.currentWorkId = null;
    this.unassign(work, verdict.reason);
    work.input = { ...work.input, exclude: [...((work.input.exclude as string[] | undefined) ?? []), record.identity.key] };
    this.enter(record, "CONTINUE", "Handed back work it may not do");
    return false;
  }

  private execute(record: AgentRecord, work: WorkItem): void {
    const now = this.now();
    const tool = TOOLS[work.tool];
    const step = work.steps.find((s) => s.status !== "done");
    if (!step) {
      this.enter(record, "VERIFY", `Checking "${work.title}" against the saved result`);
      return;
    }
    const flying = this.inflight.get(work.id);
    if (flying) {
      if (flying.outcome || flying.error) {
        this.inflight.delete(work.id);
        if (flying.thoughts.length) work.cognition = [...new Set([...(work.cognition === "rules" ? [] : work.cognition.split(" + ")), ...flying.thoughts])].join(" + ");
        if (flying.error) this.fail(record, work, flying.error, false);
        else this.stepDone(record, work, step, flying.outcome!);
      }
      return;
    }
    if (!this.permitted(record, work, tool.permission)) return;
    if (this.inflight.size >= this.limits.concurrentSteps) return;

    // Write-ahead: "running" is on disk before the step has any effect.
    if (step.status === "pending") {
      if (tool.budget) {
        const limit = tool.budget === "cosmosWrites" ? this.limits.cosmosWritesPerDay : this.limits.engineeringRunsPerDay;
        if (this.state.budget[tool.budget] >= limit) {
          this.defer(record, work, `Today's limit of ${limit} ${tool.budget === "cosmosWrites" ? "Cosmos changes" : "engineering runs"} is used up`, Date.parse(`${this.state.budget.day}T00:00:00Z`) + 86_400_000);
          return;
        }
        this.state.budget[tool.budget] += 1;
      }
      step.status = "running";
      step.startedAt = now;
      step.runs += 1;
      this.enter(record, "EXECUTE", step.title);
      return;
    }
    // Running but not in flight and already counted: either just saved, or cut off by a restart.
    if (this.world.applied[this.key(work, step.id)]) this.state.totals.duplicatesPrevented += 1;
    const thoughts: string[] = [];
    const token = work.lease?.token ?? 0;
    const entry = { stepId: step.id, token, outcome: null as ToolOutcome | null, error: null as string | null, thoughts };
    let result: ToolOutcome | Promise<ToolOutcome>;
    try {
      result = tool.run(this.context(record, work, thoughts), step);
    } catch (error) {
      this.fail(record, work, error instanceof Error ? error.message : String(error), false);
      return;
    }
    if (!(result instanceof Promise)) {
      if (tool.budget === "cosmosWrites") this.dirtyWorld = true;
      this.stepDone(record, work, step, result);
      return;
    }
    this.inflight.set(work.id, entry);
    this.setActivity(record, "Executing", step.title);
    result.then(
      (outcome) => {
        if (tool.budget === "cosmosWrites") this.dirtyWorld = true;
        entry.outcome = outcome;
      },
      (error: unknown) => {
        entry.error = error instanceof Error ? error.message : String(error);
      },
    );
  }

  private stepDone(record: AgentRecord, work: WorkItem, step: WorkStep, outcome: ToolOutcome): void {
    const now = this.now();
    if (outcome.deferUntil) {
      step.status = "pending";
      this.defer(record, work, outcome.summary, outcome.deferUntil);
      return;
    }
    step.summary = outcome.summary;
    step.finishedAt = now;
    if (outcome.evidence) work.evidence = [...work.evidence, ...outcome.evidence].slice(-24);
    if (outcome.output || outcome.lesson) work.output = { ...work.output, ...outcome.output, ...(outcome.lesson ? { lesson: outcome.lesson } : {}) };
    if (!outcome.ok) {
      step.status = "failed";
      this.fail(record, work, outcome.summary, outcome.final === true);
      return;
    }
    step.status = "done";
    work.outcome = outcome.summary;
    work.updatedAt = now;
    this.emit({ type: "work.step-completed", actor: record.identity.key, subject: work.id, text: `${record.identity.name}: ${outcome.summary}`, workId: work.id, data: { tool: work.tool, step: step.id, runs: step.runs, by: work.cognition } });
    for (const [i, lesson] of (outcome.teach ?? []).entries()) this.teach(record, lesson, `${work.id}:${step.id}:${i}`, work);
    if (outcome.owner) this.requestApproval(record, work, outcome.owner);

    if (outcome.delegate?.length) {
      const refs = new Map<string, string>();
      for (const draft of outcome.delegate) {
        const created = this.propose(draft, record.identity.key, work, refs);
        if (created) refs.set(draft.dedupeKey, created.id);
      }
      work.status = "delegated";
      work.lease = null;
      record.currentWorkId = null;
      record.stage = "CONTINUE";
      record.wakeAt = Math.max(now, Math.min(...Object.values(record.duties), now + 5 * MIN * this.pace));
      record.wakeReason = "Time for its regular round";
      this.setActivity(record, "Waiting", `Waiting for the others on "${work.title}"`);
      return;
    }
    const next = work.steps.find((s) => s.status !== "done");
    if (next) this.setActivity(record, "Executing", next.title);
    else this.enter(record, "VERIFY", `Checking "${work.title}" against the saved result`);
  }

  private defer(record: AgentRecord, work: WorkItem, reason: string, until: number): void {
    work.status = "queued";
    work.lease = null;
    work.error = reason;
    work.nextAttemptAt = until;
    work.updatedAt = this.now();
    record.currentWorkId = null;
    record.stage = "CONTINUE";
    record.wakeAt = Math.min(until, ...Object.values(record.duties));
    this.setActivity(record, "Waiting", reason);
    this.emit({ type: "work.deferred", actor: record.identity.key, subject: work.id, text: `"${work.title}" waits: ${reason}`, workId: work.id });
  }

  /** The key an effect is recorded under. A new attempt gets a new one; a recovery keeps it. */
  private key = (work: WorkItem, stepId: string): string => `${work.id}:${stepId}:${work.attempts}`;

  private context(record: AgentRecord, work: WorkItem, thoughts: string[]): ToolContext {
    const { signal } = this.abort;
    const token = work.lease?.token ?? 0;
    return {
      state: this.state,
      world: this.world,
      memory: this.memory,
      ports: this.ports,
      limits: this.limits,
      agent: record,
      work,
      now: this.now(),
      signal,
      key: (stepId) => this.key(work, stepId),
      guard: () => {
        if (signal.aborted || this.mode !== "leader" || this.state.emergency || (work.lease?.token ?? 0) !== token) throw new Error("Stopped before it could finish.");
      },
      think: async (system, prompt) => {
        if (!this.ports.think || this.state.budget.modelCalls >= this.limits.modelCallsPerDay) return null;
        this.state.budget.modelCalls += 1;
        try {
          const thought = await this.ports.think({ system, prompt, signal });
          if (!thought) return null;
          const start = thought.text.indexOf("{");
          const parsed = JSON.parse(thought.text.slice(start, thought.text.lastIndexOf("}") + 1)) as unknown;
          if (!parsed || typeof parsed !== "object") return null;
          thoughts.push(thought.by);
          return parsed as Record<string, unknown>;
        } catch {
          // No usable answer: the rules carry on without it.
          return null;
        }
      },
      emit: (type, text, subject = null, data) => this.emit({ type, actor: record.identity.key, subject, text, workId: work.id, ...(data ? { data } : {}) }),
      suspend: (key, reason) => void this.suspendAgent(key, record.identity.key, reason),
      assign: (item, to, reason) => this.assign(item, to, reason, record.identity.key),
    };
  }

  /* ---------------------------- finishing work --------------------------- */

  private complete(record: AgentRecord, work: WorkItem): void {
    const now = this.now();
    const { key, name } = record.identity;
    work.status = "done";
    work.lease = null;
    work.error = null;
    work.finishedAt = now;
    work.updatedAt = now;
    this.state.finishedKeys[work.dedupeKey] = now;
    this.state.totals.completed += 1;
    record.completed += 1;
    record.failureStreak = 0;
    record.lastWorkAt = now;
    record.recent = [...record.recent, { at: now, ok: true }].slice(-20);
    const skill = (record.skill[work.tool] ??= { ok: 0, bad: 0 });
    skill.ok += 1;
    if (skill.ok === 1) this.timeline(record, `Did its first ${work.tool.split(".").reverse().join(" ")}`, `work:${work.id}`);
    // Growth is counted from verified work: the first time, then at each step of practice.
    if ([1, 5, 20, 100, 500].includes(skill.ok)) this.memory.remember(key, key, { kind: "development", topic: `skill:${work.tool}`, text: skill.ok === 1 ? `Learned to do ${work.tool}` : `Has done ${work.tool} ${skill.ok} times, ${skill.bad} not good enough`, at: now, source: work.id });
    this.timeline(record, work.outcome ?? work.title, `work:${work.id}`);
    this.emit({ type: "work.completed", actor: key, subject: work.id, text: `${name} finished "${work.title}": ${work.outcome ?? "done"}`, workId: work.id, data: { tool: work.tool, attempts: work.attempts + 1, by: work.cognition } });
    // The result goes to whoever asked, and to whoever is waiting for it next.
    const listeners = new Set([work.createdBy, ...Object.values(this.state.work).filter((w) => w.dependsOn.includes(work.id) && w.assignedTo).map((w) => w.assignedTo!)]);
    for (const to of listeners) {
      if (to === key || !this.state.agents[to]) continue;
      this.send(key, to, work.requires === "work.review" || work.requires === "governance.audit" ? "review" : "result", work.title, work.outcome ?? "Done", work.id);
      this.relate(kindForWork(this.state, key, to, work), key, to, `${work.title}: ${work.outcome ?? "done"}`, work.id, "positive");
      this.wake(this.state.agents[to], `${name} finished "${work.title}"`);
    }
    this.integrate(() => this.ports.integrations?.outcome(record.identity, work.title, true));
    record.currentWorkId = null;
    this.enter(record, "CONTINUE", work.outcome ?? "Done");
    record.wakeAt = this.readyFor(record, now).length ? now : Math.max(now, Math.min(...Object.values(record.duties), now + 15 * MIN * this.pace));
    record.wakeReason = "Time for its regular round";
  }

  /** An attempt went wrong: back off and try again, or give up and tell whoever asked. */
  private fail(record: AgentRecord, work: WorkItem, reason: string, final: boolean): void {
    const now = this.now();
    this.inflight.delete(work.id);
    record.currentWorkId = null;
    record.recent = [...record.recent, { at: now, ok: false }].slice(-20);
    record.failureStreak += 1;
    (record.skill[work.tool] ??= { ok: 0, bad: 0 }).bad += 1;
    work.attempts += 1;
    work.lease = null;
    work.error = reason;
    work.updatedAt = now;
    record.stage = "CONTINUE";
    if (record.failureStreak === 3) this.emit({ type: "agent.troubled", actor: record.identity.key, subject: record.identity.key, text: `${record.identity.name} has failed three times in a row`, workId: work.id });
    if (final || work.attempts >= work.maxAttempts) {
      record.failed += 1;
      this.finish(work, "failed", reason);
      this.memory.remember(record.identity.key, record.identity.key, { kind: "lesson", topic: `tool:${work.tool}`, text: `"${work.title}" failed: ${reason}`, at: now, source: `${work.id}:failed` });
      this.timeline(record, `Could not finish "${work.title}": ${reason}`, `work:${work.id}`);
      this.setActivity(record, "Failed", reason);
      this.integrate(() => this.ports.integrations?.outcome(record.identity, work.title, false));
      record.wakeAt = now + 30_000 * this.pace;
      record.wakeReason = "Looking again after a failure";
      return;
    }
    // Finished steps are kept; the failed one, and anything verification rejected, is done again.
    const rejected = work.steps.every((s) => s.status === "done");
    for (const s of work.steps) if (rejected || s.status !== "done") s.status = "pending";
    const wait = Math.min(15 * MIN, 10_000 * 2 ** work.attempts) * (0.8 + chance(work.id, work.attempts) * 0.4) * this.pace;
    work.status = "queued";
    work.nextAttemptAt = now + wait;
    record.wakeAt = work.nextAttemptAt;
    record.wakeReason = `Time to try "${work.title}" again`;
    this.setActivity(record, "Waiting", `${reason} Trying again in ${Math.max(1, Math.round(wait / 1000))} s`);
    this.emit({ type: "work.retrying", actor: record.identity.key, subject: work.id, text: `"${work.title}" will be tried again (attempt ${work.attempts + 1} of ${work.maxAttempts}): ${reason}`, workId: work.id });
  }

  private finish(work: WorkItem, status: "failed" | "cancelled", reason: string): void {
    const now = this.now();
    Object.assign(work, { status, error: reason, finishedAt: now, updatedAt: now, lease: null });
    this.state.finishedKeys[work.dedupeKey] = now;
    if (status === "failed") this.state.totals.failed += 1;
    const actor = work.assignedTo ?? "supervisor";
    this.emit({ type: status === "failed" ? "work.failed" : "work.cancelled", actor, subject: work.id, text: `${status === "failed" ? "Failed" : "Cancelled"}: "${work.title}". ${reason}`, workId: work.id, data: { tool: work.tool } });
    if (work.assignedTo && work.createdBy !== work.assignedTo && this.state.agents[work.createdBy]) {
      this.send(work.assignedTo, work.createdBy, "escalation", work.title, reason, work.id);
      if (status === "failed") this.relate(kindForWork(this.state, work.assignedTo, work.createdBy, work), work.assignedTo, work.createdBy, `${work.title} did not succeed`, work.id, "negative");
    }
  }

  private faulted(record: AgentRecord, error: unknown): void {
    const reason = error instanceof Error ? error.message : String(error);
    const work = record.currentWorkId ? this.state.work[record.currentWorkId] : undefined;
    if (work) this.fail(record, work, reason, false);
    else {
      record.stage = "CONTINUE";
      record.failureStreak += 1;
      record.wakeAt = this.now() + MIN * this.pace;
      this.setActivity(record, "Failed", reason);
      this.emit({ type: "agent.fault", actor: record.identity.key, subject: record.identity.key, text: `${record.identity.name} hit a fault and will look again: ${reason}`, workId: null });
    }
  }

  /* ------------------------- objectives and routing ----------------------- */

  /** Turn a draft into owned work, unless it already exists, was just done, or there is too much open. */
  private propose(draft: WorkDraft, by: string, parent: WorkItem | null, refs: Map<string, string> = new Map()): WorkItem | null {
    const now = this.now();
    const open = this.openWork();
    const same = open.find((w) => w.dedupeKey === draft.dedupeKey);
    if (same) {
      this.state.totals.duplicatesPrevented += 1;
      return same;
    }
    const last = this.state.finishedKeys[draft.dedupeKey];
    if (draft.cooldownMs && last && now - last < draft.cooldownMs * this.pace) return null;
    const depth = parent ? parent.depth + 1 : 0;
    const chainSize = parent ? Object.values(this.state.work).filter((w) => w.chainId === parent.chainId).length : 0;
    const own = open.filter((w) => w.createdBy === by && !w.parentId).length;
    const refusal =
      open.length >= this.limits.openWork ? "too much work is already open" : depth > this.limits.chainDepth ? "the chain is already as deep as allowed" : chainSize >= this.limits.chainItems ? "the chain is already as long as allowed" : !parent && own >= this.limits.openPerAgent ? "the agent already has enough of its own open" : null;
    if (refusal) {
      this.emit({ type: "work.refused", actor: by, subject: null, text: `Did not start "${draft.title}": ${refusal}`, workId: parent?.id ?? null });
      return null;
    }
    const tool = TOOLS[draft.tool];
    const focus = tool?.area === this.state.focus.area ? [{ reason: `the society favours ${this.state.focus.area}`, delta: 12 }] : [];
    const failures = this.memory.recall(by, { kind: "lesson", topic: `tool:${draft.tool}` }).reduce((n, r) => n + r.strength, 0);
    const id = `w${this.state.nextId++}`;
    const item: WorkItem = {
      id,
      dedupeKey: draft.dedupeKey,
      origin: draft.origin,
      title: draft.title,
      purpose: draft.purpose,
      expectedOutcome: draft.expectedOutcome,
      createdBy: by,
      assignedTo: null,
      requires: draft.requires,
      prefers: draft.prefers ?? [],
      dependsOn: (draft.after ?? []).map((ref) => refs.get(ref)).filter((x): x is string => !!x),
      parentId: parent?.id ?? null,
      chainId: parent?.chainId ?? id,
      depth,
      basePriority: draft.basePriority,
      priority: computePriority({ basePriority: draft.basePriority, adjustments: [...focus, ...(failures ? [{ reason: "it failed here before", delta: -Math.min(20, failures * 4) }] : [])], createdAt: now, now }),
      estimate: { steps: 1, modelCalls: 0, writes: tool?.budget === "cosmosWrites" ? 1 : 0, ...draft.estimate },
      completion: draft.completion,
      verification: draft.verification,
      tool: draft.tool,
      input: draft.input,
      status: "queued",
      steps: [],
      lease: null,
      attempts: 0,
      maxAttempts: draft.maxAttempts ?? 3,
      nextAttemptAt: now,
      createdAt: now,
      updatedAt: now,
      finishedAt: null,
      output: null,
      outcome: null,
      error: null,
      evidence: [],
      cognition: "rules",
      routeReason: null,
    };
    this.state.work[id] = item;
    const creator = this.state.agents[by];
    if (creator) creator.objectivesFormed += 1;
    if (draft.assignTo && this.state.agents[draft.assignTo]) {
      item.assignedTo = draft.assignTo;
      item.routeReason = draft.assignTo === by ? "its own duty" : "asked for by name";
      if (draft.assignTo !== by) this.handOver(item, by, draft.assignTo);
    }
    this.emit({ type: item.assignedTo ? "work.formed" : "work.proposed", actor: by, subject: id, text: `${this.nameOf(by)} ${parent ? "asked for" : "decided to"}: ${draft.title}`, workId: id, data: { origin: draft.origin.kind, because: draft.origin.detail, priority: item.priority, parent: parent?.id ?? null } });
    return item;
  }

  private assign(work: WorkItem, to: string, reason: string, by: string): void {
    const now = this.now();
    work.assignedTo = to;
    work.routeReason = reason;
    work.status = "queued";
    work.updatedAt = now;
    this.emit({ type: "work.assigned", actor: by, subject: to, text: `${this.nameOf(by)} gave "${work.title}" to ${this.nameOf(to)}: ${reason}`, workId: work.id });
    if (by !== to && this.state.agents[by]) this.relate("delegation", by, to, `Routed "${work.title}"`, work.id, "neutral");
    this.handOver(work, work.createdBy, to);
  }

  private handOver(work: WorkItem, from: string, to: string): void {
    const record = this.state.agents[to];
    if (!record || from === to || !this.state.agents[from]) return;
    this.send(from, to, "request", work.title, work.purpose, work.id);
    this.relate("delegation", from, to, `Asked for "${work.title}"`, work.id, "neutral");
    if (work.dependsOn.every((id) => this.state.work[id]?.status === "done")) this.wake(record, `${this.nameOf(from)} asked for "${work.title}"`);
  }

  private requestApproval(record: AgentRecord, work: WorkItem, ask: NonNullable<ToolOutcome["owner"]>): void {
    if (this.state.approvals.some((a) => a.workId === work.id)) return;
    this.state.approvals = [...this.state.approvals, { id: `a${this.state.nextId++}`, workId: work.id, ...ask, requestedBy: record.identity.key, at: this.now(), decidedAt: null, decision: null, decidedBy: null }].slice(-60);
    this.emit({ type: "owner.asked", actor: record.identity.key, subject: work.id, text: `${record.identity.name} asks the owner: ${ask.title}`, workId: work.id, data: { permission: ask.permission, ref: ask.ref } });
  }

  /* ----------------------------- communication ---------------------------- */

  private nameOf = (key: string): string => this.state.agents[key]?.identity.name ?? (key === "owner" ? "The owner" : key === "supervisor" ? "The supervisor" : key);

  private send(from: string, to: string, kind: MessageKind, subject: string, body: string, workId: string | null): void {
    const id = `m:${workId ?? this.state.nextId++}:${from}:${to}:${kind}:${subject.length}`;
    if (this.state.messages.some((m) => m.id === id && !m.readAt)) return;
    this.state.messages.push({ id, from, to, kind, subject, body, workId, at: this.now(), readAt: null });
    this.dirtyState = true;
  }

  private teach(record: AgentRecord, lesson: NonNullable<ToolOutcome["teach"]>[number], source: string, work: WorkItem): void {
    const to = this.state.agents[lesson.to];
    if (!to || lesson.to === record.identity.key || work.taught?.includes(source)) return;
    work.taught = [...(work.taught ?? []), source];
    this.send(record.identity.key, lesson.to, "knowledge", lesson.topic, JSON.stringify({ from: record.identity.key, topic: lesson.topic, text: lesson.text, workId: source, data: lesson.data }), source);
    const mentoring = work.tool === "mentor.teach";
    this.relate(mentoring ? "mentorship" : "information exchange", record.identity.key, lesson.to, `Taught: ${lesson.text}`, work.id, "positive");
    this.emit({ type: "knowledge.shared", actor: record.identity.key, subject: lesson.to, text: `${record.identity.name} taught ${to.identity.name}: ${lesson.text}`, workId: work.id });
    this.wake(to, `${record.identity.name} sent it a lesson`);
  }

  private relate(kind: RelationKind, from: string, to: string, text: string, workId: string | null, outcome: "positive" | "neutral" | "negative"): void {
    recordInteraction(this.state.relationships, { at: this.now(), kind, from, to, text: text.slice(0, 220), workId, outcome, seq: this.state.head.seq });
    this.dirtyState = true;
  }

  private integrate(call: () => void): void {
    try {
      call();
    } catch {
      // Another system failing to listen must not undo finished work.
    }
  }

  /** Record what happened, and wake whoever watches for it. */
  private emit(input: EventInput): void {
    const event = sealEvent(this.state.head, input, this.now());
    this.state.head = { seq: event.seq, hash: event.hash };
    this.state.outbox.push(event);
    this.pendingLedger = true;
    this.dirtyState = true;
    for (const record of Object.values(this.state.agents)) {
      if (record.identity.key === input.actor && input.type !== "work.proposed") continue;
      for (const duty of this.dutiesOf(record)) {
        if (!duty.wakesOn.includes(input.type)) continue;
        record.duties[duty.id] = this.now();
        this.wake(record, input.text);
      }
    }
  }

  /* -------------------------------- saving ------------------------------- */

  private commit(): boolean {
    const { storage } = this.ports;
    try {
      // Memory and world first: both ignore a repeat, so a crash after them is harmless.
      this.memory.flush();
      if (this.dirtyWorld) {
        storage.writeWorld(this.world);
        this.dirtyWorld = false;
      }
      this.state.savedAt = this.now();
      storage.writeState(this.state);
      if (this.pendingLedger) {
        storage.appendEvents(this.state.outbox);
        this.state.outbox = [];
        this.pendingLedger = false;
      }
      this.dirtyState = false;
      this.savedAt = this.now();
      this.degraded = null;
      return true;
    } catch (error) {
      this.degraded = `The society cannot save, so it is not acting: ${error instanceof Error ? error.message : String(error)}`;
      return false;
    }
  }

  /* ------------------------------ the owner ------------------------------ */

  private suspendAgent(key: string, by: string, reason: string): { ok: boolean; reason: string } {
    const record = this.state.agents[key];
    if (!record) return { ok: false, reason: `There is no agent "${key}".` };
    if (record.suspended) return { ok: true, reason: "It was already paused." };
    record.suspended = { by, reason, at: this.now() };
    this.release(record, reason);
    this.emit({ type: "agent.suspended", actor: by, subject: key, text: `${this.nameOf(by)} paused ${record.identity.name}: ${reason}`, workId: null });
    if (this.state.agents[by]) this.relate("governance oversight", by, key, `Paused: ${reason}`, null, "negative");
    return { ok: true, reason: `${record.identity.name} is paused.` };
  }

  /** Every control the owner has. The API checks who is asking; this checks that it makes sense. */
  public control(action: { kind: "suspend" | "resume"; agent: string; reason?: string } | { kind: "pause-all" | "resume-all" | "emergency-stop"; reason?: string } | { kind: "approve" | "reject"; id: string }): { ok: boolean; reason: string } {
    if (this.mode !== "leader") return { ok: false, reason: "Another process is running the society; ask that one." };
    const now = this.now();
    const why = (action as { reason?: string }).reason?.slice(0, 200) || "asked by the owner";
    let result: { ok: boolean; reason: string };
    switch (action.kind) {
      case "suspend":
        result = this.suspendAgent(action.agent, "owner", why);
        break;
      case "resume": {
        const record = this.state.agents[action.agent];
        if (!record?.suspended) return { ok: false, reason: "That agent is not paused." };
        record.suspended = null;
        record.failureStreak = 0;
        record.stage = "CONTINUE";
        this.setActivity(record, "Idle", "Ready");
        record.wakeAt = now;
        record.wakeReason = "The owner resumed it";
        this.timeline(record, "Resumed by the owner");
        this.emit({ type: "agent.resumed", actor: "owner", subject: action.agent, text: `The owner resumed ${record.identity.name}`, workId: null });
        result = { ok: true, reason: `${record.identity.name} is working again.` };
        break;
      }
      case "pause-all":
        this.state.paused = { by: "owner", reason: why, at: now };
        this.emit({ type: "society.paused", actor: "owner", subject: null, text: `The owner paused the society: ${why}`, workId: null });
        result = { ok: true, reason: "Paused. Work stays where it is." };
        break;
      case "emergency-stop":
        this.state.emergency = { by: "owner", reason: why, at: now };
        // Whatever is running is told to stop and may not write when it comes back.
        this.abort.abort();
        this.abort = new AbortController();
        for (const id of this.inflight.keys()) {
          const w = this.state.work[id];
          if (w?.lease) w.lease.token += 1;
        }
        this.inflight.clear();
        this.emit({ type: "society.emergency-stop", actor: "owner", subject: null, text: `EMERGENCY STOP: ${why}`, workId: null });
        result = { ok: true, reason: "Stopped. Nothing runs until you resume it, even after a restart." };
        break;
      case "resume-all":
        this.state.paused = null;
        this.state.emergency = null;
        this.lastSimAt = now;
        this.emit({ type: "society.resumed", actor: "owner", subject: null, text: "The owner resumed the society", workId: null });
        result = { ok: true, reason: "Running again." };
        break;
      case "approve":
      case "reject": {
        const ask = this.state.approvals.find((a) => a.id === action.id);
        if (!ask) return { ok: false, reason: "There is no such request." };
        if (ask.decision) return { ok: false, reason: `It was already ${ask.decision}.` };
        ask.decision = action.kind === "approve" ? "approved" : "rejected";
        ask.decidedAt = now;
        ask.decidedBy = "owner";
        this.emit({ type: "owner.decided", actor: "owner", subject: ask.workId, text: `The owner ${ask.decision}: ${ask.title}`, workId: ask.workId, data: { ref: ask.ref } });
        const asker = this.state.agents[ask.requestedBy];
        if (asker) this.wake(asker, `The owner ${ask.decision} "${ask.title}"`);
        // Approval is a decision, not a deployment: applying code keeps its own gate.
        result = { ok: true, reason: ask.decision === "approved" ? "Approved. The patch is ready to apply through the engineering gate; the society does not apply it." : "Rejected. It will not be offered again." };
        break;
      }
    }
    return this.commit() ? result : { ok: false, reason: this.degraded ?? "It could not be saved." };
  }

  /** The owner can ask for something directly; it goes the same way as everything else. */
  public request(regionId: string): { ok: boolean; reason: string; workId?: string } {
    if (this.mode !== "leader") return { ok: false, reason: "Another process is running the society; ask that one." };
    const region = this.world.regions.find((r) => r.id === regionId);
    if (!region) return { ok: false, reason: "There is no such region." };
    const item = this.propose({ dedupeKey: `survey:${region.id}`, title: `Develop ${region.name}`, purpose: "The owner asked for it.", expectedOutcome: `${region.name} measurably more developed than before.`, requires: "cosmos.observe", prefers: ["researcher"], basePriority: 85, completion: ["The region measures better than before"], verification: ["The region is measured again from saved state"], tool: "survey.region", input: { regionId: region.id }, origin: { kind: "owner", detail: "The owner asked for it" } }, "owner", null);
    this.commit();
    return item ? { ok: true, reason: `"${item.title}" is with the society.`, workId: item.id } : { ok: false, reason: "It could not be started now." };
  }

  /** The same person seen from another device: its id there means this identity here. */
  public alias(agentId: string, key: string): void {
    if (this.mode !== "leader" || this.state.aliases[agentId] === key || !this.state.agents[key]) return;
    this.state.aliases[agentId] = key;
    this.dirtyState = true;
  }

  /* -------------------------------- reading ------------------------------- */

  public snapshot(): { mode: SupervisorMode; holder: string | null; instance: string; startedAt: number; degraded: string | null; state: SocietyState | null; world: CosmosWorld | null; limits: SocietyLimits; memory: SocietyMemory; pace: number; simEveryMs: number; duties: (key: string) => Array<{ id: string; title: string; dueAt: number | null }> } {
    // In standby, show what the leader saved rather than what this process last knew.
    const leading = this.mode === "leader";
    const state = leading ? this.state : this.ports.storage.readState();
    if (!leading) this.memory.reload();
    return {
      mode: this.mode,
      holder: leading ? this.instance : this.holder,
      instance: this.instance,
      startedAt: this.startedAt,
      degraded: this.degraded,
      state,
      world: leading ? this.world : this.ports.storage.readWorld(),
      limits: this.limits,
      memory: this.memory,
      pace: this.pace,
      simEveryMs: this.simEveryMs,
      duties: (key) => {
        const record = state?.agents[key];
        return record ? dutiesFor(record.identity).map((d) => ({ id: d.id, title: d.title, dueAt: record.duties[d.id] ?? null })) : [];
      },
    };
  }
}
