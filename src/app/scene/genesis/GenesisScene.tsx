/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS SCENE — UNIFIED RUNTIME + WORKSPACE ROUTER
 *
 * ONE LÉLU runtime, many visual presentations:
 *
 *   GenesisCore            → the single cognition/memory/chat state
 *   GenesisInterface       → the ONE canonical chat + dock + module
 *                            surface, mounted ABOVE the scene switch
 *   GenesisWorkspaceRouter → swaps the visual scene underneath it:
 *       GENESIS v1   → the cosmic Genesis world (3D canvas + HUDs)
 *       LÉLU SYSTEM  → the internal living-system visualization
 *       GENESIS v2   → the Core Transformation Lab scene
 *
 * The interface is NOT a child of any scene: it stays mounted and
 * interactive while v1 / System / v2 swap below it, so the same chat,
 * the same conversation and the same LÉLU are available in every scene.
 * Scene isolation applies to the *visual workspaces only* — each scene
 * is mounted/unmounted as a whole; the shared interface above them
 * never unmounts.
 * ==========================================================
 */import PresenceBridge from "./presence/PresenceBridge";
import {
  lazy,
  memo,
  Suspense,
  Suspense as ReactSuspense,
} from "react";

import GenesisCore, {
  useGenesisState,
} from "./GenesisCore";

import GenesisErrorBoundary
  from "./GenesisErrorBoundary";


import { useSurface } from "./surface/useSurface";
import CoreHoldGesture from "./CoreHoldGesture";
import { suppressForceContextLoss } from "./suppressForceContextLoss";

import { useEffect, useRef, useState } from "react";

/*
 * When the world canvas is skipped (software renderer / no WebGL), the home
 * shows the still Earth + Core instead of an empty sky. The picture is also
 * the tap target: same centre, same Chat Universe toggle, no WebGL.
 */
import StillEarthCore from "./home/StillEarthCore";
import { useSceneMountLog }
  from "./useSceneMountLog";
import { sampleCosmosAtmosphere } from "./cosmos/CosmosAtmosphere";

import useVisual
  from "../../../core/visual/useVisual";

















import CosmosSkyBackdrop
  from "./CosmosSkyBackdrop";


import { useUniverseOpen }
  from "./chat/universe/universeOpen";

import CosmosObjectStore
  from "../../../core/cosmos/objects/CosmosObjectStore";
import { hasAssetParts }
  from "../../../core/cosmos/objects/CosmosH159Assets";

import { useSceneFrameloop, type Frameloop }
  from "./SceneFrameloop";

import { getSceneRenderBudget }
  from "./SceneRenderBudget";


import {
  CAPABILITY_RECHECK_MS,
  getSceneRenderManager,
  readRenderOverride,
  SOFTWARE_GL_RENDERER,
  useRenderManager,
  type CapabilityTrigger,
} from "./SceneRenderManager";


import { DPR_START, mobile }
  from "./qualityLimits";

import { sceneTestDisabled }
  from "./sceneTestMode";

import { useLeluRuntime }
  from "../../../core/runtime/useLeluRuntime";

import {
  getWebglCapability,
  probeWebglCapability,
  registerWebglContext,
  subscribeWebglCapability,
} from "../../../core/runtime/webglCapability";

import { IS_DEV }
  from "../../../core/env/buildEnv";

import { useCompositionCoversWorld, useCompositionOpen }
  from "./interfaces/useInterfaceCompositions";
import { warmBrainWhenIdle } from "./chat/brainLoader";

/**
 * True once the browser has had an idle slice after first paint.
 *
 * The AI bridges and the brain are not needed to draw the first frame, and
 * mounting them immediately had ~230 JS chunks (brain, tools, creative,
 * projects) fetching right after the shell painted, competing with the
 * Cosmos renderer for the phone's CPU and network. requestIdleCallback with a
 * short ceiling starts them as soon as the main thread is quiet, and no later
 * than the ceiling. A send before then waits for the brain (brainLoader) and
 * still runs; the first-screen controls render immediately.
 */
function useBridgeStage(total = 8, timeoutMs = 800): number {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let started = false;
    let count = 0;
    let timer = 0;
    let idleId: number | undefined;

    const scheduleNext = () => {
      if (cancelled || count >= total) return;
      const ric = (window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      }).requestIdleCallback;
      const run = () => {
        if (cancelled || count >= total) return;
        count += 1;
        setStage(count);
        scheduleNext();
      };
      if (typeof ric === "function") {
        idleId = ric(run, { timeout: 250 });
      } else {
        window.setTimeout(run, 0);
      }
    };

    const begin = () => {
      if (started || cancelled) return;
      started = true;
      window.clearTimeout(timer);
      window.removeEventListener("lelu:provider-ready", begin);
      // One bridge per idle callback: no burst after readiness.
      scheduleNext();
    };

    /*
     * Bridges statically import AIService and their event wiring is not needed
     * for the first paint or provider init. Mount them one per idle slice when
     * the brain reports PROVIDER_READY (or the fallback ceiling) so they do not
     * pull brain code into the boot-critical CPU window. A send before that
     * still loads the brain through brainLoader and works.
     */
    window.addEventListener("lelu:provider-ready", begin, { once: true });
    timer = window.setTimeout(begin, timeoutMs + 6000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("lelu:provider-ready", begin);
      if (idleId !== undefined) {
        (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleId);
      }
    };
  }, [total, timeoutMs]);
  return stage;
}



