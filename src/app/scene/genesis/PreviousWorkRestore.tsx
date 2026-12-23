/**
 * ==========================================================
 * LÉLU — PREVIOUS WORK RESTORE (H1.21E WP05 → H1.21F WP02/WP03/WP04)
 *
 * A small corner notification, shown when a real unfinished
 * conversation exists:
 *
 *   Previous work available
 *   <her model's own opening line>
 *   [Yes, Restore]  [No, Not now]
 *
 * HER WORDS ARE THE MODEL'S
 *
 * The line under the title is composed by her model from quoted facts
 * (OpeningComposer → AIService.speakInConversation). It is not assembled
 * from records. When the model cannot answer, this panel says the work is
 * still open and offers "Try again" — it does not put a template in her
 * mouth, and it never shows a record summary dressed as speech.
 *
 * "No, Not now" records a dismissal and changes nothing else: the
 * conversation, its messages and its open items are untouched. It is
 * offered again after a later session.
 *
 * WHERE IT SITS (H1.21F WP03)
 *
 * Not at `bottom: 150px`. Its position is measured against the regions
 * that are actually on screen (composer, sign-in card, windows, dial,
 * other floating panels) through interfacePlacement.placeFloating. If no
 * slot is free it takes the least covering one and reports `fits: false`,
 * rather than hiding: an offer nobody can see is worse than a tight one.
 * Her presence reacts to it (presencePlacement reads [data-spatial-control]).
 * ==========================================================
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useGenesis } from "./GenesisCore";
import MultiChatStore from "../../../core/multichat/MultiChatStore";
import ContinuityLedger, { type RestoreCandidate } from "../../../core/conversation/ContinuityLedger";
import { measureAvoidRegions, placeFloating, rectOf, viewportSize } from "./interfacePlacement";
import ContinuationRuntime from "./conversation/ContinuationRuntime";

/** Re-offer after this long, so "Not now" is not "never". */
const DISMISS_MS = 12 * 60 * 60 * 1000;
export const PREVIOUS_WORK_RESTORED = "lelu-previous-work-restored";

const PANEL_WIDTH = 340;

const button: CSSProperties = {
  border: "1px solid rgba(255,255,255,0.18)",
  borderRadius: 999,
  background: "rgba(255,255,255,0.07)",
  color: "#eaf2ff",
  minHeight: 40,
  padding: "8px 14px",
  fontSize: 12.5,
  cursor: "pointer",
  fontFamily: "inherit",
};

