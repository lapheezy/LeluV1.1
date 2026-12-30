/**
 * ==========================================================
 * LÉLU — THE PRESENCE CORE (live)
 *
 * The one place the moment is worked out. Stores, the turn that is running,
 * the windows and the person's own input come in as evidence; ONE
 * InteractionContext goes out, and every surface reads that:
 *
 *   her words          `utterance` (PresenceVoice), `describeFor` (AIService)
 *   her body and state `activity`, `status` (useLeluActivity, chat, Home)
 *   the windows        `accept` / a resume request → UIActionBus
 *   interruptions      `mayInterrupt` (toasts), the attention tiers
 *
 *   her feelings       `feeling`, `mood`, `reaction` (Heart), from real changes
 *
 * It keeps no copy of any conversation, task or memory. Three small things are
 * its own and persisted: when the person was last here, what has already been
 * said to them, and what events have left in her (Heart: ids and numbers).
 * ==========================================================
 */

import AgentEventBus, { type AgentEvent } from "../agent/AgentEvents";
import UIActionBus, { type UIActionResult } from "../cognition/UIActionBus";
import { ownerForTask } from "../multichat/TurnOwnership";
import KvStore from "../storage/KvStore";
import DraftStore from "./DraftStore";
import Heart, { type HeartState } from "./Heart";
import {
  arrangementFor, describeForReply, resolveContext, resumeIntent, MINUTE, RETURN_AFTER_MS,
  type Arrangement, type ConversationEvidence, type InteractionContext, type InterfaceEvidence, type PresenceEvidence,
  type QuestionEvidence, type SaidOutcome, type SaidRecord, type Subject, type TurnEvidence, type TurnPhase, type VisitEvidence, type WorkEvidence,
} from "./InteractionContext";
import { EMPTY_WHOLE, pulsesOf, type WholeEvidence } from "./Whole";
import { TOOL_ACTIVITIES, activityFromAgentEvent, type LeluActivity } from "./leluActivity";

const VISIT_KEY = "presence.visit.v1";
const SAID_KEY = "presence.said.v1";
const HEART_KEY = "presence.heart.v1";
const MAX_SAID = 120;
const SAVE_VISIT_MS = 15_000;
const TICK_MS = 30_000;
const TYPING_MS = 3_500;
const BEAT_MS = 4_200;
/** Work nobody reports back on is not believed forever. */
const TOOL_STALE_MS = 45_000;
/** A provider can be slow; a turn that ended without saying so cannot last this long. */
const TURN_STALE_MS = 4 * MINUTE;
const RESUME_MS = 3 * MINUTE;
const JUST_SAID_MS = 10 * MINUTE;

/** What a part of the app contributes. It reads its own store; the core never writes to it. */
export interface PresenceSource {
  read(): {
    conversations?: ConversationEvidence[];
    activeConversationId?: string | null;
    work?: WorkEvidence[];
    questions?: QuestionEvidence[];
    settings?: PresenceEvidence["settings"];
    whole?: Partial<WholeEvidence>;
  };
  subscribe(changed: () => void): () => void;
}

/** The part of a notification that decides whether it may interrupt. */
export interface Interruption {
  type?: string;
  conversationId?: string;
  title: string;
}

interface LiveTurn { phase: TurnPhase; tools: number; tool: LeluActivity | null; tracked: boolean; provider: boolean; at: number }
interface Arranged extends Arrangement { at: number; restore: () => void; subjectKey: string }
type Listener = (context: InteractionContext) => void;

export default class PresenceCore {
  private static instance: PresenceCore | null = null;

  static getInstance(): PresenceCore {
    if (!PresenceCore.instance) PresenceCore.instance = new PresenceCore();
    return PresenceCore.instance;
  }

