/**
 * WHICH THEME WHERE, HOW IT CHANGES, AND HOW FAST (Mission 47.1, round 2): the owner's own controls. One component,
 * shown in the chat box's "+" controls and in the Environments window, on phone and desktop.
 * Every tap goes to the one config (InterfaceOrchestrator.applyDirect); nothing is kept here but which slot is open.
 */
import { useState, useSyncExternalStore, type ReactNode } from "react";
import EnvironmentEngine from "../../../../core/environment/EnvironmentEngine";
import EnvironmentRegistry from "../../../../core/environment/EnvironmentRegistry";
import ThemeShowRunner from "../../../../core/environment/ThemeShowRunner";
import { EVERY_RANGE, EVERY_STEPS, SHOW_MODES, secondsLabel, TRANSITION_RANGE, TRANSITION_STEPS, transitionLabel, type ShowMode, type ThemeShow } from "../../../../core/environment/themeShow";
import type { EnvironmentDefinition } from "../../../../core/environment/EnvironmentSchema";
import { getFont } from "../../../../core/interface/FontLibrary";
import InterfaceOrchestrator from "../../../../core/interface/InterfaceOrchestrator";
import useInterface from "../interface/useInterface";
import useEnvironment, { useBrowserTheme } from "./useEnvironment";
import "./themeControls.css";

type Where = "cosmos" | "browsers" | "both";
const WHERE: Array<[Where, string]> = [["cosmos", "Cosmos"], ["browsers", "Browsers"], ["both", "Both"]];
const MODE: Record<ShowMode, string> = { fixed: "Fixed", cycle: "Cycle", random: "Random" };
const count = () => EnvironmentRegistry.list().map((d) => `${d.id}@${d.version}`).join();

