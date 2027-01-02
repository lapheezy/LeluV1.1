/**
 * LÉLU — where she says something without being asked.
 *
 * It says exactly what the presence core decided, in one place at a time: on
 * the Home beneath her name, inside the chat in front, or over the workspace
 * when neither is there. Usually there is nothing, and it takes no room.
 *
 * Not a chat message (the transcript holds only what was exchanged) and not a
 * toast: it stays until answered, waved off, or no longer true.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import AgentObjectives from "../../../../core/cognition/AgentObjectives";
import PresenceCore from "../../../../core/presence/PresenceCore";
import { usePresence } from "./usePresence";
import "./presence.css";

type Place = "home" | "chat" | "floating";

/* One mounted place speaks: the one that is in front of the person. */
const mounted = new Map<symbol, Place>();
const changed = new Set<() => void>();
const announce = () => { for (const cb of changed) cb(); };
const watch = (cb: () => void) => { changed.add(cb); return () => { changed.delete(cb); }; };
const has = (place: Place) => [...mounted.values()].includes(place);

function useIsSpeaker(place: Place, windowId?: string): boolean {
  const key = useMemo(() => Symbol(place), [place]);
  const focusId = usePresence((c) => c.ui.focusId);
  const inFront = place !== "chat" || focusId === windowId;
  useEffect(() => {
    if (!inFront) return;
    mounted.set(key, place);
    announce();
    return () => { mounted.delete(key); announce(); };
  }, [key, place, inFront]);
  const turn = () => {
    if (!mounted.has(key)) return false;
    if (place === "chat") return true;
    if (has("chat")) return false;
    return place === "home" ? focusId === null : focusId !== null || !has("home");
  };
  return useSyncExternalStore(watch, turn, () => false);
}

/** Long enough to have been read as something she said, not a flicker. */
const SHOWN_AFTER_MS = 900;
const ARRANGED_FOR_MS = 14_000;

export default function PresenceVoice({ place, windowId }: { place: Place; windowId?: string }) {
  const speaker = useIsSpeaker(place, windowId);
  const utterance = usePresence((c) => c.utterance);
  const arranged = usePresence(() => PresenceCore.getInstance().arrangementNote());
  const [busy, setBusy] = useState(false);
  const core = PresenceCore.getInstance();

  const shown = speaker && utterance ? utterance : null;
  const shownId = shown?.id;
  useEffect(() => {
    if (!shownId) return;
    setBusy(false);
    const timer = setTimeout(() => core.noteShown(shownId), SHOWN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [shownId, core]);

  const offerUndo = speaker && !shown && arranged ? arranged : null;
  const keep = useRef(core);
  useEffect(() => {
    if (!offerUndo) return;
    const timer = setTimeout(() => keep.current.keepArrangement(), ARRANGED_FOR_MS);
    return () => clearTimeout(timer);
  }, [offerUndo]);

  const decide = (granted: boolean) => {
    if (!shown?.decide) return;
    setBusy(true);
    AgentObjectives.getInstance().decideApproval(shown.decide, granted, "user");
  };

  return (
    <div className="lpv-slot" data-place={place} data-empty={shown || offerUndo ? "false" : "true"}>
        {shown ? (
          <section key={shown.id} className="lpv" data-lelu-voice={place} data-tier={shown.tier} role="status" aria-live={shown.tier === "important" ? "assertive" : "polite"}>
            <p className="lpv-text">{shown.text}</p>
            <div className="lpv-actions">
              {shown.decide ? (
                <>
                  <button type="button" className="lpv-go" disabled={busy} onClick={() => decide(true)}>Yes, go on</button>
                  <button type="button" className="lpv-later" disabled={busy} onClick={() => decide(false)}>No</button>
                </>
              ) : null}
              {shown.action ? <button type="button" className="lpv-go" onClick={() => core.accept(shown.action!.subjectKey)}>{shown.action.label}</button> : null}
              {shown.decide ? null : <button type="button" className="lpv-later" onClick={() => core.dismiss()}>Not now</button>}
            </div>
          </section>
        ) : offerUndo ? (
          <section key={`arranged:${offerUndo}`} className="lpv lpv-note" data-lelu-arranged role="status">
            <p className="lpv-text">{offerUndo}</p>
            <div className="lpv-actions">
              <button type="button" className="lpv-later" onClick={() => core.undoArrangement()}>Put it back</button>
            </div>
          </section>
        ) : null}
    </div>
  );
}
