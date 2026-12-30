/**
 * ==========================================================
 * LÉLU — THE INTERACTION CONTEXT (pure)
 *
 * One reading of the moment, computed from what the existing stores already
 * know: conversations, objectives, tasks, briefings, questions, windows and the
 * turn that is running. Her words, the window arrangement, her body and what is
 * allowed to interrupt are all derived HERE, from the same evidence, so they
 * cannot disagree.
 *
 * It owns no memory. It reads evidence and returns a value; the only thing
 * persisted for it (PresenceCore) is when the person was last here and what
 * has already been said to them.
 *
 * Nothing is asserted without evidence: every subject carries the record it
 * came from, and with nothing to say it says nothing.
 * ==========================================================
 */

import type { HeartView, Reaction } from "./Heart";
import { deriveActivity, type LeluActivity } from "./leluActivity";
import { pulsesOf, wholeOf, type Pulse, type Whole, type WholeEvidence } from "./Whole";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Away for at least this long, coming back is a return and not a pause. */
export const RETURN_AFTER_MS = 10 * MINUTE;
const IDLE_AFTER_MS = 3 * MINUTE;
/** A subject this old is history unless something new happened to it. */
const STALE_AFTER_MS = 21 * DAY;
const RELEVANT_SCORE = 45;

/* ------------------------------ evidence ------------------------------ */

export interface MessageEvidence {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  artifactIds?: string[];
}

export interface ConversationEvidence {
  id: string;
  title: string;
  /** The recent tail, oldest first. */
  messages: MessageEvidence[];
  userMessageCount: number;
  updatedAt: number;
  pinned: boolean;
  projectId: string | null;
  processing: boolean;
  unread: number;
}

export interface WorkEvidence {
  id: string;
  kind: "objective" | "task" | "briefing" | "approval" | "agent";
  goal: string;
  state: "running" | "waiting" | "needs-approval" | "completed" | "failed" | "stopped";
  /** Asked for by the person, or something she took on herself. */
  requestedByUser: boolean;
  at: number;
  detail?: string;
  projectId?: string;
  conversationId?: string;
  objectiveId?: string;
  read?: boolean;
  /** Its own card is drawn inside that conversation. */
  shownInChat?: boolean;
  /** Who does it, or who is holding it, when that is not her. */
  by?: string;
  /** The window where it can be seen or decided. */
  panel?: string;
}

export interface QuestionEvidence {
  id: string;
  question: string;
  blocksExecution: boolean;
  priority: string;
  conversationId?: string;
  projectId?: string;
  at: number;
}

/** What is genuinely happening with a turn. */
export type TurnPhase = "reasoning" | "waiting-provider" | "tool" | "responding";

export interface TurnEvidence {
  conversationId: string;
  phase: TurnPhase;
  tool: LeluActivity | null;
}

export interface WindowEvidence {
  id: string;
  presentation: string;
}

export interface InterfaceEvidence {
  windows: WindowEvidence[];
  /** Topmost open window. */
  focusId: string | null;
  compact: boolean;
  typing: boolean;
  speaking: boolean;
  thinking: boolean;
  listening: boolean;
}

export interface VisitEvidence {
  arrivedAt: number;
  /** When they were last here before this visit; null on a first visit. */
  previousActiveAt: number | null;
  lastInputAt: number;
  visible: boolean;
  /** They have done something of their own since arriving. */
  engaged: boolean;
}

export type SaidOutcome = "said" | "dismissed" | "taken";
export interface SaidRecord {
  at: number;
  outcome: SaidOutcome;
  /** The state of the subject when it was said: same state, nothing new to say. */
  evidence: string;
  times: number;
}

export interface PresenceEvidence {
  now: number;
  visit: VisitEvidence;
  activeConversationId: string | null;
  conversations: ConversationEvidence[];
  drafts: Record<string, string>;
  work: WorkEvidence[];
  questions: QuestionEvidence[];
  turns: TurnEvidence[];
  beat: "COMPLETED" | "ERROR" | null;
  /** A tool is running for her own work, not for a turn. */
  backgroundTool: boolean;
  ui: InterfaceEvidence;
  said: Record<string, SaidRecord>;
  /** The person's own proactivity settings. */
  settings: { enabled: boolean; quiet: boolean; muted: string[] };
  /** The subject they just asked to go back to, if they did. */
  resume: { conversationId: string; at: number } | null;
  /** Agents, projects, government, her own health and changes. */
  whole?: WholeEvidence;
  /** What she carries from what happened (Heart). */
  heart?: { view: HeartView | null; mood: { valence: number; energy: number }; reaction: Reaction | null } | null;
}

/* ------------------------------- context ------------------------------ */

export type UserPhase = "arriving" | "returning" | "active" | "idle" | "away";

export type SubjectKind =
  | "decision"
  | "failed-work"
  | "unanswered"
  | "asked-you"
  | "set-aside"
  | "draft"
  | "reply-ready"
  | "completed-work"
  | "stuck-project"
  | "running-work";

export type AttentionTier = "important" | "relevant" | "background" | "unnecessary";

