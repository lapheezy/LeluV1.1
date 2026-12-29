/**
 * ==========================================================
 * LÉLU — FLAGSHIP STUDIO (H1.36)
 *
 * The room for the two flagship products. It shows the specification
 * the conversation is acting on: the numbers, the checks, the failing
 * ones, every drawing recorded against every version, and the
 * conversation itself.
 *
 * It is not a second engine: sending calls `runFlagshipTurn`, which
 * records the turn, reads or infers one intent, writes a new version of
 * the specification and draws the views the change is visible in. The
 * earlier version keeps its drawings and can be compared beside the new.
 * ==========================================================
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { LeluProject } from "../../../core/projects/ProjectStore";
import {
  ensureFlagshipSpec,
  flagshipBrief,
  flagshipConversation,
  flagshipGallery,
  flagshipIdOf,
  flagshipSpec,
  runFlagshipTurn,
  specVersions,
  type FlagshipDrawing,
  type FlagshipTurnResult,
} from "../../../core/projects/flagship/Turn";
import { specFailures } from "../../../core/projects/flagship/Spec";
import FlagshipDevelopment from "./FlagshipDevelopment";

const label = { fontSize: 9.5, textTransform: "uppercase" as const, letterSpacing: "0.12em", opacity: 0.62 };
const small = { fontSize: 10.5, opacity: 0.82 };

function svgUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default function FlagshipStudio({ project, onChanged }: { project: LeluProject; onChanged: () => void }) {
  const id = flagshipIdOf(project);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [last, setLast] = useState<FlagshipTurnResult | null>(null);
  const [showIndex, setShowIndex] = useState(0);
  const [compare, setCompare] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (id) ensureFlagshipSpec(project.id);
  }, [id, project.id]);

  const spec = flagshipSpec(project);
  const versions = useMemo(() => specVersions(project), [project]);
  const gallery = useMemo(() => flagshipGallery(project), [project]);
  const messages = useMemo(() => flagshipConversation(project), [project]);
  const briefs = spec ? flagshipBrief(spec) : [];

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length, pending]);

  if (!id || !spec) return null;

  const current: FlagshipDrawing[] = gallery.filter((drawing) => drawing.version === spec.version);
  const original: FlagshipDrawing[] = gallery.filter((drawing) => drawing.version === 1);
  const shown = current[Math.min(showIndex, Math.max(0, current.length - 1))];
  const originalShown = original.find((drawing) => drawing.viewLabel === shown?.viewLabel) ?? original[0];
  const failures = specFailures(spec);
  const passed = spec.checks.length - failures.length;

  async function send(text: string) {
    const said = text.trim();
    if (!said || pending) return;
    setPending(true);
    setLast(null);
    try {
      const result = await runFlagshipTurn(project.id, said);
      setLast(result);
      if (result.ok) setDraft("");
      setShowIndex(0);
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
        spec: null,
        failed: true,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      data-testid="flagship-studio"
      style={{
        border: "1px solid rgba(34,211,238,0.34)",
        borderRadius: 14,
        padding: 12,
        background: "rgba(14,116,144,0.07)",
        textAlign: "left",
        /* The studio lives inside a flex/grid column; without this it refuses
           to shrink below its widest child and pushes the panel sideways. */
        minWidth: 0,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={label}>Flagship · {spec.title}</div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <span style={{ fontSize: 9.5, borderRadius: 999, padding: "3px 8px", background: "rgba(34,211,238,0.16)", border: "1px solid rgba(255,255,255,0.14)" }}>
            v{spec.version} · {spec.hash}
          </span>
          <span style={{ fontSize: 9.5, borderRadius: 999, padding: "3px 8px", background: failures.length ? "rgba(248,113,113,0.14)" : "rgba(74,222,128,0.16)", border: "1px solid rgba(255,255,255,0.14)" }}>
            {failures.length ? "not accepted" : "accepted"} · {passed}/{spec.checks.length} checks
          </span>
          <span style={{ fontSize: 9.5, borderRadius: 999, padding: "3px 8px", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.14)" }}>
            {spec.interpretedBy === "model" ? "set by a model intent" : spec.interpretedBy === "reading" ? "set from her reading" : "reference"}
          </span>
        </div>
      </div>

      <div style={small as React.CSSProperties}>{spec.reference}</div>

      {/* ------------------------------ drawings ------------------------------ */}
      <div style={{ marginTop: 10, background: "#0b0e12", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {current.map((drawing, index) => (
              <button
                key={`${drawing.hash}-${index}`}
                type="button"
                onClick={() => setShowIndex(index)}
                style={{
                  border: index === showIndex ? "1px solid rgba(34,211,238,0.7)" : "1px solid rgba(255,255,255,0.14)",
                  background: index === showIndex ? "rgba(34,211,238,0.2)" : "rgba(255,255,255,0.04)",
                  color: "white", borderRadius: 999, padding: "4px 9px", fontSize: 10, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
                }}
              >
                {drawing.viewLabel}
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="flagship-compare"
            onClick={() => setCompare((value) => !value)}
            style={{ border: "1px solid rgba(196,181,253,0.4)", background: "rgba(167,139,250,0.14)", color: "white", borderRadius: 999, padding: "4px 10px", fontSize: 10, cursor: "pointer", fontFamily: "inherit" }}
          >
            {compare ? "Single view" : "Compare v1 / current"}
          </button>
        </div>

        {compare ? (
          /* auto-fit, not 1fr 1fr: two fixed halves on a phone sheet left each
             drawing about 120 px wide and the hash label sat on top of it. */
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(150px, 100%), 1fr))", gap: 6, marginTop: 8 }}>
            <div>
              <div style={{ ...small, fontSize: 9.5, opacity: 0.6 }}>v1 · {originalShown?.hash ?? "none"} · original</div>
              {originalShown ? <img src={svgUrl(originalShown.svg)} alt={`Original ${originalShown.viewLabel}`} style={{ width: "100%", borderRadius: 6, background: "#0d0f16" }} /> : null}
            </div>
            <div>
              <div style={{ ...small, fontSize: 9.5, opacity: 0.6 }}>v{spec.version} · {shown?.hash ?? "none"} · current</div>
              {shown ? <img src={svgUrl(shown.svg)} alt={`Current ${shown.viewLabel}`} style={{ width: "100%", borderRadius: 6, background: "#0d0f16" }} /> : null}
            </div>
          </div>
        ) : shown ? (
          <div style={{ marginTop: 8 }}>
            <img
              data-testid="flagship-drawing"
              src={svgUrl(shown.svg)}
              alt={`${spec.title} ${shown.viewLabel}`}
              /* Viewport-relative, not a 430 px box: on a landscape phone the
                 window is shorter than 430 px and the drawing overflowed it. */
              style={{ display: "block", width: "100%", height: "auto", maxHeight: "min(52svh, 430px)", objectFit: "contain", borderRadius: 6 }}
            />
            <div style={{ ...small, fontSize: 9.5, opacity: 0.62 }}>
              {shown.note} · hash {shown.hash}
            </div>
          </div>
        ) : (
          <div style={{ ...small, marginTop: 8, opacity: 0.6 }}>No drawing is recorded for this version yet. Ask for one change.</div>
        )}

        <div style={{ ...small, fontSize: 9.5, opacity: 0.62, marginTop: 6 }}>
          {gallery.length} drawing(s) across {versions.length} version(s). Earlier versions keep their own drawings.
        </div>
      </div>

      {/* ------------------------------- checks -------------------------------- */}
      {failures.length > 0 ? (
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          {failures.map((failure) => (
            <div key={failure.id} style={{ border: "1px solid rgba(248,113,113,0.35)", borderRadius: 10, padding: "7px 9px", background: "rgba(248,113,113,0.06)" }}>
              <div style={{ fontSize: 11.5, fontWeight: 600 }}>✗ {failure.claim}{failure.blocks ? "" : " (minor)"}</div>
              <div style={small}>{failure.detail}</div>
            </div>
          ))}
        </div>
      ) : null}

      {/* ------------------------------ numbers -------------------------------- */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(230px, 100%), 1fr))", gap: 10, marginTop: 10, minWidth: 0 }}>
        <div>
          <div style={label}>Calculations</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 4, maxHeight: 230, overflowY: "auto" }}>
            {spec.quantities.map((quantity) => (
              <div key={quantity.id} style={{ ...small, fontSize: 10 }}>
                <span style={{ fontWeight: 600 }}>{quantity.label}</span> {quantity.value} {quantity.unit}
                <span style={{ opacity: 0.55 }}> · {quantity.basis} · {quantity.formula}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div style={label}>Components</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 4, maxHeight: 230, overflowY: "auto" }}>
            {spec.components.map((component) => (
              <div key={component.id} style={{ ...small, fontSize: 10 }}>
                <span style={{ fontWeight: 600 }}>{component.name}</span> · {component.material} · {component.size}
                <div style={{ opacity: 0.55, fontSize: 9.5 }}>{component.role}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <details style={{ marginTop: 8 }}>
        <summary style={{ ...small, cursor: "pointer", opacity: 0.75 }}>What this specification does not establish</summary>
        <ul style={{ margin: "6px 0 0 16px", padding: 0, ...small }}>
          {spec.limitations.map((limitation) => (
            <li key={limitation} style={{ marginBottom: 3 }}>{limitation}</li>
          ))}
        </ul>
      </details>

      {/* H1.37: reference reading, reconstruction, directions, engineering, evidence.
          In normal flow above the chat, so the composer can never sit over it. */}
      <FlagshipDevelopment project={project} />

      {/* -------------------------------- chat --------------------------------- */}
      <div style={{ marginTop: 10, border: "1px solid rgba(34,211,238,0.34)", borderRadius: 12, padding: 10, background: "rgba(8,47,73,0.18)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
          <div style={label}>Design chat · {project.name}</div>
          <div style={{ ...small, fontSize: 9.5, opacity: 0.62 }}>
            {messages.length} turn(s)
            {last?.inference ? ` · ${last.inference.provider}/${last.inference.model} · ${last.inference.latencyMs} ms` : ""}
          </div>
        </div>

        {messages.length > 0 ? (
          <div ref={listRef} data-testid="flagship-chat-transcript" style={{ marginTop: 7, maxHeight: "min(34svh, 210px)", overflowY: "auto", overscrollBehavior: "contain", display: "flex", flexDirection: "column", gap: 5, paddingRight: 3 }}>
            {messages.slice(-12).map((message) => (
              <div
                key={message.itemId}
                data-role={message.role}
                style={{
                  fontSize: 11, lineHeight: 1.45, whiteSpace: "pre-wrap", overflowWrap: "anywhere", borderRadius: 8, padding: "6px 8px",
                  background: message.role === "you" ? "rgba(34,211,238,0.10)" : "rgba(255,255,255,0.05)",
                  border: message.role === "you" ? "1px solid rgba(34,211,238,0.28)" : "1px solid rgba(255,255,255,0.1)",
                }}
              >
                <span style={{ ...label, display: "block", marginBottom: 2 }}>{message.role === "you" ? "You" : "LÉLU"}</span>
                {message.text}
                {message.role === "lelu" && message.provider ? (
                  <span style={{ display: "block", marginTop: 3, fontSize: 8.5, opacity: 0.5 }}>
                    {message.provider}/{message.model} · {message.latencyMs ?? 0} ms{message.interpretedBy ? ` · ${message.interpretedBy}` : ""}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ ...small, marginTop: 6, opacity: 0.6 }}>Ask for one change. She answers against this specification's own numbers and redraws it.</div>
        )}

        {briefs.length > 0 ? (
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 7 }} data-testid="flagship-chat-suggestions">
            {briefs.map((brief) => (
              <button
                key={brief.id}
                type="button"
                title={brief.title}
                onClick={() => void send(brief.request)}
                disabled={pending}
                style={{ border: "1px solid rgba(125,211,252,0.34)", borderRadius: 999, background: "rgba(34,211,238,0.12)", color: "white", padding: "4px 9px", fontSize: 10, cursor: pending ? "default" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
              >
                {brief.request}
              </button>
            ))}
          </div>
        ) : null}

        <div style={{ display: "flex", gap: 6, alignItems: "flex-end", marginTop: 7 }}>
          <textarea
            data-testid="flagship-chat-input"
            value={draft}
            rows={2}
            placeholder={id === "eeg-pendant" ? "Make the teardrop taller…" : "Open the web pitch…"}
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
            data-testid="flagship-chat-send"
            onClick={() => void send(draft)}
            disabled={pending || draft.trim().length === 0}
            /* Keeps its hit area at any width: the textarea takes the slack. */
            style={{ flexShrink: 0, border: "1px solid rgba(125,211,252,0.55)", borderRadius: 8, background: pending ? "rgba(255,255,255,0.06)" : "rgba(34,211,238,0.24)", color: "white", padding: "8px 12px", fontSize: 11.5, cursor: pending ? "default" : "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
          >
            {pending ? "Working…" : "Send"}
          </button>
        </div>

        {last && !last.ok ? (
          <div data-testid="flagship-chat-error" role="status" style={{ ...small, marginTop: 6, color: "#fca5a5" }}>
            {last.reply} Your draft is still in the box.
          </div>
        ) : null}

        {last?.ok && last.changes.length > 0 ? (
          <div data-testid="flagship-chat-changes" style={{ ...small, marginTop: 6, opacity: 0.78 }}>
            Moved: {last.changes.map((change) => `${change.label} ${change.from} → ${change.to} ${change.unit}`).join(" · ")}
          </div>
        ) : null}
      </div>
    </div>
  );
}
