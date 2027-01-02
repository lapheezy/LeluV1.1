/**
 * The Chat Universe's tiny event/helper module.
 *
 * CoreChat (on the first screen) only needs to dispatch a send event. When
 * those helpers lived in ChatUniverse.tsx, importing one function pulled the
 * whole 734 KB Universe (icons, radial menu, voice, model helpers) into the
 * first-paint graph. The event names and dispatchers live here; ChatUniverse
 * re-exports them so existing imports keep working.
 */

export const OPEN_UNIVERSE_EVENT = "lelu-open-universe";
export const UNIVERSE_SEND_EVENT = "lelu-universe-send";

/** Stop the turn answering in one conversation (GenesisChat, the one engine, listens). */
export const UNIVERSE_STOP_EVENT = "lelu-universe-stop";

export function stopUniverseTurn(conversationId: string): void {
  window.dispatchEvent(new CustomEvent(UNIVERSE_STOP_EVENT, { detail: { conversationId } }));
}

export interface PendingUniverseSend {
  text?: string;
  conversationId?: string;
  media?: unknown[];
  files?: unknown[];
}

/**
 * Sends that arrived before the send engine mounted (the interface loads
 * one chunk after the shell). They are held, not dropped, and handed to the
 * engine as soon as it mounts — so a tap on Send right after first paint
 * works instead of showing a dead button.
 */
const pendingSends: PendingUniverseSend[] = [];

export function takePendingUniverseSends(): PendingUniverseSend[] {
  return pendingSends.splice(0, pendingSends.length);
}

/**
 * Send through the one send engine, and say whether it took the words.
 *
 * The event has exactly one handler: the hidden GenesisChat send engine. When
 * that engine is not mounted, `dispatchEvent` still succeeds — so a composer
 * that clears its draft afterwards loses the message with no error at all.
 * The engine calls `preventDefault()` once it has accepted the turn; anything
 * else is a message nobody received (measured in H1.23: with the Cosmos
 * minimised the engine was unmounted and the words vanished silently).
 */
export function dispatchUniverseSend(detail: PendingUniverseSend): boolean {
  const event = new CustomEvent(UNIVERSE_SEND_EVENT, { detail, cancelable: true });
  window.dispatchEvent(event);
  if (event.defaultPrevented) return event.defaultPrevented;
  // The engine is not mounted yet (it arrives with the interface after the
  // first paint). Hold the words; GenesisChat drains them on mount. The
  // composer may clear its draft because the message IS accepted.
  pendingSends.push(detail);
  return true;
}

/** Open the Universe; `draft` (optional) is put in its composer for the person to send. */
export function openChatUniverse(draft?: string): void {
  window.dispatchEvent(new CustomEvent(OPEN_UNIVERSE_EVENT, draft ? { detail: { draft } } : undefined));
}

/**
 * The Universe now loads on its first open (not at boot), so a draft that
 * arrives with that first open event is held here until the Universe mounts.
 */
let pendingDraft: string | null = null;

export function stashUniverseDraft(draft: string): void {
  pendingDraft = draft;
}

export function takeUniverseDraft(): string | null {
  const draft = pendingDraft;
  pendingDraft = null;
  return draft;
}