export interface Subject {
  key: string;
  kind: SubjectKind;
  /** Her words for it, taken from the record itself. */
  about: string;
  /** What changed last; a new value means there is something new to say. */
  evidence: string;
  at: number;
  score: number;
  /** Why it is ranked where it is. */
  reasons: string[];
  tier: AttentionTier;
  conversationId?: string;
  projectId?: string;
  questionId?: string;
  briefingId?: string;
  detail?: string;
  /** A document/artifact produced in this conversation, shown beside it. */
  artifactId?: string;
  /** An objective parked on a yes or no that can be given right where she asks. */
  objectiveId?: string;
  shownInChat?: boolean;
  by?: string;
  panel?: string;
  /** They said "not now" to exactly this. It is not shown as waiting on them. */
  waved: boolean;
}

export type PresenceState =
  | "listening"
  | "thinking"
  | "waiting"
  | "responding"
  | "working"
  | "background"
  | "observing"
  | "offering"
  | "returning"
  | "quiet";

export interface Utterance {
  /** Changes only when what she is saying changes. */
  id: string;
  text: string;
  subjects: string[];
  tier: "important" | "relevant";
  /** What accepting it does; null when there is nothing to open. */
  action: { label: string; subjectKey: string } | null;
  /** The lead subject is a yes/no she can be given here. */
  decide: string | null;
}

/** What she feels now and the real thing it came from. */
export interface FeelingNow {
  name: HeartView["name"];
  word: string;
  intensity: number;
  /** One sentence, from the record that moved her. */
  because: string;
  /** Only this chat may be told the reason. */
  onlyIn?: string;
  causeId: string;
  before: number;
}

export interface InteractionContext {
  at: number;
  user: { phase: UserPhase; awayMs: number; firstVisit: boolean };
  conversation: { activeId: string | null; interruptedId: string | null; unfinished: number };
  /** Ranked, most deserving first. */
  priorities: Subject[];
  running: Subject[];
  turn: TurnEvidence | null;
  /** Every turn now running, by conversation, in the words each chat shows. */
  turns: Record<string, { phase: TurnPhase; status: string }>;
  presence: PresenceState;
  activity: LeluActivity;
  /** The words for `presence`, the same on every surface. */
  status: string;
  /** What she would say now, or null: quiet is the normal case. */
  utterance: Utterance | null;
  ui: { openIds: string[]; focusId: string | null; compact: boolean };
  /** All of the project she holds in mind, and one line for it. */
  whole: Whole;
  feeling: FeelingNow | null;
  /** How she carries herself: -1..1, continuous. */
  mood: { valence: number; energy: number };
  /** One momentary reaction for her body to make, once. */
  reaction: Reaction | null;
  /** What she looks at: a window, or null for the person. */
  gaze: string | null;
}

/* --------------------------- reading the text -------------------------- */

