/**
 * ==========================================================
 * EAGLE EYE — CORE OVERLAY (LAYERS, INSPECTION, ACTIVITY)
 *
 * A DOM layer over the Genesis v1 Earth core. It adds no WebGL
 * context: markers and architecture nodes are projected by the
 * small in-canvas probe using the SAME OrbitControls camera, so
 * drag, wheel and touch behave exactly as before. The layer only
 * takes pointer events on its own controls.
 *
 *   readout    what is happening now; tap to open the Eagle Eye Core
 *   nodes      every architecture node of the 3D layer; tap to inspect
 *   core panel layer filters, real facts, diagnostics, subsystem links
 *   filter     current activity by kind, state and time
 * ==========================================================
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { useGenesisActions, type GenesisPanel } from "../GenesisCore";
import { NeuralView } from "../neural/neuralView";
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
import {
  ARCH_LAYERS,
  ARCH_LAYER_ORDER,
  getArchitectureSnapshot,
  getArchUi,
  loadArchitectureMapDetails,
  resetArchView,
  runDiagnostics,
  selectArchNode,
  setLayerVisible,
  subscribeArchitecture,
  subscribeArchUi,
  type ArchNode,
  type ArchStatus,
} from "./architecture";
import {
  getProjectedArchNodes,
  getProjectedMarkers,
  subscribeArchProjection,
  subscribeProjection,
  type ProjectedMarker,
} from "./projection";
import { WorldSvgLabelShield } from "../worldLabelGuard";
import EarthCore from "../../../../core/earth/EarthCore";
import { getEarthViewState, subscribeEarthView } from "./earthView";
import { getBodyViewState, setBodyMode, subscribeBody } from "../body/bodyState";
import { BODY_MODES, BODY_MODE_BUTTON, BODY_MODE_LABEL } from "../../../../core/world/bodyMode";

const KINDS: Array<ActivityKind | "all"> = ["all", "chat", "agent", "job", "task", "error", "commit"];
const STATES: Array<ActivityState | "all"> = ["all", "running", "waiting", "done", "failed"];
const TIMES: TimeWindow[] = ["all", "15m", "1h", "24h", "7d"];

const STATUS_COLOR: Record<ArchStatus, string> = {
  live: "#86efac",
  idle: "#94a3b8",
  unavailable: "#f87171",
  history: "#fde68a",
};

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

function useArchProjection(): ProjectedMarker[] {
  return useSyncExternalStore(subscribeArchProjection, getProjectedArchNodes, getProjectedArchNodes);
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

/** "" while Eagle Eye's globe is only the picture; then what is drawn on it. */
const earthLayers = () => {
  const s = EarthCore.getInstance().getState();
  return s.active ? (s.illustrative ? "routes" : "layers") : "";
};
const watchEarth = (listener: () => void) => EarthCore.getInstance().subscribe(listener);

type PanelMode = "none" | "activity" | "core";

