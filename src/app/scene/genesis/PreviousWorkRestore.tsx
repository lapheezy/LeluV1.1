/**
 * ==========================================================
 * LÉLU — PREVIOUS WORK RESTORE (H1.21E, WP05)
 *
 * A small corner notification, shown when a real unfinished
 * conversation exists:
 *
 *   Previous work available
 *   <which conversation, and what is still open>
 *   [Yes, Restore]  [No, Not now]
 *
 * GROUNDING
 *
 * The candidate comes from ContinuityLedger, which stores only
 * objectives and promises the user actually stated. A conversation
 * with no open item is never offered. A completed conversation is
 * therefore not offered as unfinished, and nothing here invents
 * activity.
 *
 * "No, Not now" records a dismissal and changes nothing else:
 * the conversation, its messages and its open items are untouched.
 * It is offered again after a later session.
 *
 * PLACEMENT
 *
 * Fixed above the composer, never over the dial, the dock or the
 * composer itself. On phones it rises above the safe area and the
 * input row. It is dismissible by keyboard and announces itself
 * with role="status".
 * ==========================================================
 */

import { useEffect, useState, type CSSProperties } from "react";
import { useGenesis } from "./GenesisCore";
import MultiChatStore from "../../../core/multichat/MultiChatStore";
import ContinuityLedger, { type RestoreCandidate } from "../../../core/conversation/ContinuityLedger";

/** Re-offer after this long, so "Not now" is not "never". */
const DISMISS_MS = 12 * 60 * 60 * 1000;
export const PREVIOUS_WORK_RESTORED = "lelu-previous-work-restored";

const panel: CSSProperties = {
  position: "fixed",
  right: "max(12px, env(safe-area-inset-right))",
  /* Clear of the composer row, the dial and LÉLU's companion figure, which
     all live in the bottom ~140px on a phone and the bottom-right on
     desktop. The reminder must never sit on a control. */
  bottom: "calc(150px + env(safe-area-inset-bottom))",
  width: "min(340px, calc(100vw - 24px))",
  zIndex: 430,
  background: "linear-gradient(160deg, rgba(12,18,38,0.97), rgba(16,24,48,0.94))",
  border: "1px solid rgba(140,190,255,0.28)",
  borderRadius: 14,
  boxShadow: "0 18px 48px rgba(0,0,0,0.45)",
  color: "#eaf2ff",
  padding: "12px 14px",
  backdropFilter: "blur(10px)",
  fontFamily: "inherit",
};

const button: CSSProperties = {
  border: "1px solid rgba(255,255,255,0.18)",
  borderRadius: 999,
  background: "rgba(255,255,255,0.07)",
  color: "#eaf2ff",
  padding: "6px 12px",
  fontSize: 12,
  cursor: "pointer",
  fontFamily: "inherit",
};

export default function PreviousWorkRestore() {
  const genesis = useGenesis();
  const [candidate, setCandidate] = useState<RestoreCandidate | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);

  useEffect(() => {
    const store = MultiChatStore.getInstance();
    const ledger = ContinuityLedger.getInstance();
    const evaluate = () => {
      try {
        const active = store.getActiveId();
        const found = ledger.restoreCandidate(store.listAll(), { activeConversationId: active });
        if (!found) {
          setCandidate(null);
          return;
        }
        const dismissedAt = ledger.dismissedAt(found.conversationId);
        if (dismissedAt && Date.now() - dismissedAt < DISMISS_MS) {
          setCandidate(null);
          return;
        }
        if (hidden === found.conversationId) {
          setCandidate(null);
          return;
        }
        setCandidate(found);
      } catch {
        // A restore suggestion must never be the reason the interface fails.
        setCandidate(null);
      }
    };
    evaluate();
    const unsubscribe = store.subscribe(evaluate);
    const timer = window.setInterval(evaluate, 30_000);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [hidden]);

  if (!candidate) return null;

  const restore = () => {
    genesis.switchConversation(candidate.conversationId);
    window.dispatchEvent(
      new CustomEvent(PREVIOUS_WORK_RESTORED, {
        detail: {
          conversationId: candidate.conversationId,
          opening: candidate.opening,
          openItems: candidate.openItems.map((item) => ({ id: item.id, text: item.text, kind: item.kind })),
        },
      }),
    );
    setHidden(candidate.conversationId);
    setCandidate(null);
  };

  const dismiss = () => {
    ContinuityLedger.getInstance().dismissRestore(candidate.conversationId);
    setHidden(candidate.conversationId);
    setCandidate(null);
  };

  return (
    <div
      style={panel}
      role="status"
      aria-live="polite"
      data-testid="previous-work-restore"
      data-conversation-id={candidate.conversationId}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span
          aria-hidden
          style={{ width: 7, height: 7, borderRadius: 999, background: "#8ec5ff", boxShadow: "0 0 10px #8ec5ff" }}
        />
        <strong style={{ fontSize: 12.5, letterSpacing: "0.02em" }}>Previous work available</strong>
      </div>
      <div style={{ fontSize: 12, opacity: 0.85, lineHeight: 1.45 }} data-testid="previous-work-reason">
        <div style={{ fontWeight: 600, marginBottom: 2 }}>{candidate.title}</div>
        {candidate.reason}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10, justifyContent: "flex-end" }}>
        <button type="button" style={button} onClick={dismiss} data-testid="previous-work-dismiss">
          No, Not now
        </button>
        <button
          type="button"
          style={{ ...button, background: "rgba(142,197,255,0.22)", borderColor: "rgba(142,197,255,0.55)" }}
          onClick={restore}
          data-testid="previous-work-restore-yes"
        >
          Yes, Restore
        </button>
      </div>
    </div>
  );
}
