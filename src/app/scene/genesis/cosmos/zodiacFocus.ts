/** Whether the camera is close enough to the zodiac for its live readout to be shown. */
type L = () => void;
const listeners = new Set<L>();
let near = false;
export function setZodiacFocus(v: boolean): void {
  if (v === near) return;
  near = v;
  for (const l of listeners) l();
}
export const getZodiacFocus = (): boolean => near;
export function subscribeZodiacFocus(l: L): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