export default function PreviousWorkRestore() {
  const genesis = useGenesis();
  const [candidate, setCandidate] = useState<RestoreCandidate | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const [opening, setOpening] = useState<{ text: string | null; provider: string | null; model: string | null; state: string; reason: string } | null>(null);
  const [openingNote, setOpeningNote] = useState<string | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number; fits: boolean; anchor: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [retryToken, setRetryToken] = useState(0);
  const panelRef = useRef<HTMLDivElement | null>(null);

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

  /* ------------------------- her opening line ------------------------- */
  useEffect(() => {
    if (!candidate) {
      setOpening(null);
      setOpeningNote(null);
      return;
    }
    let cancelled = false;
    const runtime = ContinuationRuntime.getInstance();
    if (retryToken > 0) runtime.forgetOpening(candidate.conversationId);
    const cached = retryToken > 0 ? null : runtime.cachedOpening(candidate.conversationId);
    if (cached) {
      setOpening({ text: cached.text, provider: cached.provider, model: cached.model, state: cached.state, reason: cached.reason });
      setOpeningNote(null);
      return;
    }
    setOpening(null);
    setOpeningNote("Composing her opening…");
    void runtime
      .prepare(candidate.conversationId)
      .then((record) => {
        if (cancelled) return;
        setOpening({ text: record.text, provider: record.provider, model: record.model, state: record.state, reason: record.reason });
        setOpeningNote(record.text ? null : "Her model did not compose an opening. The work is still open.");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setOpeningNote(error instanceof Error ? `Her model did not answer: ${error.message}` : "Her model did not answer.");
      });
    return () => {
      cancelled = true;
    };
  }, [candidate, retryToken]);

  /* --------------------------- where it sits --------------------------- */
  const place = useCallback(() => {
    const element = panelRef.current;
    if (!element) return;
    const rect = rectOf(element);
    const width = Math.min(PANEL_WIDTH, Math.max(180, viewportSize(window).width - 16));
    const height = rect?.height ?? 150;
    const result = placeFloating({
      box: { width, height },
      viewport: viewportSize(window),
      obstacles: measureAvoidRegions(document, element),
      preferred: "bottom-right",
    });
    setPosition((current) =>
      current && current.left === result.left && current.top === result.top && current.fits === result.fits && current.anchor === result.anchor
        ? current
        : { left: result.left, top: result.top, fits: result.fits, anchor: result.anchor },
    );
  }, []);

  useEffect(() => {
    if (!candidate) {
      setPosition(null);
      return;
    }
    // Measured after paint: the panel's own height is only known then.
    const frame = window.requestAnimationFrame(place);
    let burst = 0;
    const observer = new MutationObserver(() => {
      if (!burst) {
        burst = window.setTimeout(() => {
          burst = 0;
          place();
        }, 60);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "data-stage"] });
    const timer = window.setInterval(place, 900);
    window.addEventListener("resize", place);
    window.addEventListener("orientationchange", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      if (burst) window.clearTimeout(burst);
      window.clearInterval(timer);
      window.removeEventListener("resize", place);
      window.removeEventListener("orientationchange", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [candidate, place]);

  if (!candidate) return null;

  const restore = async () => {
    const conversationId = candidate.conversationId;
    genesis.switchConversation(conversationId);
    setHidden(conversationId);
    setCandidate(null);
    setBusy(true);
    window.dispatchEvent(
      new CustomEvent(PREVIOUS_WORK_RESTORED, {
        detail: {
          conversationId,
          opening: opening?.text ?? null,
          provider: opening?.provider ?? null,
          model: opening?.model ?? null,
          openItems: candidate.openItems.map((item) => ({ id: item.id, text: item.text, kind: item.kind })),
        },
      }),
    );
    try {
      const result = await ContinuationRuntime.getInstance().continueAfterRestore(conversationId);
      window.dispatchEvent(
        new CustomEvent("lelu-previous-work-continued", { detail: { ...result, conversationId } }),
      );
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () => {
    ContinuityLedger.getInstance().dismissRestore(candidate.conversationId);
    setHidden(candidate.conversationId);
    setCandidate(null);
  };

  const panel: CSSProperties = {
    position: "fixed",
    left: position?.left ?? 8,
    top: position?.top ?? 8,
    // The placement maths measures this width. Without border-box the padding
    // and border are ADDED to `width`, so the real box was 370 px on a
    // 1024 px screen and the right edge sat 22 px outside the viewport —
    // measured on the live app: rect right 1046 for a 1024 viewport. The
    // panel must report the width it was placed with.
    boxSizing: "border-box",
    width: `min(${PANEL_WIDTH}px, calc(100vw - 16px))`,
    // Until it is measured it must not flash at a wrong place or take a touch.
    visibility: position ? "visible" : "hidden",
    pointerEvents: position ? "auto" : "none",
    zIndex: 430,
    background: "linear-gradient(160deg, rgba(12,18,38,0.97), rgba(16,24,48,0.94))",
    border: "1px solid rgba(140,190,255,0.28)",
    borderRadius: 14,
    boxShadow: "0 18px 48px rgba(0,0,0,0.45)",
    color: "#eaf2ff",
    padding: "12px 14px",
    backdropFilter: "blur(10px)",
    fontFamily: "inherit",
    transition: "left 260ms cubic-bezier(.2,.8,.2,1), top 260ms cubic-bezier(.2,.8,.2,1), visibility 0s",
  };

  return (
    <div
      ref={panelRef}
      style={panel}
      role="status"
      aria-live="polite"
      data-testid="previous-work-restore"
      data-conversation-id={candidate.conversationId}
      data-h121f-offer=""
      data-lelu-floating="restore-offer"
      data-spatial-control=""
      data-placement-fits={position?.fits ? "true" : "false"}
      data-placement-anchor={position?.anchor ?? "measuring"}
      data-opening-state={opening?.state ?? "composing"}
      data-opening-provider={opening?.provider ?? ""}
      data-opening-model={opening?.model ?? ""}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span
          aria-hidden
          style={{ width: 7, height: 7, borderRadius: 999, background: "#8ec5ff", boxShadow: "0 0 10px #8ec5ff" }}
        />
        <strong style={{ fontSize: 12.5, letterSpacing: "0.02em" }}>Previous work available</strong>
      </div>
      <div style={{ fontSize: 12.5, lineHeight: 1.5 }} data-testid="previous-work-opening">
        {opening?.text ? (
          <p style={{ margin: 0 }}>{opening.text}</p>
        ) : (
          <p style={{ margin: 0, opacity: 0.85 }} data-testid="previous-work-reason">
            <span style={{ fontWeight: 600, display: "block", marginBottom: 2 }}>{candidate.title}</span>
            {openingNote ?? candidate.reason}
          </p>
        )}
      </div>
      {opening?.text ? (
        <div style={{ fontSize: 10.5, opacity: 0.5, marginTop: 6 }} data-testid="previous-work-provenance">
          {opening.provider ?? "model"} · {opening.model ?? "unknown"} · {opening.state}
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 8, marginTop: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
        {!opening?.text ? (
          <button
            type="button"
            style={{ ...button, marginRight: "auto" }}
            onClick={() => setRetryToken((value) => value + 1)}
            disabled={openingNote === "Composing her opening…"}
            data-testid="previous-work-retry"
          >
            Try again
          </button>
        ) : null}
        <button type="button" style={button} onClick={dismiss} data-testid="previous-work-dismiss">
          No, Not now
        </button>
        <button
          type="button"
          style={{ ...button, background: "rgba(142,197,255,0.22)", borderColor: "rgba(142,197,255,0.55)" }}
          onClick={() => void restore()}
          disabled={busy}
          data-testid="previous-work-restore-yes"
        >
          Yes, Restore
        </button>
      </div>
    </div>
  );
}
