/**
 * LÉLU — the Core, one tap in.
 *
 * Each part says one thing and has one owner:
 *   who she is now     PresenceCore (feeling, what she holds in mind)
 *   what she is doing  PresenceCore (the turn, by conversation)
 *   what is lit        Eagle Eye (its readout and filter are drawn into the slot)
 *   how she is         measured health, and which build this is
 *   on her own         PresenceCore `running`
 *   what you can do    the controls that used to sit around the Core
 */

import { useEffect, useRef } from "react";
import { buildInfo, buildLabel } from "../../../../core/build/BuildInfo";
import SurfaceState from "../../../../core/interface/SurfaceState";
import { usePresence } from "../presence/usePresence";
import { requestSpatialNav } from "../../spatial/spatialNavVisibility";
import { setEagleSlot } from "./eagleSlot";
import SurfaceSheet from "./SurfaceSheet";

export interface CoreControls {
  minimize: () => void;
  palette: () => void;
  fullscreen: (() => void) | null;
  diagnostics: () => void;
}

const HEALTH = { healthy: "Everything measured is working.", degraded: "Something is running below par.", critical: "Something in LÉLU is failing." } as const;

export default function CoreSheet({ controls }: { controls: CoreControls }) {
  const context = usePresence((c) => c);
  const slot = useRef<HTMLDivElement>(null);
  useEffect(() => { setEagleSlot(slot.current); return () => setEagleSlot(null); }, []);
  const turns = Object.values(context.turns);
  const then = (run: () => void) => () => { SurfaceState.close("core"); run(); };

  return (
    <SurfaceSheet id="core" title="LÉLU" summary={context.status} testId="core-sheet">
      <section data-core-part="identity">
        <h3>Now</h3>
        <p>{context.feeling ? `${context.feeling.word[0]?.toUpperCase()}${context.feeling.word.slice(1)}. ${context.feeling.because}` : "Here with you."}</p>
        {context.whole.line ? <p className="lsf-dim">In mind: {context.whole.line}</p> : null}
      </section>
      <section data-core-part="runtime">
        <h3>Doing</h3>
        <p>{turns.length === 0 ? "Not answering anyone right now." : turns.map((t) => t.status).join(" · ")}</p>
      </section>
      <section data-core-part="subsystems">
        <h3>Eagle Eye</h3>
        <div ref={slot} className="lsf-eagle" />
        <p className="lsf-dim">What is lit on the Core, and which kinds to show.</p>
      </section>
      <section data-core-part="background">
        <h3>On her own</h3>
        <p>{context.running.length === 0 ? "Nothing is running in the background." : context.running.slice(0, 3).map((s) => s.about).join(" · ")}</p>
        <div className="lsf-row"><button type="button" className="lsf-act" onClick={() => SurfaceState.open("recovery")}>Your work</button></div>
      </section>
      <section data-core-part="health">
        <h3>Health</h3>
        <p>{context.whole.health ? HEALTH[context.whole.health] : "Not measured yet."}</p>
        <p className="lsf-dim" style={{ overflowWrap: "anywhere", fontSize: 12 }}>{buildLabel(buildInfo())}</p>
      </section>
      <section data-core-part="controls">
        <h3>View</h3>
        <div className="lsf-row">
          <button type="button" className="lsf-act" onClick={then(controls.minimize)}>Minimize the Core</button>
          <button type="button" className="lsf-act" onClick={() => window.dispatchEvent(new CustomEvent("lelu-zodiac-open"))}>Zodiac</button>
          <button type="button" className="lsf-act" onClick={then(() => requestSpatialNav(true))}>Spatial map</button>
          <button type="button" className="lsf-act" onClick={then(controls.palette)}>Command palette</button>
          <button type="button" className="lsf-act" onClick={then(controls.diagnostics)}>Diagnostics</button>
          {controls.fullscreen ? <button type="button" className="lsf-act" onClick={then(controls.fullscreen)}>Fullscreen</button> : null}
        </div>
      </section>
    </SurfaceSheet>
  );
}
