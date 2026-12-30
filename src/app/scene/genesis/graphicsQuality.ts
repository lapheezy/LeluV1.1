/**
 * ==========================================================
 * LÉLU — GRAPHICS QUALITY, FROM EVIDENCE
 *
 * Four questions that used to share one answer ("is the window
 * narrower than 720 px?") and have nothing to do with each other:
 *
 *   LAYOUT      is there little room?      → phoneBudget.compactLayout()
 *   CAPABILITY  what can this GPU hold?    → startingGraphics(evidence)
 *   PERFORMANCE how fast does it really go? → adaptGraphics(state, sample)
 *   LIMITS      is it getting hot / full?  → cooldown and texture budget
 *
 * An iPhone is narrow AND has a strong GPU. Treating the first as
 * proof against the second drew the Cosmos on it at 292×633 pixels.
 *
 * Quality is given up in the order a person notices least:
 * resolution first — but only while lowering it actually helps —
 * then effects one level at a time. A frame rate that does not
 * improve when pixels are removed was never limited by pixels, so
 * the pixels are given back and an effect is dropped instead.
 *
 * Pure functions plus one small store. No three, no DOM reads
 * outside readDeviceEvidence().
 * ==========================================================
 */
import { useSyncExternalStore } from "react";

/** 3 everything · 2 no cloud shadows · 1 lean decor, 2K Earth · 0 minimum. */
export type GraphicsLevel = 0 | 1 | 2 | 3;

export interface DeviceEvidence {
  /** WebGL runs on the CPU (SwiftShader, llvmpipe…). */
  software: boolean;
  /** Largest texture side the GPU accepts, 0 when unknown. */
  maxTexture: number;
  /** Logical CPU threads, undefined when the browser hides it. */
  cores?: number;
  /** navigator.deviceMemory in GB; Safari never reports it. */
  memoryGb?: number;
  /** Battery-powered touch device: a thermal limit, not a weak GPU. */
  handheld: boolean;
  devicePixelRatio: number;
  /** CSS pixels on screen: with the ratio, how much there is to fill. */
  cssPixels: number;
}

export interface GraphicsState {
  level: GraphicsLevel;
  ceiling: GraphicsLevel;
  dpr: number;
  dprMin: number;
  dprMax: number;
  /** Largest Earth map this device should hold in GPU memory. */
  textureSize: 1024 | 2048 | 4096;
  slow: number;
  fast: number;
  /** Consecutive seconds under HOPELESS_BELOW. */
  crawling: number;
  /** A resolution cut being judged: what it was, and how fast it ran. */
  trial: { dpr: number; fps: number; samples: number } | null;
  /** False once a resolution cut was shown not to help. */
  fillBound: boolean;
  /** Consecutive good seconds, to tell heat from a first slow second. */
  steady: number;
  /** No upgrades before this time (ms). */
  coolUntil: number;
  reason: string;
}

/** One measured second. The canvas may already know it was slow or smooth. */
export interface FrameSample {
  fps: number;
  painting: boolean;
  now: number;
  struggling?: boolean;
  smooth?: boolean;
}

export const SLOW_BELOW = 40;
export const FAST_ABOVE = 57;
/** So far from smooth that single steps would take a minute to arrive. */
export const HOPELESS_BELOW = 15;
export const COOLDOWN_MS = 60_000;
/** Most pixels worth shading; a 3× phone and a 4K panel both meet it. */
const PIXEL_BUDGET_HANDHELD = 2_600_000;
const PIXEL_BUDGET = 8_300_000;

const quarter = (v: number) => Math.round(v * 4) / 4;

/** Where a device starts. Width appears nowhere except as pixels to fill. */
export function startingGraphics(e: DeviceEvidence): GraphicsState {
  const weakHost = (e.cores ?? 8) <= 2 || (e.memoryGb ?? 8) <= 2;
  const level: GraphicsLevel = e.software ? 0 : weakHost ? 1 : 3;
  const budget = e.handheld ? PIXEL_BUDGET_HANDHELD : PIXEL_BUDGET;
  const fit = Math.sqrt(budget / Math.max(1, e.cssPixels));
  const dprMax = Math.max(1, Math.min(e.devicePixelRatio || 1, 3, Math.floor(fit * 4) / 4));
  const start = e.software ? 1 : weakHost ? 1 : Math.min(dprMax, 2);
  const textureSize =
    e.software || weakHost || (e.maxTexture > 0 && e.maxTexture < 4096) ? (e.software ? 1024 : 2048) : 4096;
  return {
    level,
    ceiling: level,
    dpr: start,
    dprMin: e.software ? 0.6 : Math.min(dprMax, 0.75),
    dprMax,
    textureSize,
    slow: 0,
    fast: 0,
    crawling: 0,
    trial: null,
    fillBound: true,
    steady: 0,
    coolUntil: 0,
    reason: e.software ? "software renderer" : weakHost ? "few CPU threads or little memory" : "capable GPU",
  };
}

const drop = (level: GraphicsLevel): GraphicsLevel => Math.max(0, level - 1) as GraphicsLevel;
const lift = (level: GraphicsLevel): GraphicsLevel => Math.min(3, level + 1) as GraphicsLevel;

