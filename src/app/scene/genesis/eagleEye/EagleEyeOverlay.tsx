/**
 * ==========================================================
 * EAGLE EYE — OVERLAY OVER THE OG LÉLU CORE
 *
 * A DOM layer over the Genesis v1 Earth core. It adds no WebGL
 * context and no geometry: markers are projected by the small
 * in-canvas probe using the SAME OrbitControls camera, so drag,
 * wheel and touch behave exactly as before. The layer only takes
 * pointer events on its own markers, readout and filter control.
 * ==========================================================
 */

import { useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import {
  applyActivityFilter,
  DEFAULT_FILTER,
  getActivitySnapshot,
  KIND_COLOR,
  KIND_GLYPH,
  KIND_LABEL,
  nowLine,
  STATE_COLOR,
  STATE_LABEL,
  subscribeActivity,
  TIME_LABEL,
  type ActivityFilter,
  type ActivityItem,
  type ActivityKind,
  type ActivityState,
  type TimeWindow,
} from "./activity";
import { getProjectedMarkers, subscribeProjection, type ProjectedMarker } from "./projection";

const KINDS: Array<ActivityKind | "all"> = ["all", "chat", "agent", "job", "task", "error", "commit"];
const STATES: Array<ActivityState | "all"> = ["all", "running", "waiting", "done", "failed"];
const TIMES: TimeWindow[] = ["all", "15m", "1h", "24h", "7d"];

function formatAgo(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function useProjection(): ProjectedMarker[] {
  return useSyncExternalStore(subscribeProjection, getProjectedMarkers, getProjectedMarkers);
}

function useActivity(): ActivityItem[] {
  return useSyncExternalStore(subscribeActivity, getActivitySnapshot, getActivitySnapshot);
}

const chipStyle = (active: boolean): CSSProperties => ({
  minHeight: 30,
  padding: "5px 10px",
  borderRadius: 999,
  border: `1px solid ${active ? "rgba(103,232,249,0.75)" : "rgba(255,255,255,0.18)"}`,
  background: active ? "rgba(8,145,178,0.32)" : "rgba(2,8,23,0.55)",
  color: active ? "#e0f7ff" : "rgba(203,226,244,0.82)",
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: "0.04em",
  cursor: "pointer",
  whiteSpace: "nowrap",
  fontFamily: "inherit",
});

export default function EagleEyeOverlay() {
  const items = useActivity();
  const projected = useProjection();
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ActivityFilter>(DEFAULT_FILTER);
  const now = Date.now();

  const shown = useMemo(() => applyActivityFilter(items, filter, now), [items, filter, now]);
  const shownIds = useMemo(() => new Set(shown.map((item) => item.id)), [shown]);
  const itemById = useMemo(() => new Map(shown.map((item) => [item.id, item])), [shown]);
  const filtered = filter.kind !== "all" || filter.state !== "all" || filter.time !== "all";
  const activeLabel = filter.kind !== "all" ? KIND_LABEL[filter.kind] : null;
  const activeState = filter.state !== "all" ? STATE_LABEL[filter.state] : null;
  const activeTime = filter.time !== "all" ? TIME_LABEL[filter.time] : null;

  const orderedMarkers = useMemo(() => {
    const rows: Array<{ marker: ProjectedMarker; item: ActivityItem }> = [];
    for (const marker of projected) {
      if (!marker.visible || !shownIds.has(marker.id)) continue;
      const item = itemById.get(marker.id);
      if (item) rows.push({ marker, item });
    }
    // Far-side markers first so near-side markers paint over them.
    return rows.sort((a, b) => Number(b.marker.behind) - Number(a.marker.behind));
  }, [projected, shownIds, itemById]);

  return (
    <div
      data-lelu-eagle-eye-overlay
      style={{ position: "fixed", inset: 0, zIndex: 19, pointerEvents: "none", fontFamily: "inherit" }}
    >
      <style>{
        "@keyframes ee-pulse{0%,100%{box-shadow:0 0 0 0 rgba(103,232,249,0.55)}50%{box-shadow:0 0 0 7px rgba(103,232,249,0)}}" +
        ".ee-marker{transition:transform 90ms linear}" +
        ".ee-marker[data-state='running'] .ee-dot{animation:ee-pulse 1.6s ease-out infinite}" +
        "@media (max-width:720px){.ee-panel{left:36px;right:12px;max-height:max(150px,min(42vh,calc(100dvh - 400px)))}}" +
        "@media (min-width:721px){.ee-panel{left:36px;right:auto;width:360px;max-height:max(150px,min(46vh,calc(100dvh - 400px)))}}"
      }</style>

      {/* Readout bar — below the existing header row, clear of every button. */}
      <div
        style={{
          position: "fixed",
          top: "calc(env(safe-area-inset-top, 0px) + 62px)",
          left: 12,
          right: 12,
          display: "flex",
          alignItems: "center",
          gap: 8,
          pointerEvents: "none",
        }}
      >
        <div
          data-testid="eagle-eye-readout"
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 40,
            padding: "6px 12px",
            borderRadius: 999,
            border: "1px solid rgba(103,232,249,0.28)",
            background: "rgba(2,8,23,0.72)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            color: "#e0f2fe",
          }}
        >
          <span
            aria-hidden
            style={{
              width: 8,
              height: 8,
              borderRadius: 999,
              background: "#67e8f9",
              boxShadow: "0 0 10px rgba(103,232,249,0.9)",
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 800,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#a5f3fc",
              flexShrink: 0,
            }}
          >
            Eagle Eye
          </span>
          <span
            data-testid="eagle-eye-now"
            style={{
              fontSize: 11.5,
              color: "rgba(226,240,255,0.92)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              minWidth: 0,
            }}
          >
            {nowLine(shown)}
          </span>
        </div>

        <button
          type="button"
          data-testid="eagle-eye-filter"
          aria-expanded={open}
          aria-label="Filter activity"
          onClick={() => setOpen((value) => !value)}
          style={{
            pointerEvents: "auto",
            display: "flex",
            alignItems: "center",
            gap: 6,
            minHeight: 40,
            padding: "8px 14px",
            borderRadius: 999,
            border: `1px solid ${open || filtered ? "rgba(103,232,249,0.8)" : "rgba(255,255,255,0.22)"}`,
            background: open || filtered ? "rgba(8,145,178,0.42)" : "rgba(2,8,23,0.78)",
            color: "#e0f7ff",
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            cursor: "pointer",
            fontFamily: "inherit",
            flexShrink: 0,
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          }}
        >
          <span aria-hidden>▽</span>
          Filter
          <span
            data-testid="eagle-eye-count"
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: "1px 6px",
              borderRadius: 999,
              background: "rgba(103,232,249,0.2)",
              color: "#a5f3fc",
            }}
          >
            {shown.length}/{items.length}
          </span>
        </button>
      </div>

      {/* Markers on / near the core. Only the marker button takes pointer events. */}
      {orderedMarkers.map(({ marker, item }) => {
        const color = item.kind === "error" || item.state === "failed" ? STATE_COLOR.failed : KIND_COLOR[item.kind];
        const selected = item.id === selectedId;
        return (
          <button
            key={item.id}
            type="button"
            className="ee-marker"
            data-testid="eagle-eye-marker"
            data-kind={item.kind}
            data-state={item.state}
            data-behind={marker.behind ? "true" : "false"}
            aria-label={`${KIND_LABEL[item.kind]}: ${item.label} (${STATE_LABEL[item.state]})`}
            title={`${KIND_LABEL[item.kind]} · ${STATE_LABEL[item.state]} · ${item.label}`}
            onClick={() => {
              setSelectedId(item.id);
              setOpen(true);
            }}
            onPointerDown={(event) => event.stopPropagation()}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 32,
              height: 32,
              padding: 0,
              border: "none",
              background: "transparent",
              transform: `translate3d(${Math.round(marker.x - 16)}px, ${Math.round(marker.y - 16)}px, 0)`,
              pointerEvents: "auto",
              cursor: "pointer",
              zIndex: selected ? 3 : marker.behind ? 1 : 2,
              opacity: marker.behind ? 0.62 : 1,
            }}
          >
            <span
              className="ee-dot"
              aria-hidden
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: selected ? 22 : 18,
                height: selected ? 22 : 18,
                transform: "translate(-50%, -50%)",
                borderRadius: 999,
                border: `2px ${marker.behind ? "dashed" : "solid"} ${selected ? "#ffffff" : color}`,
                background: marker.behind ? "rgba(2,8,23,0.88)" : color,
                boxShadow: marker.behind ? "none" : `0 0 ${selected ? 14 : 9}px ${color}`,
                color: marker.behind ? color : "#04121f",
                fontSize: 10,
                fontWeight: 800,
                display: "grid",
                placeItems: "center",
                lineHeight: 1,
              }}
            >
              {KIND_GLYPH[item.kind]}
            </span>
          </button>
        );
      })}

      {/* Filter + activity list — one clear control, phone-first. */}
      {open ? (
        <section
          className="ee-panel"
          data-testid="eagle-eye-panel"
          aria-label="Eagle Eye activity filter and list"
          style={{
            position: "fixed",
            top: "calc(env(safe-area-inset-top, 0px) + 110px)",
            display: "flex",
            flexDirection: "column",
            boxSizing: "border-box",
            minHeight: 0,
            borderRadius: 16,
            border: "1px solid rgba(103,232,249,0.3)",
            background: "rgba(2,8,23,0.92)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            boxShadow: "0 18px 50px rgba(0,0,0,0.55)",
            color: "#e0f2fe",
            pointerEvents: "auto",
            zIndex: 4,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "9px 12px",
              borderBottom: "1px solid rgba(103,232,249,0.16)",
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.16em", textTransform: "uppercase", color: "#a5f3fc" }}>
              Now
            </span>
            <span
              data-testid="eagle-eye-panel-now"
              style={{ flex: 1, minWidth: 0, fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {nowLine(shown)}
            </span>
            <button
              type="button"
              aria-label="Close activity panel"
              onClick={() => setOpen(false)}
              style={{
                width: 30,
                height: 30,
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.16)",
                background: "rgba(255,255,255,0.04)",
                color: "#cbd5e1",
                fontSize: 13,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              ×
            </button>
          </div>

          <div style={{ padding: "8px 12px 6px", display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
            <FilterRow label="Kind">
              {KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  data-testid={`ee-kind-${kind}`}
                  aria-pressed={filter.kind === kind}
                  onClick={() => setFilter((current) => ({ ...current, kind }))}
                  style={chipStyle(filter.kind === kind)}
                >
                  {KIND_LABEL[kind]}
                </button>
              ))}
            </FilterRow>
            <FilterRow label="State">
              {STATES.map((state) => (
                <button
                  key={state}
                  type="button"
                  data-testid={`ee-state-${state}`}
                  aria-pressed={filter.state === state}
                  onClick={() => setFilter((current) => ({ ...current, state }))}
                  style={chipStyle(filter.state === state)}
                >
                  {STATE_LABEL[state]}
                </button>
              ))}
            </FilterRow>
            <FilterRow label="Time">
              {TIMES.map((time) => (
                <button
                  key={time}
                  type="button"
                  data-testid={`ee-time-${time}`}
                  aria-pressed={filter.time === time}
                  onClick={() => setFilter((current) => ({ ...current, time }))}
                  style={chipStyle(filter.time === time)}
                >
                  {TIME_LABEL[time]}
                </button>
              ))}
            </FilterRow>
            {filtered ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 10, color: "rgba(148,163,184,0.9)" }}>
                  Showing {activeLabel ?? "all kinds"} · {activeState ?? "all states"} · {activeTime ?? "all time"}
                </span>
                <button
                  type="button"
                  data-testid="ee-clear"
                  onClick={() => setFilter(DEFAULT_FILTER)}
                  style={{ ...chipStyle(false), minHeight: 26, padding: "3px 9px", fontSize: 10 }}
                >
                  Clear filter
                </button>
              </div>
            ) : null}
          </div>

          <div
            data-testid="eagle-eye-list"
            style={{
              minHeight: 0,
              flex: "1 1 auto",
              overflowY: "auto",
              WebkitOverflowScrolling: "touch",
              borderTop: "1px solid rgba(103,232,249,0.16)",
              padding: "4px 6px 8px",
            }}
          >
            {shown.length === 0 ? (
              <p style={{ margin: "14px 8px", fontSize: 11.5, color: "rgba(148,163,184,0.9)" }}>
                No activity for this filter.
              </p>
            ) : (
              shown.map((item) => {
                const color = item.kind === "error" || item.state === "failed" ? STATE_COLOR.failed : KIND_COLOR[item.kind];
                const selected = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid="eagle-eye-item"
                    data-kind={item.kind}
                    data-state={item.state}
                    onClick={() => setSelectedId(item.id)}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 8,
                      width: "100%",
                      minHeight: 44,
                      padding: "7px 8px",
                      borderRadius: 10,
                      border: `1px solid ${selected ? "rgba(103,232,249,0.55)" : "transparent"}`,
                      background: selected ? "rgba(8,145,178,0.18)" : "transparent",
                      color: "inherit",
                      textAlign: "left",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    <span
                      aria-hidden
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 999,
                        border: `1.5px solid ${color}`,
                        background: `${color}22`,
                        color,
                        display: "grid",
                        placeItems: "center",
                        fontSize: 9.5,
                        fontWeight: 800,
                        flexShrink: 0,
                        marginTop: 1,
                      }}
                    >
                      {KIND_GLYPH[item.kind]}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span
                        style={{
                          display: "block",
                          fontSize: 11.5,
                          lineHeight: 1.35,
                          color: "rgba(236,246,255,0.95)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.label}
                      </span>
                      <span
                        style={{
                          display: "flex",
                          gap: 6,
                          alignItems: "center",
                          fontSize: 9.5,
                          color: "rgba(148,163,184,0.9)",
                          marginTop: 2,
                          overflow: "hidden",
                          whiteSpace: "nowrap",
                          textOverflow: "ellipsis",
                        }}
                      >
                        <span style={{ color: STATE_COLOR[item.state], fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                          {STATE_LABEL[item.state]}
                        </span>
                        <span>·</span>
                        <span>{KIND_LABEL[item.kind]}</span>
                        <span>·</span>
                        <span>{formatAgo(item.at, now)}</span>
                      </span>
                      {item.detail ? (
                        <span
                          style={{
                            display: "block",
                            fontSize: 10,
                            color: "rgba(148,163,184,0.78)",
                            marginTop: 2,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {item.detail}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>
      ) : null}

    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span
        style={{
          fontSize: 9,
          fontWeight: 800,
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: "rgba(148,163,184,0.9)",
          width: 34,
          flexShrink: 0,
        }}
      >
        {label}
      </span>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", minWidth: 0 }}>{children}</div>
    </div>
  );
}