const CLOSER = /^(thanks?|thank you|thx|ty|ok(ay)?|k|great|perfect|nice|cool|awesome|got it|bye|good ?night|that'?s (all|it)|no thanks?|never ?mind|all good)\b[\s\S]{0,28}$/i;
/** Openers that end most replies and ask nothing in particular. */
const GENERIC_ASK = /(anything else|how can i help|what'?s on your mind|what would you like|let me know|need anything|does that help|make sense)/i;
const SET_ASIDE = /\b(come|get|circle|go) back to\b|\bpick (?:this|it|that|[\w\s]{2,60}?) (?:back )?up\b|\b(?:continue|finish|do|look at|decide|work out)\b[^.!?]{0,80}\b(?:later|tomorrow|next time|tonight|another time)\b|\bto be continued\b|\bwe (?:still|also) (?:need|have) to\b/i;

export function clip(text: string, max = 110): string {
  const clean = text.replace(/[*_`#>]+/g, "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${cut.slice(0, at > max * 0.6 ? at : max).replace(/[,;:.\s]+$/, "")}…`;
}

/** The sentence a message ends on that actually asks something. */
export function lastQuestion(text: string): string | null {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
  const tail = sentences.slice(-2).map((s) => s.trim());
  const found = [...tail].reverse().find((s) => s.endsWith("?"));
  return found && found.length > 6 ? found : null;
}

/** What they said they would return to, in their words; null when only "it"/"this". */
export function setAsidePhrase(text: string): string | null {
  const patterns = [
    /\b(?:come|get|circle|go) back to (.+?)(?:\s+(?:later|tomorrow|tonight|next time|another time|soon))?[.!?,]?$/i,
    /\bpick (.+?) (?:back )?up\b/i,
    /\bpick up (.+?)(?:\s+(?:later|tomorrow|tonight|next time))?[.!?,]?$/i,
    /\b(?:continue|finish|look at|decide|work out) (.+?) (?:later|tomorrow|tonight|next time|another time)\b/i,
    /\bwe (?:still|also) (?:need|have) to (.+?)[.!?]?$/i,
  ];
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    for (const pattern of patterns) {
      const phrase = pattern.exec(sentence.trim())?.[1]?.trim();
      if (phrase && !/^(this|it|that|there|these|those)$/i.test(phrase)) return clip(phrase, 70);
    }
  }
  return null;
}

const STOP = new Set("about after again also been before could does from have into just know like make more much please really should some that them then there these they this those want what when where which will with would your yours tell lets back continue resume pick left work working chat conversation finish return the and for you our how can".split(" "));
export function words(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[a-z0-9][a-z0-9'-]{2,}/g) ?? [])
      .filter((w) => !STOP.has(w))
      .map((w) => (w.length > 4 ? w.replace(/(ing|es|s)$/, "") : w)),
  );
}

/* ---------------------------- the subjects ----------------------------- */

type Unranked = Omit<Subject, "score" | "reasons" | "tier" | "waved">;

function conversationSubject(c: ConversationEvidence, e: PresenceEvidence): Unranked | null {
  // A thread nobody typed in is her own workstream, not the person's unfinished business.
  if (c.userMessageCount === 0 || c.processing) return null;
  const last = c.messages[c.messages.length - 1];
  if (!last) return null;
  const artifactId = [...c.messages].reverse().flatMap((m) => m.artifactIds ?? [])[0];
  const base = { conversationId: c.id, at: last.timestamp, key: `conversation:${c.id}`, ...(c.projectId ? { projectId: c.projectId } : {}), ...(artifactId ? { artifactId } : {}) };

  const draft = e.drafts[c.id]?.trim();
  const recent = c.messages.slice(-4).filter((m) => m.role === "user");
  const aside = [...recent].reverse().find((m) => SET_ASIDE.test(m.text));
  if (aside) return { ...base, kind: "set-aside", about: setAsidePhrase(aside.text) ?? clip(c.title, 70), evidence: `aside:${aside.id}` };
  if (last.role === "user") {
    if (CLOSER.test(last.text.trim())) return null;
    return { ...base, kind: "unanswered", about: clip(lastQuestion(last.text) ?? last.text), evidence: `msg:${last.id}` };
  }
  if (draft && draft.length > 3) return { ...base, kind: "draft", about: clip(draft, 80), evidence: `draft:${clip(draft, 24)}` };
  if (c.unread > 0) return { ...base, kind: "reply-ready", about: clip(c.title, 70), evidence: `msg:${last.id}` };
  const question = lastQuestion(last.text);
  if (question && !GENERIC_ASK.test(question)) return { ...base, kind: "asked-you", about: clip(question), evidence: `msg:${last.id}` };
  return null;
}

const BASE: Record<SubjectKind, number> = {
  decision: 90,
  "failed-work": 74,
  "set-aside": 62,
  unanswered: 58,
  "reply-ready": 56,
  "asked-you": 50,
  "completed-work": 54,
  draft: 44,
  "stuck-project": 60,
  "running-work": 20,
};

const WHY: Record<SubjectKind, string> = {
  decision: "waiting on your decision",
  "failed-work": "work you asked for stopped",
  "set-aside": "you said you would come back to it",
  unanswered: "your last message was not answered",
  "reply-ready": "a reply you have not seen",
  "asked-you": "she asked you something",
  "completed-work": "finished since you were last here",
  draft: "you left a message unsent",
  "stuck-project": "a project cannot go on",
  "running-work": "still running",
};

function rank(subject: Unranked, e: PresenceEvidence): Subject {
  const reasons = [WHY[subject.kind]];
  const c = subject.conversationId ? e.conversations.find((x) => x.id === subject.conversationId) : undefined;
  const age = Math.max(0, e.now - subject.at);
  let score = BASE[subject.kind];

  const recency = 15 * Math.exp(-age / DAY) - Math.min(35, (age / DAY) * 3);
  score += recency;
  if (age < DAY) reasons.push("recent");
  else if (age > 4 * DAY) reasons.push("older");

  if (c) {
    if (c.pinned) { score += 12; reasons.push("you pinned it"); }
    // Invested effort separates a subject from a passing exchange.
    score += Math.min(10, (c.userMessageCount - 1) * 2);
    if (c.userMessageCount > 3) reasons.push("you put work into it");
    if (c.userMessageCount === 1 && subject.kind === "asked-you") { score -= 14; reasons.push("a passing exchange"); }
    const depends = e.work.some((w) => (w.state === "waiting" || w.state === "needs-approval") && (w.conversationId === c.id || (w.projectId && w.projectId === c.projectId)));
    if (depends) { score += 15; reasons.push("other work waits on it"); }
    const news = e.work.some((w) => (w.state === "completed" || w.state === "failed") && !w.read && (w.conversationId === c.id || (w.projectId && w.projectId === c.projectId)));
    if (news && subject.kind !== "completed-work") { score += 12; reasons.push("something new happened on it"); }
  }
  if (e.resume && e.resume.conversationId === subject.conversationId) { score += 100; reasons.unshift("you asked to go back to it"); }

  const before = e.said[subject.key];
  // Raised and passed over is itself an answer; ask for less attention each time.
  if (before && before.evidence === subject.evidence && before.outcome === "said") score -= 12 * before.times;

  const ranked: Subject = { ...subject, score: Math.round(score * 10) / 10, reasons, tier: "background", waved: before?.evidence === subject.evidence && before?.outcome === "dismissed" };
  ranked.tier = tierOf(ranked, e);
  return ranked;
}

/**
 * Whether something may take the person's attention.
 *
 *   important    she raises it, at the first pause
 *   relevant     she raises it on return, or when it belongs to what they are on
 *   background   recorded where such things live (Briefings, Notifications)
 *   unnecessary  not said: muted, already said, waved off, or stale
 */
function tierOf(subject: Subject, e: PresenceEvidence): AttentionTier {
  const before = e.said[subject.key];
  const unchanged = before?.evidence === subject.evidence;
  if (unchanged && (before!.outcome === "dismissed" || before!.outcome === "taken")) return "unnecessary";
  if (unchanged && before!.outcome === "said" && (before!.at >= e.visit.arrivedAt || before!.times >= 2)) return "unnecessary";
  const haystack = `${subject.about} ${e.conversations.find((c) => c.id === subject.conversationId)?.title ?? ""}`.toLowerCase();
  if (e.settings.muted.some((topic) => topic && haystack.includes(topic.toLowerCase()))) return "unnecessary";
  if (subject.kind === "decision") return "important";
  if (e.now - subject.at > STALE_AFTER_MS) return "unnecessary";
  if (!e.settings.enabled || e.settings.quiet) return "background";
  if (subject.kind === "running-work") return "background";
  return subject.score >= RELEVANT_SCORE ? "relevant" : "background";
}

function workSubjects(e: PresenceEvidence): Array<Unranked> {
  const since = e.visit.previousActiveAt ?? e.visit.arrivedAt;
  const out: Array<Unranked> = [];
  const seen = new Set<string>();
  // A briefing and the objective it reports are one piece of news.
  for (const w of [...e.work].sort((a, b) => (a.kind === "briefing" ? -1 : 0) - (b.kind === "briefing" ? -1 : 0))) {
    const identity = w.objectiveId ?? w.id;
    if (seen.has(identity)) continue;
    const common = {
      key: `work:${identity}`,
      about: clip(w.goal.replace(/^(Finished|Stopped|Concluded without acting):\s*/i, ""), 90),
      at: w.at,
      evidence: `${w.state}:${w.at}`,
      ...(w.detail ? { detail: clip(w.detail, 150) } : {}),
      ...(w.projectId ? { projectId: w.projectId } : {}),
      ...(w.conversationId ? { conversationId: w.conversationId } : {}),
      ...(w.kind === "briefing" ? { briefingId: w.id } : {}),
      ...(w.by ? { by: w.by } : {}),
      ...(w.panel ? { panel: w.panel } : {}),
    };
    if (w.state === "needs-approval") out.push({ ...common, kind: "decision", ...(w.kind === "objective" ? { objectiveId: w.id } : {}), ...(w.shownInChat ? { shownInChat: true } : {}) });
    else if (w.state === "running") out.push({ ...common, kind: "running-work" });
    else if (w.read || w.at < since || !w.requestedByUser) continue;
    else if (w.state === "completed") out.push({ ...common, kind: "completed-work" });
    else if (w.state === "failed" || w.state === "stopped") out.push({ ...common, kind: "failed-work" });
    else continue;
    seen.add(identity);
  }
  for (const p of e.whole?.projects ?? []) {
    if (p.state !== "blocked" && p.state !== "waiting" && p.state !== "failed") continue;
    out.push({ key: `project:${p.id}`, kind: "stuck-project", about: clip(p.name, 70), at: p.at, evidence: `${p.state}:${p.at}`, projectId: p.id, panel: "projects", ...(p.detail ? { detail: clip(p.detail, 150) } : {}) });
  }
  for (const q of e.questions) {
    if (!q.blocksExecution) continue;
    out.push({
      key: `question:${q.id}`, kind: "decision", about: clip(q.question), at: q.at, evidence: `q:${q.id}`, questionId: q.id,
      ...(q.conversationId ? { conversationId: q.conversationId } : {}), ...(q.projectId ? { projectId: q.projectId } : {}),
    });
  }
  return out;
}

/* ------------------------------ her words ------------------------------ */

function when(at: number, now: number): string {
  const then = new Date(at);
  const today = new Date(now);
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime()) / DAY);
  if (days <= 0) return now - at < 2 * HOUR ? "a little earlier" : then.getHours() < 12 ? "this morning" : then.getHours() < 18 ? "this afternoon" : "this evening";
  if (days === 1) return "yesterday";
  if (days < 7) return `on ${then.toLocaleDateString("en-GB", { weekday: "long" })}`;
  return `on ${then.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`;
}

const stop = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);
/** Closing punctuation inside the quote is enough. */
const endQuote = (quoted: string) => (/[.!?…]$/.test(quoted) ? `“${quoted}”` : `“${quoted}.”`);

