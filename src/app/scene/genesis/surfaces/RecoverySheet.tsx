/**
 * LÉLU — your work: what can be picked up again.
 *
 * Opened by the person, never by itself. It replaces the popup that offered one old
 * conversation over the message box, asked a model for its opening line at every
 * start, and came back twelve hours after "Not now".
 *
 * Resuming still goes through ContinuationRuntime: her model speaks when the person
 * asks to go on, not before.
 */

import { useState } from "react";
import SurfaceState from "../../../../core/interface/SurfaceState";
import ContinuityLedger from "../../../../core/conversation/ContinuityLedger";
import PresenceCore from "../../../../core/presence/PresenceCore";
import type { RecoveryItem } from "../../../../core/presence/recovery";
import { humanSpan } from "../../../../core/presence/InteractionContext";
import { useGenesis } from "../GenesisCore";
import SurfaceSheet from "./SurfaceSheet";
import { useRecovery } from "./useRecovery";

export const PREVIOUS_WORK_RESTORED = "lelu-previous-work-restored";
const HISTORY_FIRST = 6;

function Item({ item, children }: { item: RecoveryItem; children?: React.ReactNode }) {
  const age = Date.now() - item.at;
  return (
    <li data-recovery-item={item.id} data-conversation-id={item.conversationId}>
      <strong>{item.title}</strong>
      <p className="lsf-dim">{item.why}{item.at > 0 && age > 60_000 ? ` · ${humanSpan(age)} ago` : ""}</p>
      {item.subject && item.subject.about !== item.title ? <p className="lsf-dim">“{item.subject.about}”</p> : null}
      {item.subject?.detail ? <p className="lsf-dim">{item.subject.detail}</p> : null}
      {item.open.length > 0 ? (
        <details>
          <summary>What is still open ({item.open.length})</summary>
          <ul>{item.open.slice(0, 8).map((text) => <li key={text}>{text}</li>)}</ul>
        </details>
      ) : null}
      {children ? <div className="lsf-row">{children}</div> : null}
    </li>
  );
}

function Section({ id, title, empty, items, render }: { id: string; title: string; empty: string; items: RecoveryItem[]; render: (item: RecoveryItem) => React.ReactNode }) {
  return (
    <section data-recovery-section={id} data-count={items.length}>
      <h3>{title}</h3>
      {items.length === 0 ? <p className="lsf-dim">{empty}</p> : <ul className="lsf-list">{items.map((item) => <Item key={item.id} item={item}>{render(item)}</Item>)}</ul>}
    </section>
  );
}

export default function RecoverySheet() {
  const genesis = useGenesis();
  const { active, tasks, suggested, background, history, waiting, refresh } = useRecovery();
  const [notice, setNotice] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const core = PresenceCore.getInstance();

  const open = (item: RecoveryItem) => {
    if (!item.conversationId) return;
    genesis.switchConversation(item.conversationId);
    SurfaceState.close("recovery");
    SurfaceState.open("chat");
  };

  const resume = (item: RecoveryItem) => {
    const conversationId = item.conversationId;
    if (!conversationId) return;
    if (item.subject) core.settle(item.subject.key, "taken");
    open(item);
    window.dispatchEvent(new CustomEvent(PREVIOUS_WORK_RESTORED, { detail: { conversationId, opening: null, provider: null, model: null, openItems: ContinuityLedger.getInstance().open(conversationId).map(({ id, text, kind }) => ({ id, text, kind })) } }));
    // Nothing recorded as open means there is nothing for her to go on with: the conversation is simply back.
    if (item.open.length === 0) return;
    void import("../conversation/ContinuationRuntime")
      .then(({ default: ContinuationRuntime }) => ContinuationRuntime.getInstance().continueAfterRestore(conversationId))
      .then((result) => { window.dispatchEvent(new CustomEvent("lelu-previous-work-continued", { detail: { ...result, conversationId } })); })
      .catch((error: unknown) => console.warn("[recovery] she could not continue it (the conversation is open)", error));
  };

  const setAside = (item: RecoveryItem) => {
    if (item.subject) core.settle(item.subject.key, "dismissed");
    if (item.conversationId) ContinuityLedger.getInstance().dismissRestore(item.conversationId);
    refresh();
  };

  const bringBack = (item: RecoveryItem) => {
    if (item.subject) core.bringBack(item.subject.key);
    if (item.conversationId) ContinuityLedger.getInstance().undoDismiss(item.conversationId);
    refresh();
  };

  const look = (item: RecoveryItem) => {
    if (!item.subject) return;
    const result = core.accept(item.subject.key);
    if (result.ok) SurfaceState.close("recovery"); else setNotice(result.detail ?? "There is nothing to open for it.");
  };

  const shown = all ? history : history.slice(0, HISTORY_FIRST);
  const act = (label: string, item: RecoveryItem, run: (item: RecoveryItem) => void, main = false) => (
    <button type="button" className="lsf-act" data-main={main ? "" : undefined} aria-label={`${label}: ${item.title}`} onClick={() => run(item)}>{label}</button>
  );

  return (
    <SurfaceSheet id="recovery" title="Your work" summary={waiting ? `${waiting} waiting` : "Nothing waiting"} testId="recovery-sheet">
      {notice ? <p role="status" className="lsf-dim">{notice}</p> : null}
      <Section id="active" title="Going on now" empty="No conversation is running." items={active} render={(item) => (item.conversationId === genesis.state.activeConversationId ? null : act("Go to it", item, open, true))} />
      <Section id="tasks" title="Unfinished tasks" empty="No task needs you." items={tasks} render={(item) => <>{act(item.subject?.kind === "decision" ? "Decide" : "Look at it", item, look, true)}{item.subject?.kind === "decision" ? null : act("Set aside", item, setAside)}</>} />
      <Section id="suggested" title="Pick up again" empty="No conversation was left unfinished." items={suggested} render={(item) => <>{act("Resume", item, resume, true)}{act("Set aside", item, setAside)}</>} />
      <Section id="background" title="In the background" empty="Nothing is running on its own." items={background} render={(item) => (item.subject && (item.conversationId || item.subject.briefingId || item.subject.panel) ? act(item.subject.kind === "completed-work" ? "Show me" : "Look at it", item, look) : null)} />
      <section data-recovery-section="history" data-count={history.length}>
        <h3>Earlier conversations</h3>
        {history.length === 0 ? <p className="lsf-dim">Nothing earlier.</p> : <ul className="lsf-list">{shown.map((item) => <Item key={item.id} item={item}>{act("Open", item, open)}{item.dismissed ? act("Bring back", item, bringBack) : null}</Item>)}</ul>}
        {history.length > shown.length ? <div className="lsf-row"><button type="button" className="lsf-act" onClick={() => setAll(true)}>Show all {history.length}</button></div> : null}
      </section>
    </SurfaceSheet>
  );
}