/**
 * Heavy workspace scenes are code-split so the initial GEN V1 core
 * (chat + cognition + memory + the v1 canvas) loads without pulling in
 * the entire v2 lab, the living-system environment, or the cosmos map
 * until the user actually switches into them.
 */
// Eagle Eye pulls the architecture map and self-diagnostics, which statically
// import the whole AI brain (AIService, router, cognition, tools, studio, creative,
// acquisition). Loaded after the shell is up, not before the first paint.
const EagleEyeOverlay = lazy(() => import("./eagleEye/EagleEyeOverlay"));
// The 3D renderer (react-three-fiber + three, ~40% of the boot vendor chunk) loads
// after the shell paints. Everything that calls an r3f hook is lazy for the same
// reason; they share one chunk and mount inside the canvas's own <Suspense>.
const Canvas = lazy(() => import("./render/r3fCanvas").then((m) => ({ default: m.Canvas })));
const SceneResourceDisposer = lazy(() => import("./SceneResourceDisposer"));
const SceneFrameGovernor = lazy(() => import("./SceneFrameGovernor"));
const AdaptiveQuality = lazy(() => import("./AdaptiveQuality"));
const RenderContextGuard = lazy(() => import("./render/RenderContextGuard"));
const GenesisLab = lazy(() => import("./GenesisLab"));
const LivingSystemUI = lazy(() => import("./LivingSystemUI"));
const CosmosOverview = lazy(() => import("./cosmos/CosmosOverview"));

/*
 * The interface, the 3D world's contents, her companion figure and the
 * spatial rail are four separate downloads, not part of the boot byte bill.
 *
 * Measured with scripts/map-static-graph.mjs (--impact): importing them
 * statically kept 1.35 MB of source on the cold-boot graph — the chat and its
 * markdown/timeline stack (GenesisChat), the world's renderer (planets,
 * cosmic field, portals), her body/rig/clips, and the Cosmos portal rail —
 * for a landing screen that can paint from the DOM sky alone. Each is still
 * mounted at exactly the same place in the tree, with the same props and the
 * same lifetime; only the moment its code is *fetched* moves, from "before
 * the first pixel" to "right after the shell is up". A Suspense boundary of
 * `null` means the frame that appears is the Cosmos, not a spinner.
 *
 * Names are preserved deliberately: these are the same components, loaded
 * later, so every mount point, test and invariant that names them is
 * unchanged.
 */
const GenesisInterface = lazy(() => import("./GenesisInterface"));
const GenesisController = lazy(() => import("./GenesisController"));
const LeluCompanion = lazy(() => import("./avatar/LeluCompanion"));
const SpatialExperience = lazy(() => import("../spatial/SpatialExperience"));

/*
 * The intelligence wiring is a download of its own.
 *
 * These five components are the app's connection to AIService, the agent event
 * bus and the voice engine. Measured with scripts/map-static-graph.mjs, the
 * import of ONE of them (DeepLinkIntake) was the whole reason the entire
 * intelligence tower — AIService, AIRuntime, AIRouter, the tool dispatcher and
 * every provider behind it, ~1.6 MB of source and the largest single block of
 * requests on the boot path — was fetched before the Cosmos could appear.
 *
 * They are unchanged, mounted in the same place, with the same lifetime and
 * the same effects; they simply arrive one chunk after the shell instead of
 * before it. Nothing here is a "deferred feature": each one subscribes to
 * events that only exist once a user acts, and the first frame is the landing
 * screen, not a chat turn.
 */
const GenesisBridge = lazy(() => import("./GenesisBridge"));
const ProactiveBridge = lazy(() => import("./ProactiveBridge"));
const VoiceBridge = lazy(() => import("./VoiceBridge"));
const LivekitVoiceDock = lazy(() => import("./LivekitVoiceDock"));
const WorkspaceBridge = lazy(() => import("./WorkspaceBridge"));
const DeepLinkIntake = lazy(() => import("./DeepLinkIntake"));
const VisualBridge = lazy(() => import("./VisualBridge"));
const GenesisSurfaceController = lazy(() => import("./GenesisSurfaceController"));
const GenesisNotificationCenter = lazy(() => import("./GenesisNotificationCenter"));
const EngineTick = lazy(() => import("./EngineTick"));
/* Mission 17: the interface launcher, standalone deep links and the
   continuous composition view. Its own chunk; the composition view inside
   it is a further chunk fetched only when a composition opens. */
const InterfaceShell = lazy(() => import("./interfaces/InterfaceShell"));

/*
 * The readiness dashboard is an INTERNAL surface: it exists so "the app is
 * loaded" and "LÉLU is operational" can be told apart, and it is rendered
 * only for `?diagnostics`, so it costs nothing on a normal load — its chunk
 * is never fetched and it cannot clutter the Cosmos.
 */
const ReadinessDashboard = lazy(() => import("./runtime/ReadinessDashboard"));
const DIAGNOSTICS_OPEN =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).has("diagnostics");

