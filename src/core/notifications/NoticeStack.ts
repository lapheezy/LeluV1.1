/**
 * Which notices may be on screen, and how loudly (Mission 47.1, directive section 8). Pure.
 *
 * Driven by what the event is, not by how it looks: a failure or an approval stays until it is dealt with;
 * something to know shows itself and goes to the history; the least important never takes a second place on
 * screen while something more important is there. Every notice is kept in the history either way.
 */
import type { NotificationRecord, NotificationType } from "./NotificationProvider";

export interface Notice { id: string; title: string; body?: string; type: NotificationType; priority: number; conversationId?: string; timestamp: number }
export interface ToastLike { id: string; title: string; description?: string }
export type NoticeTone = "danger" | "warning" | "accent" | "quiet";

export function noticeOf(t: ToastLike, record: NotificationRecord | undefined, now: number): Notice {
  const type: NotificationType = record?.type ?? (/error|fail|couldn.t/i.test(t.title) ? "failure" : "info");
  // Callers that give no priority get one from what happened. 1 is the most important.
  const natural: Record<NotificationType, number> = { approval: 2, failure: 2, question: 3, reply: 4, proactive: 5, info: 5 };
  return { id: t.id, title: t.title, body: t.description ?? record?.body, type, priority: Math.min(record?.priority ?? 6, natural[type]), conversationId: record?.conversationId, timestamp: record?.timestamp ?? now };
}
export const toneOf = (n: Notice): NoticeTone => (n.type === "failure" ? "danger" : n.type === "approval" || n.type === "question" ? "warning" : n.priority <= 4 ? "accent" : "quiet");
/** How long it stays; null = until the person deals with it. Longer text gets longer. */
export const stayMs = (n: Notice): number | null => (n.priority <= 2 ? null : Math.min(12000, 5000 + (n.title.length + (n.body?.length ?? 0)) * 22));

export interface Stack { shown: Notice[]; waiting: Notice[]; minimized: Notice[] }
export function stackNotices(all: Notice[], minimized: ReadonlySet<string>, room: number): Stack {
  const order = [...all].sort((a, b) => a.priority - b.priority || b.timestamp - a.timestamp);
  const open = order.filter((n) => !minimized.has(n.id)), urgent = open.some((n) => n.priority <= 2);
  const shown: Notice[] = [];
  for (const n of open) {
    if (shown.length >= room) break;
    if (urgent && n.priority >= 5) continue; // nothing trivial beside something that matters
    shown.push(n);
  }
  return { shown, waiting: open.filter((n) => !shown.includes(n)), minimized: order.filter((n) => minimized.has(n.id)) };
}