export default function ThemeControls({ children }: { children?: ReactNode }) {
  const { live } = useInterface(), cosmos = useEnvironment(), browsers = useBrowserTheme(), [where, setWhere] = useState<Where>("cosmos");
  useSyncExternalStore(EnvironmentRegistry.subscribe, count, count);
  const engine = EnvironmentEngine.getInstance(), show = live.show, all = EnvironmentRegistry.list();
  const set = (description: string, patch: Partial<ThemeShow>) => InterfaceOrchestrator.getInstance().applyDirect({ description, show: patch });
  const on = where === "browsers" ? live.browserEnvironment : live.environment;
  // Both: one theme everywhere, so the browsers follow the cosmos again.
  const choose = (d: EnvironmentDefinition | null) => void engine.applyPair(where === "cosmos" ? { cosmos: d } : where === "browsers" ? { browsers: d } : { cosmos: d, browsers: null });
  const mode = where === "both" ? (show.cosmos === show.browsers ? show.cosmos : null) : show[where];
  const setMode = (m: ShowMode) => set(`${WHERE.find((w) => w[0] === where)![1]}: ${MODE[m]}`, where === "both" ? { cosmos: m, browsers: m } : { [where]: m });
  const moving = show.cosmos !== "fixed" || show.browsers !== "fixed", running = cosmos.running || browsers.running;
  const cosmosName = live.environment?.name ?? "Original Cosmos", face = (d: EnvironmentDefinition) => ({ fontFamily: `"${getFont(d.typography.heading)?.family ?? ""}", inherit` });
  return (
    <div className="tc" data-theme-controls>
      <p className="tc-now" role="status" data-theme-now>
        <b>{cosmosName}</b> cosmos{show.cosmos !== "fixed" ? ` (${MODE[show.cosmos].toLowerCase()})` : ""} · <b>{live.browserEnvironment?.name ?? "the same"}</b> browsers{show.browsers !== "fixed" ? ` (${MODE[show.browsers].toLowerCase()})` : ""}
      </p>
      {running || moving ? (
        <div className="tc-row">
          {running ? <button type="button" data-keep-open data-environment-cancel onClick={() => engine.cancel()}>Cancel the change</button> : null}
          {moving ? <button type="button" data-keep-open data-show-next disabled={running} onClick={() => ThemeShowRunner.getInstance().next()}>Next theme now</button> : null}
          {moving ? <button type="button" data-keep-open data-show-stop onClick={() => set("Stop changing themes", { cosmos: "fixed", browsers: "fixed" })}>Stop, keep this look</button> : null}
        </div>
      ) : null}
      <div className="tc-tabs" role="radiogroup" aria-label="What to change">
        {WHERE.map(([id, label]) => <button key={id} type="button" role="radio" data-keep-open data-theme-where={id} aria-checked={where === id} data-on={where === id} onClick={() => setWhere(id)}>{label}</button>)}
      </div>
      <div className="tc-worlds" role="radiogroup" aria-label={where === "browsers" ? "Browser theme" : "Environment"}>
        <button type="button" role="radio" data-environment="none" aria-checked={!on} data-on={!on} onClick={() => choose(null)}>{where === "browsers" ? "Same as the cosmos" : "Original Cosmos"}</button>
        {all.map((d) => (
          <button key={d.id} type="button" role="radio" data-environment={d.id} aria-checked={on?.id === d.id} data-on={on?.id === d.id} style={face(d)} onClick={() => choose(d)}>
            <i aria-hidden style={{ background: `linear-gradient(135deg, ${d.palette.paper} 50%, ${d.palette.accent} 50%)` }} />{d.name}
          </button>
        ))}
      </div>
      <Row label="Mode">
        {SHOW_MODES.map((m) => <button key={m} type="button" role="radio" data-keep-open data-show-mode={m} aria-checked={mode === m} data-on={mode === m} onClick={() => setMode(m)}>{MODE[m]}</button>)}
      </Row>
      {moving ? (
        <Row label="New theme every">
          {EVERY_STEPS.map((s) => <button key={s} type="button" role="radio" data-keep-open data-show-every={s} aria-checked={show.everySeconds === s} data-on={show.everySeconds === s} onClick={() => set(`A new theme every ${secondsLabel(s)}`, { everySeconds: s })}>{secondsLabel(s)}</button>)}
          <Seconds key={show.everySeconds} label="Seconds between themes" value={show.everySeconds} range={EVERY_RANGE} step={5} onSet={(v) => set(`A new theme every ${secondsLabel(v)}`, { everySeconds: v })} />
        </Row>
      ) : null}
      <Row label="Transition time">
        <button type="button" role="radio" data-keep-open data-transition="own" aria-checked={show.transitionSeconds === null} data-on={show.transitionSeconds === null} onClick={() => set("Each world's own transition time", { transitionSeconds: null })}>World's own</button>
        {TRANSITION_STEPS.map((s) => <button key={s.id} type="button" role="radio" data-keep-open data-transition={s.id} aria-checked={show.transitionSeconds === s.seconds} data-on={show.transitionSeconds === s.seconds} onClick={() => set(`Transition time: ${transitionLabel(s.seconds)}`, { transitionSeconds: s.seconds })}>{s.label} <small>{s.seconds} s</small></button>)}
        <Seconds key={String(show.transitionSeconds)} label="Transition time in seconds" value={show.transitionSeconds} range={TRANSITION_RANGE} step={0.2} onSet={(v) => set(`Transition time: ${transitionLabel(v)}`, { transitionSeconds: v })} />
      </Row>
      {children ? <div className="tc-row">{children}</div> : null}
    </div>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="tc-set" role="radiogroup" aria-label={label}><span>{label}</span><div className="tc-row">{children}</div></div>;

/** Any number of seconds between the named steps; written when the person leaves the field or presses Enter. */
function Seconds({ label, value, range, step, onSet }: { label: string; value: number | null; range: readonly [number, number]; step: number; onSet: (v: number) => void }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const done = () => { const v = Number(text); if (text && Number.isFinite(v) && v !== value) onSet(Math.max(range[0], Math.min(range[1], v))); };
  return <label className="tc-seconds"><input type="number" inputMode="decimal" aria-label={label} placeholder="…" min={range[0]} max={range[1]} step={step} value={text} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") done(); }} /> s</label>;
}