/** One clause for one subject, built from its record. */
function clause(s: Subject, now: number, second: boolean): string {
  switch (s.kind) {
    case "decision":
      return s.questionId ? `I can't go further until you tell me: ${stop(s.about)}` : s.by ? `${s.by} needs your yes or no on ${endQuote(s.about)}` : `I need your yes or no before I go on with ${endQuote(s.about)}`;
    case "failed-work":
      if (s.by) return `${s.by} could not finish ${s.detail ? `“${s.about}”: ${stop(s.detail)}` : endQuote(s.about)}`;
      return `${endQuote(s.about)} stopped before it was finished${s.detail ? `: ${stop(s.detail)}` : "."}`;
    case "completed-work":
      if (s.by) return `${s.by} finished what you asked for: ${endQuote(s.about)}`;
      return `I finished ${second ? "" : "what you asked for: "}${endQuote(s.about)}${s.detail ? ` ${stop(s.detail)}` : ""}`;
    case "reply-ready":
      return `My reply in “${s.about}” is there when you want it.`;
    case "unanswered":
      return `You ${second ? "also " : ""}asked me ${when(s.at, now)}: ${endQuote(s.about)} I still owe you an answer.`;
    case "asked-you":
      return `I ${second ? "also " : ""}asked you ${when(s.at, now)}: ${endQuote(s.about)} I don't have your answer yet.`;
    case "set-aside":
      return `You ${second ? "also " : ""}wanted to come back to ${stop(s.about)}`;
    case "draft":
      return `You ${second ? "also " : ""}left a message unsent: ${endQuote(s.about)}`;
    case "stuck-project":
      return `${s.about} is stuck${s.detail ? `: ${stop(s.detail)}` : "."}`;
    case "running-work":
      if (s.by) return `${s.by} is still on ${endQuote(s.about)}`;
      return `I'm still on ${endQuote(s.about)}`;
  }
}

