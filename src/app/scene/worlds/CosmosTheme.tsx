/**
 * The Cosmos's theme layer: when an environment is in force, or a theme (the world engine's active world) is
 * chosen, it is drawn full screen behind the Cosmos landing and the floating Chat Universe; the Cosmos scene
 * pauses underneath (render budget) while it is covered. Neither = the primary Cosmos, untouched.
 * In lightweight mode the world is drawn once and held (a still frame, no animation loop).
 *
 * Between two environments this is ONE stage that holds both: it is not remounted, so the old structure's
 * points can travel to the new one's (WorldStage `morph`).
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import EnvironmentEngine from "../../../core/environment/EnvironmentEngine";
import { chosenWorld } from "../../../core/worlds/WorldStore";
import useEnvironment from "../genesis/environment/useEnvironment";
import { useActiveWorld } from "./useActiveWorld";
import AliveLayer from "../genesis/environment/AliveLayer";
import { getSceneRenderBudget } from "../genesis/SceneRenderBudget";
import { getPerformance, subscribePerformance } from "../../../core/performance/PerformanceMode";
import "./world.css";

const WorldStage = lazy(() => import("./WorldStage"));

export default function CosmosTheme() {
  const active = useActiveWorld();
  const view = useEnvironment();
  const perf = useSyncExternalStore(subscribePerformance, getPerformance, getPerformance);
  const light = perf.mode === "light" || perf.effective?.profile === "light";
  const progress = useRef(1);
  useEffect(() => EnvironmentEngine.getInstance().onFrame((s) => { progress.current = s.progress; }), []);
  const journey = EnvironmentEngine.getInstance().coordinator.state;
  const animated = view.running && journey.running && journey.mode === "animated";
  const morph = useMemo(() => {
    if (!animated) return null;
    progress.current = journey.progress;
    return { from: journey.from?.world ?? chosenWorld(), to: journey.to?.world ?? chosenWorld(), progress };
    // One object per journey: the scenes keep their identity while it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animated, journey.id]);
  const world = morph ? morph.to ?? morph.from : active;
  const overCosmos = !!morph && (!morph.from || !morph.to);
  // The palette that reaches the windows is published by EnvironmentRuntime / ThemeVars (mounted for the
  // whole session), so it keeps working while this drawn layer is not on screen.
  const covered = !!world && !overCosmos;
  useEffect(() => {
    const budget = getSceneRenderBudget();
    budget.setOccluded("cosmos-theme", covered);
    return () => budget.setOccluded("cosmos-theme", false);
  }, [covered]);
  if (!world) return null;
  // Inside the Cosmos scene's own container, right after its sky: above the primary Cosmos, below every
  // layer of the interface. (Appended to <body> at z 1 it covered chat windows and took their clicks;
  // prepended at z 0 an opaque layer hid it: both measured.)
  const sky = document.querySelector<HTMLElement>("[data-cosmos-sky]");
  const scene = sky?.parentElement ?? document.body;
  let host = document.getElementById("lelu-cosmos-theme-host");
  if (!host || host.parentElement !== scene) {
    host?.remove();
    host = document.createElement("div");
    host.id = "lelu-cosmos-theme-host";
    if (sky) sky.after(host);
    else scene.prepend(host);
  }
  const environment = morph !== null || view.shown !== null;
  return createPortal(
    <div className="cosmos-theme" data-cosmos-theme={world.families[0] ?? world.id} data-over-cosmos={overCosmos ? "" : undefined} style={{ position: "fixed", inset: 0, pointerEvents: "none" }}>
      <Suspense fallback={null}>
        <WorldStage key={environment ? "environment" : world.id} world={world} morph={morph} still={light} interactive={false} />
        <AliveLayer />
      </Suspense>
    </div>,
    host,
  );
}
