/**
 * Pure placement predicate for the workspace bar.
 *
 * The P3 fault: minimizing the only open window left `floating` empty, and the
 * host rendered the desktop bar only when `floating.length > 0` (and the phone
 * bar only for multi-window split/tile) — so a sole minimized window hid the
 * bar that is supposed to bring it back, until another window opened.
 *
 * This helper answers one question for the host: where (if anywhere) does the
 * bar go, given the open windows, the minimized tabs, viewport class and
 * layout? Minimized tabs are real windows that are still running, so they
 * keep the bar visible on their own.
 */
export type WorkspaceBarPosition = "none" | "desktop-fixed" | "compact-fixed" | "compact-sheet";

export interface WorkspaceBarVisibilityInput {
  compact: boolean;
  layout: string;
  floatingCount: number;
  minimizedCount: number;
  /** Phone: is any window filling the screen (and so able to carry the bar)? Default: yes. */
  sheetOnScreen?: boolean;
}

export interface WorkspaceBarVisibility {
  position: WorkspaceBarPosition;
  /** True when any workspace bar should be rendered. */
  render: boolean;
  /** Phone: the bar is carried inside a window sheet (no fixed bar). */
  sheetCarried: boolean;
  /** Phone: render the fixed top bar above windows (sole minimized or multi-window split/tile). */
  compactFixed: boolean;
  /** Desktop: render the floating bar under the work area. */
  desktopFixed: boolean;
  totalWindows: number;
  reason: string;
}

export function workspaceBarVisibility(input: WorkspaceBarVisibilityInput): WorkspaceBarVisibility {
  const floating = Math.max(0, input.floatingCount);
  const minimized = Math.max(0, input.minimizedCount);
  const total = floating + minimized;
  const base = { totalWindows: total, sheetCarried: false, compactFixed: false, desktopFixed: false };

  if (total === 0) {
    return { ...base, position: "none", render: false, reason: "no open or minimized windows" };
  }
  if (input.compact) {
    // Only halves, cards or miniatures: no window has the top of the screen.
    if (floating > 0 && input.sheetOnScreen === false) {
      return total === 1
        ? { ...base, position: "none", render: false, reason: "one window that shares the screen has its own title" }
        : { ...base, position: "compact-fixed", render: true, compactFixed: true, reason: "no window fills the screen — the fixed bar holds their tabs" };
    }
    // A phone window is a full-screen sheet, so it carries the bar itself.
    if (floating === 1) {
      return { ...base, position: "compact-sheet", render: true, sheetCarried: true, reason: "one window carries the bar as its sheet title bar" };
    }
    // No inline sheet is on screen (only minimized tabs) or several windows
    // share the screen in split/tile: the bar must sit fixed at the top.
    if (floating === 0 || (floating > 1 && (input.layout === "split" || input.layout === "tile"))) {
      return {
        ...base,
        position: "compact-fixed",
        render: true,
        compactFixed: true,
        reason: floating === 0 ? "only minimized windows remain — the fixed bar holds their tabs" : "several windows share the phone screen — the fixed bar holds their tabs",
      };
    }
    return { ...base, position: "compact-sheet", render: true, sheetCarried: true, reason: "windows carry the bar in their sheets" };
  }
  return {
    ...base,
    position: "desktop-fixed",
    render: true,
    desktopFixed: true,
    reason: floating === 0 ? "only minimized windows remain — the desktop bar holds their tabs" : "desktop windows are open",
  };
}