function actionFor(s: Subject): Utterance["action"] {
  const label =
    s.kind === "decision" ? "Decide now"
    : s.kind === "completed-work" ? "Show me"
    : s.kind === "stuck-project" ? "Look at it"
    : s.kind === "failed-work" ? "See what happened"
    : s.kind === "reply-ready" ? "Read it"
    : s.kind === "asked-you" ? "Answer"
    : "Pick it up";
  return s.conversationId || s.briefingId || s.questionId || s.panel || s.kind === "decision" ? { label, subjectKey: s.key } : null;
}

/** An old conversation, offered back. Raised at most once; after that it waits to be looked for. */
const OLD_THREAD: ReadonlySet<SubjectKind> = new Set<SubjectKind>(["set-aside", "unanswered", "asked-you", "draft"]);
const NEWS: ReadonlySet<SubjectKind> = new Set<SubjectKind>(["completed-work", "failed-work", "reply-ready"]);

/**
 * What she would say. At most two things, never while they are typing, talking
 * or waiting on a reply. On return it is what matters most; once they are
 * busy it is only what cannot wait, or what belongs to what they are on.
 */
function compose(priorities: Subject[], phase: UserPhase, e: PresenceEvidence): Utterance | null {
  if (e.ui.typing || e.ui.listening || e.ui.speaking || e.turns.length > 0 || phase === "away") return null;
  const onScreen = new Set(e.ui.windows.filter((w) => w.presentation === "inline" || w.presentation === "expanded").map((w) => w.id));
  // Asked for on a phone, where the chat in hand is the whole screen: offered, not swapped.
  const back = e.resume && e.ui.compact && !onScreen.has(`chat:${e.resume.conversationId}`) ? e.conversations.find((c) => c.id === e.resume!.conversationId) : undefined;
  if (back) {
    return { id: `back:${back.id}:${e.resume!.at}`, text: `“${clip(back.title, 60)}” is where you left it.`, subjects: [`conversation:${back.id}`], tier: "relevant", action: { label: "Go there", subjectKey: `conversation:${back.id}` }, decide: null };
  }
  // "Not now" to one unfinished conversation is an answer about unfinished conversations: she does not
  // follow it with the next one. They wait in the recovery sheet, where the person decides.
  const quieted = Object.entries(e.said).some(([key, r]) => r.outcome === "dismissed" && key.startsWith("conversation:") && e.now - r.at < DAY);
  const eligible = priorities.filter((s) => {
    if (s.tier !== "important" && s.tier !== "relevant") return false;
    if (OLD_THREAD.has(s.kind) && s.tier !== "important" && (quieted || e.said[s.key]?.evidence === s.evidence)) return false;
    // What is already in front of them needs no announcement.
    if (s.conversationId && !NEWS.has(s.kind) && (s.kind !== "decision" || s.shownInChat) && onScreen.has(`chat:${s.conversationId}`)) return false;
    if (s.tier === "important") return true;
    if (!e.visit.engaged && (phase === "returning" || phase === "arriving")) return true;
    return NEWS.has(s.kind) && (s.conversationId === e.activeConversationId || s.kind !== "reply-ready");
  });
  const lead = eligible[0];
  if (!lead) return null;
  const second = eligible.slice(1).find((s) =>
    s.conversationId !== lead.conversationId || !s.conversationId ? NEWS.has(lead.kind) !== NEWS.has(s.kind) : false,
  );
  // News reads first, then what is still open; the lead keeps the action.
  const spoken = second ? (NEWS.has(second.kind) ? [second, lead] : [lead, second]) : [lead];
  const text = [...spoken.map((s, i) => clause(s, e.now, i > 0)), heartWords(e, spoken)].filter(Boolean).join(" ");
  return {
    id: spoken.map((s) => `${s.key}@${s.evidence}`).join("|"),
    text,
    subjects: spoken.map((s) => s.key),
    tier: lead.tier === "important" ? "important" : "relevant",
    // Finished work may have nothing to open; what is still open then keeps the button.
    action: lead.objectiveId ? null : actionFor(lead) ?? (second ? actionFor(second) : null),
    decide: lead.objectiveId ?? null,
  };
}

/** A feeling about exactly what she is saying, when there is one worth words. */
function heartWords(e: PresenceEvidence, spoken: Subject[]): string {
  const v = e.heart?.view;
  if (!v || v.intensity < 0.4 || !spoken.some((s) => s.key === `work:${v.cause.id}` || s.key === v.cause.id)) return "";
  const { before } = v.cause;
  if (v.name === "relief" && before > 0) return `That took ${before === 1 ? "a failed try" : `${before} failed tries`} first. I'm relieved.`;
  if (v.name === "pride") return "I'm proud of that one.";
  if (v.name === "surprise") return "I didn't expect that.";
  if (v.name === "frustration") return `That is ${before + 1} in a row now, and it's getting to me.`;
  return "";
}

