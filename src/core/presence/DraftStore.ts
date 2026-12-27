/**
 * LÉLU — unsent words, per conversation.
 *
 * A composer's text used to live in the window that drew it, so folding the
 * window, changing layout or reloading threw it away. It belongs to the
 * conversation: the same draft is there wherever that conversation is shown.
 */

import KvStore from "../storage/KvStore";

const KEY = "presence.drafts.v1";
const MAX_DRAFTS = 40;
const SAVE_AFTER_MS = 250;

let drafts: Record<string, string> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function all(): Record<string, string> {
  if (!drafts) {
    const saved = KvStore.getInstance().get<Record<string, unknown>>(KEY) ?? {};
    drafts = Object.fromEntries(Object.entries(saved).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  }
  return drafts;
}

function save(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  KvStore.getInstance().set(KEY, all());
}

const DraftStore = {
  get: (conversationId: string): string => all()[conversationId] ?? "",
  all,
  set(conversationId: string, text: string): void {
    const current = all();
    if ((current[conversationId] ?? "") === text) return;
    const { [conversationId]: _old, ...rest } = current;
    // Newest last, so the cap drops the oldest.
    drafts = text ? Object.fromEntries([...Object.entries(rest), [conversationId, text] as const].slice(-MAX_DRAFTS)) : rest;
    for (const listener of listeners) listener();
    if (!text) save();
    else if (!timer) timer = setTimeout(save, SAVE_AFTER_MS);
  },
  /** Write what is pending now (the page is being hidden or closed). */
  flush(): void {
    if (timer) save();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export default DraftStore;