/** Minimal full-screen fallback shown while a code-split scene loads. */
function SceneLoadingFallback() {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#020617",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "rgba(148, 163, 184, 0.6)",
        fontFamily: "monospace",
        fontSize: 12,
        letterSpacing: "0.1em",
      }}
    >
      LÉLU · INITIALIZING
    </div>
  );
}


/**
 * Whether this viewport is narrow enough that an open conversation covers
 * the world.
 *
 * It was read as `window.innerWidth` during render, which is only as fresh
 * as the last render of this component — so a phone rotating, or a desktop
 * window narrowed, kept the old answer. This subscribes to the events that
 * actually change it.
 */
function useNarrowScreen(maxWidth = 720): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= maxWidth,
  );
  useEffect(() => {
    const read = () => setNarrow(window.innerWidth <= maxWidth);
    read();
    window.addEventListener("resize", read);
    window.visualViewport?.addEventListener("resize", read);
    return () => {
      window.removeEventListener("resize", read);
      window.visualViewport?.removeEventListener("resize", read);
    };
  }, [maxWidth]);
  return narrow;
}

/**
 * PAGE 1 — Gen V1 workspace: the 3D cosmic cosmos is the visual
 * environment. Eagle Eye Earth is available as a module panel that
 * opens on demand via dock, chat commands, or the command palette.
 * It does NOT fill the viewport by default.
 */
/**
 * Compact HUD that shows the current cosmos atmosphere phase so the user
 * can SEE the lifecycle transitions happening in real time.
 */