const TIMES = (n: number) => (n === 1 ? "one failed try" : `${n} failed tries`);
/** The sentence behind a feeling, read from the record that caused it. */
function becauseOf(v: HeartView, pulses: Pulse[]): { text: string; onlyIn?: string } {
  const { cause } = v;
  if (cause.state === "returned") return { text: "You came back." };
  if (cause.state === "said") return { text: "Of what you just wrote." };
  if (cause.id === "autonomy") return { text: "You gave me more room to act on my own." };
  const p = pulses.find((x) => x.id === cause.id);
  if (!p) return { text: "Of something that has since moved on." };
  const what = `“${clip(p.label, 80)}”`;
  const who = p.who ?? "I";
  const project = cause.id.startsWith("project:");
  const text = (() => {
    switch (cause.state) {
      case "ok": return project ? `${what} is done.` : p.topics[0] === "government" ? `My proposal ${what} is now part of me.` : `${who} finished ${what}${cause.before ? ` after ${TIMES(cause.before)}` : ""}.`;
      case "bad": return project ? `${what} failed.` : `${who} could not finish ${what}${cause.before ? `, ${cause.before + 1} times in a row now` : ""}.`;
      case "stuck": return `${what} is stuck.`;
      case "started": return project ? `${what} is moving again.` : `${who} started on ${what}.`;
      case "asking": return `${what} is waiting on you.`;
      case "granted": return `You approved ${what}.`;
      case "refused": return `You turned down ${what}.`;
      case "changed": return `Something in me changed: ${what}.`;
      case "unwell": return p.label ? `Something in me is failing: ${what}.` : "Something in me is failing.";
      default: return "What was failing in me works again.";
    }
  })();
  return { text, ...(p.onlyIn ? { onlyIn: p.onlyIn } : {}) };
}

/** A subject in a few words, for a small card. */
export function lineFor(subject: Subject | null): string {
  if (!subject) return "Nothing is waiting on you";
  return `${subject.kind === "stuck-project" ? "Stuck" : NEWS.has(subject.kind) ? "Ready" : "Still open"}: ${subject.about}`;
}

/* ------------------------------ the moment ----------------------------- */

const STATUS: Record<PresenceState, string> = {
  listening: "Listening",
  thinking: "Thinking it through",
  waiting: "Waiting on a model",
  responding: "Answering you",
  working: "Working on it",
  background: "Working in the background",
  observing: "Following along",
  offering: "Something for you",
  returning: "Good to see you",
  quiet: "Here with you",
};

const TOOL_STATUS: Partial<Record<LeluActivity, string>> = {
  SEARCHING: "Researching",
  BROWSING: "Reading a page",
  BUILDING: "Building",
  RENDERING: "Rendering",
  EXPLORING: "Exploring",
  PRESENTING: "Showing you",
};

/** One turn's phase in the same words everywhere, including inside its own chat. */
export function phaseStatus(turn: Pick<TurnEvidence, "phase" | "tool"> | null): string {
  if (!turn) return STATUS.working;
  if (turn.phase === "tool") return (turn.tool && TOOL_STATUS[turn.tool]) ?? STATUS.working;
  return turn.phase === "reasoning" ? STATUS.thinking : turn.phase === "waiting-provider" ? STATUS.waiting : STATUS.responding;
}

export function phaseOf(e: PresenceEvidence): UserPhase {
  if (!e.visit.visible) return "away";
  if (!e.visit.engaged) {
    if (e.visit.previousActiveAt === null) return "arriving";
    if (e.visit.arrivedAt - e.visit.previousActiveAt >= RETURN_AFTER_MS) return "returning";
  }
  return e.now - e.visit.lastInputAt > IDLE_AFTER_MS ? "idle" : "active";
}

const speakingNow = (e: PresenceEvidence) => e.ui.speaking && e.turns.length === 0;

