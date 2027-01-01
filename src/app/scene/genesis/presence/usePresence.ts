import { useCallback, useSyncExternalStore } from "react";
import DraftStore from "../../../../core/presence/DraftStore";
import type { InteractionContext } from "../../../../core/presence/InteractionContext";
import PresenceCore from "../../../../core/presence/PresenceCore";

const subscribe = (cb: () => void) => PresenceCore.getInstance().subscribe(cb);

/** One part of the shared moment. Return a primitive or a stable reference. */
export function usePresence<T>(select: (context: InteractionContext) => T): T {
  const read = () => select(PresenceCore.getInstance().get());
  return useSyncExternalStore(subscribe, read, read);
}

/** A conversation's unsent words, the same wherever its composer is drawn. */
export function useDraft(conversationId: string): [string, (text: string) => void] {
  const read = () => DraftStore.get(conversationId);
  const draft = useSyncExternalStore(DraftStore.subscribe, read, read);
  const setDraft = useCallback((text: string) => DraftStore.set(conversationId, text), [conversationId]);
  return [draft, setDraft];
}
