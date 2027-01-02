/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS INTERFACE
 *
 * The panel router for the AI OS, now composed around the
 * reference workspace preview:
 *
 *   GenesisDock          → the navigation rail (left, full-height
 *                          on desktop / bottom bar on phones)
 *   GenesisWorkspacePreview → the non-covering overlay: bottom
 *                          nav + spatial controls (the "Genesis ·
 *                          Live" status card was removed)
 *   GenesisAgentWorkspace → the live agent work surface (driven
 *                          by real WorkspaceEngine events)
 *   VisualInterface      → the ambient visual layer
 *
 * The floating command palette + fullscreen control stay
 * mounted in every state (even minimized) so ⌘K and fullscreen
 * always work. Exactly one panel mounts at a time via
 * AnimatePresence, keyed by state.activePanel — unchanged.
 * ==========================================================
 */

import { WindowOpening } from "./layout/windowKit";
import { arrangeWorkspace, setStage, transformWindow, type StewardHost } from "./layout/stewardActions";
import { transformConversation } from "./chat/stage/transformActions";
import { isCompact, TRANSFORM_TARGETS, type TransformTarget } from "../../../core/interface/WorkspaceSteward";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { scheduleIdle } from "../../../core/runtime/idleWork";
import { onProviderReady } from "../../../core/runtime/providerReady";
import { useWorkspaceRoot } from "./useWorkspace";
import { conversationIdOf, useGenesis, type GenesisPanel, type ModuleLayoutTarget } from "./GenesisCore";
import { browserInstanceIdOf, browserWindowLabel } from "../../../core/workspace/BrowserInstances";
import type { ModuleRenderers } from "./GenesisModuleHost";
import WorkspaceStewardStore from "../../../core/interface/WorkspaceStewardStore";
import UIStateStore from "../../../core/cognition/UIStateStore";
import UIActionBus from "../../../core/cognition/UIActionBus";
import { MODULE_CATALOG } from "./GenesisDock";
import GenesisErrorBoundary from "./GenesisErrorBoundary";
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisCreationStudio = lazy(() => import("./studio/GenesisCreationStudio"));
const World3DStudio = lazy(() => import("./world3d/World3DStudio"));
/*
 * Boot-graph cuts.
 *
 * These four surfaces are opened by the user, never shown at boot, yet all
 * four were STATIC imports of the interface — so a cold start fetched the
 * artifact window, the Atelier window (geometry, readback, file handling)
 * and both Chat Universe surfaces before drawing anything. Measured with
 * scripts/measure-boot-graph.mjs, the boot graph was 676 chunks / 5.41 MB.
 * A lazy panel that appears in the boot graph is not lazy.
 */
const StudioArtifactWindow = lazy(() => import("./studio/StudioArtifactWindow"));
import { artifactIdOf, artifactWindowId } from "./studio/studioIds";
import { STUDIO_OPEN_EVENT } from "../../../core/studio/studioEvents";
const AtelierWindow = lazy(() => import("./atelier/AtelierWindow"));
import { ATELIER_OPEN_EVENT } from "../../../core/atelier/atelierEvents";

const ATELIER_WINDOW_PREFIX = "atelier:";
// The palette is small (about 9 KB raw) and its top-bar pill is the first thing
// a person reaches for; a lazy chunk made the pill wait for a second fetch
// wave on a slow phone. Import it with the interface so it paints at once.
import GenesisCommandPalette from "./GenesisCommandPalette";
const GenesisChat = lazy(() => import("./GenesisChat"));
const ThemeVars = lazy(() => import("../worlds/ThemeVars"));
const CosmosTheme = lazy(() => import("../worlds/CosmosTheme"));
const GenesisModuleHost = lazy(() => import("./GenesisModuleHost"));
const InterfaceRuntime = lazy(() => import("./interface/InterfaceRuntime"));
const InterfaceConsentBar = lazy(() => import("./interface/InterfaceConsentBar"));
const InterfaceLayoutPreview = lazy(() => import("./interface/InterfaceLayoutPreview"));
type StudioStoreClass = typeof import("../../../core/studio/StudioStore").default;
type AtelierStoreClass = typeof import("../../../core/atelier/AtelierStore").default;
let cachedStudioStore: StudioStoreClass | null = null;
let cachedAtelierStore: AtelierStoreClass | null = null;
const PresenceVoice = lazy(() => import("./presence/PresenceVoice"));
import PreviousWorkRestore from "./PreviousWorkRestore";
import { genesisTheme } from "./GenesisTheme";
import ChatErrorBoundary from "./chat/ChatErrorBoundary";
import { useSurface } from "./surface/useSurface";
import ModuleLayoutStore from "./layout/ModuleLayoutStore";
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisReasoningPanel = lazy(() => import("./GenesisReasoningPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisDiagnosticsPanel = lazy(() => import("./GenesisDiagnosticsPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisExecutivePanel = lazy(() => import("./GenesisExecutivePanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisMemoryPanel = lazy(() => import("./GenesisMemoryPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisDevicePanel = lazy(() => import("./GenesisDevicePanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisKnowledgePanel = lazy(() => import("./GenesisKnowledgePanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisHistoryPanel = lazy(() => import("./GenesisHistoryPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisLogsPanel = lazy(() => import("./GenesisLogsPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisBrowserPanel = lazy(() => import("./GenesisBrowserPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisAgentsPanel = lazy(() => import("./GenesisAgentsPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisSketchPanel = lazy(() => import("./GenesisSketchPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisRenderPanel = lazy(() => import("./GenesisRenderPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisVideoPanel = lazy(() => import("./GenesisVideoPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisAvatarPanel = lazy(() => import("./GenesisAvatarPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisProjectsPanel = lazy(() => import("./GenesisProjectsPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisSettingsPanel = lazy(() => import("./GenesisSettingsPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisCognitionPanel = lazy(() => import("./GenesisCognitionPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisCognitiveTracePanel = lazy(() => import("./GenesisCognitiveTracePanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisEngineeringPanel = lazy(() => import("./GenesisEngineeringPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisSelfDevPanel = lazy(() => import("./GenesisSelfDevPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisNotificationsPanel = lazy(() => import("./GenesisNotificationsPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisVisualStudio = lazy(() => import("./GenesisVisualStudio"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisProvidersPanel = lazy(() => import("./GenesisProvidersPanel"));
const GenesisEarthCore = lazy(() => import("./GenesisEarthCore"));
const GenesisCosmosPanel = lazy(() => import("./GenesisCosmosPanel"));
const GenesisSelfEvolutionPanel = lazy(() => import("./GenesisSelfEvolutionPanel"));
const ZodiacTransitDock = lazy(() => import("./cosmos/ZodiacTransitDock"));
const CreativeObjectsDock = lazy(() => import("./cosmos/CreativeObjectsDock"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisIdentityPanel = lazy(() => import("./GenesisIdentityPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const EngineeringStudioPanel = lazy(() => import("./integration/EngineeringStudioPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const VoiceStudioPanel = lazy(() => import("./integration/VoiceStudioPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const InfrastructureMonitorPanel = lazy(() => import("./integration/InfrastructureMonitorPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const ObservatoryPanel = lazy(() => import("./society/ObservatoryPanel"));
const MotionPanel = lazy(() => import("./cosmos/MotionPanel"));
const SecurityCenterPanel = lazy(() => import("./integration/SecurityCenterPanel"));
// Code-split: this panel's chunk loads the first time it is opened.
const GenesisEngineeringCommandPanel = lazy(() => import("./GenesisEngineeringCommandPanel"));
const GenesisStudioPanel = lazy(() => import("./GenesisStudioPanel"));

/**
 * ONE module set — the same instances the dock, palette, chat commands
 * and surface controller open. The host renders each per its canonical
 * presentation (inline / expanded / minimized).
 */
const MODULE_RENDERERS: ModuleRenderers = {
  reasoning: ({ onClose }) => <GenesisReasoningPanel onClose={onClose} />,
  providers: ({ onClose }) => <GenesisProvidersPanel onClose={onClose} />,
  diagnostics: ({ onClose }) => <GenesisDiagnosticsPanel onClose={onClose} />,
  executive: ({ onClose }) => <GenesisExecutivePanel onClose={onClose} />,
  memory: ({ onClose }) => <GenesisMemoryPanel onClose={onClose} />,
  device: ({ onClose }) => <GenesisDevicePanel onClose={onClose} />,
  agents: ({ onClose }) => <GenesisAgentsPanel onClose={onClose} />,
  knowledge: ({ onClose }) => <GenesisKnowledgePanel onClose={onClose} />,
  history: ({ onClose }) => <GenesisHistoryPanel onClose={onClose} />,
  logs: ({ onClose }) => <GenesisLogsPanel onClose={onClose} />,
  browser: ({ onClose }) => <GenesisBrowserPanel onClose={onClose} />,
  sketch: ({ onClose }) => <GenesisSketchPanel onClose={onClose} />,
  render: ({ onClose }) => <GenesisRenderPanel onClose={onClose} />,
  video: ({ onClose }) => <GenesisVideoPanel onClose={onClose} />,
  avatar: ({ onClose }) => <GenesisAvatarPanel onClose={onClose} />,
  projects: ({ onClose }) => <GenesisProjectsPanel onClose={onClose} />,
  settings: ({ onClose }) => <GenesisSettingsPanel onClose={onClose} />,
  cognition: ({ onClose }) => <GenesisCognitionPanel onClose={onClose} />,
  "cognitive-trace": ({ onClose }) => <GenesisCognitiveTracePanel onClose={onClose} />,
  engineering: ({ onClose }) => <GenesisEngineeringPanel onClose={onClose} />,
  evolution: ({ onClose }) => <GenesisSelfDevPanel onClose={onClose} />,
  notifications: ({ onClose }) => <GenesisNotificationsPanel onClose={onClose} />,
  briefings: ({ onClose }) => <GenesisBriefingsPanel onClose={onClose} />,
  visualstudio: ({ onClose }) => <GenesisVisualStudio onClose={onClose} />,
  // Earth Core is the canonical Eagle Eye Earth visual state. It remains
  // one module instance, but is rendered inline with chat rather than as a
  // separate navigation destination.
  earth: ({ onClose }) => <GenesisEarthCore onClose={onClose} />,
  identity: ({ onClose }) => <GenesisIdentityPanel onClose={onClose} />,
  creation: ({ onClose }) => <GenesisCreationStudio onClose={onClose} />,
  "world-studio": ({ onClose }) => <World3DStudio onClose={onClose} />,
  // Operational studios — live server data, one capability gate.
  "eng-studio": ({ onClose }) => <EngineeringStudioPanel onClose={onClose} />,
  "voice-studio": ({ onClose }) => <VoiceStudioPanel onClose={onClose} />,
  "infra-monitor": ({ onClose }) => <InfrastructureMonitorPanel onClose={onClose} />,
  "security-center": ({ onClose }) => <SecurityCenterPanel onClose={onClose} />,
  observatory: ({ onClose }) => <ObservatoryPanel onClose={onClose} />,
  motion: ({ onClose }) => <MotionPanel onClose={onClose} />,
  command: ({ onClose }) => <GenesisEngineeringCommandPanel onClose={onClose} />,
  "software-studio": ({ onClose }) => <GenesisStudioPanel onClose={onClose} />,
  environments: ({ onClose }) => <EnvironmentStudio onClose={onClose} />,
};

/** Every module that can be a window — what LÉLU's interface tools can see and arrange. */
const MODULE_WINDOW_IDS = Object.keys(MODULE_RENDERERS);
const moduleLabel = (id: string) => browserWindowLabel(id) ?? MODULE_CATALOG.find((m) => m.id === id)?.label ?? id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
import { whenBrainLoaded } from "./chat/brainLoader";
import VisualInterface from "./VisualInterface";
import useVisual from "../../../core/visual/useVisual";
import VisualEngine from "../../../core/visual/VisualEngine";
const CosmosHome = lazy(() => import("./home/CosmosHome"));
import CoreChat from "./home/CoreChat";
import CosmosWorkspace from "./home/CosmosWorkspace";
import { experience as currentExperience, subscribeExperience, setExperience as setExperienceMode } from "../../../core/experience/ExperienceMode";
import HomeStoreForExperience from "./home/homeStore";
import PerformanceModeBridge from "./PerformanceModeBridge";
import EnvironmentRuntime from "./environment/EnvironmentRuntime";
import "./performance.css";
import "./home/coreControls";
import SpatialNav, { type HomeSheet } from "./home/SpatialNav";
import CosmosObjectsDock from "./cosmos/CosmosObjectsDock";
const ChatUniverse = lazy(() => import("./chat/universe/ChatUniverse"));
import { useUniverseOpen, setUniverseOpen } from "./chat/universe/universeOpen";
import { useChatWindowMemory } from "./chat/universe/useChatWindowMemory";
import { OPEN_UNIVERSE_EVENT, stashUniverseDraft } from "./chat/universe/universeEvents";
import SpatialRevealBridge from "./spatial/SpatialRevealBridge";
const loadChatWindow = () => import("./chat/universe/UniverseChatWindow");
const UniverseChatWindow = lazy(loadChatWindow);
import { useHomeStore } from "./home/useHomeStore";
import AgentEventBus from "../../../core/agent/AgentEvents";
import { useVoice } from "../../../core/voice/useVoice";
import GenesisPresenceEngine from "./GenesisPresenceEngine";
import WorldRegistry, { type DestinationKind } from "./WorldRegistry";
import CosmosEntityRegistry from "../../../core/cosmos/CosmosEntityRegistry";
import Sentinel from "../../../core/sentinel/Sentinel";
import CapabilityManifest from "../../../core/capabilities/CapabilityManifest";
import LeluSignInGate from "./LeluSignInGate";
import CosmosLanguageRuntime from "./cosmosLanguage/CosmosLanguageRuntime";
const EnvironmentStudio = lazy(() => import("./environment/studio/EnvironmentStudio"));
const GenesisBriefingsPanel = lazy(() => import("./GenesisBriefingsPanel"));

/** Fullscreen toggle — real requestFullscreen / exitFullscreen. */
function GenesisFullscreenButton() {
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    function onChange() {
      setFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggle() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      console.error("[GenesisInterface] Fullscreen request failed:", error);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      title={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      style={{
        pointerEvents: "auto",
        width: 34,
        height: 34,
        borderRadius: 999,
        border: "1px solid rgba(148, 163, 184, 0.24)",
        background: "rgba(8, 16, 38, 0.55)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        color: "rgba(214, 228, 244, 0.9)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        boxShadow: "0 6px 20px rgba(2, 6, 23, 0.4), inset 0 1px 0 rgba(255,255,255,0.06)",
        transition: "background 0.15s ease, border-color 0.15s ease",
      }}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {fullscreen ? (
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        ) : (
          <path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6" />
        )}
      </svg>
    </button>
  );
}

/** Minimize — replaces the control that used to live in the removed
 *  "Genesis · Live" status card, so the v1 environment keeps its
 *  collapse behavior without anything floating over the interface. */
function GenesisMinimizeButton() {
  const { minimize } = useGenesis();
  return (
    <button
      type="button"
      onClick={minimize}
      title="Minimize Genesis"
      aria-label="Minimize Genesis"
      style={{
        pointerEvents: "auto",
        width: 34,
        height: 34,
        borderRadius: 999,
        border: "1px solid rgba(148, 163, 184, 0.24)",
        background: "rgba(8, 16, 38, 0.55)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        color: "rgba(214, 228, 244, 0.9)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        boxShadow: "0 6px 20px rgba(2, 6, 23, 0.4), inset 0 1px 0 rgba(255,255,255,0.06)",
        transition: "background 0.15s ease, border-color 0.15s ease",
      }}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        aria-hidden
      >
        <path d="M5 12h14" />
      </svg>
    </button>
  );
}

/* Singleton guard — exactly ONE canonical LÉLU interface (chat + dock +
   modules) may be mounted. A second mount is a duplicate-system bug.
   StrictMode's mount→unmount→mount dev cycle keeps the count at 1. */
let genesisInterfaceMountCount = 0;

function useDockStage(total = 9, timeoutMs = 400): number {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let count = 0;
    const scheduleNext = () => {
      if (cancelled || count >= total) return;
      scheduleIdle(() => {
        if (cancelled || count >= total) return;
        count += 1;
        setStage(count);
        scheduleNext();
      }, 250);
    };
    const cancelWait = onProviderReady(scheduleNext, timeoutMs + 6000);
    return () => {
      cancelled = true;
      cancelWait();
    };
  }, [total, timeoutMs]);
  return stage;
}

function exploreWith(action: (controller: import("./ExplorationController").default) => void): void {
  void import("./ExplorationController").then((m) => {
    try { action(m.default.getInstance()); } catch { /* contained */ }
  }).catch(() => undefined);
}

export default function GenesisInterface() {
  const attachWorkspaceRoot = useWorkspaceRoot();
  const {
    state,
    universe,
    engineRuntime,
    openPanel,
    openModule,
    minimizeModule,
    closeModule,
    expand,
    setSelfExploration,
    setModulePresentation,
    raiseModule,
    switchConversation,
    applyModuleLayout,
  } = useGenesis();
  const surface = useSurface();
  const voice = useVoice();
  const dockStage = useDockStage();
  useEffect(() => {
    if (dockStage < 8 || cachedStudioStore) return;
    void import("../../../core/studio/StudioStore").then((studio) => {
      cachedStudioStore = studio.default;
    }).catch(() => undefined);
  }, [dockStage]);
  useEffect(() => {
    if (dockStage < 9 || cachedAtelierStore) return;
    void import("../../../core/atelier/AtelierStore").then((atelier) => {
      cachedAtelierStore = atelier.default;
    }).catch(() => undefined);
  }, [dockStage]);

  /*
   * A screen that changes size re-fits the arrangement.
   *
   * Rotating a phone, resizing a desktop window or opening on a different
   * device used to leave windows at their old pixel size — a phone-width
   * conversation stayed a 354 px column on a 1300 px screen. The layout
   * store keeps hand-placed windows proportionally and re-tiles the rest.
   */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const width = Math.max(1, window.visualViewport?.width ?? window.innerWidth);
        const height = Math.max(1, window.visualViewport?.height ?? window.innerHeight);
        ModuleLayoutStore.getInstance().viewportChanged({ width, height });
      }, 160);
    };
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, []);

  /* Creation Studio: LÉLU's studio.* tools and the chat cards ask for
     artifacts to be shown; each is its own `artifact:<id>` window in the
     one window host. Two or more are placed side by side across the
     screen (a phone shows one window at a time anyway). */
  useEffect(() => {
    const openArtifacts = (detail: { ids?: string[]; layout?: string } | undefined, Store: StudioStoreClass) => {
      const ids = (detail?.ids ?? []).filter((id) => Store.getInstance().get(id));
      if (ids.length === 0) return;
      const windows = ids.map(artifactWindowId);
      for (const id of windows) {
        openModule(id);
        setModulePresentation(id, "inline");
      }
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (windows.length === 1 && width > 900) {
        // One document: big enough to read, beside the side rail.
        const w = Math.min(1000, width - (width > 1200 ? 300 : 48));
        applyModuleLayout({ [windows[0]]: { presentation: "inline", position: { x: width > 1200 ? 270 : 24, y: 64 }, size: { width: w, height: Math.min(height - 110, 860) } } });
      } else if (windows.length > 1 && detail?.layout === "side-by-side" && width > 900) {
        const gap = 16;
        const left = width > 1200 ? 260 : 24;
        const usable = width - left - gap * (windows.length + 1);
        const w = Math.max(360, Math.floor(usable / windows.length));
        const h = Math.max(420, Math.min(height - 140, 900));
        applyModuleLayout(Object.fromEntries(windows.map((id, i) => [id, { presentation: "inline" as const, position: { x: left + gap + i * (w + gap), y: 72 }, size: { width: w, height: h } }])));
      }
      raiseModule(windows[windows.length - 1]);
    };
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ ids?: string[]; layout?: string }>).detail;
      if (cachedStudioStore) { openArtifacts(detail, cachedStudioStore); return; }
      void import("../../../core/studio/StudioStore").then((m) => {
        cachedStudioStore = m.default;
        openArtifacts(detail, cachedStudioStore);
      }).catch(() => undefined);
    };
    const openAtelier = (projectId: string, Store: AtelierStoreClass) => {
      if (!Store.getInstance().get(projectId)) return;
      const id = `${ATELIER_WINDOW_PREFIX}${projectId}`;
      openModule(id);
      setModulePresentation(id, "inline");
      if (window.innerWidth > 900) applyModuleLayout({ [id]: { presentation: "inline", position: { x: window.innerWidth > 1200 ? 280 : 24, y: 64 }, size: { width: Math.min(1100, window.innerWidth - 320), height: Math.min(window.innerHeight - 110, 920) } } });
      raiseModule(id);
    };
    // An Atelier project is one window; LÉLU opening it again raises it.
    const onAtelier = (event: Event) => {
      const projectId = (event as CustomEvent<{ id?: string }>).detail?.id;
      if (!projectId) return;
      if (cachedAtelierStore) { openAtelier(projectId, cachedAtelierStore); return; }
      void import("../../../core/atelier/AtelierStore").then((m) => {
        cachedAtelierStore = m.default;
        openAtelier(projectId, cachedAtelierStore);
      }).catch(() => undefined);
    };
    window.addEventListener(STUDIO_OPEN_EVENT, onOpen);
    window.addEventListener(ATELIER_OPEN_EVENT, onAtelier);
    return () => {
      window.removeEventListener(STUDIO_OPEN_EVENT, onOpen);
      window.removeEventListener(ATELIER_OPEN_EVENT, onAtelier);
    };
  }, [openModule, setModulePresentation, raiseModule, applyModuleLayout]);

  useEffect(() => {
    genesisInterfaceMountCount += 1;
    if (genesisInterfaceMountCount > 1) {
      console.warn(
        `[GenesisInterface] DUPLICATE INTERFACE: ${genesisInterfaceMountCount} canonical chat interfaces mounted — this is a duplicate-system bug.`,
      );
    }
    return () => {
      genesisInterfaceMountCount -= 1;
    };
  }, []);

  /* Scene awareness — the interface is mounted ABOVE the scene router, so
     it knows which visual workspace is currently underneath and keeps the
     canonical chat/dock/modules in every scene while hiding v1-only
     ambient chrome (bottom nav, lifecycle badge, ambient visual layer)
     when a cinematic scene (Gen V2 / System) owns the viewport. */
  const sceneIsV2 = state.activeScene === "genesisv2";

  // Sync UI state to cognition — panel changes are visible to the cognitive loop.
  // Chat windows are module windows too, but they are not an APPLICATION
  // panel: counting them here would make the single-chat surface think a
  // panel opened (and cover the window that just opened).
  const openModuleIds = Object.entries(state.modules)
    .filter(([id, m]) => m.presentation !== "closed" && conversationIdOf(id) === null)
    .map(([id]) => id);

  useEffect(() => {
    UIStateStore.getInstance().update({
      activeTab: state.activePanel !== "none" ? state.activePanel : null,
      openPanels: openModuleIds.length > 0 ? openModuleIds : state.activePanel !== "none" ? [state.activePanel] : [],
      modulePresentations: Object.fromEntries(
        Object.entries(state.modules).map(([id, m]) => [id, m.presentation]),
      ),
      uiControl: state.uiControl,
      isChatOpen: state.activePanel === "chat" || openModuleIds.length > 0,
    });
  }, [state.activePanel, openModuleIds.length, state.modules, state.uiControl]);

  /* -------------------------------------------------------------
   * UI Action Bus — the one canonical mounted interface registers its
   * REAL action functions here (the same openPanel/openModule/etc. a
   * user's click calls). This is what lets cognition (EngineeringResolver
   * today) actually move the UI instead of only reading it. Kept behind
   * a ref to the latest state/handlers so the registration itself never
   * needs to re-run on every panel change.
   * ------------------------------------------------------------- */
  const activePanelRef = useRef(state.activePanel);
  activePanelRef.current = state.activePanel;
  // The steward reads the live module set, not the one captured at mount.
  const stewardStateRef = useRef(state);
  stewardStateRef.current = state;
  useEffect(() => {
    // The real, currently-rendered panel set — module-hosted panels plus
    // the special-cased full-page surfaces below (chat/self-evolution/
    // cosmos aren't in MODULE_RENDERERS but do have a real mount). This
    // is intentionally NOT the full GenesisPanel type union — "workspaces"
    // is a type value with no renderer at all, so it
    // correctly stay unsupported rather than silently accepted.
    const supportedPanels = [...Object.keys(MODULE_RENDERERS), "chat", "self-evolution", "cosmos", "none"];
    const stewardHost = (): StewardHost => ({
      modules: () => stewardStateRef.current.modules,
      openModule: (id) => openModule(id),
      setModulePresentation: (id, p) => setModulePresentation(id, p),
      raiseModule: (id) => raiseModule(id),
      closeModule: (id) => closeModule(id),
      activeConversationId: () => stewardStateRef.current.activeConversationId ?? null,
    });
    const unregister = UIActionBus.getInstance().registerHandlers({
      supportedPanels,
      openPanel: (panel) => openPanel(panel as GenesisPanel),
      openModule: (id) => openModule(id),
      minimizeModule: (id) => minimizeModule(id),
      closeModule: (id) => closeModule(id),
      getActivePanel: () => activePanelRef.current,
      // Workspace Steward: LÉLU's layout and staging requests run here, locally.
      arrangeWorkspace: (mode, modules, by) => arrangeWorkspace(stewardHost(), mode, modules, by),
      setWindow: (id, change, by) => transformWindow(stewardHost(), id, change, by),
      captureWorkspace: () => {
        const before = stewardStateRef.current.modules;
        const { mode, focusId, focusIds } = WorkspaceStewardStore.get();
        const activeConversation = stewardStateRef.current.activeConversationId;
        const arrangement = ModuleLayoutStore.getInstance().getState().entries;
        return () => {
          ModuleLayoutStore.getInstance().replace(arrangement);
          // Folded, not closed: what she opened may still be working.
          const layout: Record<string, ModuleLayoutTarget> = {};
          for (const [id, m] of Object.entries(stewardStateRef.current.modules)) {
            const was = before[id];
            if (!was) layout[id] = { presentation: conversationIdOf(id) ? "closed" : "minimized" };
            else if (was.presentation !== m.presentation || was.zIndex !== m.zIndex) layout[id] = { ...was };
          }
          if (Object.keys(layout).length) applyModuleLayout(layout);
          WorkspaceStewardStore.setMode(mode, focusId, focusIds);
          if (activeConversation && activeConversation !== stewardStateRef.current.activeConversationId) switchConversation(activeConversation);
        };
      },
      setStage: (stage, conversationId, by) => setStage(stewardHost(), stage, conversationId, by),
      transformConversation: (target, conversationId) => {
        const id = conversationId ?? stewardStateRef.current.activeConversationId;
        if (!id) return { ok: false, detail: "There is no conversation to work from." };
        if (!(TRANSFORM_TARGETS as string[]).includes(target)) return { ok: false, detail: `Unknown target "${target}". Targets: ${TRANSFORM_TARGETS.join(", ")}.` };
        return transformConversation(id, target as TransformTarget);
      },
    });
    return unregister;
    // Registered once per mount — handlers close over stable useGenesis
    // callbacks, and activePanelRef always reads the live value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* -------------------------------------------------------------
   * World Registry — auto-register all known panels as exploration
   * destinations so LÉLU can discover them without hardcoding.
   * ------------------------------------------------------------- */
  useEffect(() => {
    const world = WorldRegistry.getInstance();
    const panels: Array<{ key: string; label: string; kind: DestinationKind; scale: "short" | "medium" | "long" }> = [
      { key: "panel-chat", label: "Chat", kind: "panel", scale: "short" },
      { key: "cosmos-earth", label: "Earth", kind: "cosmos", scale: "long" },
      { key: "cosmos-mars", label: "Mars", kind: "cosmos", scale: "long" },
      { key: "cosmos-jupiter", label: "Jupiter", kind: "cosmos", scale: "long" },
      { key: "cosmos-orion", label: "Orion", kind: "cosmos", scale: "long" },
      { key: "cosmos-andromeda", label: "Andromeda", kind: "cosmos", scale: "long" },
      { key: "cosmos-neptune", label: "Neptune", kind: "cosmos", scale: "long" },
      { key: "cosmos-saturn", label: "Saturn", kind: "cosmos", scale: "long" },
      { key: "panel-memory", label: "Memory", kind: "panel", scale: "short" },
      { key: "panel-reasoning", label: "Reasoning", kind: "panel", scale: "medium" },
      { key: "panel-agents", label: "Agents", kind: "panel", scale: "medium" },
      { key: "panel-cognition", label: "Cognition", kind: "panel", scale: "medium" },
      { key: "panel-engineering", label: "Engineering", kind: "panel", scale: "medium" },
      { key: "panel-diagnostics", label: "Diagnostics", kind: "panel", scale: "short" },
      { key: "panel-executive", label: "Executive", kind: "panel", scale: "medium" },
      { key: "panel-projects", label: "Projects", kind: "panel", scale: "short" },
      { key: "panel-cosmos", label: "Cosmos", kind: "panel", scale: "long" },
      { key: "panel-visualstudio", label: "Genesis Studios", kind: "panel", scale: "medium" },
      { key: "panel-earth", label: "Earth Core", kind: "panel", scale: "medium" },
      // Sketch/Render/Avatar are capabilities inside Genesis Studios —
      // still registered so LÉLU can visit them, no longer top-level.
      { key: "panel-sketch", label: "Sketch", kind: "panel", scale: "medium" },
      { key: "panel-render", label: "Render", kind: "panel", scale: "medium" },
      { key: "panel-avatar", label: "Avatar", kind: "panel", scale: "short" },
      { key: "panel-providers", label: "API Status", kind: "panel", scale: "short" },
      { key: "panel-video", label: "Video", kind: "panel", scale: "medium" },
      { key: "panel-evolution", label: "Evolution", kind: "panel", scale: "medium" },
      { key: "panel-self-evolution", label: "Self Evolution", kind: "panel", scale: "medium" },
      { key: "panel-knowledge", label: "Knowledge", kind: "panel", scale: "medium" },
      { key: "panel-genesisv2", label: "Genesis v2", kind: "panel", scale: "medium" },
      { key: "workspace-core", label: "Genesis Core", kind: "workspace", scale: "short" },
      { key: "workspace-research", label: "Research Lab", kind: "workspace", scale: "medium" },
      { key: "workspace-creation", label: "Creation Studio", kind: "workspace", scale: "medium" },
      // Gen v2 and System UI as exploration-worthy environments
      { key: "environment-genv2", label: "Genesis v2 Lab", kind: "environment", scale: "long" },
      { key: "environment-system", label: "System UI", kind: "environment", scale: "long" },
      { key: "cosmos-core", label: "Core", kind: "cosmos", scale: "short" },
      { key: "cosmos-venus", label: "Venus", kind: "cosmos", scale: "long" },
      { key: "cosmos-mercury", label: "Mercury", kind: "cosmos", scale: "long" },
      { key: "cosmos-pluto", label: "Pluto", kind: "cosmos", scale: "long" },
    ];

    for (const p of panels) {
      world.register({ key: p.key, label: p.label, kind: p.kind, scale: p.scale, weight: 0.6 + Math.random() * 0.4 });
    }
  }, []);

  /* -------------------------------------------------------------
   * Autonomous Presence Engine — LÉLU explores without being told.
   * Connects to the existing Genesis context actions so she can
   * navigate the cosmos, open panels, and use her UI autonomously.
   * Panel discoveries render as small floating cards, not full-screen.
   * ------------------------------------------------------------- */
  const presenceRef = useRef(GenesisPresenceEngine.getInstance());

  const handleDiscover = useCallback(
    (panelId: string, label: string, icon: string, reasoning: string) => {
      // Register as cosmos entity — NO pop-up cards
      const cosmosRegistry = CosmosEntityRegistry.getInstance();
      cosmosRegistry.register("search", panelId, `${label}: ${reasoning}`, icon);
      // Also register the source panel so LELU can visit it
      cosmosRegistry.register("panel", `discover-${panelId}`, label, icon);
      // Notify Sentinel of autonomous discovery
      Sentinel.getInstance().info(
        "system_event",
        `Autonomous discovery: ${label} — ${reasoning}`,
        "GenesisInterface",
      );
    },
    [],
  );

  // Runtime-start reporting belongs in its own once-per-mount effect —
  // it was previously inside the presence-reconnection effect below,
  // which legitimately re-runs whenever state.activePanel changes (its
  // closures need the fresh value). That meant every panel navigation
  // re-logged "LELU runtime initialized" to Sentinel and re-ran
  // caps.updateStatus, several times within the first second of a real
  // load (found via a live Playwright audit: 3 near-simultaneous
  // "runtime_start" events on one page load). Harmless in isolation,
  // but misleading telemetry that made a normal startup look like
  // repeated re-initialization — exactly the kind of noise that makes
  // a real instability harder to distinguish from a false alarm.
  useEffect(() => {
    Sentinel.getInstance().info("runtime_start", "LELU runtime initialized", "GenesisInterface");
    CapabilityManifest.getInstance().updateStatus("ai-chat", "available");
  }, []);

  useEffect(() => {
    const presence = presenceRef.current;
    const sentinel = Sentinel.getInstance();
    const cosmosRegistry = CosmosEntityRegistry.getInstance();

    presence.connect({
      openPanel: (panel) => {
        if (state.activePanel !== panel) {
          openPanel(panel as GenesisPanel);
        }
        // Register as cosmos entity so LELU can visit it
        cosmosRegistry.register("panel", panel, panel, "◈");
        sentinel.info("tab_opened", `Panel opened: ${panel}`, "GenesisInterface", { panel });
      },
      selectDestination: (_dest) => {
        exploreWith((controller) => controller.setMode("EXPLORATION"));
        cosmosRegistry.register("search", _dest, _dest, "◎");
      },
      focusWorkspace: (_ws) => {
        cosmosRegistry.register("workspace", _ws, _ws, "◉");
      },
      onDiscover: (panelId, label, icon, reasoning) => {
        handleDiscover(panelId, label, icon, reasoning);
        cosmosRegistry.register("search", panelId, label, icon);
      },
      setMode: (mode: string) => {
        exploreWith((controller) => controller.setMode(mode as import("./ExplorationController").ExplorationMode));
      },
    });
  }, [openPanel, state.activePanel, handleDiscover]);

  /**
   * The LIFECYCLES the effect above used to own, now started once.
   *
   * That effect re-runs on every render, not only on panel changes:
   * `openPanel` comes from the Genesis context, whose memo depends on
   * `state`, so its identity changes whenever any state does — which
   * during a streamed reply is several times a second. Everything
   * lifecycle-shaped in it was therefore being torn down and rebuilt at
   * render rate. Measured in a real browser turn: 12 stop/start pairs,
   * each persisting the whole avatar profile, 170 KB of writes for one
   * message.
   *
   * It also starved the presence engine. start() arms a 2800 ms
   * interval AND ticks immediately; restarting it per render meant the
   * interval never got to fire and every render drove an autonomous
   * camera decision instead. Its own `ticksSinceLastAction` counting
   * was measuring renders, not time.
   *
   * Only connect() belongs in the effect above — it is a plain
   * assignment, so refreshing the closures per render is free and keeps
   * them reading current state. Starting things does not belong there,
   * for the same reason the runtime_start effect above was split out.
   */
  useEffect(() => {
    const presence = presenceRef.current;
    const cosmosRegistry = CosmosEntityRegistry.getInstance();

    presence.start();

    // The avatar bridge subscribes to AIService's thinking/speaking/listening
    // signals, so it starts once the brain has loaded on idle after first
    // paint (it used to pull AIService into the interface chunk). Nothing else
    // drives it, so the avatar cannot display a state that did not occur.
    let active = true;
    let avatarBridge: { start: () => void; stop: () => void } | null = null;
    const stopWaiting = whenBrainLoaded(() => {
      void import("../../../core/avatar/AvatarPresenceBridge")
        .then(({ default: AvatarPresenceBridge }) => {
          if (!active) return;
          avatarBridge = AvatarPresenceBridge.getInstance();
          // Started by its full name: tests/write-cascades.test.ts looks for
          // this call to prove it is never keyed on a per-render value.
          AvatarPresenceBridge.getInstance().start();
        })
        .catch(() => {});
    });

    // Clean stale cosmos entities periodically
    const cleanupInterval = setInterval(() => cosmosRegistry.cleanStale(), 300_000);

    return () => {
      active = false;
      stopWaiting();
      presence.stop();
      avatarBridge?.stop();
      clearInterval(cleanupInterval);
    };
  }, []);

  // Sync self-exploration toggle to presence engine
  useEffect(() => {
    presenceRef.current.setSelfExploration(state.selfExplorationEnabled);
  }, [state.selfExplorationEnabled]);

  /*
   * The dial's voice action. It opens the conversation and toggles the ONE
   * VoiceEngine — it never navigates to a different scene, because voice is
   * an overlay on the chat, not a place.
   */
  function handleCoreHoldVoice() {
    if (state.activePanel !== "chat") {
      openPanel("chat");
    }
    voice.engine.toggle();
  }

  /* The continuous cognitive loop — starts with the primary environment
     and observes/proposes in the background (level 0-1 only, see the
     Cognition workspace for the cycle report). */
  useEffect(() => {
    if (state.minimized) {
      return;
    }
    // The cognitive loop is the brain's background cycle: it loads after the
    // brain warms on idle (not at first paint), then runs exactly as before.
    let active = true;
    let loop: { start: () => void; stop: () => void } | null = null;
    const stopWaiting = whenBrainLoaded(() => {
      void import("../../../core/cognition/CognitiveLoop")
        .then(({ default: CognitiveLoop }) => {
          if (!active) return;
          loop = CognitiveLoop.getInstance();
          loop.start();
        })
        .catch(() => {});
    });
    return () => {
      active = false;
      stopWaiting();
      loop?.stop();
      exploreWith((controller) => controller.stopAll());
    };
  }, [state.minimized]);

  /*
   * LÉLU can transform the ONE Core herself. The workspace orchestration
   * emits a typed `core_transform` event; this always-mounted app layer
   * forwards it to the shared EngineBus (setMorphRequest) so the Core
   * morphs toward the requested environment morphology while the
   * evolution cycle keeps advancing. Only the presentation target
   * changes — the Core is never recreated.
   */
  useEffect(() => {
    const bus = AgentEventBus.getInstance();
    return bus.subscribe((event) => {
      // Cognitive-state-driven visual transitions: when the cognitive loop
      // emits a visual_state_changed event, update the UI state so the
      // visual environment can transform to match the current cognitive phase.
      if (event.type === "visual_state_changed") {
        const uiStore = UIStateStore.getInstance();
        const current = uiStore.get();
        if (current.uiControl === "auto") {
          // In auto mode, cognitive transitions drive the visual state
          uiStore.update({
            activeTab: event.state === "conversation" ? "chat" : event.state,
          });
        }
        return;
      }
      if (event.type !== "core_transform") {
        return;
      }
      const liveBus = engineRuntime?.getEngineBus();
      if (liveBus && (event.morphology === null || event.morphology !== liveBus.getMorphRequest())) {
        liveBus.setMorphRequest(event.morphology);
      }
      if (event.system) {
        VisualEngine.getInstance().setMode(event.system as "matrix" | "neuron" | "nerve" | "heartbeat" | "core");
      }
    });
  }, [engineRuntime]);

  // Live Visual-interface focus (driven by the dock's System tab and by
  // agent events) — the dock tab reflects the same single source of truth.
  const { state: visualState } = useVisual();
  const visualFocus = visualState.interfaceFocus;
  const systemEnvironmentActive = visualFocus === "visual";

  const evolutionColor =
    universe.evolutionSystem.colorShift > 0.72
      ? "#fbbf24"
      : universe.evolutionSystem.colorShift > 0.42
        ? "#a78bfa"
        : "#67e8f9";
  const pulse = universe.pulse.heartbeat;
  const interfaceActivity = Math.max(
    0.12,
    Math.min(1, pulse * 0.45 + universe.evolutionSystem.emergence * 0.35 + universe.awareness * 0.2),
  );

  function handleExitChat() {
    openPanel("none");
  }

  // THE HOME: the Cosmos workspace (home/CosmosHome) and the one spatial
  // navigation (home/SpatialNav). They replace the side rail and the
  // phone's vertical menu list; every panel is still one tap away in the
  // app library, and ⌘K.
  const homeStore = useHomeStore();
  /*
   * One navigation at a time.
   *
   * The workspace has the circular Spatial Bar; the immersive Cosmos has
   * the in-scene spatial navigator (scene travel, portals, camera). Before
   * this, both toolbars were on screen together, which is exactly the
   * redundant navigation the interface reconstruction removes. The body
   * flag lets the in-scene navigator (mounted in another lazy layer) follow
   * the same owner without importing this component.
   */
  useEffect(() => {
    document.body.dataset.leluImmersive = homeStore.immersive ? "true" : "false";
    return () => {
      delete document.body.dataset.leluImmersive;
    };
  }, [homeStore.immersive]);
  const [homeSheet, setHomeSheet] = useState<HomeSheet>(null);
  // On a phone, when chat (or a window) owns the screen, Home is not rendered
  // at all — it is not hidden under the conversation.
  const showHome = !state.minimized && state.activePanel === "none" && !sceneIsV2 && !systemEnvironmentActive && !homeStore.immersive && !surface.chatOwnsScreen && !surface.workspaceOwnsScreen;
  const universeOpen = useUniverseOpen();
  useChatWindowMemory();
  /* The Chat Universe (734 KB) is not mounted until the first open request —
     it was loading right after first paint even though nothing showed it.
     The first `lelu-open-universe` event (or any other owner setting open)
     mounts it; a draft that rides on that first event is held for it. */
  const [universeMounted, setUniverseMounted] = useState(false);
  const universeMountedRef = useRef(universeMounted);
  universeMountedRef.current = universeMounted;
  useEffect(() => {
    if (universeOpen) setUniverseMounted(true);
  }, [universeOpen]);
  useEffect(() => {
    const onFirstOpen = (event: Event) => {
      if (universeMountedRef.current) return;
      const draft = (event as CustomEvent<{ draft?: string } | null>).detail?.draft;
      if (typeof draft === "string" && draft.trim()) stashUniverseDraft(draft.slice(0, 2000));
      setUniverseOpen(true);
      setUniverseMounted(true);
    };
    window.addEventListener(OPEN_UNIVERSE_EVENT, onFirstOpen);
    return () => window.removeEventListener(OPEN_UNIVERSE_EVENT, onFirstOpen);
  }, []);
  const ogExperience = useSyncExternalStore(subscribeExperience, currentExperience, currentExperience) === "og";
  const narrowScreen = typeof window !== "undefined" && window.innerWidth <= 720;
  /*
   * THE DIAL IS NEVER UNMOUNTED.
   *
   * Navigation used to be withdrawn — first a second floating radial, then
   * the whole spatial bar — whenever another surface took the screen:
   * inside the immersive Cosmos, behind a phone window, behind the Universe
   * drawer. That is exactly how a person ends up trapped in a world with no
   * way home. The dial now collapses instead: the utility row steps aside
   * and the one circular launcher stays at the bottom right, clear of the
   * safe area, in every one of those states.
   *
   * A conversation that owns the phone screen keeps the dial too — but in
   * the reserved slot its own header holds (`data-lelu-nav-slot`), at the top
   * of the screen, not over the composer, the microphone, the send control or
   * the keyboard. Same component, same registry, one navigation.
   */
  // The Chat Universe and its chat windows cover the bar (z 480 over 260) on EVERY screen size, so while
  // they are open the dial lives in their header slot there too (measured: on a 1440 px desktop the dial
  // could not be reached inside a conversation, so there was no way back to the primary Cosmos).
  /*
   * THE DIAL HAS A SEAT, OR THE CORNER.
   *
   * On a phone every conversation keeps 44 px free in its own bar, and the dial sits in the one belonging to
   * the window in front (SpatialNav picks it, and goes to the corner when that window is swiped away). An
   * application window keeps no such seat, so a dial put into its header would cover its controls: with
   * several of those and no conversation, the dial stays in its corner. A conversation is never counted as
   * crowding: sending the dial to the corner then put it on top of Send (measured on a 390×844 phone with
   * two conversations open, one of them swiped out of sight).
   */
  const shownWindows = Object.entries(state.modules).filter(([, m]) => m.presentation === "inline" || m.presentation === "expanded");
  const openModuleWindows = shownWindows.some(([id]) => id.startsWith("chat:")) ? 0 : shownWindows.length;
  // A window that was put away is not on screen: its chat box, and the dial in the middle, come back.
  const putAway = state.modules[state.activePanel]?.presentation === "minimized";
  // A phone lying on its side is a phone (the same rule the windows are laid out by).
  const phoneScreen = typeof window !== "undefined" && isCompact({ width: window.innerWidth, height: window.innerHeight });
  const phoneMultiWindow = phoneScreen && openModuleWindows > 1;
  const navSlotMode = universeOpen || (phoneScreen && (surface.chatOwnsScreen || surface.workspaceOwnsScreen) && !phoneMultiWindow);
  // In the Cosmos the dial stays at the bottom centre, under the core chat box (owner: "the dial menu at
  // the bottom"); the old utility row is gone, so the bar is the dial alone.
  const dialOnly =
    surface.workspaceOwnsScreen ||
    (universeOpen && narrowScreen) ||
    (state.activePanel !== "none" && !putAway && typeof window !== "undefined" && window.innerWidth < 720);

  /*
   * Workspace activity is event-driven. Opening Chat or Avatar must not
   * force the workspace surface open; only real agent/tool activity may
   * reveal it through WorkspaceEngine.autoShow().
   */
  /*
   * CHAT WINDOWS — the Universe's open chats are module windows rendered by
   * the ONE host (GenesisModuleHost). Their ids are per conversation, so
   * they are resolved here rather than in the static renderer map; the
   * window itself is GenesisWindowFrame's body, so there is no second
   * window system and no second title bar.
   */
  const resolveModule = useCallback(
    (id: string) => {
      const artifactId = artifactIdOf(id);
      if (artifactId) {
        return ({ onClose }: { onClose: () => void }) => (
          <Suspense fallback={null}>
            <StudioArtifactWindow artifactId={artifactId} onClose={onClose} />
          </Suspense>
        );
      }
      if (id.startsWith(ATELIER_WINDOW_PREFIX)) {
        const projectId = id.slice(ATELIER_WINDOW_PREFIX.length);
        return ({ onClose }: { onClose: () => void }) => (
          <Suspense fallback={null}>
            <AtelierWindow projectId={projectId} onClose={onClose} />
          </Suspense>
        );
      }
      /*
       * H1.1 — INDEPENDENT BROWSER WINDOWS.
       *
       * `browser` is the default session with its historical id, so
       * nothing that already opens it moves. `browser:<instanceId>` is
       * a separate session: its own tab set, its own url, its own
       * history. The window frame, the host and the title bar are the
       * SAME ones — this adds sessions, not a second window system.
       */
      const browserInstanceId = browserInstanceIdOf(id);
      if (browserInstanceId) {
        return ({ onClose }: { onClose: () => void }) => (
          <Suspense fallback={<WindowOpening />}>
            <GenesisBrowserPanel instanceId={browserInstanceId} onClose={onClose} />
          </Suspense>
        );
      }
      const conversationId = conversationIdOf(id);
      if (!conversationId) return undefined;
      return ({ onClose }: { onClose: () => void }) => (
        <Suspense fallback={<WindowOpening />}>
          <UniverseChatWindow conversationId={conversationId} onClose={onClose} />
        </Suspense>
      );
    },
    [],
  );
  // A conversation is what gets opened most: fetched once everything on screen has settled (about 20 kB).
  useEffect(() => {
    const timer = window.setTimeout(() => void loadChatWindow().catch(() => {}), 6000);
    return () => window.clearTimeout(timer);
  }, []);
  const labelForModule = useCallback(
    (id: string) => {
      const artifactId = artifactIdOf(id);
      if (artifactId) return cachedStudioStore?.getInstance().get(artifactId)?.title ?? "Artifact";
      if (id.startsWith(ATELIER_WINDOW_PREFIX)) return cachedAtelierStore?.getInstance().get(id.slice(ATELIER_WINDOW_PREFIX.length))?.title ?? "Atelier";
      const conversationId = conversationIdOf(id);
      if (!conversationId) return browserWindowLabel(id);
      return state.conversations.find((c) => c.id === conversationId)?.title ?? "Chat";
    },
    [state.conversations],
  );

  return (
    <div
      data-workspace="genesis-unified"
      // The measurement root. Every panel, the dock, the composer and the
      // notification layer size themselves from THIS element rather than
      // from window.innerWidth, so the interface fits the space it is
      // actually given — inside the Freebuff workspace that is smaller
      // than the window, which is why panels were being clipped.
      ref={attachWorkspaceRoot}
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        /* The unified interface paints ABOVE whatever scene the router
           mounted below it. Scene separation is pure mounting — no
           z-index; isolation keeps the chrome's internal z-indexes
           inside this layer. */
        isolation: "isolate",
      }}
    >
      {/* Asked once, BEFORE the conversation starts — not inside the chat
          branch, which only renders after the user has already opened chat.
          Renders nothing when already signed in or already answered. */}
      <LeluSignInGate />

      {/*
       * THE ONE GENESIS ENVIRONMENT — the canonical LÉLU surface. Mounted
       * above the workspace router, so this exact component (and its chat,
       * dock, side panel and module host) is the SAME interface inside
       * Genesis v1, LÉLU System, Gen V2, Earth Core and Cosmos.
       */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          animation: "lelu-environment-enter 0.38s ease",
        }}
      >
          <PerformanceModeBridge />
          <ExperienceLanding />
          {/*
           * The active theme's palette on <html>, for every window open over the Cosmos. Mounted for the
           * whole session (unlike the theme's own drawn layer below, which steps aside when a surface owns
           * the screen), so switching the theme updates the windows already on screen.
           */}
          {dockStage >= 2 ? <Suspense fallback={null}><ThemeVars /></Suspense> : null}
          {/* The generative environment in force: one document drives every surface (Mission 47.1). */}
          <EnvironmentRuntime />
          {/* The Cosmos's theme (the world engine's active world), behind the landing; none = primary Cosmos. */}
          {dockStage >= 2 && !sceneIsV2 && !systemEnvironmentActive && !surface.chatOwnsScreen && !surface.workspaceOwnsScreen ? (
            <Suspense fallback={null}><CosmosTheme /></Suspense>
          ) : null}
          {/* The first screen: the primary Cosmos with one chat box rising from her core. */}
          {!ogExperience && homeStore.immersive && (state.activePanel === "none" || openModuleIds.length > 0) && !sceneIsV2 && !systemEnvironmentActive ? (
            <>
              {/* The chat engine stays mounted while a module owns the screen
                  or is minimized, so an in-flight turn is never unmounted by
                  opening a panel. It is hidden, not destroyed. Any window on
                  screen counts, however it was opened: the box floats above
                  windows and covered a chat's own composer and the yes/no
                  she asks for inside it. */}
              <CoreChat hidden={(state.activePanel !== "none" && !putAway) || shownWindows.length > 0 || universeOpen || surface.chatOwnsScreen || surface.workspaceOwnsScreen} />
              {state.activePanel === "none" && !universeOpen && !surface.chatOwnsScreen && !surface.workspaceOwnsScreen ? <CosmosWorkspace /> : null}
            </>
          ) : null}
          {showHome ? (
            <Suspense fallback={null}>
              <CosmosHome
                onOpenLibrary={(group) => setHomeSheet({ kind: "library", group })}
                onOpenWindows={() => setHomeSheet({ kind: "windows" })}
              />
            </Suspense>
          ) : null}

          {/* Live tool activity is rendered by GenesisChat's execution
              timeline. There is no second workspace/activity surface. */}

          {/* The ambient visual layer behind the primary environment — fed
              by the same real agent events through VisualBridge. */}
          {sceneIsV2 || systemEnvironmentActive || surface.chatOwnsScreen || showHome ? null : <VisualInterface />}

          {/* Top chrome: expand chip (when minimized) + command palette +
              fullscreen. The palette and fullscreen stay usable in both
              states. */}
          {/* Exactly one palette is mounted at a time. On Home and when chat owns
              the phone the top chrome (and its palette) is not rendered, so the
              dock's Search and the chat menu's "Command palette" — both of
              which send ⌘K — reached no listener and did nothing (Mission 3.7). */}
          {/* The palette and its ⌘K listener mount with the interface, not at idle
              dock stage 2: idle callbacks starve while the first frames are busy,
              which left the palette pill off screen until 11.9 s on a cold load. */}
          {surface.chatOwnsScreen || showHome ? (<Suspense fallback={null}><GenesisCommandPalette trigger={false} /></Suspense>) : null}
          {surface.chatOwnsScreen || showHome ? null : (
          <div
            style={{
              position: "absolute",
              top: 16,
              left: 16,
              /* In Gen V2 the scene rail sits on the right — keep the
                 palette/fullscreen controls clear of it. */
              right: sceneIsV2 ? 96 : 16,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 10,
              pointerEvents: "none",
              zIndex: 24,
            }}
          >
            {state.minimized ? (
              <button
                type="button"
                onClick={expand}
                title="Expand Genesis"
                aria-label="Expand Genesis"
                style={{
                  pointerEvents: "auto",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  background: `rgba(8, 16, 38, ${0.72 + interfaceActivity * 0.12})`,
                  border: `1px solid ${evolutionColor}${Math.round((0.24 + interfaceActivity * 0.32) * 255).toString(16).padStart(2, "0")}`,
                  borderRadius: genesisTheme.radius.pill,
                  padding: "8px 14px",
                  color: "white",
                  backdropFilter: genesisTheme.glass.blurSoft,
                  cursor: "pointer",
                  boxShadow: genesisTheme.elevation.chrome.boxShadow,
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 999,
                    background: evolutionColor,
                    boxShadow: `0 0 ${6 + pulse * 8}px ${evolutionColor}`,
                    transform: `scale(${0.8 + pulse * 0.45})`,
                  }}
                />
                <strong style={{ fontSize: 12 }}>Genesis</strong>
                <span style={{ opacity: 0.6, fontSize: 11 }}>＋</span>
              </button>
            ) : null}

            {/* The System environment owns its top navigation bar, so the
                global top-right controls stay in the v1/v2 scenes only. */}
            {systemEnvironmentActive ? null : (
              // marginLeft:auto keeps these at the top RIGHT. As the row's only
              // child (when not minimized) they otherwise sat top-left, under
              // the desktop dock rail.
              <div style={{ pointerEvents: "auto", display: "flex", gap: 8, alignItems: "center", marginLeft: "auto" }}>
                {state.minimized ? null : <GenesisMinimizeButton />}
                {/* Not gated on dockStage: the top-bar palette pill must be there at
                    first usable paint, even when early frames keep the main thread busy. */}
                <Suspense fallback={null}><GenesisCommandPalette /></Suspense>
                <GenesisFullscreenButton />
              </div>
            )}
          </div>
          )}
        </div>

      {/* Multi-Chat tab bar — visible while the dialogue surface is open so
          the user can switch between isolated conversations without losing
          state. It floats above the dialogue overlay (higher z-index). */}
      {/* The old browser-style chat tab strip is gone: the Chat Universe lists and switches chats. */}

      {/* Explorer cards — autonomous LÉLU discoveries as small floating cards */}


      {/* Chat is the PERSISTENT core of the unified UI: it is shown while
          chat or any environment module is open, so the main UI never
          disappears when LÉLU is working. Closing it (going Home) HIDES it
          rather than unmounting it: a reply still streaming belongs to the
          mounted chat that sent it, and unmounting mid-turn left the
          reopened chat with no Stop control, no streamed text and a turn
          queue that no longer knew the turn was running. Its own boundary logs
          a render error and offers to reopen the conversation.

          It also stays mounted while the Cosmos is MINIMISED. `state.minimized`
          hides the scene, not the interface: the core chat box keeps its
          composer on screen and every composer sends through this engine, the
          event's only handler. Unmounting it there made every send from a
          minimised scene vanish with the draft already cleared — measured in
          H1.23, and now reported to the composer instead of lost. */}
      <ChatErrorBoundary onLeave={handleExitChat}>
        {/* Send engine only — draws nothing. The Chat Universe is the chat. */}
        {dockStage >= 1 ? (
          <Suspense fallback={null}>
            <GenesisChat hidden />
          </Suspense>
        ) : null}
      </ChatErrorBoundary>

      {/* The Universe is the workspace. Looking at the Cosmos is not the
          workspace: entering it (CosmosObjectsDock) closes the Universe's
          open flag and leaving restores it, and a closed Universe renders
          nothing — so nothing is drawn over the scene. It stays mounted
          because its open event is the one way back to the conversation
          from inside the Cosmos (the interfaces' "Talk to LÉLU", Home's
          draft hand-off); unmounting it here dropped that event. */}
      {universeMounted ? (
        <Suspense fallback={null}>
          <ChatUniverse />
        </Suspense>
      ) : null}
      {/* A chat-created object is revealed in the live Genesis world: closing
          chat lands on the world framed on it instead of the home dashboard. */}
      <SpatialRevealBridge />
      {/* The door into the Cosmos, and the camera controls once inside. */}
      <CosmosObjectsDock />
      
      {/* THE NAVIGATION: one dial at the bottom centre, collapsed to itself
          wherever another surface owns the room. Never a second menu, never
          a horizontal row of destinations. */}
      {state.minimized ? null : (
        <SpatialNav
          sheet={homeSheet}
          setSheet={setHomeSheet}
          dialOnly={dialOnly}
          slotMode={navSlotMode}
          onHoldVoice={handleCoreHoldVoice}
          selfExploration={state.selfExplorationEnabled}
          onToggleSelfExploration={() => setSelfExploration(!state.selfExplorationEnabled)}
        />
      )}

      {/* Unified module host — inline / expanded / minimized windows for
          the SAME module instances (one runtime each). Mounted in every
          scene so tools remain part of the canonical chat surface. */}
      {/* The active layout's design language reaches every window from here. */}
      <CosmosLanguageRuntime />
      {dockStage >= 1 ? (
        <Suspense fallback={null}>
          <GenesisModuleHost renderers={MODULE_RENDERERS} resolve={resolveModule} labelFor={labelForModule} />
        </Suspense>
      ) : null}

      {/* Interface orchestration: the live bridge LÉLU's interface.* tools
          act through, the consent bar where the user approves or rejects
          her proposals, and the outlines that preview new window layouts. */}
      {dockStage >= 3 ? (
        <Suspense fallback={null}>
          <InterfaceRuntime windowIds={MODULE_WINDOW_IDS} labelOf={moduleLabel} />
        </Suspense>
      ) : null}
      {dockStage >= 2 ? (
        <Suspense fallback={null}>
          <PresenceVoice place="floating" />
        </Suspense>
      ) : null}
      {dockStage >= 4 ? (
        <Suspense fallback={null}>
          <InterfaceLayoutPreview />
        </Suspense>
      ) : null}
      {dockStage >= 5 ? (
        <GenesisErrorBoundary>
          <Suspense fallback={null}>
            <InterfaceConsentBar />
          </Suspense>
        </GenesisErrorBoundary>
      ) : null}

      {/* Full-page / special surfaces keep their dedicated mounts. */}
      {state.activePanel === "self-evolution" ? (
        <Suspense fallback={null}>
          <GenesisSelfEvolutionPanel />
        </Suspense>
      ) : null}

      {state.activePanel === "cosmos" ? (
        <Suspense fallback={null}>
          <GenesisCosmosPanel onClose={handleExitChat} />
        </Suspense>
      ) : null}

      {/* The controls for the creations travel with the world, not a panel:
          in the Cosmos a gown can be picked up and moved without opening a
          window first. Portalled to the body so the canvas never paints over
          it and a thumb press lands on a button. */}
      {dockStage >= 6 && !state.minimized && !surface.chatOwnsScreen && !surface.workspaceOwnsScreen ? (
        <Suspense fallback={null}>
          <CreativeObjectsDock />
        </Suspense>
      ) : null}

      {/* The live zodiac readout (rising sign, true positions, natal transits). It shows itself
          only while the camera is near the zodiac, or when asked for with "lelu-zodiac-open". */}
      {dockStage >= 7 && !state.minimized && !surface.chatOwnsScreen && !surface.workspaceOwnsScreen ? (
        <Suspense fallback={null}>
          <ZodiacTransitDock />
        </Suspense>
      ) : null}

      {/* H1.21E: one grounded offer to resume interrupted work. It renders
          nothing unless the continuity ledger holds an open item. */}
      <PreviousWorkRestore />

    </div>
  );
}

/** WP21.4: each experience's landing. Unified opens into the Cosmos; OG opens on the original dashboard Home. */
function ExperienceLanding() {
  const mode = useSyncExternalStore(subscribeExperience, currentExperience, currentExperience);
  useEffect(() => {
    HomeStoreForExperience.setImmersive(mode !== "og");
    document.documentElement.dataset.leluExperience = mode;
  }, [mode]);
  // In OG, the way back is always one tap away.
  return mode === "og" ? (
    <button type="button" className="og-back" data-og-back onClick={() => setExperienceMode("unified")} aria-label="Back to Unified Cosmos Chat">
      ← Unified Cosmos Chat
    </button>
  ) : null;
}