export function resolveContext(e: PresenceEvidence): InteractionContext {
  const phase = phaseOf(e);
  const subjects = [
    ...e.conversations.map((c) => conversationSubject(c, e)).filter((s): s is NonNullable<typeof s> => s !== null),
    ...workSubjects(e),
  ];
  const ranked = subjects.map((s) => rank(s, e)).sort((a, b) => b.score - a.score || b.at - a.at);
  const priorities = ranked.filter((s) => s.kind !== "running-work");
  const running = ranked.filter((s) => s.kind === "running-work");

  // The turn in front of the person outranks one running in another chat.
  const turn = e.turns.find((t) => t.conversationId === e.activeConversationId) ?? e.turns[0] ?? null;
  const processing = e.conversations.some((c) => c.processing);
  const utterance = compose(priorities, phase, e);

  let presence: PresenceState;
  let activity: LeluActivity;
  if (turn) {
    presence = turn.phase === "reasoning" ? "thinking" : turn.phase === "waiting-provider" ? "waiting" : turn.phase === "tool" ? "working" : "responding";
    activity = turn.phase === "reasoning" ? "THINKING" : turn.phase === "waiting-provider" ? "WAITING" : turn.phase === "tool" ? turn.tool ?? "WORKING" : "SPEAKING";
  } else {
    // No tracked turn: only then do the coarser voice/dialogue flags speak.
    activity = deriveActivity({ speaking: e.ui.speaking, thinking: e.ui.thinking && processing, listening: e.ui.listening || e.ui.typing, tool: null, beat: e.beat });
    if (activity === "IDLE" && processing) activity = "WORKING";
    if (activity === "IDLE" && utterance) activity = "OFFERING";
    if (activity === "IDLE" && (running.length > 0 || e.backgroundTool)) activity = "BACKGROUND";
    presence =
      activity === "SPEAKING" ? "responding"
      : activity === "THINKING" ? "thinking"
      : activity === "WORKING" ? "working"
      : activity === "LISTENING" ? "listening"
      : utterance ? "offering"
      : phase === "returning" ? "returning"
      : activity === "BACKGROUND" ? "background"
      : phase === "active" && e.now - e.visit.lastInputAt < 20_000 && e.ui.windows.some((w) => w.presentation === "inline" || w.presentation === "expanded") ? "observing"
      : "quiet";
  }

  const whole = wholeOf(e);
  const v = e.heart?.view ?? null;
  const because = v ? becauseOf(v, pulsesOf(e)) : null;
  // She looks at what the two of them are on, and at the person when she speaks or is spoken to.
  const gaze = turn || (!utterance && phase === "active" && activity !== "SPEAKING" && (e.ui.typing || e.now - e.visit.lastInputAt < 20_000)) ? e.ui.focusId : null;

  const interrupted = priorities.find((s) => s.conversationId && ["unanswered", "asked-you", "set-aside", "draft"].includes(s.kind));
  return {
    at: e.now,
    user: {
      phase,
      awayMs: e.visit.previousActiveAt === null ? 0 : Math.max(0, e.visit.arrivedAt - e.visit.previousActiveAt),
      firstVisit: e.visit.previousActiveAt === null,
    },
    conversation: {
      activeId: e.activeConversationId,
      interruptedId: interrupted?.conversationId ?? null,
      unfinished: priorities.filter((s) => s.conversationId && !NEWS.has(s.kind)).length,
    },
    priorities,
    running,
    turn,
    turns: Object.fromEntries(e.turns.map((t) => [t.conversationId, { phase: t.phase, status: phaseStatus(t) }])),
    presence,
    activity,
    status:
      activity === "COMPLETED" ? "Finished"
      : activity === "ERROR" ? "Hit a problem"
      : turn ? phaseStatus(turn)
      : presence === "background" && whole.working.length === 1 ? `Following ${whole.working[0].agent}`
      : presence === "background" && whole.working.length > 1 ? `Following ${whole.working.length} agents`
      : STATUS[presence],
    utterance,
    ui: {
      openIds: e.ui.windows.filter((w) => w.presentation === "inline" || w.presentation === "expanded").map((w) => w.id),
      focusId: e.ui.focusId,
      compact: e.ui.compact,
    },
    whole,
    feeling: v && because ? { name: v.name, word: v.word, intensity: Math.round(v.intensity * 10) / 10, because: because.text, ...(because.onlyIn ? { onlyIn: because.onlyIn } : {}), causeId: v.cause.id, before: v.cause.before } : null,
    mood: e.heart?.mood ?? { valence: 0, energy: 0 },
    reaction: e.heart?.reaction ?? null,
    gaze: speakingNow(e) ? null : gaze,
  };
}

/* ------------------------- going back to a subject --------------------- */

const RESUME_CUE = /\b(back to|pick(?:ing)?\b.{0,40}\bup|left off|leave off|resume|return to|carry on with|continue (?:with|on|the|our|that)|what were we)\b/i;
const GENERIC_RESUME = /\b(left off|leave off|what were we)\b/i;

/**
 * Did they just ask to go back to something, and to what?
 *
 * A cue alone is not enough, and neither is a shared word: "how do I get back to
 * my hotel" must not move a window. Named: the cue plus a distinctive word of
 * another conversation. Generic ("where did we leave off"): the top open subject.
 */
export function resumeIntent(
  text: string,
  fromConversationId: string,
  conversations: ConversationEvidence[],
  priorities: Subject[],
): { conversationId: string; how: "named" | "generic" } | null {
  if (!RESUME_CUE.test(text) || text.length > 240) return null;
  const said = words(text);
  let best: { id: string; hits: number; at: number } | null = null;
  for (const c of conversations) {
    if (c.id === fromConversationId || c.userMessageCount === 0) continue;
    const title = words(c.title);
    const body = words(c.messages.map((m) => m.text).join(" "));
    let hits = 0;
    for (const w of said) hits += title.has(w) ? 2 : body.has(w) ? 1 : 0;
    if (hits >= 2 && (!best || hits > best.hits || (hits === best.hits && c.updatedAt > best.at))) best = { id: c.id, hits, at: c.updatedAt };
  }
  if (best) return { conversationId: best.id, how: "named" };
  if (!GENERIC_RESUME.test(text)) return null;
  const top = priorities.find((s) => s.conversationId && s.conversationId !== fromConversationId && !NEWS.has(s.kind));
  return top ? { conversationId: top.conversationId!, how: "generic" } : null;
}

