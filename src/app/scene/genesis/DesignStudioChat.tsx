/**
 * ==========================================================
 * LÉLU — DESIGN CHAT
 *
 * The conversation that belongs to one workshop project. It sits inside
 * the visual studio, so what the person says is answered against the
 * design on screen: the numbers, the drawings, the finish and the pass.
 *
 * It is not a second chat engine. Sending is `runDesignTurn`, which
 * records the turn on the project, reads or infers one intent, moves one
 * quantity in a copy of the design, draws it, and keeps every drawing.
 * A failed or empty turn keeps the draft in the box.
 * ==========================================================
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { LeluProject } from "../../../core/projects/ProjectStore";
import type { DesignAttempt } from "../../../core/projects/workshop/WorkshopTypes";
import {
  designArchive,
  designConversation,
  judgementBrief,
  lastInference,
  runDesignTurn,
  type DesignTurnResult,
} from "../../../core/projects/workshop/DesignConversation";

const label = { fontSize: 9.5, textTransform: "uppercase" as const, letterSpacing: "0.12em", opacity: 0.62 };
const small = { fontSize: 10.5, opacity: 0.8 };

export default function DesignStudioChat({
  project,
  design,
  onChanged,
}: {
  project: LeluProject;
  design: DesignAttempt;
  onChanged: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [last, setLast] = useState<DesignTurnResult | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const messages = useMemo(() => designConversation(project), [project]);
  const briefs = useMemo(() => judgementBrief(design), [design]);
  const archive = useMemo(() => designArchive(project), [project]);
  const inference = useMemo(() => lastInference(project), [project]);
  const drawingCount = archive.reduce((total, group) => total + group.drawings.length, 0);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, pending]);

  async function send(text: string) {
    const said = text.trim();
    if (!said || pending) return;
    setPending(true);
    setLast(null);
    try {
      const result = await runDesignTurn(project.id, said);
      setLast(result);
      /* Nothing is cleared unless the turn produced something to keep. */
      if (result.ok) setDraft("");
      onChanged();
    } catch (error) {
      setLast({
        ok: false,
        action: "none",
        reply: error instanceof Error ? error.message : String(error),
        intent: null,
        inference: null,
        renders: [],
        changes: [],
        recorded: 0,
        failed: true,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      data-testid="design-chat"
      style={{ marginTop: 10, border: "1px solid rgba(167,139,250,0.34)", borderRadius: 12, padding: 10, background: "rgba(76,29,149,0.10)", textAlign: "left" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <div style={label}>Design chat · {project.name}</div>
        <div style={{ ...small, fontSize: 9.5, opacity: 0.62 }}>
          {messages.length} turn(s) · {archive.length} pass(es) · {drawingCount} drawing(s)
          {inference ? ` · ${inference.provider}/${inference.model} · ${inference.latencyMs} ms` : " · words read in the workshop"}
        </div>
      </div>

      {messages.length > 0 ? (
        <div
          ref={listRef}
          data-testid="design-chat-transcript"
          style={{ marginTop: 7, maxHeight: 190, overflowY: "auto", display: "flex", flexDirection: "column", gap: 5, paddingRight: 3 }}
        >
          {messages.slice(-10).map((message) => (
            <div
              key={message.itemId}
              data-role={message.role}
              style={{
                fontSize: 11,
                lineHeight: 1.45,
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                borderRadius: 8,
                padding: "6px 8px",
                background: message.role === "you" ? "rgba(34,211,238,0.10)" : "rgba(255,255,255,0.05)",
                border: message.role === "you" ? "1px solid rgba(34,211,238,0.28)" : "1px solid rgba(255,255,255,0.1)",
              }}
            >
              <span style={{ ...label, display: "block", marginBottom: 2 }}>{message.role === "you" ? "You" : "LÉLU"}</span>
              {message.text}
              {message.role === "lelu" && message.provider ? (
                <span style={{ display: "block", marginTop: 3, fontSize: 8.5, opacity: 0.5 }}>
                  {message.provider}/{message.model} · {message.latencyMs ?? 0} ms
                </span>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <div style={{ ...small, marginTop: 6, opacity: 0.6 }}>
          Ask for one change. She answers against this design’s own numbers and draws the result.
        </div>
      )}

      {briefs.length > 0 ? (
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 7 }} data-testid="design-chat-suggestions">
          {briefs.map((brief) => (
            <button
              key={brief.id}
              type="button"
              title={brief.title}
              onClick={() => void send(brief.request)}
              disabled={pending}
              style={{ border: "1px solid rgba(196,181,253,0.34)", borderRadius: 999, background: "rgba(167,139,250,0.12)", color: "white", padding: "4px 9px", fontSize: 10, cursor: pending ? "default" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
            >
              {brief.request}
            </button>
          ))}
        </div>
      ) : null}

      <div style={{ display: "flex", gap: 6, alignItems: "flex-end", marginTop: 7 }}>
        <textarea
          data-testid="design-chat-input"
          value={draft}
          rows={2}
          placeholder="Make the capelet more dramatic…"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send(draft);
            }
          }}
          disabled={pending}
          style={{ flex: 1, minWidth: 0, boxSizing: "border-box", resize: "vertical", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 8, padding: "7px 9px", color: "white", fontSize: 12, fontFamily: "inherit", outline: "none" }}
        />
        <button
          type="button"
          data-testid="design-chat-send"
          onClick={() => void send(draft)}
          disabled={pending || draft.trim().length === 0}
          style={{ border: "1px solid rgba(196,181,253,0.55)", borderRadius: 8, background: pending ? "rgba(255,255,255,0.06)" : "rgba(167,139,250,0.26)", color: "white", padding: "8px 12px", fontSize: 11.5, cursor: pending ? "default" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
        >
          {pending ? "Working…" : "Send"}
        </button>
      </div>

      {last && !last.ok ? (
        <div data-testid="design-chat-error" role="status" style={{ ...small, marginTop: 6, color: "#fca5a5" }}>
          {last.reply} Your draft is still in the box.
        </div>
      ) : null}

      {last?.ok && last.changes.length > 0 ? (
        <div data-testid="design-chat-changes" style={{ ...small, marginTop: 6, opacity: 0.75 }}>
          Geometry moved: {last.changes.map((change) => `${change.label} ${change.from} → ${change.to} ${change.unit}`).join(" · ")}
        </div>
      ) : null}
    </div>
  );
}
