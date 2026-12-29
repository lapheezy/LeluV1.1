/**
 * LÉLU — the live interface, reported to the presence core.
 *
 * Mounted once inside GenesisCore. It says what windows are open, whether the
 * person is here and typing, and what they sent. It decides nothing: every
 * decision is PresenceCore's, and window changes come back through
 * UIActionBus like any other.
 */

import { useEffect } from "react";
import { isCompact } from "../../../../core/interface/WorkspaceSteward";
import PresenceCore from "../../../../core/presence/PresenceCore";
import { whenBrainLoaded } from "../chat/brainLoader";
import { useGenesisState } from "../GenesisCore";

const isField = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable);

export default function PresenceBridge() {
  const { state } = useGenesisState();

  useEffect(() => {
    const core = PresenceCore.getInstance();
    const stop = core.start();
    // What she reads (ProactiveCore, tasks, approvals, objectives) belongs to
    // the brain, which loads on idle after first paint. This bridge is on the
    // first screen, so it connects them then instead of pulling them in now.
    let gone = false;
    let disconnect = () => {};
    const stopWaiting = whenBrainLoaded(() => {
      import("../../../../core/presence/sources")
        .then(({ connectPresenceSources }) => { if (!gone) disconnect = connectPresenceSources(core); })
        .catch((error) => console.warn("[PresenceBridge] presence sources failed to load (contained)", error));
    });

    const pointer = () => core.noteInput("pointer");
    const key = (event: KeyboardEvent) => { if (!isField(event.target)) core.noteInput("key"); };
    const input = (event: Event) => { if (isField(event.target)) core.noteInput("typing"); };
    const visibility = () => core.noteVisibility(document.visibilityState === "visible");
    const resize = () => core.setInterface({ compact: isCompact({ width: window.innerWidth, height: window.innerHeight }) });
    const hide = () => { core.noteVisibility(false); };
    const show = () => { core.noteVisibility(true); };
    const send = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: string; conversationId?: string } | null>).detail;
      if (detail?.conversationId && detail.text) core.noteMessage(detail.conversationId, detail.text);
    };
    resize();
    const passive = { passive: true, capture: true } as const;
    window.addEventListener("pointerdown", pointer, passive);
    window.addEventListener("keydown", key, passive);
    window.addEventListener("input", input, passive);
    window.addEventListener("resize", resize);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    window.addEventListener("lelu-universe-send", send);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pointerdown", pointer, passive);
      window.removeEventListener("keydown", key, passive);
      window.removeEventListener("input", input, passive);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("lelu-universe-send", send);
      document.removeEventListener("visibilitychange", visibility);
      gone = true;
      stopWaiting();
      disconnect();
      stop();
    };
  }, []);

  const { modules, speaking, thinking, listening, dialogue } = state;
  useEffect(() => {
    const windows = Object.entries(modules)
      .filter(([id]) => id !== "chat")
      .map(([id, m]) => ({ id, presentation: m.presentation, z: m.zIndex ?? 0, at: m.updatedAt }));
    const open = windows.filter((w) => w.presentation === "inline" || w.presentation === "expanded").sort((a, b) => b.z - a.z || b.at - a.at);
    PresenceCore.getInstance().setInterface({
      windows: windows.map(({ id, presentation }) => ({ id, presentation })),
      focusId: open[0]?.id ?? null,
    });
  }, [modules]);

  useEffect(() => {
    PresenceCore.getInstance().setInterface({
      // AIService raises every flag for a whole turn; the turn's own phase
      // says which is true, so these only speak for voice and direct commands.
      speaking: Boolean(speaking) || dialogue === "responding",
      thinking: Boolean(thinking) || dialogue === "processing",
      listening: Boolean(listening) && !thinking,
    });
  }, [speaking, thinking, listening, dialogue]);

  return null;
}
