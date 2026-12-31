/**
 * THE ACTIVE THEME'S PALETTE, ON <html>.
 *
 * A theme is the world engine's active world (core/worlds/cosmosTheme). The world itself is drawn by
 * CosmosTheme, which is only mounted while the Cosmos landing is the screen. The theme has to reach the
 * windows that are open OVER the Cosmos too, and it has to change them while they are open — so the
 * palette is published here, by a component that is mounted for the whole session, and every rule in
 * themeChrome.css reads it.
 *
 * Four variables and one attribute, nothing else:
 *   --w-tint  the theme's panel/ground tint        --w-edge  its edge colour
 *   --w-glow  its accent glow                      --w-ink   its text colour
 *   data-lelu-cosmos-theme  the theme id ("primary" = no theme: every original look stays)
 *
 * CSS-only consumers, so a window, a composition or an application never carries theme code of its own,
 * and the OG experience (`html[data-lelu-experience="og"]`) is unaffected by all of it.
 */
import { useEffect, useSyncExternalStore } from "react";
import { activeWorld, subscribeWorlds } from "../../../core/worlds/WorldStore";
import useEnvironment from "../genesis/environment/useEnvironment";
import { worldVars } from "./ThreadWorld";
import "../genesis/themeChrome.css";

const PALETTE = ["--w-tint", "--w-edge", "--w-glow", "--w-ink"] as const;

export default function ThemeVars() {
  // An environment publishes these four itself (EnvironmentStyle): the theme rules must not be laid over it.
  const environment = useEnvironment().shown !== null;
  const world = useSyncExternalStore(subscribeWorlds, activeWorld, activeWorld);
  useEffect(() => {
    const root = document.documentElement;
    const vars = (world && !environment ? worldVars(world) : {}) as Record<string, string>;
    for (const key of PALETTE) {
      const value = vars[key];
      if (value) root.style.setProperty(key, value);
      else root.style.removeProperty(key);
    }
    root.dataset.leluCosmosTheme = world && !environment ? world.families[0] ?? world.id : "primary";
  }, [world, environment]);
  return null;
}
