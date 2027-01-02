/** LÉLU — 3D Studio: the few controls every workspace shares. */
import { useId, useSyncExternalStore, type ReactNode } from "react";

export const B = ({ on, main, children, label, ...rest }: { on?: boolean; main?: boolean; label?: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" className={`w3-b${main ? " main" : ""}`} data-on={on ?? undefined} aria-pressed={on} aria-label={label} title={label} {...rest}>{children}</button>;
export const Row = ({ children }: { children: ReactNode }) => <div className="w3-row">{children}</div>;
export const Note = ({ children }: { children: ReactNode }) => <p className="w3-note">{children}</p>;

/** The play clock. Only what shows the time listens to it: a tick must not draw the whole Studio again. */
export class Clock { now = 0; private ears = new Set<() => void>(); set = (t: number) => { if (t === this.now) return; this.now = t; for (const f of this.ears) f(); }; hear = (f: () => void) => { this.ears.add(f); return () => { this.ears.delete(f); }; }; read = () => this.now; }
export const Tick = ({ clock, children }: { clock: Clock; children: (t: number) => ReactNode }) => <>{children(useSyncExternalStore(clock.hear, clock.read, clock.read))}</>;

export function Slide({ label, value, min = 0, max = 1, step = 0.01, onChange, show }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (n: number) => void; show?: (n: number) => string }) {
  const id = useId();
  return <div className="w3-slide"><label htmlFor={id}>{label}</label><input id={id} type="range" min={min} max={max} step={step} value={Number.isFinite(value) ? value : min} onChange={(e) => onChange(Number(e.target.value))} /><output htmlFor={id}>{show ? show(value) : Number(value.toFixed(2))}</output></div>;
}
export function Color({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const id = useId(); return <div className="w3-color"><input id={id} type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#888888"} onChange={(e) => onChange(e.target.value)} /><label htmlFor={id}>{label}</label></div>;
}
/** Three numbers for x, y and z; each is taken when the field is left or Enter is pressed. */
export function Three({ label, value, step = 0.1, onChange }: { label: string; value: [number, number, number]; step?: number; onChange: (v: [number, number, number]) => void }) {
  const take = (i: number, el: HTMLInputElement) => { const n = Number(el.value.replace(",", ".")); if (el.value.trim() === "" || !Number.isFinite(n)) { el.value = String(value[i]); return; } if (n !== value[i]) onChange(value.map((x, k) => (k === i ? n : x)) as [number, number, number]); };
  return <div className="w3-three"><span>{label}</span>{value.map((n, i) => <input key={`${i}-${n}`} type="number" inputMode="decimal" step={step} defaultValue={Number(n.toFixed(3))} aria-label={`${label} ${"xyz"[i]}`} onBlur={(e) => take(i, e.currentTarget)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />)}</div>;
}
export const Pick = ({ label, value, options, onChange }: { label: string; value: string; options: ReadonlyArray<string | readonly [string, string]>; onChange: (v: string) => void }) => <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => { const [v, t] = typeof o === "string" ? [o, o] : o; return <option key={v} value={v}>{t}</option>; })}</select>;
export const when = (t: number) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
export const ups = (s: string) => s.replace(/[-_]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
