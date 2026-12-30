/**
 * LÉLU — what every part of the workspace asks about a window: its icon, what
 * is happening in it, and the one way to change it.
 */
import { useMemo, useRef } from "react";
import { useGenesisActions, useGenesisState, conversationIdOf } from "../GenesisCore";
import { APPS } from "../home/homeCatalog";
import { HomeIcon } from "../home/HomeIcon";
import { usePresence } from "../presence/usePresence";
import { restoreWindow, transformWindow, type StewardHost } from "./stewardActions";
import type { WindowChange } from "../../../../core/interface/WindowForms";

export function iconNameOf(id: string): string {
  if (conversationIdOf(id)) return "MessageCircle";
  if (id.startsWith("browser")) return "Compass";
  if (id.startsWith("artifact:")) return "FileText";
  if (id.startsWith("atelier:")) return "Palette";
  return APPS.find((app) => app.id === id)?.icon ?? "AppWindow";
}

export function WindowIcon({ id, size = 16 }: { id: string; size?: number }) {
  return <HomeIcon name={iconNameOf(id)} size={size} />;
}

export interface WorkspaceControl {
  host: StewardHost;
  change: (id: string, change: WindowChange) => void;
  restore: (id: string) => void;
}

/** The workspace's own hands: the same path LÉLU's tools take (stewardActions). */
export function useWorkspaceControl(labelOf?: (id: string) => string): WorkspaceControl {
  const actions = useGenesisActions();
  const { state } = useGenesisState();
  const live = useRef({ actions, state, labelOf });
  live.current = { actions, state, labelOf };
  return useMemo(() => {
    const host: StewardHost = {
      modules: () => live.current.state.modules,
      openModule: (id) => live.current.actions.openModule(id),
      setModulePresentation: (id, p) => live.current.actions.setModulePresentation(id, p),
      raiseModule: (id) => live.current.actions.raiseModule(id),
      closeModule: (id) => live.current.actions.closeModule(id),
      labelOf: (id) => live.current.labelOf?.(id) ?? id,
      activeConversationId: () => live.current.state.activeConversationId ?? null,
    };
    return {
      host,
      change: (id, change) => void transformWindow(host, id, change, "user"),
      restore: (id) => void restoreWindow(host, id, "user"),
    };
  }, []);
}

export interface WindowSignal {
  /** LÉLU is working in this conversation right now. */
  working: boolean;
  /** Replies that arrived while it was not on screen. */
  unread: number;
}

/** What each conversation window is doing, read from the stores that already know. */
export function useWindowSignals(): (id: string) => WindowSignal {
  const { state } = useGenesisState();
  const answering = usePresence((c) => Object.keys(c.turns).sort().join("|"));
  return useMemo(() => {
    const live = new Set(answering.split("|"));
    return (id: string) => {
      const conversationId = conversationIdOf(id);
      if (!conversationId) return { working: state.modules[id]?.status === "loading", unread: 0 };
      return { working: live.has(conversationId), unread: state.conversations.find((c) => c.id === conversationId)?.unread ?? 0 };
    };
  }, [answering, state.conversations, state.modules]);
}

/** One small mark for "working" or "unread"; nothing when there is nothing to say. */
export function SignalMark({ signal }: { signal: WindowSignal }) {
  if (signal.working) return <i className="lsw-signal" data-signal="working" role="img" aria-label="LÉLU is working here" />;
  if (signal.unread > 0) return <i className="lsw-signal" data-signal="unread" role="img" aria-label={`${signal.unread} unread`}>{signal.unread > 9 ? "9+" : signal.unread}</i>;
  return null;
}

/** A window whose application is still arriving: open, and visibly on its way. */
export function WindowOpening() {
  return <div className="lsw-opening" role="status" aria-label="Opening"><i /><i /><i /></div>;
}