export default function EagleEyeOverlay() {
  const actions = useGenesisActions();
  const items = useActivity();
  const projected = useProjection();
  const projectedArch = useArchProjection();
  const arch = useSyncExternalStore(subscribeArchitecture, getArchitectureSnapshot, getArchitectureSnapshot);
  const archUi = useSyncExternalStore(subscribeArchUi, getArchUi, getArchUi);
  const earthView = useSyncExternalStore(subscribeEarthView, getEarthViewState, getEarthViewState);
  const bodyView = useSyncExternalStore(subscribeBody, getBodyViewState, getBodyViewState);
  const earthShows = useSyncExternalStore(watchEarth, earthLayers, earthLayers);
  const [panelMode, setPanelMode] = useState<PanelMode>("none");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<ActivityFilter>(DEFAULT_FILTER);
  // A real subsystem window (or the Neural Map) opens above the scene.
  // Hide the Eagle Eye layer while one is visible so it never covers its buttons.
  const [windowOpen, setWindowOpen] = useState(false);
  // The readout grows when the real "now" line wraps (long activity titles
  // must read in full). Measure its live bottom so panels and markers always
  // begin below it and stay clear of the composer.
  const readoutRef = useRef<HTMLButtonElement>(null);
  const [readoutBottom, setReadoutBottom] = useState(122);
  useEffect(() => {
    const el = readoutRef.current;
    if (!el) return;
    const measure = () => {
      const bottom = Math.round(el.getBoundingClientRect().bottom);
      if (bottom > 0) setReadoutBottom((value) => (Math.abs(value - bottom) < 1 ? value : bottom));
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [windowOpen]);
  useEffect(() => {
    const check = () => {
      const open = [...document.querySelectorAll("[data-lelu-module-window], [data-neural-map-view]")].some((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 40 && rect.height > 40 && getComputedStyle(el).display !== "none";
      });
      setWindowOpen((value) => (value === open ? value : open));
    };
    check();
    const timer = window.setInterval(check, 500);
    return () => window.clearInterval(timer);
  }, []);
  const now = Date.now();

  const shown = useMemo(() => applyActivityFilter(items, filter, now), [items, filter, now]);
  const shownIds = useMemo(() => new Set(shown.map((item) => item.id)), [shown]);
  const itemById = useMemo(() => new Map(shown.map((item) => [item.id, item])), [shown]);
  const filtered = filter.kind !== "all" || filter.state !== "all" || filter.time !== "all";
  const activeLabel = filter.kind !== "all" ? KIND_LABEL[filter.kind] : null;
  const activeState = filter.state !== "all" ? STATE_LABEL[filter.state] : null;
  const activeTime = filter.time !== "all" ? TIME_LABEL[filter.time] : null;

  const nodeById = useMemo(() => new Map(arch.nodes.map((node) => [node.id, node])), [arch.nodes]);
  const selectedNode = archUi.selectedId ? nodeById.get(archUi.selectedId) ?? null : null;

  // Keep markers clear of the fixed chrome: header/readout on top, the
  // composer and mic bar at the bottom, and the workspace pill between them.
  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 659;
  const panelTop = Math.max(122, readoutBottom + 10);
  const uiTop = Math.max(126, panelTop);
  const panelMaxHeight = `max(150px, min(46vh, calc(100dvh - ${panelTop + 280}px)))`;
  const inChrome = (x: number, y: number): boolean => {
    if (y < uiTop) return true;
    if (vw <= 720) return y > vh - 195;
    if (y > vh - 285 && y < vh - 195 && x > vw * 0.16 && x < vw * 0.84) return true;
    return y > vh - 155 && x > vw * 0.38 && x < vw * 0.62;
  };

  const orderedMarkers = useMemo(() => {
    const rows: Array<{ marker: ProjectedMarker; item: ActivityItem }> = [];
    for (const marker of projected) {
      if (!marker.visible || !shownIds.has(marker.id) || inChrome(marker.x, marker.y)) continue;
      const item = itemById.get(marker.id);
      if (item) rows.push({ marker, item });
    }
    // Far-side markers first so near-side markers paint over them.
    return rows.sort((a, b) => Number(b.marker.behind) - Number(a.marker.behind));
  }, [projected, shownIds, itemById, vw, vh, uiTop]);

  const orderedNodes = useMemo(() => {
    const rows: Array<{ marker: ProjectedMarker; node: ArchNode }> = [];
    for (const marker of projectedArch) {
      if (!marker.visible || inChrome(marker.x, marker.y)) continue;
      const node = nodeById.get(marker.id);
      if (node) rows.push({ marker, node });
    }
    return rows.sort((a, b) => Number(b.marker.behind) - Number(a.marker.behind));
  }, [projectedArch, nodeById, vw, vh, uiTop]);

  const openCore = () => {
    loadArchitectureMapDetails();
    setPanelMode((mode) => (mode === "core" ? "none" : "core"));
  };
  const openActivity = () => {
    setPanelMode((mode) => (mode === "activity" ? "none" : "activity"));
  };
  const pickNode = (id: string) => {
    loadArchitectureMapDetails();
    selectArchNode(id);
    setPanelMode("core");
  };
  const openPanel = (panel: string) => {
    actions.openPanel(panel as GenesisPanel);
  };
  const openNeural = (id: string) => {
    NeuralView.openStandalone(id, { over: true, from: "eagle-eye" });
  };

  const allLayersVisible = archUi.hiddenLayers.length === 0;
  const visibleLayers = ARCH_LAYER_ORDER.filter((id) => !archUi.hiddenLayers.includes(id));

  if (windowOpen) return null;

  // The Earth status caption shows while the ONE body is in its EARTH or
  // MERGED look and no panel is open (so it can never collide with a panel).
  // In those looks the core's DOM markers step aside: the Eagle Eye markers
  // on the body are real 3D geometry on the same mesh. (The Earth is no longer
  // a second, smaller globe, so the old "zoomT" test no longer decides this:
  // the body is the core itself and is always large in view.)
  const bodyOnEarth = bodyView.mode !== "core";
  const showEarthCaption = bodyOnEarth && panelMode === "none";
  // Core DOM markers step aside while an Eagle Eye panel is open: the panel
  // sits over the world, so marker buttons behind its text would only peek
  // through the translucent surface and read as overlaps.
  const coreMarkersHidden = panelMode !== "none" || bodyOnEarth;

  return (
    <div
      data-lelu-eagle-eye-overlay
      data-earth-zoom={earthView.zoomT.toFixed(2)}
      data-earth-markers={earthView.markerCount}
      data-earth-planes={earthView.planeCount}
      data-earth-ships={earthView.shipCount}
      data-earth-px={earthView.earthRadiusPx}
      data-earth-x={earthView.earthX}
      data-earth-y={earthView.earthY}
      data-core-x={earthView.coreX}
      data-core-y={earthView.coreY}
      data-core-px={earthView.coreRadiusPx}
      data-earth-activity={earthView.activityCount}
      data-earth-source={earthView.source}
      data-earth-freshness={earthView.freshness}
      data-body-mode={bodyView.mode}
      data-body-mix={bodyView.earthMix.toFixed(2)}
      data-body-target-mix={bodyView.targetMix.toFixed(2)}
      data-body-morphing={bodyView.morphing ? "true" : "false"}
      data-body-meshes={bodyView.bodyMeshes}
      data-body-world={bodyView.world}
      data-body-source={bodyView.source}
      style={{ position: "fixed", inset: 0, zIndex: 19, pointerEvents: "none", fontFamily: "inherit" }}
    >
      <WorldSvgLabelShield />
      <style>{
        "@keyframes ee-pulse{0%,100%{box-shadow:0 0 0 0 rgba(103,232,249,0.55)}50%{box-shadow:0 0 0 7px rgba(103,232,249,0)}}" +
        ".ee-marker{transition:transform 90ms linear}" +
        ".ee-marker[data-state='running'] .ee-dot{animation:ee-pulse 1.6s ease-out infinite}" +
        "@keyframes ee-node-glow{0%,100%{opacity:.75}50%{opacity:1}}" +
        ".ee-node-live{animation:ee-node-glow 1.8s ease-in-out infinite}" +
        "@media (max-width:720px){.ee-panel{left:36px;right:12px;max-height:max(150px,min(42vh,calc(100dvh - 400px)))}}" +
        "@media (min-width:721px){.ee-panel{left:36px;right:auto;width:360px;max-height:max(150px,min(46vh,calc(100dvh - 400px)))}}"
      }</style>

      {/* Readout bar — below the existing header row, clear of every button.
          Tapping it opens the Eagle Eye Core layers and inspection panel. */}
      <div
        style={{
          position: "fixed",
          top: "calc(env(safe-area-inset-top, 0px) + 62px)",
          left: 12,
          right: 12,
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          pointerEvents: "none",
          zIndex: 5,
        }}
      >
        <button
          ref={readoutRef}
          type="button"
          data-testid="eagle-eye-readout"
          aria-expanded={panelMode === "core"}
          aria-label="Open Eagle Eye Core architecture"
          onClick={openCore}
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
            border: `1px solid ${panelMode === "core" ? "rgba(103,232,249,0.8)" : "rgba(103,232,249,0.28)"}`,
            background: panelMode === "core" ? "rgba(8,145,178,0.38)" : "rgba(2,8,23,0.72)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            color: "#e0f2fe",
            cursor: "pointer",
            fontFamily: "inherit",
            textAlign: "left",
            pointerEvents: "auto",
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
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: "1 1 auto", lineHeight: 1.15, gap: 1 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 800,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: "#a5f3fc",
                  whiteSpace: "nowrap",
                }}
              >
                Eagle Eye
              </span>
              <span aria-hidden style={{ marginLeft: "auto", fontSize: 10, color: "#a5f3fc", flexShrink: 0 }}>
                {panelMode === "core" ? "▴" : "▾"}
              </span>
            </span>
            <span
              data-testid="eagle-eye-now"
              title={nowLine(shown)}
              style={{
                fontSize: 11.5,
                color: "rgba(226,240,255,0.92)",
                overflowWrap: "anywhere",
                whiteSpace: "normal",
                lineHeight: 1.3,
                minWidth: 0,
              }}
            >
              {nowLine(shown)}
            </span>
          </span>
        </button>

        <button
          type="button"
          data-testid="eagle-eye-filter"
          aria-expanded={panelMode === "activity"}
          aria-label="Filter activity"
          onClick={openActivity}
          style={{
            pointerEvents: "auto",
            display: "flex",
            alignItems: "center",
            gap: 6,
            minHeight: 40,
            padding: "8px 14px",
            borderRadius: 999,
            border: `1px solid ${panelMode === "activity" || filtered ? "rgba(103,232,249,0.8)" : "rgba(255,255,255,0.22)"}`,
            background: panelMode === "activity" || filtered ? "rgba(8,145,178,0.42)" : "rgba(2,8,23,0.78)",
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
              flexShrink: 0,
              minWidth: "max-content",
              fontVariantNumeric: "tabular-nums",
              fontSize: 10,
              fontWeight: 700,
              padding: "1px 6px",
              borderRadius: 999,
              background: "rgba(103,232,249,0.2)",
              color: "#a5f3fc",
              whiteSpace: "nowrap",
            }}
          >
            {shown.length}/{items.length}
          </span>
        </button>
      </div>

      {/* Eagle Eye Earth source + freshness + counts while zoomed on the Earth. */}
      {showEarthCaption ? (
        <div
          data-testid="eagle-eye-earth-status"
          data-zoom={earthView.zoomT.toFixed(2)}
          data-markers={earthView.markerCount}
          data-planes={earthView.planeCount}
          data-ships={earthView.shipCount}
          data-earth-px={earthView.earthRadiusPx}
          data-core-px={earthView.coreRadiusPx}
          data-activity={earthView.activityCount}
          data-source={earthView.source}
          data-freshness={earthView.freshness}
          data-time-scale={earthView.timeLabel}
          data-body-mode={bodyView.mode}
          data-body-mix={bodyView.earthMix.toFixed(2)}
          title={`${earthView.source} — ${earthView.freshness} — ${earthView.timeLabel}`}
          style={{
            position: "fixed",
            top: Math.round(readoutBottom + 8),
            left: 12,
            right: "auto",
            maxWidth: "calc(100% - 24px)",
            boxSizing: "border-box",
            pointerEvents: "none",
            zIndex: 5,
            padding: earthShows === "routes" ? "5px 10px" : "2px 8px",
            borderRadius: 10,
            background: earthShows === "routes" ? "rgba(2,8,23,0.78)" : "rgba(2,8,23,0.42)",
            color: "rgba(226,232,240,0.78)",
            textShadow: "0 1px 3px #02040a",
            fontSize: 10,
            lineHeight: 1.35,
            overflowWrap: "anywhere",
          }}
        >
          <span data-testid="eagle-eye-body-mode">{BODY_MODE_LABEL[bodyView.mode]}</span>
          {earthShows === "routes"
            ? ` · ${earthView.planeCount} planes · ${earthView.shipCount} ships · ILLUSTRATIVE, curated routes · ${earthView.freshness}`
            : " · NASA satellite maps, not live"}
        </div>
      ) : null}

      {/* Architecture nodes around the core. Small, colour-coded by layer;
          grey/dashed when unavailable; tap any node to inspect it. */}
      {!coreMarkersHidden && orderedNodes.map(({ marker, node }) => {
        const layer = ARCH_LAYERS[node.layer];
        const selected = archUi.selectedId === node.id;
        const statusColor = STATUS_COLOR[node.status];
        const fill = node.status === "live" ? layer.color : node.status === "unavailable" ? "rgba(30,41,59,0.9)" : "rgba(2,8,23,0.82)";
        return (
          <button
            key={node.id}
            type="button"
            className={node.status === "live" ? "ee-node-live" : undefined}
            data-testid="eagle-eye-node"
            data-node-id={node.id}
            data-layer={node.layer}
            data-status={node.status}
            data-behind={marker.behind ? "true" : "false"}
            aria-label={`${layer.label}: ${node.label} (${node.statusLabel})`}
            title={`${layer.label} · ${node.label} · ${node.statusLabel}`}
            onClick={() => pickNode(node.id)}
            onPointerDown={(event) => event.stopPropagation()}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: 30,
              height: 30,
              padding: 0,
              border: "none",
              background: "transparent",
              transform: `translate3d(${Math.round(marker.x - 15)}px, ${Math.round(marker.y - 15)}px, 0)`,
              pointerEvents: "auto",
              cursor: "pointer",
              zIndex: selected ? 3 : marker.behind ? 1 : 2,
              opacity: marker.behind ? 0.6 : 1,
            }}
          >
            <span
              aria-hidden
              style={{
                position: "absolute",
                left: "50%",
                top: "50%",
                width: selected ? 18 : marker.behind ? 11 : 14,
                height: selected ? 18 : marker.behind ? 11 : 14,
                transform: "translate(-50%, -50%) rotate(45deg)",
                borderRadius: 4,
                border: `2px ${node.status === "unavailable" || marker.behind ? "dashed" : "solid"} ${selected ? "#ffffff" : statusColor === "#86efac" ? layer.color : statusColor}`,
                background: selected ? layer.color : fill,
                boxShadow: selected ? `0 0 14px ${layer.color}` : node.status === "live" ? `0 0 8px ${layer.color}` : "none",
              }}
            />
          </button>
        );
      })}

      {/* Activity markers on / near the core. Only the marker button takes pointer events. */}
      {!coreMarkersHidden && orderedMarkers.map(({ marker, item }) => {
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
              setPanelMode("activity");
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

      {/* ======================= EAGLE EYE CORE PANEL ======================= */}
      {panelMode === "core" ? (
        <section
          className="ee-panel"
          data-testid="eagle-eye-core-panel"
          aria-label="Eagle Eye Core architecture"
          style={{
            position: "fixed",
            top: panelTop,
            maxHeight: panelMaxHeight,
            display: "flex",
            flexDirection: "column",
            boxSizing: "border-box",
            minHeight: 0,
            borderRadius: 16,
            border: "1px solid rgba(103,232,249,0.3)",
            background: "rgba(2,8,23,0.93)",
            backdropFilter: "blur(16px)",
            WebkitBackdropFilter: "blur(16px)",
            boxShadow: "0 18px 50px rgba(0,0,0,0.55)",
            color: "#e0f2fe",
            pointerEvents: "auto",
            zIndex: 6,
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
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.16em", textTransform: "uppercase", color: "#a5f3fc", flexShrink: 0 }}>
              Eagle Eye Core
            </span>
            {/* Three-way control for the ONE body: Core / Earth / Merge.
                The same store is moved by LÉLU's chat commands and tool. */}
            <div
              role="group"
              aria-label="Body look"
              data-testid="ee-body-modes"
              style={{ display: "flex", gap: 6, marginLeft: "auto", flexShrink: 0 }}
            >
              {BODY_MODES.map((mode) => {
                const active = bodyView.mode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    data-testid={`ee-mode-${mode}`}
                    data-mode={mode}
                    data-active={active ? "true" : "false"}
                    aria-pressed={active}
                    aria-label={`Show the body as ${BODY_MODE_LABEL[mode]}`}
                    onClick={() => setBodyMode(mode, "panel")}
                    style={{
                      minHeight: 28,
                      padding: "3px 9px",
                      borderRadius: 999,
                      border: `1px solid ${active ? "rgba(94,234,212,0.9)" : "rgba(103,232,249,0.4)"}`,
                      background: active ? "rgba(13,148,136,0.55)" : "rgba(8,145,178,0.18)",
                      color: active ? "#ecfeff" : "#a5f3fc",
                      fontSize: 10,
                      fontWeight: 800,
                      cursor: "pointer",
                      flexShrink: 0,
                      whiteSpace: "nowrap",
                      fontFamily: "inherit",
                    }}
                  >
                    {BODY_MODE_BUTTON[mode]}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-label="Close Eagle Eye Core panel"
              onClick={() => setPanelMode("none")}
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
          <div
            data-testid="eagle-eye-core-counts"
            style={{ padding: "5px 12px 0", fontSize: 10, color: "rgba(148,163,184,0.95)", flexShrink: 0 }}
          >
            {arch.counts.live} live · {arch.counts.idle} idle · {arch.counts.unavailable} unavailable · {arch.counts.history} history
          </div>

          {/* Layer separation: hide or show each shell of the architecture. */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              flexWrap: "wrap",
              padding: "7px 10px",
              borderBottom: "1px solid rgba(103,232,249,0.12)",
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              data-testid="ee-layer-all"
              aria-pressed={allLayersVisible}
              onClick={() => ARCH_LAYER_ORDER.forEach((id) => setLayerVisible(id, true))}
              style={{ ...chipStyle(allLayersVisible), minHeight: 26, padding: "3px 9px", fontSize: 10 }}
            >
              All
            </button>
            {ARCH_LAYER_ORDER.map((id) => {
              const visible = !archUi.hiddenLayers.includes(id);
              const layer = arch.layers.find((l) => l.id === id);
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`ee-layer-${id}`}
                  aria-pressed={visible}
                  onClick={() => setLayerVisible(id, !visible)}
                  style={{
                    ...chipStyle(visible),
                    minHeight: 26,
                    padding: "3px 8px",
                    fontSize: 10,
                    opacity: visible ? 1 : 0.5,
                    borderColor: visible ? `${ARCH_LAYERS[id].color}aa` : "rgba(255,255,255,0.14)",
                  }}
                >
                  <i aria-hidden style={{ display: "inline-block", width: 6, height: 6, marginRight: 5, borderRadius: 99, background: ARCH_LAYERS[id].color }} />
                  {ARCH_LAYERS[id].label}
                  {layer ? ` ${layer.nodes.length}` : ""}
                </button>
              );
            })}
          </div>

          <div
            style={{
              minHeight: 0,
              flex: "1 1 auto",
              overflowY: "auto",
              WebkitOverflowScrolling: "touch",
              padding: "8px 10px 10px",
            }}
          >
            {selectedNode ? (
              <CoreNodeDetail
                node={selectedNode}
                nodes={arch.nodes}
                onBack={() => selectArchNode(null)}
                onPick={pickNode}
                onOpenPanel={openPanel}
                onOpenNeural={openNeural}
                onRunDiagnostics={() => void runDiagnostics()}
                diagnosticsRunning={arch.diagnosticsRunning}
              />
            ) : (
              <>
                <p style={{ margin: "2px 2px 8px", fontSize: 11, lineHeight: 1.45, color: "rgba(203,226,244,0.86)" }}>
                  LÉLU&apos;s live architecture. Tap a node on the core or in the list. Each node opens its real subsystem.
                </p>
                {visibleLayers.map((id) => {
                  const layer = arch.layers.find((l) => l.id === id);
                  if (!layer) return null;
                  return (
                    <div key={id} style={{ marginBottom: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, margin: "4px 2px" }}>
                        <i aria-hidden style={{ width: 7, height: 7, borderRadius: 99, background: layer.color }} />
                        <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: layer.color }}>
                          {layer.label}
                        </span>
                        <span style={{ fontSize: 9.5, color: "rgba(148,163,184,0.9)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {layer.blurb}
                        </span>
                      </div>
                      {layer.nodes.map((node) => (
                        <NodeRow key={node.id} node={node} onPick={pickNode} />
                      ))}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </section>
      ) : null}

      {/* ==================== ACTIVITY FILTER + LIST PANEL ==================== */}
      {panelMode === "activity" ? (
        <section
          className="ee-panel"
          data-testid="eagle-eye-panel"
          aria-label="Eagle Eye activity filter and list"
          style={{
            position: "fixed",
            top: panelTop,
            maxHeight: panelMaxHeight,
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
            zIndex: 6,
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
              onClick={() => setPanelMode("none")}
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

/* ---------------------------- core panel parts ---------------------------- */

function NodeRow({ node, onPick }: { node: ArchNode; onPick: (id: string) => void }) {
  const firstFact = node.facts[0];
  return (
    <button
      type="button"
      data-testid="ee-node-item"
      data-node-id={node.id}
      data-status={node.status}
      onClick={() => onPick(node.id)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        minHeight: 42,
        padding: "5px 7px",
        borderRadius: 10,
        border: "1px solid transparent",
        background: "transparent",
        color: "inherit",
        textAlign: "left",
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      <i
        aria-hidden
        style={{
          width: 9,
          height: 9,
          borderRadius: 3,
          transform: "rotate(45deg)",
          background: node.status === "live" ? ARCH_LAYERS[node.layer].color : "rgba(30,41,59,0.95)",
          border: `1.5px solid ${STATUS_COLOR[node.status] === "#86efac" ? ARCH_LAYERS[node.layer].color : STATUS_COLOR[node.status]}`,
          flexShrink: 0,
        }}
      />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 11.5, fontWeight: 600, color: "rgba(236,246,255,0.95)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {node.label}
        </span>
        <span style={{ display: "block", fontSize: 9.5, color: STATUS_COLOR[node.status], overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {node.statusLabel}
          {firstFact ? ` · ${firstFact.label}: ${firstFact.value}` : ""}
        </span>
      </span>
      <span aria-hidden style={{ fontSize: 11, color: "rgba(148,163,184,0.8)", flexShrink: 0 }}>
        ›
      </span>
    </button>
  );
}

function CoreNodeDetail({
  node,
  nodes,
  onBack,
  onPick,
  onOpenPanel,
  onOpenNeural,
  onRunDiagnostics,
  diagnosticsRunning,
}: {
  node: ArchNode;
  nodes: ArchNode[];
  onBack: () => void;
  onPick: (id: string) => void;
  onOpenPanel: (panel: string) => void;
  onOpenNeural: (id: string) => void;
  onRunDiagnostics: () => void;
  diagnosticsRunning: boolean;
}) {
  const layer = ARCH_LAYERS[node.layer];
  const same = nodes.filter((n) => n.layer === node.layer && n.id !== node.id).slice(0, 3);
  const report = getArchitectureSnapshot().diagnostics;
  return (
    <div data-testid="ee-node-detail" data-node-id={node.id} data-status={node.status}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
        <button
          type="button"
          data-testid="ee-node-back"
          onClick={onBack}
          style={{
            minHeight: 28,
            padding: "3px 9px",
            borderRadius: 999,
            border: "1px solid rgba(255,255,255,0.18)",
            background: "rgba(255,255,255,0.05)",
            color: "#cbd5e1",
            fontSize: 10.5,
            fontWeight: 700,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          ← Core
        </button>
        <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: layer.color }}>
          {layer.label}
        </span>
        <span
          style={{
            marginLeft: "auto",
            fontSize: 9.5,
            fontWeight: 800,
            padding: "2px 7px",
            borderRadius: 999,
            color: STATUS_COLOR[node.status],
            background: "rgba(255,255,255,0.05)",
            border: `1px solid ${STATUS_COLOR[node.status]}55`,
            whiteSpace: "nowrap",
          }}
        >
          {node.statusLabel}
        </span>
      </div>

      <h3 style={{ margin: "2px 2px 4px", fontSize: 15, lineHeight: 1.25, color: "#f0f9ff" }}>{node.label}</h3>
      <p style={{ margin: "0 2px 6px", fontSize: 11, lineHeight: 1.4, color: "rgba(203,226,244,0.86)" }}>{node.summary}</p>
      <p style={{ margin: "0 2px 8px", fontSize: 10.5, lineHeight: 1.4, color: "rgba(148,163,184,0.95)" }} data-testid="ee-node-detail-text">
        {node.detail}
      </p>

      {node.facts.length > 0 ? (
        <dl style={{ margin: "0 0 8px", display: "grid", gridTemplateColumns: "1fr", gap: 3 }}>
          {node.facts.map((fact) => (
            <div key={fact.label} style={{ display: "flex", gap: 8, fontSize: 10.5, lineHeight: 1.35 }}>
              <dt style={{ margin: 0, color: "rgba(148,163,184,0.9)", flex: "0 0 42%", minWidth: 0, overflowWrap: "anywhere" }}>{fact.label}</dt>
              <dd style={{ margin: 0, color: "rgba(236,246,255,0.95)", flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {/* Real subsystem actions. No observation right starts a repair by itself. */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        <button
          type="button"
          data-testid="ee-node-open"
          onClick={() => onOpenPanel(node.panel)}
          style={{
            minHeight: 32,
            padding: "5px 11px",
            borderRadius: 999,
            border: "1px solid rgba(103,232,249,0.7)",
            background: "rgba(8,145,178,0.32)",
            color: "#e0f7ff",
            fontSize: 10.5,
            fontWeight: 800,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Open {node.panel}
        </button>
        {node.neuralId ? (
          <button
            type="button"
            data-testid="ee-node-neural"
            onClick={() => onOpenNeural(node.neuralId!)}
            style={{
              minHeight: 32,
              padding: "5px 11px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.05)",
              color: "#cbd5e1",
              fontSize: 10.5,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Inspect module
          </button>
        ) : null}
      </div>

      {node.runDiagnostics ? (
        <div
          data-testid="ee-diagnostics"
          style={{
            marginBottom: 8,
            padding: "8px 9px",
            borderRadius: 10,
            border: "1px solid rgba(52,211,153,0.28)",
            background: "rgba(6,78,59,0.18)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              data-testid="ee-node-diag"
              disabled={diagnosticsRunning}
              onClick={onRunDiagnostics}
              style={{
                minHeight: 30,
                padding: "4px 10px",
                borderRadius: 999,
                border: "1px solid rgba(52,211,153,0.7)",
                background: "rgba(6,95,70,0.4)",
                color: "#d1fae5",
                fontSize: 10.5,
                fontWeight: 800,
                cursor: diagnosticsRunning ? "wait" : "pointer",
                fontFamily: "inherit",
              }}
            >
              {diagnosticsRunning ? "Checking…" : "Run checks"}
            </button>
            <span style={{ fontSize: 9.5, color: "rgba(167,243,208,0.9)" }}>
              Read-only checks. Repairs stay in their authorized panels.
            </span>
          </div>
          {report ? (
            <div data-testid="ee-diagnostics-report" style={{ marginTop: 6, fontSize: 10.5, lineHeight: 1.4, color: "rgba(209,250,229,0.92)" }}>
              <div>
                Last check {new Date(report.updatedAt).toLocaleTimeString()} · {report.summary.ok} ok · {report.summary.info} info · {report.summary.warn} warn · {report.summary.error} error
              </div>
              {report.findings
                .filter((f) => f.severity === "warn" || f.severity === "error")
                .slice(0, 4)
                .map((f) => (
                  <div key={f.id} style={{ marginTop: 2, color: f.severity === "error" ? "#fca5a5" : "#fde68a" }}>
                    {f.severity.toUpperCase()} · {f.message} <span style={{ opacity: 0.7 }}>({f.evidence})</span>
                  </div>
                ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {same.length > 0 ? (
        <div style={{ marginBottom: 6 }}>
          <span style={{ display: "block", fontSize: 9, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: "rgba(148,163,184,0.9)", margin: "0 2px 4px" }}>
            In this layer
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {same.map((other) => (
              <button
                key={other.id}
                type="button"
                onClick={() => onPick(other.id)}
                style={{ ...chipStyle(false), minHeight: 26, padding: "3px 8px", fontSize: 10 }}
              >
                {other.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <button
        type="button"
        data-testid="ee-reset"
        onClick={() => {
          resetArchView();
          onBack();
        }}
        style={{
          minHeight: 28,
          padding: "3px 9px",
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,0.14)",
          background: "transparent",
          color: "rgba(203,226,244,0.8)",
          fontSize: 10,
          cursor: "pointer",
          fontFamily: "inherit",
        }}
      >
        Return to core
      </button>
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
