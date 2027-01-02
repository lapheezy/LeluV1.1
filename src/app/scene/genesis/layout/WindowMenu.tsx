/**
 * LÉLU — the window menu: everything one window can become.
 *
 * One menu for every window (a conversation, the browser, any app), a popover
 * on a desktop and a sheet at the thumb on a phone. Each choice is drawn as
 * the screen with the window in it, so nobody has to know the words.
 */
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, Layers, Minus, Pin, PinOff, SquareStack, Unlink, X } from "lucide-react";
import { DEFAULT_LOOK, WINDOW_LOOKS, type WindowChange, type WindowEdge, type WindowForm, type WindowLook } from "../../../../core/interface/WindowForms";
import { WindowMenus } from "./windowMenuStore";
import { WindowIcon } from "./windowKit";

interface Shape {
  id: string;
  label: string;
  change: WindowChange;
  form: WindowForm;
  edge?: WindowEdge;
  /** The window inside a 36×24 screen. */
  at: [number, number, number, number];
  /** A second pane, to show that others keep their room. */
  rest?: [number, number, number, number];
}

const DESK: Shape[] = [
  { id: "auto", label: "Arranged", form: "auto", change: { form: "auto" }, at: [3, 3, 14, 18], rest: [19, 3, 14, 18] },
  { id: "floating", label: "Floating", form: "floating", change: { form: "floating" }, at: [9, 6, 18, 12] },
  { id: "left", label: "Left half", form: "split", edge: "left", change: { form: "split", edge: "left" }, at: [3, 3, 14, 18], rest: [19, 3, 14, 18] },
  { id: "right", label: "Right half", form: "split", edge: "right", change: { form: "split", edge: "right" }, at: [19, 3, 14, 18], rest: [3, 3, 14, 18] },
  { id: "dock-left", label: "Dock left", form: "docked", edge: "left", change: { form: "docked", edge: "left" }, at: [3, 3, 9, 18], rest: [14, 3, 19, 18] },
  { id: "dock-right", label: "Dock right", form: "docked", edge: "right", change: { form: "docked", edge: "right" }, at: [24, 3, 9, 18], rest: [3, 3, 19, 18] },
  { id: "dock-top", label: "Dock top", form: "docked", edge: "top", change: { form: "docked", edge: "top" }, at: [3, 3, 30, 7], rest: [3, 12, 30, 9] },
  { id: "dock-bottom", label: "Dock bottom", form: "docked", edge: "bottom", change: { form: "docked", edge: "bottom" }, at: [3, 14, 30, 7], rest: [3, 3, 30, 9] },
  { id: "expanded", label: "Expanded", form: "expanded", change: { form: "expanded" }, at: [3, 3, 30, 16] },
  { id: "focused", label: "Focused", form: "focused", change: { form: "focused" }, at: [10, 3, 16, 18] },
  { id: "compact", label: "Compact", form: "compact", change: { form: "compact" }, at: [23, 12, 10, 9] },
  { id: "fullscreen", label: "Full screen", form: "fullscreen", change: { form: "fullscreen" }, at: [0, 0, 36, 24] },
];

const PHONE: Shape[] = [
  { id: "auto", label: "Full", form: "auto", change: { form: "auto" }, at: [1, 1, 16, 28] },
  { id: "top", label: "Top half", form: "docked", edge: "top", change: { form: "docked", edge: "top", share: 0.5 }, at: [1, 1, 16, 13], rest: [1, 16, 16, 13] },
  { id: "bottom", label: "Bottom half", form: "docked", edge: "bottom", change: { form: "docked", edge: "bottom", share: 0.5 }, at: [1, 16, 16, 13], rest: [1, 1, 16, 13] },
  { id: "floating", label: "Card", form: "floating", change: { form: "floating" }, at: [3, 6, 12, 12] },
  { id: "compact", label: "Miniature", form: "compact", change: { form: "compact" }, at: [10, 4, 6, 9] },
];

const LOOK_LABEL: Record<WindowLook, string> = { solid: "Solid", glass: "Glass", clear: "Clear", ink: "Ink" };

function ShapeGlyph({ shape, phone }: { shape: Shape; phone: boolean }) {
  const [w, h] = phone ? [18, 30] : [36, 24];
  const box = ([x, y, bw, bh]: [number, number, number, number], cls: string) => <rect className={cls} x={x} y={y} width={bw} height={bh} rx={2} />;
  return (
    <svg className="lsw-shape-glyph" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
      <rect className="screen" x={0.5} y={0.5} width={w - 1} height={h - 1} rx={3.5} />
      {shape.rest ? box(shape.rest, "rest") : null}
      {box(shape.at, "window")}
    </svg>
  );
}

export interface WindowMenuFacts {
  form: WindowForm;
  edge?: WindowEdge;
  look?: WindowLook;
  pinned: boolean;
  /** Members of its tab frame, itself included (empty: its own frame). */
  frame: string[];
}

