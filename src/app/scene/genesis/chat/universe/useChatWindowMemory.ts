/**
 * LÉLU — the chat windows you left open come back.
 *
 * This lived inside ChatUniverse. Since speed round 2 the Universe is not
 * loaded until it is first opened, so after a restart nobody reopened the
 * chats (or showed the unsent words kept for them), and a chat window opened
 * without the Universe was never remembered. The memory is a few lines and is
 * always mounted; the Universe itself still loads only when it is opened.
 */

import { useEffect, useMemo, useState } from "react";
import { chatWindowId, conversationIdOf, useGenesis } from "../../GenesisCore";
import HomeStore from "../../home/homeStore";

export function useChatWindowMemory(): void {
  const genesis = useGenesis();
  const { conversations, modules } = genesis.state;
  const [hydrated, setHydrated] = useState(false);

  /* Oldest touched first, so the last one is the one in front. */
  const openKey = useMemo(
    () =>
      Object.entries(modules)
        .filter(([, m]) => m.presentation !== "closed")
        .sort(([, a], [, b]) => a.updatedAt - b.updatedAt)
        .map(([id]) => conversationIdOf(id))
        .filter((id): id is string => id !== null && conversations.some((c) => c.id === id))
        .join("|"),
    [modules, conversations],
  );
  const minimizedKey = openKey.split("|").filter((id) => id && modules[chatWindowId(id)]?.presentation === "minimized").join("|");
  const geometryKey = useMemo(
    () =>
      Object.entries(modules)
        .filter(([id]) => conversationIdOf(id) !== null)
        .map(([id, m]) => `${id}:${m.position?.x ?? ""},${m.position?.y ?? ""},${m.size?.width ?? ""},${m.size?.height ?? ""}`)
        .join("|"),
    [modules],
  );

  /* Reopen the chats the last session left here. Waits for the store to
     hydrate — an empty conversation list would otherwise read as "the user
     closed everything" and forget them. */
  useEffect(() => {
    if (hydrated) return;
    if (conversations.length === 0) return;
    const saved = HomeStore.get().universe;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    for (const conversationId of saved.open) {
      if (!conversations.some((c) => c.id === conversationId)) continue;
      const moduleId = chatWindowId(conversationId);
      genesis.openModule(moduleId);
      genesis.setModulePresentation(moduleId, saved.minimized?.includes(conversationId) ? "minimized" : "inline");
      const rect = saved.geometry[conversationId];
      if (!rect) continue;
      genesis.moveModule(moduleId, { x: Math.round(rect.x * width), y: Math.round(rect.y * height) });
      genesis.resizeModule(moduleId, { width: Math.round(rect.width * width), height: Math.round(rect.height * height) });
    }
    setHydrated(true);
    // Runs once, after hydration; `genesis` changes identity with every state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, hydrated]);

  /* Persist the open set (homeStore owns it, so windows survive a reload). */
  useEffect(() => {
    if (!hydrated) return;
    HomeStore.rememberUniverseOpen(openKey ? openKey.split("|") : [], minimizedKey ? minimizedKey.split("|") : []);
  }, [hydrated, openKey, minimizedKey]);

  /* Persist geometry NORMALISED to the viewport, so the arrangement survives
     a reload on a different screen. */
  useEffect(() => {
    if (!hydrated) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    for (const [id, mod] of Object.entries(modules)) {
      const conversationId = conversationIdOf(id);
      if (!conversationId || !mod.position || !mod.size) continue;
      HomeStore.rememberUniverseGeometry(conversationId, {
        x: mod.position.x / width,
        y: mod.position.y / height,
        width: mod.size.width / width,
        height: mod.size.height / height,
      });
    }
    // `modules` is read here; `geometryKey` is what actually changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, geometryKey]);

}