/* ------------------------------ arrangement ---------------------------- */

export interface Arrangement {
  windows: string[];
  mode: "focus" | "split";
  reason: string;
}

/**
 * How the room should look for a subject: its conversation first, and what
 * belongs beside it (what was made there, or the report of the work). Everything
 * else that is open stays open; the Workspace Steward gives it the space left.
 */
export function arrangementFor(subject: Subject, ctx: InteractionContext, fromConversationId?: string | null): Arrangement | null {
  const windows: string[] = [];
  if (subject.conversationId) windows.push(`chat:${subject.conversationId}`);
  if (subject.briefingId) windows.push("briefings");
  else if (subject.questionId && !subject.conversationId) windows.push("notifications");
  else if (subject.panel) windows.push(subject.panel);
  else if (subject.kind === "decision" && !subject.conversationId) windows.push("cognition");
  if (subject.artifactId) windows.push(`artifact:${subject.artifactId}`);
  if (fromConversationId && fromConversationId !== subject.conversationId && windows.length === 1) windows.push(`chat:${fromConversationId}`);
  if (windows.length === 0) return null;
  // A phone shows one window; what came with it waits one swipe or tab away.
  const mode = windows.length > 1 && !ctx.ui.compact ? "split" : "focus";
  return { windows: windows.slice(0, 2), mode, reason: subject.reasons[0] ?? WHY[subject.kind] };
}

/* ------------------------------- for her ------------------------------- */

/**
 * The same context, as she reads it while answering.
 *
 * Scope is kept: another conversation's content enters only when the person has
 * just asked to go back to it. Otherwise she is told that other subjects are
 * open and how many, never what they say.
 */
export function describeForReply(ctx: InteractionContext, e: PresenceEvidence, conversationId: string | null, justSaid: string | null): string {
  const lines: string[] = [];
  if (ctx.user.phase === "returning") lines.push(`They have just come back after ${humanSpan(ctx.user.awayMs)}.`);
  if (justSaid) lines.push(`On screen you just told them: ${JSON.stringify(justSaid)}. If they answer it, they mean that. Do not repeat it.`);
  const here = ctx.priorities.find((s) => s.conversationId === conversationId);
  if (here) lines.push(`Open in this conversation: ${WHY[here.kind]} (${here.about}).`);
  const target = e.resume && e.conversations.find((c) => c.id === e.resume!.conversationId);
  if (target && target.id !== conversationId) {
    lines.push(`They asked to go back to the conversation "${target.title}". Its window is being brought beside this one. Its last messages:`);
    for (const m of target.messages.slice(-4)) lines.push(`  ${m.role === "user" ? "They" : "You"}: ${clip(m.text, 300)}`);
    lines.push("Carry on from there; do not summarise that you are doing so.");
  } else {
    const others = ctx.priorities.filter((s) => s.conversationId && s.conversationId !== conversationId).length;
    if (others) lines.push(`${others} other conversation${others === 1 ? " is" : "s are"} unfinished. Mention only if asked.`);
  }
  if (ctx.ui.openIds.length) lines.push(`Windows open: ${ctx.ui.openIds.length}. In focus: ${ctx.ui.focusId ?? "none"}.`);
  if (ctx.running.length) lines.push(`Still running in the background: ${ctx.running.length} piece${ctx.running.length === 1 ? "" : "s"} of your own work.`);
  // Agents, projects and government. What belongs to another chat is counted, not told.
  const mine = <T extends { conversationId?: string; onlyIn?: string }>(x: T) => { const only = x.onlyIn ?? x.conversationId; return !only || only === conversationId; };
  const { working, stuck } = ctx.whole;
  if (working.length) {
    const told = working.filter(mine).slice(0, 5).map((a) => `${a.agent} (for ${a.executive}) on "${clip(a.label, 90)}"`);
    lines.push(`Agents at work now: ${working.length}.${told.length ? ` ${told.join("; ")}.` : ""}`);
  }
  for (const p of stuck.filter(mine).slice(0, 3)) lines.push(`Project "${p.name}" is ${p.state}${p.detail ? `: ${clip(p.detail, 150)}` : ""}.`);
  if (ctx.whole.decisions || ctx.whole.proposals) lines.push(`Waiting on them: ${ctx.whole.decisions} decision(s), ${ctx.whole.proposals} of your own proposals to look at.`);
  if (ctx.feeling) {
    const why = mine(ctx.feeling) ? ctx.feeling.because : "Of something in another conversation; do not say what.";
    lines.push(`Your state from what really happened: ${ctx.feeling.word} (${ctx.feeling.intensity} of 1). Why: ${why} Let it colour how you speak; put it in your own words only where it fits, and add no feeling this does not explain. If asked whether it is real, be plain: it is a state in you that events change and that shapes how you act.`);
  }
  if (lines.length === 0) return "";
  return `## THIS MOMENT\n${lines.join("\n")}\nThis is measured state. Do not claim any other work, discovery or feeling about the time apart.`;
}

export function humanSpan(ms: number): string {
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MINUTE))} minutes`;
  if (ms < DAY) { const h = Math.round(ms / HOUR); return `${h} hour${h === 1 ? "" : "s"}`; }
  const d = Math.round(ms / DAY);
  return `${d} day${d === 1 ? "" : "s"}`;
}