  private readonly kv = KvStore.getInstance();
  private readonly listeners = new Set<Listener>();
  private readonly sources = new Map<string, { source: PresenceSource; slice: ReturnType<PresenceSource["read"]>; stale: boolean; stop: () => void }>();
  private readonly turns = new Map<string, LiveTurn>();
  private readonly backgroundTools = new Map<string, number>();
  private readonly heart: Heart;
  private said: Record<string, SaidRecord>;
  private visit: VisitEvidence;
  private ui: InterfaceEvidence = { windows: [], focusId: null, compact: false, typing: false, speaking: false, thinking: false, listening: false };
  private beat: { kind: "COMPLETED" | "ERROR"; at: number } | null = null;
  private resume: { conversationId: string; at: number } | null = null;
  private lastSaid: { text: string; at: number; id: string } | null = null;
  private arranged: Arranged | null = null;
  private evidence: PresenceEvidence;
  private context: InteractionContext;
  private signature = "";
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dueAt = 0;
  private stops: Array<() => void> = [];
  private savedVisitAt = 0;

  private constructor() {
    const now = Date.now();
    // Read before ProactiveCore opens a new session and stamps it with now.
    const mine = this.kv.get<{ lastActiveAt?: number }>(VISIT_KEY)?.lastActiveAt;
    const session = this.kv.get<{ lastActiveAt?: number }>("proactive.session.v1")?.lastActiveAt;
    const previous = mine ?? (session || null);
    this.visit = { arrivedAt: now, previousActiveAt: previous ?? null, lastInputAt: now, visible: true, engaged: false };
    this.said = this.kv.get<Record<string, SaidRecord>>(SAID_KEY) ?? {};
    this.heart = new Heart(this.kv.get<HeartState>(HEART_KEY), (s) => this.kv.set(HEART_KEY, s));
    this.evidence = this.gather();
    this.context = resolveContext(this.evidence);
    if (previous !== null && now - previous >= RETURN_AFTER_MS) this.heart.welcome(now - previous, now);
  }

  /* ------------------------------ lifecycle ----------------------------- */

  /** Listen for real events. Returns the stop; safe under a StrictMode remount. */
  start(): () => void {
    if (this.stops.length === 0) {
      this.stops.push(AgentEventBus.getInstance().subscribe((event) => this.onAgentEvent(event)));
      this.stops.push(DraftStore.subscribe(() => this.schedule(300)));
      const tick = setInterval(() => { if (this.visit.visible) this.schedule(0); }, TICK_MS);
      this.stops.push(() => clearInterval(tick));
    }
    this.schedule(0);
    return () => {
      for (const stop of this.stops.splice(0)) stop();
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      this.saveVisit(true);
      DraftStore.flush();
    };
  }

  connect(id: string, source: PresenceSource): () => void {
    this.sources.get(id)?.stop();
    const entry = { source, slice: {}, stale: true, stop: () => {} };
    this.sources.set(id, entry);
    entry.stop = source.subscribe(() => {
      entry.stale = true;
      // A streaming reply changes its conversation many times a second; the
      // moment does not. Phase changes arrive through noteTurn, at once.
      this.schedule(this.turns.size > 0 ? 400 : 40);
    });
    this.schedule(0);
    return () => {
      entry.stop();
      if (this.sources.get(id) === entry) this.sources.delete(id);
    };
  }

