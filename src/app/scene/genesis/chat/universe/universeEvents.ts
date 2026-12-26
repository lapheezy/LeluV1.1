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
export function dispatchUniverseSend(detail: {
  text?: string;
  conversationId?: string;
  media?: unknown[];
  files?: unknown[];
}): boolean {
  const event = new CustomEvent(UNIVERSE_SEND_EVENT, { detail, cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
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
