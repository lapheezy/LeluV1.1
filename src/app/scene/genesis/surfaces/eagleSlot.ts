/** Where Eagle Eye draws its readout: the element on the Core sheet, while the sheet is open. */
let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();
export const eagleSlot = (): HTMLElement | null => slot;
export function setEagleSlot(element: HTMLElement | null): void {
  if (slot === element) return;
  slot = element;
  for (const listener of listeners) listener();
}
export function subscribeEagleSlot(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
