/**
 * LÉLU — CRASH SENSE, in the browser: the clock, the readings and the effects.
 * The rules live in CrashSense.ts.
 */

import { BASE_URL } from "../env/buildEnv";
import { getPerformance, holdLight, releaseLight } from "../performance/PerformanceMode";
import MediatedStore from "../persistence/MediatedStore";
import Sentinel from "./Sentinel";
import { isGraphicsContextLost } from "./graphicsContextSignal";
import { CALL_WINDOW_MS, CrashSense, TICK_MS, type CrashSessionMarker, type CrashSenseHost } from "./CrashSense";

const MARKER_KEY = "lelu.crash-sense.v1";

interface RenderStatsLike {
  fps: number;
  textures: number;
  geometries: number;
  painting: boolean;
  frames: number;
  contextLost: string | null;
}
type HeapPerformance = Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } };

let active: CrashSense | null = null;
/** The running instance, or null before start (and outside a browser). */
export const getCrashSense = (): CrashSense | null => active;

/** LÉLU's own words for how she is holding up; part of her performance report. */
export function describeCrashSense(): string {
  const s = active?.snapshot();
  if (!s) return "";
  const signs = s.findings.map((f) => f.detail).join("; ");
  const last = s.events[s.events.length - 1];
  return ` Crash sense: ${s.level}${signs ? ` (${signs})` : ""}.${last ? ` Last: ${last.kind}${last.actions.length ? `, ${last.actions.join(", ")}` : ""}.` : ""}`;
}

export function startCrashSense(): CrashSense | null {
  if (active || typeof window === "undefined") return active;

  /* Calls to her own server, counted without touching them. */
  const calls: Array<{ at: number; failed: boolean }> = [];
  const errors: number[] = [];
  const note = (failed: boolean) => {
    calls.push({ at: Date.now(), failed });
    if (calls.length > 400) calls.shift();
  };
  const api = new URL(`${BASE_URL}api/`, location.href).href;
  const rootApi = new URL("/api/", location.href).href;
  const realFetch = window.fetch;
  window.fetch = function leluCountedFetch(this: unknown, input: RequestInfo | URL, init?: RequestInit) {
    const answer = realFetch.call(window, input, init);
    let href = "";
    try {
      href = new URL(input instanceof Request ? input.url : String(input), location.href).href;
    } catch {
      /* not countable; the real call reports its own error */
    }
    if (href.startsWith(api) || href.startsWith(rootApi)) {
      answer.then(
        // 503 is how her routes say "not configured"; that is an answer, not a failure.
        (r) => note(r.status >= 500 && r.status !== 503),
        (e: unknown) => {
          if ((e as { name?: string } | null)?.name !== "AbortError") note(true);
        },
      );
    }
    return answer;
  };
  const onError = () => {
    errors.push(Date.now());
    if (errors.length > 200) errors.shift();
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onError);

  let lastFrames = -1;
  const host: CrashSenseHost = {
    now: () => Date.now(),
    visible: () => document.visibilityState === "visible",
    read: () => {
      const since = Date.now() - CALL_WINDOW_MS;
      const recent = calls.filter((c) => c.at >= since);
      const heap = (performance as HeapPerformance).memory;
      const stats = (window as unknown as { __leluRenderStats?: RenderStatsLike }).__leluRenderStats;
      // A paused world leaves its last numbers behind; only a moving frame count is a measurement.
      const painting = Boolean(stats?.painting && stats.frames !== lastFrames);
      lastFrames = stats?.frames ?? -1;
      return {
        heapUsed: heap?.usedJSHeapSize ?? null,
        heapLimit: heap?.jsHeapSizeLimit ?? null,
        gpuObjects: stats ? stats.textures + stats.geometries : null,
        domNodes: document.getElementsByTagName("*").length,
        fps: painting && stats ? stats.fps : null,
        calls: recent.length,
        failedCalls: recent.filter((c) => c.failed).length,
        errors: errors.filter((at) => at >= since).length,
        // A lost context stops the render loop that writes __leluRenderStats,
        // so its last value is stale. The render guard marks the loss directly.
        contextLost: Boolean(stats?.contextLost) || isGraphicsContextLost(),
      };
    },
    loadMarker: () => MediatedStore.getInstance().get<CrashSessionMarker>(MARKER_KEY),
    saveMarker: (marker) => void MediatedStore.getInstance().set(MARKER_KEY, marker),
    goLight: (reason) => {
      if (getPerformance().mode === "light") return [];
      holdLight(reason);
      return ["switched to the lightweight renderer"];
    },
    goBack: () => (releaseLight() ? ["went back to the usual renderer"] : []),
    warn: (title, body, event) => {
      const sentinel = Sentinel.getInstance();
      if (event.kind === "recovered") {
        for (const e of sentinel.getUnacknowledged()) if (e.source === "CrashSense") sentinel.acknowledge(e.id);
        sentinel.info("system_event", `${title}. ${body}`, "CrashSense", { ...event });
      } else {
        sentinel.report("performance_warning", event.level === "critical" ? "critical" : "warning", `${title}: ${body}`, "CrashSense", { ...event });
      }
      // Loaded on demand: the notification centre is not part of the first screen.
      void import("../notifications/NotificationProvider")
        .then(({ default: Notifications }) =>
          Notifications.getInstance().notify({ title, body, type: "info", tag: `crash-sense-${event.kind}`, silent: event.kind === "recovered" }),
        )
        .catch(() => undefined);
    },
  };

  const sense = new CrashSense(host);
  active = sense;
  document.addEventListener("visibilitychange", () => sense.visibility(document.visibilityState === "visible"));
  window.addEventListener("pagehide", () => sense.visibility(false));
  window.addEventListener("pageshow", () => sense.visibility(true));
  sense.begin();
  window.setInterval(() => sense.tick(), TICK_MS);
  // Evidence for her own diagnostics and for the proof run.
  (window as unknown as { __leluCrashSense?: () => unknown }).__leluCrashSense = () => sense.snapshot();
  return sense;
}