  get(): InteractionContext {
    return this.context;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /* ------------------------------- evidence ----------------------------- */

  setInterface(patch: Partial<InterfaceEvidence>): void {
    this.ui = { ...this.ui, ...patch };
    this.dropArrangementIfOverridden();
    this.schedule(0);
  }

  /** The person touched something. Cheap: called for every pointer and key press. */
  noteInput(kind: "pointer" | "key" | "typing"): void {
    const now = Date.now();
    if (now - this.visit.lastInputAt >= RETURN_AFTER_MS) this.beginVisit(this.visit.lastInputAt, now);
    const wasTyping = this.ui.typing;
    this.visit.lastInputAt = now;
    if (kind === "typing") {
      this.typingUntil = now + TYPING_MS;
      if (!wasTyping) this.setInterface({ typing: true });
      this.schedule(TYPING_MS + 20);
    }
    this.saveVisit(false);
  }
  private typingUntil = 0;

  /** They began something of their own, so she stops leading with the past. */
  noteEngaged(): void {
    if (this.visit.engaged) return;
    this.visit.engaged = true;
    this.schedule(0);
  }

  noteVisibility(visible: boolean): void {
    if (visible === this.visit.visible) return;
    const now = Date.now();
    this.visit.visible = visible;
    if (visible) {
      if (now - this.visit.lastInputAt >= RETURN_AFTER_MS) this.beginVisit(this.visit.lastInputAt, now);
    } else {
      this.saveVisit(true);
      DraftStore.flush();
    }
    this.schedule(0);
  }

  private beginVisit(previousActiveAt: number, now: number): void {
    this.visit = { arrivedAt: now, previousActiveAt, lastInputAt: now, visible: true, engaged: false };
    this.lastSaid = null;
    this.heart.welcome(now - previousActiveAt, now);
  }

  private saveVisit(force: boolean): void {
    const now = Date.now();
    if (!force && now - this.savedVisitAt < SAVE_VISIT_MS) return;
    this.savedVisitAt = now;
    this.kv.set(VISIT_KEY, { lastActiveAt: this.visit.lastInputAt });
  }

  /**
   * Where a turn really is. AIService reports its own stages; `null` ends it.
   * Finishing is reported once, as a beat, and then she is simply here.
   */
  noteTurn(conversationId: string | undefined, phase: TurnPhase | null, failed = false): void {
    if (!conversationId) return;
    const current = this.turns.get(conversationId);
    if (phase === null) {
      if (!this.turns.delete(conversationId)) return;
      this.beat = { kind: failed ? "ERROR" : "COMPLETED", at: Date.now() };
      this.schedule(BEAT_MS + 20);
    } else {
      if (current?.phase === phase && current.tracked) { current.at = Date.now(); return; }
      this.beat = null;
      this.turns.set(conversationId, { phase, tools: phase === "tool" ? current?.tools ?? 0 : 0, tool: null, tracked: true, provider: current?.provider ?? false, at: Date.now() });
    }
    this.schedule(0);
  }

  private onAgentEvent(event: AgentEvent): void {
    const taskId = "taskId" in event ? event.taskId : "";
    const owner = taskId ? ownerForTask(taskId) : null;
    if (event.type === "tool_started") {
      const tool = activityFromAgentEvent(event);
      if (!owner) this.backgroundTools.set(taskId, Date.now());
      else {
        const turn = this.turns.get(owner);
        this.beat = null;
        this.turns.set(owner, { phase: "tool", tools: (turn?.phase === "tool" ? turn.tools : 0) + 1, tool: tool && TOOL_ACTIVITIES.has(tool) ? tool : "WORKING", tracked: turn?.tracked ?? false, provider: turn?.provider ?? false, at: Date.now() });
      }
    } else if (event.type === "tool_result" || event.type === "tool_failed") {
      if (!owner) this.backgroundTools.delete(taskId);
      else {
        const turn = this.turns.get(owner);
        if (!turn || turn.phase !== "tool") return;
        turn.tools -= 1;
        turn.at = Date.now();
        if (turn.tools > 0) return;
        // The result goes back to whoever asked for it: a model that called the
        // tool has it now, and she is waiting again; before that it is hers.
        if (turn.tracked) this.turns.set(owner, { ...turn, phase: turn.provider ? "waiting-provider" : "reasoning", tool: null, tools: 0 });
        else this.turns.delete(owner);
      }
    } else if (event.type === "provider_selected") {
      if (!owner) return;
      const turn = this.turns.get(owner);
      if (!turn?.tracked || turn.phase === "waiting-provider") return;
      this.turns.set(owner, { ...turn, provider: true, phase: "waiting-provider", tool: null, tools: 0, at: Date.now() });
    } else if (event.type === "task_completed" || event.type === "task_failed") {
      if (!owner) this.backgroundTools.delete(taskId);
      else if (this.turns.get(owner)?.tracked === false) this.turns.delete(owner);
      else return;
    } else return;
    this.schedule(0);
  }

  /** The person sent something: they are engaged, and may be asking to go back. */
  noteMessage(conversationId: string, text: string): void {
    this.visit.engaged = true;
    this.visit.lastInputAt = Date.now();
    this.ui.typing = false;
    this.heart.hear(text, Date.now());
    this.recompute();
    const intent = resumeIntent(text, conversationId, this.evidence.conversations, this.context.priorities);
    if (!intent) return;
    this.resume = { conversationId: intent.conversationId, at: Date.now() };
    this.recompute();
    const subject = this.subjectFor(intent.conversationId);
    // On a phone the window they are typing in is the whole screen: pulling it
    // away mid-exchange would take the answer with it. It is offered instead.
    if (subject && !this.ui.compact) this.arrange(subject, conversationId);
  }

  /* ------------------------------ her words ----------------------------- */

  /** The surface showing it calls this: only what was really shown counts as said. */
  noteShown(utteranceId: string): void {
    const u = this.context.utterance;
    if (!u || u.id !== utteranceId || this.lastSaid?.id === u.id) return;
    this.lastSaid = { id: u.id, text: u.text, at: Date.now() };
    if (u.id.startsWith("back:")) return;
    for (const key of u.subjects) this.remember(key, "said");
    // Said once: it stays on screen until answered, but is never raised again.
    this.holding = u;
  }
  private holding: InteractionContext["utterance"] = null;

  /** Her body made the gesture. The person's next words may be an answer to it. */
  notePerformed(reactionId: string): void {
    this.heart.performed(reactionId, Date.now());
  }

  dismiss(): void {
    const u = this.holding ?? this.context.utterance;
    if (u) for (const key of u.subjects) this.remember(key, "dismissed");
    this.holding = null;
    this.resume = null;
    this.noteEngaged();
    this.schedule(0);
  }

  /**
   * Their answer to one subject, given somewhere other than under her words (the
   * recovery sheet). Same record as "Not now" and "Pick it up": it is not raised again
   * until something new happens to it.
   */
  settle(key: string, outcome: "taken" | "dismissed"): void {
    this.remember(key, outcome);
    if (this.holding?.subjects.includes(key)) this.holding = null;
    this.schedule(0);
  }

  /** They want something they waved off to count as open again. */
  bringBack(key: string): void {
    if (!this.said[key]) return;
    const { [key]: _gone, ...rest } = this.said;
    this.said = rest;
    this.kv.set(SAID_KEY, this.said);
    this.schedule(0);
  }

  private remember(key: string, outcome: SaidOutcome): void {
    const evidence = this.context.priorities.find((s) => s.key === key)?.evidence ?? this.said[key]?.evidence;
    if (!evidence) return;
    const before = this.said[key];
    const same = before?.evidence === evidence;
    const times = (same ? before.times : 0) + (outcome === "said" ? 1 : 0);
    const { [key]: _old, ...rest } = this.said;
    this.said = Object.fromEntries([...Object.entries(rest), [key, { at: Date.now(), outcome, evidence, times }] as const].slice(-MAX_SAID));
    this.kv.set(SAID_KEY, this.said);
  }

  /* ----------------------------- the windows ---------------------------- */

  /** The person took her up on it. */
  accept(subjectKey: string): UIActionResult {
    const subject = this.context.priorities.find((s) => s.key === subjectKey)
      ?? (subjectKey.startsWith("conversation:") ? this.subjectFor(subjectKey.slice("conversation:".length)) : null);
    if (!subject) return { ok: false, detail: "That is no longer open." };
    if (subject.conversationId) this.resume = { conversationId: subject.conversationId, at: Date.now() };
    const result = this.arrange(subject, null);
    if (result.ok) {
      this.remember(subjectKey, "taken");
      this.holding = null;
      this.noteEngaged();
      this.schedule(0);
    }
    return result;
  }

  private arrange(subject: Subject, fromConversationId: string | null): UIActionResult {
    const plan = arrangementFor(subject, this.context, fromConversationId);
    if (!plan) return { ok: false, detail: "There is nothing to open for it." };
    const bus = UIActionBus.getInstance();
    const restore = bus.captureWorkspace();
    const result = bus.dispatch({ type: "arrange_workspace", target: plan.mode, modules: plan.windows, reason: plan.reason, initiatedBy: "lelu" });
    if (result.ok && restore) this.arranged = { ...plan, at: Date.now(), restore, subjectKey: subject.key };
    this.schedule(0);
    return result;
  }

  /** The arrangement she made that can still be taken back. */
  arrangementNote(): string | null {
    const a = this.arranged;
    if (!a) return null;
    if (this.ui.compact) return "I brought this forward.";
    return a.windows.length > 1 ? "I put these side by side. Your other windows are as you left them." : "I brought this forward. Your other windows are as you left them.";
  }

  /** Put the windows back as they were. Hides what she opened; ends nothing. */
  undoArrangement(): boolean {
    const arranged = this.arranged;
    if (!arranged) return false;
    this.arranged = null;
    arranged.restore();
    this.resume = null;
    this.schedule(0);
    return true;
  }

  keepArrangement(): void {
    this.arranged = null;
    this.schedule(0);
  }

  /** Once they close or fold a window she brought, the room is theirs again. */
  private dropArrangementIfOverridden(): void {
    const a = this.arranged;
    if (!a || Date.now() - a.at < 800) return;
    const open = new Set(this.ui.windows.filter((w) => w.presentation === "inline" || w.presentation === "expanded").map((w) => w.id));
    if (!a.windows.every((id) => open.has(id))) this.arranged = null;
  }

  /* ----------------------------- interruption --------------------------- */

  /**
   * May this appear over what the person is doing? It is recorded in
   * Notifications either way. She does not also toast what she is saying, and
   * her own bookkeeping never interrupts.
   */
  mayInterrupt(item: Interruption): boolean {
    const { settings, activeConversationId } = this.evidence;
    if (item.type === "failure" || item.type === "approval") return true;
    if (!settings.enabled || settings.quiet) return false;
    if (item.type === "question") return false;
    if (this.ui.typing || this.ui.listening || this.turns.size > 0) return false;
    return Boolean(item.conversationId && item.conversationId === activeConversationId);
  }

  /** The same context for the reply she is about to give. */
  describeFor(conversationId: string | null): string {
    this.recompute();
    const said = this.lastSaid && Date.now() - this.lastSaid.at < JUST_SAID_MS ? this.lastSaid.text : null;
    return describeForReply(this.context, this.evidence, conversationId, said);
  }

  /* ------------------------------- compute ------------------------------ */

  private subjectFor(conversationId: string): Subject | null {
    const known = this.context.priorities.find((s) => s.conversationId === conversationId);
    if (known) return known;
    // Asked for by name though nothing in it is unfinished: still theirs to open.
    const c = this.evidence.conversations.find((x) => x.id === conversationId);
    return c ? { key: `conversation:${c.id}`, kind: "set-aside", about: c.title, evidence: "asked", at: c.updatedAt, score: 100, reasons: ["you asked to go back to it"], tier: "relevant", waved: false, conversationId: c.id } : null;
  }

  private gather(): PresenceEvidence {
    const now = Date.now();
    const evidence: PresenceEvidence = {
      now, visit: { ...this.visit }, activeConversationId: null, conversations: [], drafts: DraftStore.all(), work: [], questions: [],
      turns: [...this.turns].map(([conversationId, t]): TurnEvidence => ({ conversationId, phase: t.phase, tool: t.tool })),
      beat: this.beat?.kind ?? null, backgroundTool: this.backgroundTools.size > 0, ui: this.ui, said: this.said,
      settings: { enabled: true, quiet: false, muted: [] }, resume: this.resume,
    };
    for (const entry of this.sources.values()) {
      if (entry.stale) {
        try { entry.slice = entry.source.read(); } catch (error) { console.error("[PresenceCore] a source could not be read (contained)", error); }
        entry.stale = false;
      }
      const s = entry.slice;
      if (s.conversations) evidence.conversations = s.conversations;
      if (s.activeConversationId !== undefined) evidence.activeConversationId = s.activeConversationId;
      if (s.work) evidence.work.push(...s.work);
      if (s.questions) evidence.questions.push(...s.questions);
      if (s.settings) evidence.settings = s.settings;
      if (s.whole) evidence.whole = { ...(evidence.whole ?? EMPTY_WHOLE), ...s.whole };
    }
    this.heart.observe(pulsesOf(evidence), evidence.whole?.government?.level ?? null, now);
    evidence.heart = { view: this.heart.view(now), mood: this.heart.mood(now), reaction: this.heart.latest() };
    return evidence;
  }

  private expire(now: number): void {
    if (this.ui.typing && now >= this.typingUntil) this.ui = { ...this.ui, typing: false };
    if (this.beat && now - this.beat.at >= BEAT_MS) this.beat = null;
    if (this.resume && now - this.resume.at > RESUME_MS) this.resume = null;
    for (const [id, t] of this.turns) if (now - t.at > (t.tracked ? TURN_STALE_MS : TOOL_STALE_MS)) this.turns.delete(id);
    for (const [id, at] of this.backgroundTools) if (now - at > TOOL_STALE_MS) this.backgroundTools.delete(id);
  }

  private recompute(): void {
    this.expire(Date.now());
    this.evidence = this.gather();
    let next: InteractionContext;
    // One malformed record must not leave her unaware of everything else that happens.
    try { next = resolveContext(this.evidence); } catch (error) { console.error("[PresenceCore] the moment could not be read (kept the last one)", error); return; }
    // What is on screen stays until it is answered, they move on, or it stops being true.
    const held = this.holding;
    if (held) {
      const alive = held.subjects.every((key) => next.priorities.some((s) => s.key === key && s.evidence === this.said[key]?.evidence && this.said[key]?.outcome === "said"));
      const important = held.tier === "important";
      const mine = next.utterance && next.utterance.tier === "important" && !important ? next.utterance : held;
      if (!alive || (!important && this.visit.engaged) || !this.visit.visible) this.holding = null;
      else if (mine === held && !this.ui.typing && !this.ui.listening && this.turns.size === 0) {
        next = { ...next, utterance: held, ...(next.activity === "IDLE" || next.activity === "BACKGROUND" ? { activity: "OFFERING" as const, presence: "offering" as const, status: "Something for you" } : {}) };
      }
    }
    this.context = next;
    const { at: _at, priorities, running, user, mood, ...rest } = next;
    const signature = JSON.stringify([rest, user.phase, priorities.map((s) => [s.key, s.evidence, s.tier]), running.map((s) => s.key), this.arranged?.at ?? 0, Math.round(mood.valence * 10), Math.round(mood.energy * 10)]);
    if (signature === this.signature) return;
    this.signature = signature;
    for (const listener of this.listeners) {
      try { listener(next); } catch (error) { console.error("[PresenceCore] a listener threw (contained)", error); }
    }
  }

  /** One coalesced recompute; an earlier deadline replaces a later one. */
  private schedule(delay: number): void {
    const due = Date.now() + delay;
    if (this.timer) {
      if (this.dueAt <= due) { if (due > this.after) this.after = due; return; }
      this.after = Math.max(this.after, this.dueAt);
      clearTimeout(this.timer);
    }
    this.dueAt = due;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.recompute();
      // A later deadline that was folded into this one still has to run.
      const later = this.after;
      this.after = 0;
      if (later > Date.now()) this.schedule(later - Date.now());
    }, delay);
    (this.timer as { unref?: () => void }).unref?.();
  }
  private after = 0;

  /** Test hook. */
  static reset(): void {
    if (PresenceCore.instance) for (const stop of PresenceCore.instance.stops.splice(0)) stop();
    PresenceCore.instance = null;
  }
}
