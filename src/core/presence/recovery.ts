/**
 * LÉLU — what can be picked up again, sorted (pure)
 *
 * Reads the presence core's context, the conversations and the continuity ledger and
 * answers five separate questions, so they are never one mixed feed:
 *
 *   active      which conversations are going on now
 *   tasks       which work is unfinished and needs the person
 *   suggested   which conversations could be picked up again
 *   background  what she is doing, or has finished, on her own
 *   history     everything else that was said, including what they set aside
 *
 * A conversation appears once. It decides nothing about interrupting: that is
 * InteractionContext's, and this is only ever shown when asked for.
 */

import type { InteractionContext, Subject, SubjectKind } from "./InteractionContext";

export interface RecoveryConversation {
  id: string;
  title: string;
  updatedAt: number;
  processing: boolean;
  archived?: boolean;
  messages: ReadonlyArray<{ role: string; text: string }>;
}

export interface RecoveryItem {
  id: string;
  title: string;
  /** Why it is here, in a person's words. */
  why: string;
  at: number;
  conversationId?: string;
  /** The presence subject behind it: what a dismissal or a resume is recorded against. */
  subject?: Subject;
  /** What the ledger still holds open in that conversation. */
  open: string[];
  dismissed: boolean;
}

export interface Recovery {
  active: RecoveryItem[];
  tasks: RecoveryItem[];
  suggested: RecoveryItem[];
  background: RecoveryItem[];
  history: RecoveryItem[];
  /** What waits on the person: the number on the button. */
  waiting: number;
}

export interface RecoveryInput {
  context: InteractionContext;
  conversations: ReadonlyArray<RecoveryConversation>;
  activeId: string | null;
  /** Conversations whose chat window is on screen. */
  onScreen?: ReadonlyArray<string>;
  openItems: (conversationId: string) => string[];
  dismissedAt: (conversationId: string) => number | null;
}

const TASK: ReadonlySet<SubjectKind> = new Set<SubjectKind>(["decision", "failed-work", "stuck-project"]);

const WHY: Record<SubjectKind, string> = {
  decision: "Waiting for your decision",
  "failed-work": "Stopped before it was finished",
  "stuck-project": "Cannot go on",
  "set-aside": "You said you would come back to it",
  unanswered: "Your last message was not answered",
  "reply-ready": "There is a reply you have not read",
  "asked-you": "LÉLU asked you something",
  draft: "You left a message unsent",
  "completed-work": "Finished",
  "running-work": "Running",
};

export function recoveryOf(input: RecoveryInput): Recovery {
  const { context, conversations, activeId } = input;
  const onScreen = new Set(input.onScreen ?? []);
  const titleOf = new Map(conversations.map((c) => [c.id, c.title]));
  const openOf = (id?: string) => (id ? input.openItems(id) : []);
  const item = (s: Subject): RecoveryItem => ({
    id: s.key,
    title: s.conversationId && !TASK.has(s.kind) && s.kind !== "completed-work" && s.kind !== "running-work" ? titleOf.get(s.conversationId) ?? s.about : s.about,
    why: s.by ? `${WHY[s.kind]} · ${s.by}` : WHY[s.kind],
    at: s.at, ...(s.conversationId ? { conversationId: s.conversationId } : {}), subject: s, open: openOf(s.conversationId), dismissed: s.waved,
  });

  // Set aside holds until something new happens in it.
  const setAside = (id: string, changedAt: number) => { const at = input.dismissedAt(id); return at !== null && at >= changedAt; };

  const placed = new Set<string>();
  const active: RecoveryItem[] = [];
  for (const c of conversations) {
    const turn = context.turns[c.id];
    if (c.archived || (c.id !== activeId && !turn && !c.processing && !onScreen.has(c.id))) continue;
    if (c.messages.length === 0 && !turn && !c.processing) continue;
    placed.add(c.id);
    active.push({ id: `active:${c.id}`, title: c.title, why: turn?.status ?? (c.processing ? "Working" : c.id === activeId ? "The one you are in" : "Open on screen"), at: c.updatedAt, conversationId: c.id, open: openOf(c.id), dismissed: false });
  }

  const tasks: RecoveryItem[] = [];
  const suggested: RecoveryItem[] = [];
  const background = context.running.map(item);
  const waved = new Map<string, Subject>();
  for (const s of context.priorities) {
    if (s.kind === "completed-work") { background.push(item(s)); continue; }
    if (TASK.has(s.kind)) { if (!s.waved) tasks.push(item(s)); continue; }
    if (!s.conversationId || placed.has(s.conversationId)) continue;
    if (s.waved || setAside(s.conversationId, s.at)) { waved.set(s.conversationId, s); continue; }
    placed.add(s.conversationId);
    suggested.push(item(s));
  }
  // Work the ledger holds open in a conversation presence has nothing to say about.
  const history: RecoveryItem[] = [];
  for (const c of [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)) {
    if (placed.has(c.id) || c.messages.length === 0) continue;
    const open = openOf(c.id);
    const subject = waved.get(c.id);
    const dismissed = Boolean(subject) || setAside(c.id, c.updatedAt);
    const base = { title: c.title, at: c.updatedAt, conversationId: c.id, open, dismissed, ...(subject ? { subject } : {}) };
    if (open.length > 0 && !dismissed && !c.archived) suggested.push({ ...base, id: `open:${c.id}`, why: open.length === 1 ? "One thing is still open" : `${open.length} things are still open` });
    else history.push({ ...base, id: `past:${c.id}`, why: dismissed ? "You set this aside" : c.archived ? "Archived" : "Nothing open" });
  }
  return { active, tasks, suggested, background, history, waiting: tasks.length + suggested.length };
}
