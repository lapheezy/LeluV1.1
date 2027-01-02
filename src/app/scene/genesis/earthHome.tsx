/**
 * EARTH HOME — is the viewer at the globe, looking at the Earth?
 *
 * The far Cosmos (zodiac ring, solar system, galaxies, core ornaments) is
 * drawn for someone travelling through it. Seen from the globe it was only
 * fragments: lines crossing the Earth and labels with nothing under them.
 * While the viewer is at the Earth those parts are not mounted; the moment a
 * flight leaves for one of them, they are. Nothing is removed from the
 * Cosmos, and objects a person placed are never part of this.
 */
import { useSyncExternalStore, type ReactNode } from "react";

/** The Cosmos opens at the Earth; EarthNavigator corrects this every frame. */
let home = true;
const listeners = new Set<() => void>();

export const EARTH_HOME_DISTANCE = 9;
export const isEarthHome = (): boolean => home;
export function setEarthHome(next: boolean): void {
  if (next === home) return;
  home = next;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const useEarthHome = (): boolean => useSyncExternalStore(subscribe, isEarthHome, isEarthHome);

/** Far scenery: mounted only once the viewer leaves the Earth. */
export function AwayFromEarth({ children }: { children: ReactNode }) {
  return useEarthHome() ? null : <>{children}</>;
}
