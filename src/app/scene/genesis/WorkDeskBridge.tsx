/**
 * LÉLU — the work desk, connected to the interface.
 *
 * Mounted once beside VoiceBridge. It shows each order's recorded activity in
 * that order's window, tells the desk when the person folds or opens a window
 * by hand, and says what the work found when nobody else is talking.
 */
import { useEffect } from "react";

import VoiceEngine from "../../../core/voice/VoiceEngine";
import WorkDesk, { type WorkNews, type WorkOrder } from "../../../core/work/WorkDesk";
import { SpokenNews } from "../../../core/work/spokenNews";
import { chatWindowId, useGenesis } from "./GenesisCore";
import { publishActivity } from "./chat/activityRecorder";

declare global {
  interface Window {
    /** Read-only, like `__leluVoice`: the orders as they really stand. */
    __leluWork?: { at: number; focused: string | null; orders: WorkOrder[]; said: Array<WorkNews & { saidAt: number }> };
  }
}

/** How long a silence must last before she speaks up. */
const GAP_MS = 1200;

export default function WorkDeskBridge() {
  const { state } = useGenesis();
  const modules = state.modules;

  useEffect(() => {
    WorkDesk.settleInterrupted();
    const desk = WorkDesk.getInstance();
    const engine = VoiceEngine.getInstance();
    const news = new SpokenNews();
    const said: Array<WorkNews & { saidAt: number }> = [];
    const shown = new Map<string, unknown>();

    const publish = () => {
      for (const order of desk.orders()) {
        if (shown.get(order.id) === order.activity) continue;
        shown.set(order.id, order.activity);
        publishActivity(order.conversationId, order.activity);
      }
      window.__leluWork = { at: Date.now(), focused: desk.focusedId(), orders: desk.orders(), said };
    };
    const stopDesk = desk.subscribe(publish);
    const stopNews = desk.onNews((item) => news.add(item));

    let quietSince = 0;
    const timer = window.setInterval(() => {
      if (!engine.canSpeakUp()) {
        quietSince = 0;
        // With the microphone off there is nobody to tell; the chats hold it all.
        if (!engine.getState().active) news.clear();
        return;
      }
      quietSince ||= Date.now();
      if (Date.now() - quietSince < GAP_MS) return;
      const item = news.next();
      if (!item || !engine.speakUp(item.say)) return;
      news.said(item);
      said.push({ ...item, saidAt: Date.now() });
      if (said.length > 200) said.shift();
      quietSince = 0;
    }, 300);
    publish();
    return () => {
      stopDesk();
      stopNews();
      window.clearInterval(timer);
    };
  }, []);

  // A window folded or opened by hand is the person telling the desk the same thing.
  useEffect(() => {
    const desk = WorkDesk.getInstance();
    for (const order of desk.orders()) {
      const shown = modules[chatWindowId(order.conversationId)]?.presentation;
      if (shown) desk.noteWindow(order.conversationId, shown === "minimized" || shown === "closed");
    }
  }, [modules]);

  return null;
}