export default function WindowMenu({ compact, viewport, openIds, factsOf, labelOf, onChange, onOverview, zIndex }: {
  compact: boolean;
  viewport: { width: number; height: number };
  /** Every open window (a frame can be shared with any other of them). */
  openIds: string[];
  factsOf: (id: string) => WindowMenuFacts;
  labelOf: (id: string) => string;
  onChange: (id: string, change: WindowChange) => void;
  onOverview: () => void;
  zIndex: number;
}) {
  const menu = useSyncExternalStore(WindowMenus.subscribe, WindowMenus.get, WindowMenus.get);
  const ref = useRef<HTMLDivElement | null>(null);
  const id = menu?.id ?? null;

  useEffect(() => {
    if (!id) return;
    const from = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('[aria-pressed="true"], button')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      WindowMenus.close();
      from?.focus?.({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [id]);

  if (!menu || !id) return null;
  const facts = factsOf(id);
  const pick = (change: WindowChange) => {
    WindowMenus.close();
    onChange(id, change);
  };
  const shapes = compact ? PHONE : DESK;
  const sideways = compact && viewport.width > viewport.height;
  const on = (s: Shape) => {
    const form = compact && ["expanded", "focused", "fullscreen"].includes(facts.form) ? "auto" : compact && facts.form === "split" ? "docked" : facts.form;
    if (s.form !== form) return false;
    if (!s.edge) return true;
    const edge = compact ? (facts.edge === "top" || facts.edge === "left" ? "top" : "bottom") : facts.edge;
    return s.edge === edge;
  };
  const shared = openIds.filter((other) => other !== id && !facts.frame.includes(other));
  const WIDTH = 312;
  const row = (icon: ReactNode, label: string, run: () => void, extra: Record<string, unknown> = {}) => (
    <button type="button" className="lsw-menu-row" onClick={run} {...extra}>{icon}<span>{label}</span></button>
  );
  const a = menu.anchor;
  const place = compact
    ? undefined
    : {
        left: Math.max(12, Math.min((a ? a.x + a.width - WIDTH : viewport.width / 2 - WIDTH / 2), viewport.width - WIDTH - 12)),
        top: Math.max(12, Math.min(a ? a.y + a.height + 8 : 120, viewport.height - 440)),
        width: WIDTH,
      };

  return createPortal(
    <>
      <div className="lsw-menu-scrim" data-phone={compact ? "" : undefined} style={{ zIndex }} onPointerDown={() => WindowMenus.close()} />
      <div ref={ref} className="lsw-menu" data-lelu-window-menu={id} data-phone={compact ? "" : undefined} role="dialog" aria-label={`${labelOf(id)} window`} style={{ zIndex: zIndex + 1, ...place }}>
        <header>
          <WindowIcon id={id} />
          <strong>{labelOf(id)}</strong>
          <button type="button" className="lsw-btn" aria-label="Close menu" onClick={() => WindowMenus.close()}><X size={16} aria-hidden /></button>
        </header>
        <div className="lsw-shapes" role="group" aria-label="Shape" data-sideways={sideways ? "" : undefined}>
          {shapes.map((s) => (
            <button key={s.id} type="button" className="lsw-shape" aria-pressed={on(s)} data-window-form={s.id} onClick={() => pick(s.change)}>
              <ShapeGlyph shape={s} phone={compact} />
              <span>{sideways && s.edge ? (s.edge === "top" ? "Left half" : "Right half") : s.label}</span>
            </button>
          ))}
        </div>
        <div className="lsw-looks" role="group" aria-label="Surface">
          {WINDOW_LOOKS.map((look) => (
            <button key={look} type="button" aria-pressed={(facts.look ?? DEFAULT_LOOK) === look} data-window-look={look} onClick={() => onChange(id, { look })}>
              <i data-look={look} aria-hidden />{LOOK_LABEL[look]}
            </button>
          ))}
        </div>
        {shared.length || facts.frame.length ? (
          <div className="lsw-menu-tabs" role="group" aria-label="Tabs">
            {facts.frame.length ? row(<Unlink size={16} aria-hidden />, "Give it its own frame", () => pick({ tabWith: null }), { "data-window-untab": "" }) : null}
            {shared.slice(0, 6).map((other) => (
              <button key={other} type="button" className="lsw-menu-row" data-window-tab-with={other} onClick={() => pick({ tabWith: other })}>
                <SquareStack size={16} aria-hidden /><span>Tab with {labelOf(other)}</span>
              </button>
            ))}
          </div>
        ) : null}
        <div className="lsw-menu-end">
          {row(<Layers size={16} aria-hidden />, "All windows", () => { WindowMenus.close(); onOverview(); })}
          {row(facts.pinned ? <PinOff size={16} aria-hidden /> : <Pin size={16} aria-hidden />, facts.pinned ? "Unpin" : "Keep in place", () => pick({ pinned: !facts.pinned }))}
          {row(<Minus size={16} aria-hidden />, "Minimize", () => pick({ state: "minimized" }))}
          {row(<X size={16} aria-hidden />, "Close", () => pick({ state: "closed" }), { "data-danger": "" })}
        </div>
        {facts.pinned ? <p className="lsw-menu-note"><Check size={13} aria-hidden /> Stays put when the workspace is rearranged</p> : null}
      </div>
    </>,
    document.body,
  );
}
