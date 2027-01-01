/**
 * LÉLU — what her work found, waiting for a gap in the conversation (pure).
 *
 * Speaking takes longer than reading, so news piles up while she talks. Only
 * the newest finding of each order is worth saying, and not once it is old; an
 * order that finished is always said. Everything is in the chats either way.
 */
import type { WorkNews } from "./WorkDesk";

export const FINDING_FRESH_MS = 40_000;

export class SpokenNews {
  private waiting: WorkNews[] = [];

  add(news: WorkNews): void {
    // A finished order's own summary says more than its last finding.
    this.waiting = this.waiting.filter((item) => item.orderId !== news.orderId || (item.kind === "done" && news.kind === "finding"));
    this.waiting.push(news);
  }

  /** The next thing to say: finished orders first, then the newest finding. */
  next(now = Date.now()): WorkNews | null {
    this.waiting = this.waiting.filter((item) => item.kind === "done" || now - item.at < FINDING_FRESH_MS);
    return this.waiting.find((item) => item.kind === "done") ?? this.waiting[this.waiting.length - 1] ?? null;
  }

  said(news: WorkNews): void {
    this.waiting = this.waiting.filter((item) => item !== news);
  }

  clear(): void {
    this.waiting = [];
  }
}
