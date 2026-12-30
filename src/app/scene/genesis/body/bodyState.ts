/**
 * ==========================================================
 * EAGLE EYE — ONE BODY STATE (CORE / EARTH / MERGED)
 *
 * One store for the single body's look. The Eagle Eye panel
 * buttons, LÉLU's chat commands and the `body.mode` tool all
 * call `setBodyMode()` on THIS store, so every path moves the
 * same mesh. The morph value (`earthMix`) is stepped in the
 * scene's frame loop (`tickBodyMorph`), so a switch eases the
 * surface instead of popping.
 * ==========================================================
 */

import {
  BODY_MODE_EARTH_MIX,
  BODY_MODE_LABEL,
  bodyModeTarget,
  isBodyMode,
  stepBodyMorph,
  type BodyMode,
} from "../../../../core/world/bodyMode";

export interface BodyStoreState {
  /** Chosen look of the ONE body. */
  mode: BodyMode;
  /** Current Earth mix on the mesh (0 core … 1 earth). Eased toward targetMix. */
  earthMix: number;
  /** Earth mix the chosen mode settles at. */
  targetMix: number;
  /** Who chose the current mode: init | panel | chat | tool. */
  source: string;
}

/** Runtime facts published by the scene each ~150 ms. */
export interface BodyRuntime {
  /** Meshes tagged as the planet body in the live scene (must be 1). */
  bodyMeshes: number;
  /** Name of the world group that holds the body. */
  world: string;
  /** Active Genesis scene ("genesis" | "genesisv2"). */
  activeScene: string;
  /** Name of the body mesh node. */
  bodyNode: string;
}

export interface BodyViewState extends BodyStoreState, BodyRuntime {
  morphing: boolean;
  label: string;
}

let state: BodyStoreState = { mode: "core", earthMix: 0, targetMix: 0, source: "init" };
let runtime: BodyRuntime = { bodyMeshes: 0, world: "GenesisWorld", activeScene: "genesis", bodyNode: "GenesisCoreBody" };
let view: BodyViewState = buildView();

const listeners = new Set<() => void>();

function buildView(): BodyViewState {
  return {
    ...state,
    ...runtime,
    morphing: Math.abs(state.targetMix - state.earthMix) > 0.001,
    label: BODY_MODE_LABEL[state.mode],
  };
}

function publish(nextSource?: string): void {
  if (nextSource) state = { ...state, source: nextSource };
  view = buildView();
  if (typeof window !== "undefined") {
    (window as unknown as { __leluBody?: BodyViewState }).__leluBody = view;
  }
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* contained */
    }
  }
}

export function getBodyViewState(): BodyViewState {
  return view;
}

export function getBodyMode(): BodyMode {
  return state.mode;
}

export function getEarthMix(): number {
  return state.earthMix;
}

export function subscribeBody(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Switch the ONE body to a look. Called by the Eagle Eye panel, by the chat
 * command parser and by the `body.mode` tool (through the window event below).
 * Returns the new view state; asking for the current mode only re-announces it.
 */
export function setBodyMode(mode: BodyMode, source = "panel"): BodyViewState {
  if (!isBodyMode(mode)) return view;
  const changed = mode !== state.mode;
  state = { ...state, mode, targetMix: bodyModeTarget(mode), source: changed ? source : state.source };
  publish();
  if (typeof window !== "undefined" && changed) {
    try {
      window.dispatchEvent(new CustomEvent("lelu-body-mode", { detail: { mode, source } }));
    } catch {
      /* contained */
    }
  }
  return view;
}

/**
 * The Cosmos opens on the Earth. Only the first mount decides this, and only
 * while nobody (person, chat or tool) has chosen a look; there is no morph,
 * because nothing was on screen before it.
 */
export function openOnEarth(): void {
  if (state.source !== "init" || state.mode !== "core" || opened) return;
  opened = true;
  state = { mode: "earth", earthMix: bodyModeTarget("earth"), targetMix: bodyModeTarget("earth"), source: "init" };
  publish();
}
let opened = false;

/** Step the morph toward the chosen mode. Called once per frame by the body mesh. */
export function tickBodyMorph(dt: number): number {
  if (state.earthMix !== state.targetMix) {
    state = { ...state, earthMix: stepBodyMorph(state.earthMix, state.targetMix, dt) };
    publish();
  }
  return state.earthMix;
}

/** Publish live scene facts (one body mesh, world name, active scene). Only notifies on change. */
export function publishBodyRuntime(patch: Partial<BodyRuntime>): void {
  const next = { ...runtime, ...patch };
  if (
    next.bodyMeshes === runtime.bodyMeshes &&
    next.world === runtime.world &&
    next.activeScene === runtime.activeScene &&
    next.bodyNode === runtime.bodyNode
  ) {
    return;
  }
  runtime = next;
  publish();
}

/** True while a morph is in flight (used by the proof readout). */
export function bodyMorphing(): boolean {
  return Math.abs(state.targetMix - state.earthMix) > 0.001;
}

export { BODY_MODE_EARTH_MIX };

// Tool bridge: the core tool executor (`body.mode`) lives outside the scene and
// dispatches this event; the store answers it, so LÉLU's tool call and the
// panel button move the same body.
if (typeof window !== "undefined") {
  const w = window as unknown as { __leluBodyBridge?: boolean };
  if (!w.__leluBodyBridge) {
    w.__leluBodyBridge = true;
    window.addEventListener("lelu-set-body-mode", (event) => {
      const detail = (event as CustomEvent<{ mode?: unknown; source?: string }>).detail ?? {};
      if (isBodyMode(detail.mode)) setBodyMode(detail.mode, detail.source ?? "tool");
    });
    publish();
  }
}
