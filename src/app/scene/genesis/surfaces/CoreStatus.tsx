/**
 * LÉLU — the row at the top of the Cosmos: how she is, and what is waiting.
 *
 * Two controls. Her state opens the Core sheet; what is waiting opens the recovery
 * sheet. Everything that used to float around the Core (Eagle Eye's readout and
 * filter, minimize, command palette, fullscreen, the build stamp) is one tap behind
 * the first, on the sheet that says what each thing is.
 *
 * It reads PresenceCore. It keeps no state of its own about her.
 */

import { lazy, Suspense } from "react";
import SurfaceState from "../../../../core/interface/SurfaceState";
import { usePresence } from "../presence/usePresence";
import { useRecovery } from "./useRecovery";
import { useSurfaceMode } from "./useSurfaceMode";
import type { CoreControls } from "./CoreSheet";
import "./surfaceSheet.css";

const CoreSheet = lazy(() => import("./CoreSheet"));
const RecoverySheet = lazy(() => import("./RecoverySheet"));

export default function CoreStatus({ controls, onRestore }: { controls: CoreControls; /** The Core is minimized: this brings it back. */ onRestore: (() => void) | null }) {
  const status = usePresence((c) => c.status);
  const state = usePresence((c) => (c.whole.health === "critical" ? "unwell" : c.turn || c.running.length > 0 ? "working" : c.whole.decisions > 0 ? "needs-you" : "here"));
  const core = useSurfaceMode("core");
  const sheet = useSurfaceMode("recovery");
  const { waiting } = useRecovery();

  return (
    <>
      <div className="lcs" data-core-status>
        {onRestore ? (
          <button type="button" className="lcs-status" data-testid="core-restore" aria-label="Expand Genesis" onClick={onRestore}><b>Restore the Core</b></button>
        ) : (
          <button type="button" className="lcs-status" data-surface-trigger="core" data-testid="core-status" data-state={state} aria-expanded={core === "open"} aria-label={`LÉLU: ${status}. Open the Core`} onClick={() => SurfaceState.toggle("core")}>
            <i aria-hidden /><b>LÉLU</b><span>{status}</span>
          </button>
        )}
        <button type="button" className="lcs-open" data-surface-trigger="recovery" data-testid="recovery-open" aria-expanded={sheet === "open"} aria-label={waiting ? `Your work: ${waiting} waiting` : "Your work"} onClick={() => SurfaceState.toggle("recovery")}>
          Your work{waiting ? <em>{waiting}</em> : null}
        </button>
      </div>
      {core === "open" ? <Suspense fallback={null}><CoreSheet controls={controls} /></Suspense> : null}
      {sheet === "open" ? <Suspense fallback={null}><RecoverySheet /></Suspense> : null}
    </>
  );
}