/** One measured second in, the next state out. */
export function adaptGraphics(
  s: GraphicsState,
  sample: FrameSample,
): GraphicsState {
  const { fps, painting, now, struggling = fps < SLOW_BELOW, smooth = fps > FAST_ABOVE } = sample;
  // A paused canvas is not a slow one, and says nothing about a trial either.
  if (!painting || !(fps > 0)) return s.slow || s.fast ? { ...s, slow: 0, fast: 0 } : s;

  const crawling = fps < HOPELESS_BELOW ? s.crawling + 1 : 0;
  if (crawling >= 3 && (s.level > 0 || s.dpr > s.dprMin)) {
    return { ...s, level: 0, dpr: s.dprMin, trial: null, slow: 0, fast: 0, steady: 0, crawling: 0, coolUntil: now + 10_000, reason: "measured far too slow" };
  }
  if (crawling !== s.crawling) s = { ...s, crawling };

  if (s.trial) {
    const samples = s.trial.samples + 1;
    // The first second still contains the buffer reallocation.
    if (samples < 3) return { ...s, trial: { ...s.trial, samples } };
    if (!struggling || fps > s.trial.fps * 1.12) {
      return { ...s, trial: null, slow: 0, fast: 0, reason: "lower resolution helped" };
    }
    return {
      ...s,
      dpr: s.trial.dpr,
      level: drop(s.level),
      trial: null,
      fillBound: false,
      slow: 0,
      fast: 0,
      reason: "resolution was not the limit: effects reduced, resolution restored",
    };
  }

  if (struggling) {
    const slow = s.slow + 1;
    if (slow < 2) return { ...s, slow, fast: 0 };
    const hot = s.steady >= 20;
    const next = { ...s, slow: 0, fast: 0, steady: 0, coolUntil: hot ? now + COOLDOWN_MS : s.coolUntil };
    const why = hot ? "slowed after running well (heat or battery)" : "measured slow";
    if (s.fillBound && s.dpr > s.dprMin) {
      const dpr = Math.max(s.dprMin, quarter(s.dpr - (fps < 25 ? 0.5 : 0.25)));
      return { ...next, dpr, trial: { dpr: s.dpr, fps, samples: 0 }, reason: why };
    }
    if (s.level > 0) return { ...next, level: drop(s.level), reason: why };
    if (s.dpr > s.dprMin) return { ...next, dpr: Math.max(s.dprMin, quarter(s.dpr - 0.25)), reason: why };
    return { ...next, reason: "at the minimum" };
  }

  const steady = s.steady + 1;
  if (smooth) {
    const fast = s.fast + 1;
    if (fast < 5 || now < s.coolUntil) return { ...s, slow: 0, fast: Math.min(fast, 5), steady };
    if (s.level < s.ceiling) return { ...s, level: lift(s.level), slow: 0, fast: 0, steady, reason: "measured fast" };
    if (s.dpr < s.dprMax) return { ...s, dpr: Math.min(s.dprMax, quarter(s.dpr + 0.25)), slow: 0, fast: 0, steady, reason: "measured fast" };
  }
  return { ...s, slow: 0, fast: smooth ? s.fast : 0, steady };
}

/* ------------------------------------------------------------- one store */

export function readDeviceEvidence(gl?: { renderer: string; maxTexture: number }): DeviceEvidence {
  const nav = (typeof navigator !== "undefined" ? navigator : {}) as {
    hardwareConcurrency?: number;
    deviceMemory?: number;
    maxTouchPoints?: number;
    userAgent?: string;
  };
  const w = typeof window !== "undefined" ? window : undefined;
  return {
    software: /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl?.renderer ?? ""),
    maxTexture: gl?.maxTexture ?? 0,
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    handheld: /Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? "") || (nav.maxTouchPoints ?? 0) > 1,
    devicePixelRatio: w?.devicePixelRatio ?? 1,
    cssPixels: (w?.innerWidth ?? 1024) * (w?.innerHeight ?? 768),
  };
}

let state: GraphicsState = startingGraphics(readDeviceEvidence());
const listeners = new Set<() => void>();

function set(next: GraphicsState): GraphicsState {
  if (next === state) return state;
  const visible =
    next.level !== state.level || next.textureSize !== state.textureSize || next.dpr !== state.dpr;
  state = next;
  if (typeof window !== "undefined") (window as unknown as { __leluGraphics?: GraphicsState }).__leluGraphics = state;
  if (visible) for (const listener of listeners) listener();
  return state;
}

export const getGraphics = (): GraphicsState => state;
export const subscribeGraphics = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
/** The live GL context is known: replace the first guess with evidence. */
export function assessGraphics(gl: { renderer: string; maxTexture: number }): GraphicsState {
  return set(startingGraphics(readDeviceEvidence(gl)));
}
export function sampleGraphics(sample: FrameSample): GraphicsState {
  return set(adaptGraphics(state, sample));
}
/** A lost GPU context on a real GPU is almost always memory: hold less from now on. */
export function noteContextLost(): GraphicsState {
  const textureSize = state.textureSize === 4096 ? 2048 : 1024;
  return set({ ...state, textureSize, dprMax: Math.max(1, Math.min(state.dprMax, 2)), dpr: Math.min(state.dpr, 2), reason: "GPU memory was exhausted" });
}
export function useGraphicsLevel(): GraphicsLevel {
  return useSyncExternalStore(subscribeGraphics, () => state.level, () => 3);
}