function CosmosPhaseHUD() {
  const [phase, setPhase] = useState(() => sampleCosmosAtmosphere(0));
  const shownRef = useRef(phase);
  /*
   * The readout is SCENE chrome, and a phone has room for one thing at the
   * bottom of the world.
   *
   * Lifted above the navigation it landed on the dashboard's activity card
   * (measured at 390×844: the card's lower text and the HUD occupied the same
   * rows), and the card is what a person reads — it names what she is doing,
   * while this repeats the atmosphere number. So on a phone it is drawn where
   * the scene IS the screen, the immersive Cosmos, and it stops sampling (and
   * repainting) while the workspace is in front.
   */
  const narrow = useNarrowScreen(719);
  // Phones keep this readout hidden: it sits behind the composer/mic bar in
  // the landing view, and the compact phone chrome has no clear row for it.
  const shown = !narrow;

  useEffect(() => {
    if (!shown) return;
    let raf = 0;
    let sampledAt = 0;
    const tick = () => {
      // A text HUD needs a few updates a second, not one per animation
      // frame — and only when what it shows (phase name, whole percent of
      // progress, the two values it prints to 2 places) has changed.
      const now = performance.now();
      if (now - sampledAt < 250) {
        raf = requestAnimationFrame(tick);
        return;
      }
      sampledAt = now;
      const next = sampleCosmosAtmosphere(now / 1000);
      const prev = shownRef.current;
      const same =
        prev.phase === next.phase &&
        Math.round(prev.progress * 100) === Math.round(next.progress * 100) &&
        prev.sunset.toFixed(2) === next.sunset.toFixed(2) &&
        prev.static.toFixed(2) === next.static.toFixed(2);
      if (!same) {
        shownRef.current = next;
        setPhase(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shown]);

  const phaseLabel = phase.phase
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const phaseColors: Record<string, string> = {
    "deep-black-space": "#4a5568",
    "core-colors": "#38bdf8",
    sunset: "#f97316",
    static: "#cbd5e1",
    storm: "#a855f7",
    hurricane: "#f472b6",
    dissipation: "#64748b",
    rainbow: "#f43f5e",
  };

  return (
    <div
      className="lelu-phase-hud"
      data-shown={shown ? "true" : "false"}
      style={{
        position: "fixed",
        /* Bottom-left (see .lelu-phase-hud): top-left belongs to the dock
           rail and the Genesis chip, which this readout used to cover. */
        zIndex: 2,
        pointerEvents: "none",
        display: shown ? "flex" : "none",
        flexDirection: "column",
        gap: 4,
        fontFamily: "monospace",
      }}
    >
      <div
        style={{
          fontSize: 9,
          letterSpacing: "0.15em",
          color: "rgba(148, 163, 184, 0.5)",
          textTransform: "uppercase",
        }}
      >
        Atmosphere
      </div>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: phaseColors[phase.phase] ?? "#e2e8f0",
          textShadow: `0 0 8px ${phaseColors[phase.phase] ?? "#94a3b8"}40`,
          letterSpacing: "0.08em",
        }}
      >
        {phaseLabel}
      </div>
      {/* Progress bar through the current phase */}
      <div
        style={{
          width: 120,
          height: 2,
          background: "rgba(30, 41, 59, 0.8)",
          borderRadius: 1,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${Math.round(phase.progress * 100)}%`,
            height: "100%",
            background: phaseColors[phase.phase] ?? "#94a3b8",
            borderRadius: 1,
            transition: "width 0.1s linear",
          }}
        />
      </div>
      {/* Key atmospheric values */}
      <div
        style={{
          fontSize: 8,
          color: "rgba(100, 116, 139, 0.6)",
          display: "flex",
          gap: 8,
          marginTop: 2,
        }}
      >
        {phase.sunset > 0.05 && (
          <span style={{ color: "#f97316" }}>
            sunset {phase.sunset.toFixed(2)}
          </span>
        )}
        {phase.static > 0.05 && (
          <span style={{ color: "#94a3b8" }}>
            static {phase.static.toFixed(2)}
          </span>
        )}
        {phase.storm > 0.05 && (
          <span style={{ color: "#a855f7" }}>
            storm {phase.storm.toFixed(2)}
          </span>
        )}
        {phase.hurricane > 0.05 && (
          <span style={{ color: "#f472b6" }}>
            hurricane {phase.hurricane.toFixed(2)}
          </span>
        )}
        {phase.rainbow > 0.05 && (
          <span style={{ color: "#f43f5e" }}>
            rainbow {phase.rainbow.toFixed(2)}
          </span>
        )}
        {phase.lightning > 0.05 && (
          <span style={{ color: "#bfdbfe" }}>
            ⚡ {phase.lightning.toFixed(2)}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Memoised, like EngineTick, and for the same reason.
 *
 * The router above calls useGenesis(), so it re-renders on every state
 * change — including every streamed token — and rebuilds each child
 * element beneath it. The scene's own consumers read the stable scene
 * context and so are not re-rendered BY context, but they were still
 * being re-rendered by their parent. This takes no props, so once
 * memoised a parent re-render stops here.
 *
 * It is not a correctness guard: everything inside that must follow
 * live state reads it from the scene context's getters or subscribes
 * for itself. Blocking a prop-less re-render therefore removes work,
 * not updates.
 */
/**
 * The part of capability that CANNOT change while the page is open: which
 * renderer exists, and whether WebGL does at all. Read from the LIVE world
 * canvas (registered in onCreated) — this file creates no probe context.
 */

/**
 * The part of capability a resize or a rotation CAN change.
 *
 * `narrow` is a measurement of the surface, `mobile` a hint, `saveData` the
 * user's own request — and all three are re-read here rather than remembered
 * from mount.
 */
function readCapabilityView(): { narrow: boolean; mobile: boolean; saveData: boolean; lowEndCpu: boolean } {
  const nav = navigator as unknown as { hardwareConcurrency?: number; deviceMemory?: number };
  return {
    // CPU and memory are evidence too (owner: fit the device, GPU or CPU): few threads or little memory
    // caps the world at "balanced"; measured frame rate decides the rest.
    lowEndCpu: (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2,
    narrow: window.innerWidth <= 720,
    mobile,
    saveData: Boolean(
      (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData,
    ),
  };
}

const GenesisV1Workspace = memo(function GenesisV1Workspace() {
  useSceneMountLog("GenesisV1Workspace");
  // The Eagle Eye overlay (architecture map, aspects, activity) is not part of
  // the first frame. Mount it one idle slice after provider-ready.
  const overlayReady = useBridgeStage(1, 400);
  // The budget's own decision, before anything may override it. Kept in its
  // own binding so the <Canvas> prop stays derived from the budget hook
  // (see tests/cosmos-chat-experience.test.tsx) instead of a literal.
  const budgetedFrameloop = useSceneFrameloop();
  /*
   * The quality profile the RENDER MANAGER settled on for this device:
   * "full", "balanced" (same world, fewer paints) or "light" (no
   * continuous WebGL; the DOM cosmos carries it). It is evidence about the
   * device and about the frame rate actually measured — not a guess from
   * the user agent.
   */
  const renderState = useRenderManager();
  const profile = renderState.profile;
  /*
   * A "light" arrived at by MEASUREMENT is a statement about SPEED, not about
   * ability: the device did paint frames, there were simply too few of them.
   * A "light" arrived at by CAPABILITY — a software rasteriser, no WebGL, the
   * user's Save-Data — is a statement about ability, and it is the only one
   * that may leave the canvas empty. The difference decides whether the world
   * is animated, painted on demand, or not painted at all.
   */
  const measuredLight = profile === "light" && renderState.reason === "measurement:slow";
  /*
   * The Cosmos and her 3D body are two WebGL contexts drawing the same
   * device's worth of frames at once. When a conversation is open over the
   * world on a phone-sized screen, the world is behind an opaque sheet:
   * paying for it is pure loss, and on a software renderer it is what made
   * both of them stutter. The canvas keeps its scene, camera and state and
   * simply stops painting until the conversation closes — the last frame
   * stays behind the sheet, and the Cosmos is redrawn the moment it can be
   * seen again. Desktop is untouched: windows float clear of the world.
   */
  const universeOpen = useUniverseOpen();
  const narrowScreen = useNarrowScreen();
  const worldCovered = universeOpen && narrowScreen;
  /*
   * A SOFTWARE renderer cannot draw this world at any interactive rate.
   *
   * Measured at 384x661 with the world mounted: 0-1 fps, 158 draw calls,
   * 218k triangles — and the whole interface drags behind it, because every
   * repaint waits on a rasteriser with no GPU. The DOM sky in
   * CosmosSkyBackdrop was built for precisely this failure (“No WebGL, no
   * GLSL, no GPU — this layer cannot fail to render”), so on a software
   * renderer the canvas is simply not painted: the atmosphere, the phase
   * HUD, the Core's state and every panel keep working, and the interface
   * runs at the browser's own frame rate instead of the rasteriser's.
   *
   * Detected from the GL driver string, never guessed from the user agent:
   * a machine with a real GPU keeps the world exactly as it is.
   */
  /*
   * A measurement affordance, development only.
   *
   * The software-renderer guard below deliberately refuses to paint the
   * world, which is right for a person on llvmpipe and useless for an
   * instrument: in a container with no GPU every run would measure the
   * guard, not the scene, and would do so identically before and after any
   * fix. `?perf-world` lets the harness drive the real scene path on this
   * machine. It is stripped from production builds (IS_DEV is inlined to
   * false) and cannot be reached by a link.
   */
  const perfWorld =
    IS_DEV &&
    typeof window !== "undefined" &&
    window.location.search.includes("perf-world");

  const [softwareGL, setSoftwareGL] = useState(() => {
    /*
     * Ask once, with a 1x1 context that is released immediately, BEFORE the
     * full-size world canvas can exist. Without this the scene only learned
     * its renderer from the live canvas it had already sized: on SwiftShader
     * that dead canvas cost seconds of main-thread time before the profile
     * could refuse to paint it (measured 2026-12-31: ~5 s at 390x844).
     */
    const capability = getWebglCapability() ?? probeWebglCapability();
    return !capability.webgl || Boolean(capability.renderer && SOFTWARE_GL_RENDERER.test(capability.renderer));
  });
  /*
   * A software rasteriser gets no continuous frames — but when the person
   * places real H1-59 objects (pendant, vest) in the Cosmos, that cosmos must
   * still be drawn. The canvas then paints ON DEMAND (one frame per change,
   * camera move or resize), so the objects are visible without paying for a
   * 60 fps loop on a rasteriser.
   */
  const [assetObjects, setAssetObjects] = useState(0);
  useEffect(() => {
    try {
      const store = CosmosObjectStore.getInstance();
      const read = () => setAssetObjects(store.list().filter((o) => o.visible && hasAssetParts(o)).length);
      read();
      return store.subscribe(read);
    } catch {
      return () => {};
    }
  }, []);

  /*
   * CAPABILITY IS EVIDENCE, AND EVIDENCE HAS A LIFETIME.
   *
   * This probe used to run once, on mount, and its answer was never
   * revisited. `narrow` was whatever the window happened to be at that
   * instant, so rotating a phone left the asset budget of the old
   * orientation in place — and a profile demoted by MEASUREMENT could never
   * come back, because a canvas that is not painting emits no frames, so the
   * very act of giving up removed every future sample that could have
   * justified trying again. On a machine with a real GPU whose frames are
   * simply slow (a VM, a remote session, a thermally throttled laptop) that
   * was permanent: the Cosmos stopped painting for the life of the tab, from
   * one transient dip.
   *
   * So the probe is split in two:
   *
   *   EVIDENCE  the renderer string and whether WebGL exists. Neither can
   *             change by resizing a window, so it is read ONCE, from one
   *             throwaway context that is released immediately.
   *   SURFACE   `narrow`, which IS a measurement of the viewport. It is
   *             re-read when the viewport or the orientation changes, at most
   *             once per CAPABILITY_RECHECK_MS: a drag fires resize dozens of
   *             times and a capability decision does not need recomputing per
   *             event.
   *
   * Both go through the ONE manager call, which ignores a reassessment whose
   * evidence is unchanged — so holding a window still is a no-op and the
   * profile cannot oscillate (see SceneRenderManager.reassessCapability).
   */
  useEffect(() => {
    const manager = getSceneRenderManager();
    let mounted = true;
    let assessed = false;

    const run = (evidence: { renderer: string; webgl: boolean }) => {
      if (!mounted) return;
      if (!evidence.webgl || SOFTWARE_GL_RENDERER.test(evidence.renderer)) {
        setSoftwareGL(true);
      }
      const assess = (trigger: CapabilityTrigger) =>
        manager.reassessCapability({ ...evidence, ...readCapabilityView() }, trigger);

      assess("mount");
      assessed = true;

      /*
       * An EXPLICIT request to keep GPU rendering on, from configuration —
       * never from a browser heuristic. `?perf-world` is the harness flag;
       * `?render=gpu` is the operator's, for a machine whose GPU is real and
       * whose frames are slow. Either way the manager refuses when there is no
       * GPU to paint with, and a lost context still suspends through the
       * budget, so an override cannot hide a broken canvas.
       */
      const requested =
        readRenderOverride(window.location.search) ??
        (perfWorld
          ? {
              profile: "full" as const,
              reason: "development ?perf-world measurement flag",
              source: "url:perf-world",
            }
          : null);
      if (requested && !manager.setOverride(requested)) {
        console.warn(
          `[lélu] render override refused (${manager.getSnapshot().overrideRefused ?? "unknown"}): this device has no GPU to paint with`,
        );
      }

      return assess;
    };

    let assess: ((trigger: CapabilityTrigger) => void) | undefined;
    let unsubscribe = () => {};
    const initial = getWebglCapability();
    if (initial) {
      assess = run(initial);
    } else {
      // Wait for the LIVE world canvas to register its context (onCreated).
      // No throwaway probe is created while we wait.
      unsubscribe = subscribeWebglCapability(() => {
        const evidence = getWebglCapability();
        if (evidence && !assess) {
          unsubscribe();
          assess = run(evidence);
        }
      });
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (trigger: CapabilityTrigger) => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        assessed && assess?.(trigger);
      }, CAPABILITY_RECHECK_MS);
    };
    const onResize = () => schedule("resize");
    const onOrientation = () => schedule("orientation");

    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onOrientation);
    window.screen?.orientation?.addEventListener?.("change", onOrientation);

    return () => {
      mounted = false;
      unsubscribe();
      if (timer !== null) clearTimeout(timer);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onOrientation);
      window.screen?.orientation?.removeEventListener?.("change", onOrientation);
    };
  }, [perfWorld]);
  /*
   * A covered world goes through the RENDER BUDGET, not through a second
   * opinion on the frameloop.
   *
   * This used to force `frameloop="never"` from this component while every
   * other surface (the phone chat, the Chat Universe) reported through
   * SceneRenderBudget.setOccluded. Two mechanisms deciding the same thing is
   * how a canvas ends up painting under an opaque sheet again the moment one
   * of them is missed. The budget knows about every occluder at once, and
   * the frameloop prop below is now derived from nothing else.
   */
  useEffect(() => {
    const budget = getSceneRenderBudget();
    budget.setOccluded("genesis-world-covered", worldCovered);
    return () => budget.setOccluded("genesis-world-covered", false);
  }, [worldCovered]);

  /*
   * Two independent reasons not to ANIMATE the world, one expression:
   * the DEVICE cannot (a software rasteriser), or the BUDGET says this frame
   * is not worth drawing.
   *
   * The budget stays the only authority on the second. The profile is
   * evidence about the device, which the budget cannot know — and it never
   * writes a frameloop of its own (see SceneRenderManager).
   *
   * A device that CAN paint but was measured slow keeps its world as a STILL
   * frame: `demand` paints on interaction and invalidation and idles at zero
   * cost between them, so the cosmos is present and answers the camera instead
   * of being replaced by an empty canvas at the first three slow seconds. Only
   * a capability verdict — which says this hardware cannot paint at all — is
   * allowed to leave nothing behind.
   */
  /*
   * `?perf-world` exists so an instrument can drive the real scene on a
   * machine the governor refuses to paint. It has to lift BOTH refusals or it
   * measures nothing: the software-renderer check, and the "light" profile
   * that the same renderer string produces as this device's ceiling. Measured
   * here: with only the first lifted the canvas stayed `frameloop="never"`
   * and every screenshot was a frozen frame — the affordance was inert in the
   * exact container it was written for.
   */
  const forceWorld = Boolean(perfWorld);
  const showAssets = assetObjects > 0;
  const canPaintAtAll = !softwareGL || Boolean(perfWorld);
  /*
   * A capability-light device (software rasteriser, no WebGL, Save-Data) has
   * nothing to draw this world with, so the DOM sky carries it and the R3F
   * canvas is not created at all — creating and sizing it was the single
   * largest long task on the software renderer. A measured-slow device keeps
   * its canvas (staticWorld), real H1-59 objects get one on demand
   * (showAssets), and ?perf-world still opens it for the harness.
   */
  const mountWorldCanvas = canPaintAtAll || showAssets;
  const paintWorld = canPaintAtAll && (forceWorld || profile !== "light");
  // `demand` only where the BUDGET would let it paint at all: a covered or
  // hidden world stays "never", because the budget remains the one authority
  // on suspending. This changes the cadence, never the right to draw.
  // (Freebuff M17 COE WP06: take the frames away from a slow machine, not the world.)
  const staticWorld = canPaintAtAll && measuredLight && budgetedFrameloop !== "never";
  /* Real H1-59 objects in the Cosmos on a software renderer: paint one frame
     per change (demand), never a continuous loop. */
  const assetWorld = softwareGL && showAssets && budgetedFrameloop !== "never";
  const frameloop: Frameloop = paintWorld
    ? budgetedFrameloop
    : staticWorld || assetWorld
      ? "demand"
      : "never";
  // Adaptive resolution: the ratio starts device-appropriate and follows
  // the MEASURED frame rate (Appearance follows measured fps, never the
  // display), publishing window.__leluRenderStats for the demo harness.
  const [dpr, setDpr] = useState(DPR_START);

  return (
    <div
      data-workspace="genesis-v1"
      data-render-profile={profile}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        background: "#020617",
      }}
    >
      {/*
        * THE PHASE SKY — a plain DOM layer behind the transparent 3D
        * canvas, driven by the SAME sampleCosmosAtmosphere() as the HUD.
        * It guarantees the atmosphere lifecycle (sunset / static / storm /
        * hurricane …) is visibly transitioning even if WebGL fails to
        * paint the shader dome — the 3D scene renders on top of it.
        */}
      <CosmosSkyBackdrop />

      {/* The 3D cosmic core: orb, cosmos, atmosphere, evolution.
          CoreHoldGesture observes pointer events for hold-to-voice;
          it does NOT intercept or prevent R3F / Three.js events. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 1,
        }}
      >
        <CoreHoldGesture>
          <ReactSuspense fallback={null}>
            {mountWorldCanvas ? (
            <Canvas
              camera={{ position: [0, 0, 5], fov: 50 }}
              gl={{ alpha: true, antialias: true }}
              dpr={dpr}
              frameloop={frameloop}
              onCreated={({ gl }) => {
                suppressForceContextLoss(gl);
                registerWebglContext(gl.getContext(), gl.domElement);
              }}
              style={{ width: "100%", height: "100%" }}
            >
              <Suspense fallback={null}>
                <SceneResourceDisposer />
                <SceneFrameGovernor />
                <AdaptiveQuality onChange={setDpr} />
                {/* Registry + context-loss recovery for this canvas. */}
                <RenderContextGuard id="genesis-world" kind="world" />
              </Suspense>
              {/*
                * The boundary lives INSIDE the canvas: R3F renders through its
                * own reconciler, so a component that suspends here has to be
                * caught by a boundary in the same tree — the one outside
                * <Canvas> above governs the host tree, not this one.
                */}
              <Suspense fallback={null}>
                <GenesisController />
              </Suspense>
            </Canvas>
            ) : (
              <StillEarthCore />
            )}
          </ReactSuspense>
        </CoreHoldGesture>
      </div>

      {/* Eagle Eye over the OG core: activity markers, now readout and
          filter. A DOM layer only — the camera path is untouched. */}
      {overlayReady ? (
        <Suspense fallback={null}>
          <EagleEyeOverlay />
        </Suspense>
      ) : null}

      {/* Phase indicator so the user can see lifecycle transitions */}
      <CosmosPhaseHUD />
    </div>
  );
});

/**
 * PAGE 3 — Genesis v2, wrapped in its own named scene component so the
 * router boundary is explicit and observable: when the router stops
 * rendering this component, the entire v2 scene (Core, modules, beams,
 * background, animations) unmounts with it. Nothing v2 is mounted
 * anywhere else in the tree.
 */
function GenesisV2Workspace({ onClose }: { onClose: () => void }) {
  // TEMP DEBUG — scene-isolation lifecycle log (see useSceneMountLog).
  useSceneMountLog("GenesisV2Workspace");

  return (
    <Suspense fallback={<SceneLoadingFallback />}>
      <GenesisLab onClose={onClose} />
    </Suspense>
  );
}

/**
 * The exclusive workspace switch. Exactly one complete SCENE exists in
 * the DOM at any moment — the others are unmounted, not hidden — while
 * the unified interface (GenesisInterface) stays mounted above the
 * switch and is shared by every scene:
 *
 *   activeScene === "genesisv2"  → Genesis v2 owns the viewport
 *   VisualEngine.interfaceFocus === "visual" → LÉLU System owns it
 *   otherwise                    → Genesis v1 owns it
 *
 * Stable keys make the exchange explicit: each branch is a distinct
 * mounted scene, and no branch ever renders another scene's content.
 */
function GenesisWorkspaceRouter() {
  const { state, openPanel } = useGenesisState();
  const { state: visualState } = useVisual();

  const surface = useSurface();

  // Development only (`?scene=off`): the router renders no scene so a
  // browser acceptance run can type into the REAL chat without the 3D
  // canvases starving the automation session. Production builds inline
  // IS_DEV to false and cannot reach it.
  const sceneOff = sceneTestDisabled();

  // One condition for "draw a visual workspace at all": the surface says the
  // scene is on screen, and the development-only test switch is not off.
  const sceneRendered = surface.cosmosRendered && !sceneOff;

  const v2Active = state.activeScene === "genesisv2";
  const systemActive = !v2Active && visualState.interfaceFocus === "visual";
  /* An open interface composition (Mission 17) draws its own regions over
     the world. While the region in view is not the Cosmos, the world is
     behind an opaque region: it is not mounted at all (the Core, cognition
     and the engine tick carry on — exactly as when chat owns a phone).
     When the Cosmos region is in view, this same world is what shows
     through it. */
  const compositionCoversWorld = useCompositionCoversWorld();
  const compositionOpen = useCompositionOpen();
  // Brain and app-level bridges mount one per idle slice after readiness
  // (see useBridgeStage). Sends before that wait for the brain and still run.
  const bridgeStage = useBridgeStage();
  // Warm the brain itself on the same idle (shared promise in brainLoader).
  useEffect(() => warmBrainWhenIdle(), []);

  return (
    <>
      {/*
        * AI → GENESIS bridges — the real AIService / proactive / voice
        * event wiring that feeds chat, actions, cognition and voice into
        * the shared Genesis state. They lived inside the v1 scene, so
        * in Gen V2 or the System scene no reply was written back, and
        * no scene could be left out while chat owns a phone screen.
        * They belong to the app, not to a scene. Mounted on idle so they
        * do not load the brain during the first paint.
        */}
      {bridgeStage >= 1 ? (
        <Suspense fallback={null}>
          <GenesisBridge />
        </Suspense>
      ) : null}
      {bridgeStage >= 2 ? (
        <Suspense fallback={null}>
          <ProactiveBridge />
        </Suspense>
      ) : null}
      {bridgeStage >= 3 ? (
        <Suspense fallback={null}>
          <VoiceBridge />
        </Suspense>
      ) : null}
      {bridgeStage >= 4 ? (
        <Suspense fallback={null}>
          <LivekitVoiceDock />
        </Suspense>
      ) : null}

      {!sceneRendered ? (
        /* Chat owns the phone screen: no scene is rendered beneath it —
           not hidden, not behind it. The Core, cognition and the engine
           tick (below) carry on; only the picture of them stops, and it
           comes back when the user goes Home. See surface/Surface. */
        null
      ) : v2Active ? (
        /* PAGE 3 — Genesis v2 is the complete viewport. Nothing from
           the v1 world is mounted; the shared GenesisCore state below
           stays alive (evolution never pauses). The unified interface
           above the router keeps Chat reachable inside v2. A failing
           scene is contained: it can never take down LÉLU or the
           other scenes. */
        <GenesisErrorBoundary>
          <GenesisV2Workspace key="genesis-v2" onClose={() => openPanel("none")} />
        </GenesisErrorBoundary>
      ) : systemActive ? (
        /* PAGE 2 — the internal living-system environment. */
        <Suspense fallback={<SceneLoadingFallback />}>
          <GenesisErrorBoundary>
            <LivingSystemUI key="lelu-system" />
          </GenesisErrorBoundary>
        </Suspense>
      ) : compositionCoversWorld ? (
        null
      ) : (
        /* PAGE 1 — the Genesis v1 cosmic world. */
        <GenesisErrorBoundary>
          <GenesisV1Workspace key="genesis-v1" />
        </GenesisErrorBoundary>
      )}

      {/*
        * THE UNIFIED INTERFACE — the one canonical LÉLU surface
        * (dock, chat, side panel, modules, avatar, palette). Mounted
        * ABOVE the scene switch, never inside a scene, so the same
        * chat and the same conversation are available in V1, System,
        * V2, Earth Core and Cosmos. Scene changes are presentation
        * only — LÉLU does not reset.
        */}
      <GenesisErrorBoundary>
        <Suspense fallback={null}>
          <GenesisInterface />
        </Suspense>
      </GenesisErrorBoundary>

      {/*
        * App-level services shared by every workspace: real agent-event
        * bridges, deeplink intake. They produce no workspace visuals —
        * the workspace scene above is the only visible layer. Loaded on
        * idle after first paint (they start the AI brain).
        */}
      {bridgeStage >= 5 ? (
        <Suspense fallback={null}>
          <WorkspaceBridge />
        </Suspense>
      ) : null}
      {bridgeStage >= 6 ? (
        <Suspense fallback={null}>
          <VisualBridge />
        </Suspense>
      ) : null}
      {bridgeStage >= 7 ? (
        <Suspense fallback={null}>
          <DeepLinkIntake />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        <GenesisSurfaceController />
      </Suspense>

      {/* LÉLU in companion mode: her figure over every surface, mounted
          once here so moving between surfaces never recreates her. */}
      <Suspense fallback={null}>
        <LeluCompanion />
      </Suspense>

      {/* The spatial navigation rail: the Cosmos itself is the way around
          the app — environments are destinations, chat is one of them. */}
      {bridgeStage >= 1 ? (
        <Suspense fallback={null}>
          <SpatialExperience />
        </Suspense>
      ) : null}

      {/* The ONE simulation heartbeat — runs while ANY workspace owns
          the viewport, so the Core keeps morphing and evolving in
          Genesis v2 (the v1 canvas only renders, it never ticks). */}
      {bridgeStage >= 8 ? (
        <Suspense fallback={null}>
          <EngineTick />
        </Suspense>
      ) : null}

      {/* Interfaces (Mission 17): launcher, deep links, compositions. */}
      <Suspense fallback={null}>
        <InterfaceShell />
      </Suspense>

      {/*
        * COSMOS UI — floating navigation and overview.
        * These are HTML/CSS layers above the canvas, only visible
        * in the v1 workspace (not v2 or system).
        */}
      {surface.cosmosRendered && !v2Active && !systemActive && !compositionOpen && (
        <Suspense fallback={null}>
          <CosmosOverview />
        </Suspense>
      )}

      {/*
        * Notification toasts belong to the v1 world and the LÉLU system.
        * They must never float over the immersive Genesis v2 scene, so
        * while v2 owns the viewport they unmount entirely.
        */}
      {v2Active || bridgeStage < 2 ? null : (
        <Suspense fallback={null}>
          <GenesisNotificationCenter />
        </Suspense>
      )}

      {DIAGNOSTICS_OPEN && (
        <Suspense fallback={null}>
          <ReadinessDashboard />
        </Suspense>
      )}
    </>
  );
}

/**
 * Boot the LÉLU Runtime once at the scene root. Every subsystem
 * (Orchestrator, TaskEngine, BackgroundEngine, ProactiveEngine,
 * UIOrchestrator, SelfHealing, health monitor) starts here and
 * lives for the lifetime of the scene.
 */
function LeluRuntimeBoot() {
  useLeluRuntime();
  return null;
}

export default function GenesisScene() {
  return (
    <GenesisCore>
      <LeluRuntimeBoot />
      <PresenceBridge />
      <GenesisWorkspaceRouter />
    </GenesisCore>
  );
}
