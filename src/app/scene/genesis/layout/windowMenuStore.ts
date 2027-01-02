/** Which window's menu is open, and beside what (one menu for the whole workspace). */
export interface WindowMenuState {
  id: string;
  /** The control it was opened from; null opens it centred under the window's title. */
  anchor: { x: number; y: number; width: number; height: number } | null;
}

let state: WindowMenuState | null = null;
const listeners = new Set<() => void>();
const say = () => { for (const l of listeners) l(); };

export const WindowMenus = {
  get: () => state,
  open(id: string, from?: Element | null) {
    const r = from?.getBoundingClientRect();
    state = { id, anchor: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null };
    say();
  },
  close() {
    if (!state) return;
    state = null;
    say();
  },
  toggle(id: string, from?: Element | null) {
    if (state?.id === id) WindowMenus.close();
    else WindowMenus.open(id, from);
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
