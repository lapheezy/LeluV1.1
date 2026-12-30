/**
 * LÉLU — one Chat Universe conversation, as a module window body.
 *
 * The Universe lists the chats; opening one opens `chat:<id>` in the ONE
 * window host (GenesisModuleHost). Chrome, drag, resize, z-order, tabs and
 * layout are the Workspace Steward's — this file is the content:
 *
 *   the stage bar       how this conversation is staged: Chat, Cinematic,
 *                       Board, Gallery, Present, 3D (WorkspaceStewardStore,
 *                       the same state LÉLU's workspace.stage tool sets)
 *   the live turn       the same activity card the chat panel shows
 *   the stage           every stage reads the SAME stored messages through
 *                       chat/stage/conversationModel — never a copy
 *   the composer        the same send path (`lelu-universe-send`) GenesisChat
 *                       already listens to, so streaming, tools, queueing,
 *                       steering and persistence are the ones that work
 *
 * Board (React Flow) and 3D (react-three-fiber) are lazy chunks: a person
 * who never opens them never downloads them.
 */

import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { chatWindowId, useGenesis } from "../../GenesisCore";
import MultiChatStore, { type ChatMessage } from "../../../../../core/multichat/MultiChatStore";
import { hasVisibleActivity, type ChatActivity } from "../../../../../core/multichat/TurnActivity";
import WorkspaceStewardStore from "../../../../../core/interface/WorkspaceStewardStore";
import type { StageMode } from "../../../../../core/interface/WorkspaceSteward";
import ChatActivityCard from "../ChatActivity";
import ChatMarkdown, { MessageCopy } from "../ChatMarkdown";
import StudioArtifactCards from "../../studio/StudioArtifactCards";
import { currentActivity, subscribeActivity } from "../activityRecorder";
import GenesisExecutionTimeline from "../../GenesisExecutionTimeline";
import { dispatchUniverseSend, stopUniverseTurn } from "./universeEvents";
import { prepareAttachments, type ChatFile } from "./attachments";
import type { ProcessedMedia } from "../../../../../core/media/mediaProcessor";
import VoiceMicButton from "../../../../../core/voice/VoiceMicButton";
import { CircularControl } from "../../../../../core/interaction";
import { ArrowDown, ArrowUp, FileText, Maximize2, Minimize2, Minus, MoreHorizontal, Paperclip, PencilLine, Pin, PinOff, RotateCcw, Settings2, Square, X } from "lucide-react";
import VoiceInterim from "./VoiceInterim";
import PresenceVoice from "../../presence/PresenceVoice";
import { useDraft, usePresence } from "../../presence/usePresence";
import Model3DView from "../Model3DView";
import SpatialSurfaces from "../SpatialSurface";

import { buildStage, contentMessages } from "../stage/conversationModel";
import { specOf, useWorks } from "../stage/works";
import type { DeckSpec } from "../../../../../core/studio/StudioTypes";
import { artifactKey, environmentOf, recommendEnvironment } from "../../../../../core/interface/Environments";
import { parseWorkspaceCommand } from "../../../../../core/interface/WorkspaceSteward";
import StudioStore from "../../../../../core/studio/StudioStore";

const AUTO_OFF_KEY = "lelu.autoEnvironments.off";
function autoEnvironmentsOff(): boolean {
  try { return window.localStorage.getItem(AUTO_OFF_KEY) === "1"; } catch { return false; }
}
function setAutoEnvironmentsOff(off: boolean): void {
  try { if (off) window.localStorage.setItem(AUTO_OFF_KEY, "1"); else window.localStorage.removeItem(AUTO_OFF_KEY); } catch { /* best-effort */ }
}
import StageSwitcher from "../stage/StageSwitcher";
import CinematicStage from "../stage/CinematicStage";
import GalleryStage from "../stage/GalleryStage";
import PresentStage from "../stage/PresentStage";
// This window opens without the Chat Universe (the infinite strip, a deep link),
// so it brings its own styles instead of relying on the hub having loaded them.
import "./chatUniverse.css";
import "../stage/stage.css";
import "./conversation.css";
import { interruptedTurnText } from "../../../../../core/multichat/interruptedTurn";

/**
 * When this page's JavaScript started.
 *
 * A stored user message older than this was written by a page that is no
 * longer here, so no turn can be running for it: a reload (or a tab closed
 * mid-generation) leaves exactly that shape, and before this it left the
 * question sitting in the thread with no reply, no error and no way forward.
 */
const PAGE_BOOT = Date.now();

const BoardStage = lazy(() => import("../stage/BoardStage"));
// The making/finding environments and their Studio wiring: one lazy chunk.
const EnvironmentStage = lazy(() => import("../stage/EnvironmentStages"));
const ThreadStage = lazy(() => import("../thread/ThreadStage"));
const ScenesPanel = lazy(() => import("../stage/EnvironmentStages").then((m) => ({ default: m.ScenesPanel })));
const VisualsPanel = lazy(() => import("../stage/EnvironmentStages").then((m) => ({ default: m.VisualsPanel })));
const DeckExport = lazy(() => import("../stage/EnvironmentStages").then((m) => ({ default: m.DeckExport })));
const SpatialStage = lazy(() => import("../stage/SpatialStage"));

/** The turn running in this chat, from the same record the chat panel shows. */
function useLiveActivity(conversationId: string) {
  const subscribe = useCallback((cb: () => void) => subscribeActivity(cb), []);
  const snapshot = useCallback(() => currentActivity(conversationId), [conversationId]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

function useStage(conversationId: string): StageMode {
  const snapshot = useCallback(() => WorkspaceStewardStore.stageOf(conversationId), [conversationId]);
  return useSyncExternalStore(WorkspaceStewardStore.subscribe, snapshot, snapshot);
}

/** How many messages are drawn at first, and how many more each "Show earlier" brings. */
const PAGE = 60;
/** A question longer than this is folded in the thread (the whole of it is one tap away). */
const LONG_PROMPT = 900;

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function dayName(at: number): string {
  const day = new Date(at);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return day.toLocaleDateString([], { weekday: days < 7 ? "long" : undefined, day: "numeric", month: "long", ...(day.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
}

interface MessageProps {
  message: ChatMessage;
  /** What she did for this reply: its own record, or the running turn's. */
  activity: ChatActivity | null;
  streaming: boolean;
  /** Set on a question: put its words back in the composer. */
  onEdit?: (text: string) => void;
  /** Set on the latest reply: ask the same thing again. */
  onAgain?: () => void;
}

/**
 * One turn's line in the conversation. A question is a quiet plate on the
 * right; a reply is a document across the column: what she did, what she says,
 * what she made, and then what can be done with it.
 */
const Message = memo(function Message({ message: m, activity, streaming, onEdit, onAgain }: MessageProps) {
  const [whole, setWhole] = useState(false);
  const long = m.role === "user" && m.text.length > LONG_PROMPT;
  return (
    <motion.div
      className="lcu-msg"
      data-role={m.role}
      data-streaming={streaming || undefined}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
    >
      {m.role === "assistant" && activity && hasVisibleActivity(activity) ? <div className="lcu-activity"><ChatActivityCard activity={activity} /></div> : null}
      {m.role === "user" && m.attachments?.length ? (
        <div className="lcu-sent-media">
          {m.attachments.map((src, i) => <a key={i} href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={`Attachment ${i + 1}`} loading="lazy" decoding="async" /></a>)}
        </div>
      ) : null}
      <div className="lcu-bubble" data-folded={(long && !whole) || undefined}>
        {/* LÉLU writes markdown; the same renderer as the classic chat transcript. */}
        {m.role === "assistant" ? <ChatMarkdown text={m.text} /> : <p>{m.text}</p>}
        {/* A 3D file the user attached to this message, opened in the thread (Freebuff 1ba90af). */}
        {m.role === "user" && m.models?.length ? (
          <div className="lelu-cc-models">
            {m.models.map((model) => <Model3DView key={`${m.id}-${model.name}`} model={model} />)}
          </div>
        ) : null}
        {/* Documents, decks, spreadsheets and designs this reply made, with their verified files. */}
        {m.role === "assistant" && m.activity?.artifacts?.length ? <StudioArtifactCards artifacts={m.activity.artifacts} /> : null}
      </div>
      {streaming ? null : (
        <div className="lcu-msg-tools">
          {long ? <button type="button" className="lelu-cc-chip" aria-expanded={whole} onClick={() => setWhole((v) => !v)}>{whole ? "Show less" : "Show all"}</button> : null}
          <MessageCopy text={m.text} />
          {onAgain ? <button type="button" className="lelu-cc-chip" onClick={onAgain} aria-label="Ask again" title="Ask the same thing again"><RotateCcw size={14} aria-hidden /><span>Ask again</span></button> : null}
          {onEdit ? <button type="button" className="lelu-cc-chip" onClick={() => onEdit(m.text)} aria-label="Edit and send again" title="Put these words back in the composer"><PencilLine size={14} aria-hidden /><span>Edit</span></button> : null}
          <time dateTime={new Date(m.timestamp).toISOString()}>{m.origin ? `${m.origin.title} · ` : ""}{clock(m.timestamp)}</time>
        </div>
      )}
    </motion.div>
  );
}, (a, b) =>
  a.message.id === b.message.id && a.message.text === b.message.text && a.message.activity === b.message.activity && a.message.attachments === b.message.attachments
  && a.activity === b.activity && a.streaming === b.streaming && a.onEdit === b.onEdit && a.onAgain === b.onAgain);

function StageLoading({ label }: { label: string }) {
  return <div className="lst-loading" role="status">Composing the {label}…</div>;
}

export default function UniverseChatWindow({
  conversationId,
  onClose,
}: {
  conversationId: string;
  onClose: () => void;
}) {
  const genesis = useGenesis();
  const { conversations } = genesis.state;
  // Where this chat's own turn is; the stored flag is only what another device said.
  const phase = usePresence((c) => c.turns[conversationId]?.phase ?? null);
  const phaseWords = usePresence((c) => c.turns[conversationId]?.status ?? null);
  const answering = phase !== null;
  const conversation = useMemo(() => {
    const found = conversations.find((c) => c.id === conversationId) ?? null;
    return found && answering && !found.processing ? { ...found, processing: true } : found;
  }, [conversations, conversationId, answering]);
  const liveActivity = useLiveActivity(conversationId);
  const stage = useStage(conversationId);
  // The words belong to the conversation: folding, moving or reloading keeps them.
  const [draft, setDraft] = useDraft(conversationId);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [spatialTab, setSpatialTab] = useState<"scenes" | "ideas">("scenes");
  // A deck built in this conversation is what Present plays.
  const conversationWorks = useWorks(conversationId);
  const deckWork = conversationWorks.find((w) => w.kind === "deck");
  const deck = deckWork ? (specOf(deckWork) as DeckSpec) : null;
  // Files attached here ride with the message into the thread.
  const [attached, setAttached] = useState<ChatFile[]>([]);
  const [media, setMedia] = useState<ProcessedMedia[]>([]);
  const [attachNote, setAttachNote] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(PAGE);
  const fileRef = useRef<HTMLInputElement>(null);
  const moduleId = chatWindowId(conversationId);
  const presentation = genesis.state.modules[moduleId]?.presentation ?? "inline";
  const threadRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  /** Reading the end (new words keep arriving in view) or reading back (nothing moves under them). */
  const following = useRef(true);
  const [away, setAway] = useState(false);
  const messageCount = conversation?.messages.length ?? 0;
  const lastText = conversation?.messages[messageCount - 1]?.text ?? "";
  const model = useMemo(
    () => buildStage(conversation?.title ?? "", contentMessages(conversation?.messages ?? [])),
    // Rebuilt when the conversation grows or its last (streaming) message changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [conversation?.title, messageCount, lastText],
  );

  const toEnd = useCallback((smooth: boolean) => {
    const el = threadRef.current;
    if (!el) return;
    following.current = true;
    setAway(false);
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // A question just asked always brings its own end into view; anything else only follows someone already there.
  const lastRole = conversation?.messages[messageCount - 1]?.role;
  useEffect(() => {
    if (lastRole === "user" || following.current) toEnd(true);
  }, [messageCount, lastRole, stage, toEnd]);

  /* Words arriving, room taken from the thread (her words above the composer, a
     keyboard, the window resized): the end stays in sight for whoever is there. */
  useEffect(() => {
    const el = threadRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const gap = () => el.scrollHeight - el.scrollTop - el.clientHeight;
    let hand = 0;
    const byHand = () => { hand = Date.now(); };
    const onScroll = () => {
      const near = gap() < 64;
      if (near) following.current = true;
      // Only a person scrolls away; growth and resizing do not count as leaving.
      else if (Date.now() - hand < 1200) following.current = false;
      setAway(!near && !following.current);
    };
    const observer = new ResizeObserver(() => { if (following.current) el.scrollTop = el.scrollHeight; });
    observer.observe(el);
    if (innerRef.current) observer.observe(innerRef.current);
    const hands = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const name of hands) el.addEventListener(name, byHand, { passive: true });
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      for (const name of hands) el.removeEventListener(name, byHand);
      el.removeEventListener("scroll", onScroll);
    };
  }, [stage, conversation === null]);

  // "Show earlier" adds above; what was being read must not move.
  const heightBefore = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = threadRef.current;
    if (el && heightBefore.current !== null) el.scrollTop += el.scrollHeight - heightBefore.current;
    heightBefore.current = null;
  }, [shown]);

  /*
   * Read means seen: the badge clears when this conversation is on screen, and
   * a reply that lands while its window is put away sets one, whichever
   * conversation the app calls active.
   */
  const unread = conversation?.unread ?? 0;
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [conversation === null]);
  const repliesSeen = useRef(messageCount);
  // A reply that began in sight and ended out of it is unread too: it counts when it is finished.
  const wasAnswering = useRef(answering);
  useEffect(() => {
    const store = MultiChatStore.getInstance();
    const visible = onScreen && document.visibilityState === "visible";
    if (visible && unread > 0) store.markRead(conversationId);
    const finished = wasAnswering.current && !answering;
    if (!visible && lastRole === "assistant" && !answering && (finished || messageCount > repliesSeen.current)) store.markUnread(conversationId);
    if (!answering) repliesSeen.current = messageCount;
    wasAnswering.current = answering;
    if (visible) return;
    const back = () => { if (onScreen && document.visibilityState === "visible") store.markRead(conversationId); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [onScreen, unread, messageCount, lastRole, answering, conversationId]);

  // The composer grows with the words, up to a third of the window.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight) el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft, stage, onScreen]);

  // The window's own menu closes like every other: a tap elsewhere, or Escape.
  useEffect(() => {
    if (!controlsOpen) return;
    const outside = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setControlsOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setControlsOpen(false); } };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [controlsOpen]);

  const editPrompt = useCallback((text: string) => {
    setDraft(text);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [setDraft]);
  const lastAsked = useMemo(() => [...(conversation?.messages ?? [])].reverse().find((m) => m.role === "user")?.text ?? "", [conversation?.messages]);
  const { switchConversation } = genesis;
  const askAgain = useCallback(() => {
    if (!lastAsked) return;
    if (conversationId !== MultiChatStore.getInstance().getActiveId()) switchConversation(conversationId);
    dispatchUniverseSend({ text: lastAsked, conversationId });
  }, [lastAsked, conversationId, switchConversation]);

  /*
   * LÉLU arranges the environment for the work, when a turn finishes:
   * what was asked and what was made decide (Environments.recommendEnvironment,
   * rules — no model call). Only from plain Chat, never over a stage the
   * person chose; explicit layout commands already staged themselves.
   */
  const [autoNote, setAutoNote] = useState<{ stage: StageMode; reason: string } | null>(null);
  // Keyed on the reply itself arriving (a finished assistant message), not on
  // a processing flag: direct-command turns never set one. Replies that were
  // already here when the window opened are history, not new work.
  const lastMsg = conversation?.messages[conversation.messages.length - 1];
  const seenReply = useRef<string | null>(lastMsg?.id ?? null);
  const lastStatus = lastMsg?.activity?.status;
  useEffect(() => {
    if (!conversation || !lastMsg || lastMsg.role !== "assistant" || lastMsg.id === seenReply.current) return;
    if (lastStatus === "running" || conversation.processing) return;
    seenReply.current = lastMsg.id;
    if (lastMsg.provider === "lelu-environment" || lastMsg.provider === "lelu-trail") return;
    if (WorkspaceStewardStore.stageOf(conversation.id) !== "conversation") return;
    if (autoEnvironmentsOff()) return;
    const msgs = conversation.messages;
    const lastUser = [...msgs].reverse().find((m) => m.role === "user");
    if (!lastUser || parseWorkspaceCommand(lastUser.text)) return;
    const studio = StudioStore.getInstance();
    const made = (lastMsg.activity?.artifacts ?? []).map((a) => {
      const art = studio.get(a.artifactId);
      const medium = art ? (studio.latest(art).spec as { medium?: string }).medium : undefined;
      return artifactKey({ kind: art?.kind ?? a.kind, medium });
    });
    const asked = lastUser.text.replace(/^\/(research|chart|scene|film|diagram|art|data|sketch|collection)\b/, (_m, c: string) => ({ research: "research", chart: "chart of", scene: "3d scene", film: "film", diagram: "diagram", art: "artwork", data: "data on", sketch: "sketch", collection: "fashion collection" })[c] ?? c);
    // Research briefs are documents, but the work was research: the request leads there.
    const rec = /^\/research\b/.test(lastUser.text) ? recommendEnvironment(asked) : recommendEnvironment(asked, made);
    if (!rec || rec.stage === "conversation") return;
    WorkspaceStewardStore.setStage(conversation.id, rec.stage);
    if (environmentOf(rec.stage).layout === "fullscreen") WorkspaceStewardStore.setMode("fullscreen", chatWindowId(conversation.id));
    WorkspaceStewardStore.record({ by: "lelu", what: `environment → ${rec.stage}`, reasons: [`opened ${environmentOf(rec.stage).label} because ${rec.reason} (no model call)`] });
    setAutoNote(rec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMsg?.id, lastStatus, conversation?.processing]);

  if (!conversation) {
    return (
      <div className="lst-root" data-stage="conversation">
        <p className="lcu-empty">The conversation was deleted, so its window has nothing to show.</p>
        <button type="button" className="lst-chip" onClick={onClose}>Close window</button>
      </div>
    );
  }

  // Photos, video frames, readable text and 3D files, prepared the same way as in every other composer.
  const attach = async (list: FileList | File[] | null) => {
    if (!list?.length) return;
    const next = await prepareAttachments(list);
    setMedia((current) => [...current, ...next.media].slice(-4));
    setAttached((current) => [...current, ...next.files].slice(-4));
    setAttachNote(next.notices[0] ?? null);
    if (fileRef.current) fileRef.current.value = "";
  };
  const ready = Boolean(draft.trim()) || attached.length > 0 || media.length > 0;

  const send = () => {
    const text = draft.trim();
    if (!ready) return;
    if (conversation.id !== MultiChatStore.getInstance().getActiveId()) genesis.switchConversation(conversation.id);
    // Keep the words when no engine is mounted to receive them (H1.23).
    if (!dispatchUniverseSend({ text, conversationId: conversation.id, media, files: attached })) return;
    setDraft("");
    setAttached([]);
    setMedia([]);
    setAttachNote(null);
  };
  const setStage = (next: StageMode) => {
    genesis.raiseModule(moduleId);
    WorkspaceStewardStore.setStage(conversation.id, next);
    if (environmentOf(next).layout === "fullscreen") WorkspaceStewardStore.setMode("fullscreen", moduleId);
    else if (WorkspaceStewardStore.get().mode === "fullscreen") WorkspaceStewardStore.setMode("auto", moduleId);
    WorkspaceStewardStore.record({ by: "user", what: `stage → ${next}`, reasons: [`${conversation.title} staged as ${next}`] });
  };

  /**
   * The last message has no reply and no turn behind it.
   *
   * Measured on a 390x844 page (Mission 44.6): a turn was mid-generation when
   * the page was reloaded; afterwards the question was still in the thread and
   * nothing else was — no reply, no failure, no control. It is recoverable
   * with the same send path everything else uses, so it says so and offers it.
   */
  const unanswered = interruptedTurnText(conversation.messages, PAGE_BOOT, conversation.processing);

  const action = (icon: React.ReactNode, label: string, run: () => void, pressed?: boolean) => (
    <button
      type="button"
      role="menuitem"
      className="lcu-win-action"
      aria-pressed={pressed}
      onClick={() => {
        setControlsOpen(false);
        run();
      }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  // One voice session, so one window says what it is doing: the active conversation's, unless that one is not on screen.
  const activeId = genesis.state.activeConversationId;
  const activeWindow = activeId ? genesis.state.modules[chatWindowId(activeId)] : undefined;
  const ownsVoice = conversation.id === activeId || !activeWindow || activeWindow.presentation === "minimized";

  const composer = (
    <form
      data-lelu-composer
      className="lcu-win-composer lst-composer"
      data-stage-composer={stage}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {unanswered ? (
        <div className="lelu-cc-failure" data-lelu-interrupted role="status">
          <strong>That turn stopped before it answered</strong>
          <p>The page closed before a reply was saved. Nothing is still running.</p>
          <button
            type="button"
            className="lelu-cc-chip lelu-cc-chip--primary"
            onClick={() => {
              if (conversation.id !== MultiChatStore.getInstance().getActiveId()) genesis.switchConversation(conversation.id);
              dispatchUniverseSend({ text: unanswered, conversationId: conversation.id });
            }}
          >
            Try again
          </button>
        </div>
      ) : null}
      {attached.length || media.length ? (
        <div className="lcu-attached" aria-label="Attachments">
          {media.map((item, i) => (
            <span key={item.dataUrl.slice(-40) + i} className="lcu-attached-media">
              <img src={item.dataUrl} alt={item.kind === "video" ? "Video frame" : "Attached image"} />
              <button type="button" aria-label={`Remove attachment ${i + 1}`} onClick={() => setMedia((current) => current.filter((_, j) => j !== i))}><X size={12} aria-hidden /></button>
            </span>
          ))}
          {attached.map((file) => (
            <span key={file.id} className="lcu-attached-file" title={file.name}>
              <FileText size={14} aria-hidden />
              <span>{file.name}</span>
              <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setAttached((current) => current.filter((item) => item.id !== file.id))}><X size={12} aria-hidden /></button>
            </span>
          ))}
        </div>
      ) : null}
      {attachNote ? <p className="lcu-attach-note" role="status">{attachNote}</p> : null}
      {/* Attach images, documents or a 3D file (GLB/glTF/STL/OBJ) to open in the thread (Freebuff 1ba90af). */}
      <button type="button" className="lcu-tool" aria-label="Attach a file" onClick={() => fileRef.current?.click()}><Paperclip size={18} aria-hidden /></button>
      <input ref={fileRef} type="file" multiple accept="image/*,video/*,.txt,.md,.json,.csv,.pdf,.glb,.gltf,.stl,.obj" hidden onChange={(event) => void attach(event.target.files)} />
      <textarea
        ref={inputRef}
        rows={1}
        value={draft}
        placeholder="Message LÉLU"
        aria-label={`Message ${conversation.title}`}
        enterKeyHint="send"
        onChange={(e) => setDraft(e.target.value)}
        onPaste={(e) => {
          if (!e.clipboardData.files.length) return;
          e.preventDefault();
          void attach(e.clipboardData.files);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
      />
      {/* The same microphone as the Universe composer (M22.10): an open window
          replaces that composer, so without this a live voice session had no
          visible state and no stop control. */}
      <VoiceMicButton context={`chat:${conversation.id}`} showStatus={ownsVoice} />
      {/* While she answers, the empty composer offers Stop; words typed meanwhile steer her. */}
      {answering && !ready ? (
        <button type="button" className="lcu-send lcu-stop" onClick={() => stopUniverseTurn(conversation.id)} aria-label="Stop LÉLU"><Square size={14} fill="currentColor" aria-hidden /></button>
      ) : (
        <button type="submit" className="lcu-send" disabled={!ready} aria-label={`Send to ${conversation.title}`}><ArrowUp size={19} aria-hidden /></button>
      )}
    </form>
  );

  const messages = conversation.messages.slice(-shown);
  const earlier = messageCount - messages.length;
  const lastOne = conversation.messages[messageCount - 1];
  const replying = conversation.processing && lastOne?.role === "assistant";
  // The running turn's card sits with its reply: before the first word, at the end of the thread.
  const loose = hasVisibleActivity(liveActivity) && !(lastOne?.role === "assistant" && (replying || hasVisibleActivity(lastOne.activity)));

  const thread = (
    <div
      className="lcu-thread lst-thread"
      ref={threadRef}
      data-lelu-universe-thread
      data-streaming={conversation.processing ? "true" : "false"}
    >
      <div className="lcu-thread-in" ref={innerRef}>
        {messageCount === 0 ? <p className="lcu-empty">What should we work on?</p> : null}
        {earlier > 0 ? (
          <button type="button" className="lcu-earlier" data-lelu-earlier={earlier} onClick={() => { heightBefore.current = threadRef.current?.scrollHeight ?? null; following.current = false; setShown((n) => n + PAGE); }}>
            Show {Math.min(PAGE, earlier)} earlier of {earlier}
          </button>
        ) : null}
        <AnimatePresence initial={false}>
          {messages.flatMap((m, i) => {
            const last = m === lastOne;
            const day = i === 0 || dayName(messages[i - 1].timestamp) !== dayName(m.timestamp) ? dayName(m.timestamp) : null;
            const line = (
              <Message
                key={m.id}
                message={m}
                activity={last && replying && liveActivity ? liveActivity : m.activity ?? null}
                streaming={last && replying}
                onEdit={m.role === "user" ? editPrompt : undefined}
                onAgain={last && m.role === "assistant" && lastAsked ? askAgain : undefined}
              />
            );
            return day && !(i === 0 && day === "Today") ? [<div key={`day-${m.id}`} className="lcu-day" role="separator">{day}</div>, line] : [line];
          })}
        </AnimatePresence>
        {/* Live conversation: the words being recognised, as the person's line in progress. */}
        <VoiceInterim conversationId={conversation.id} />
        {loose ? (
          <div className="lcu-activity">
            <ChatActivityCard activity={liveActivity!} />
          </div>
        ) : null}
        {/* What the running turn has made so far — inside this conversation. */}
        {conversation.processing && liveActivity?.artifacts?.length ? <StudioArtifactCards artifacts={liveActivity.artifacts} /> : null}
        {/* Mission 5.7: spatial work lives in this thread, not in a destination. */}
        <SpatialSurfaces conversationId={conversation.id} />
        {conversation.processing ? (
          // What is really going on. Once words arrive, they are the sign.
          phase === "responding" ? null : (
            <div className="lpv-phase" data-lelu-universe-typing data-phase={phase ?? "working"} role="status" aria-live="polite">
              <i aria-hidden />{phaseWords ?? "Working on it"}
            </div>
          )
        ) : null}
      </div>
      {away ? (
        <button type="button" className="lcu-latest" onClick={() => toEnd(true)}>
          <ArrowDown size={15} aria-hidden />{conversation.processing ? "LÉLU is answering" : "Latest"}
        </button>
      ) : null}
    </div>
  );

  let body: React.ReactNode;
  switch (stage) {
    case "cinematic":
      body = <CinematicStage model={model} processing={conversation.processing} />;
      break;
    case "thread":
      body = (
        <Suspense fallback={<StageLoading label="thread" />}>
          <ThreadStage conversationId={conversation.id} messages={conversation.messages} processing={conversation.processing} transcript={thread} />
        </Suspense>
      );
      break;
    case "gallery":
      body = (
        <div className="lst-stack">
          <Suspense fallback={null}><VisualsPanel conversationId={conversation.id} model={model} /></Suspense>
          <GalleryStage model={model} thread={thread} />
        </div>
      );
      break;
    case "present":
      body = (
        <div className="lst-stack">
          <Suspense fallback={null}><DeckExport conversationId={conversation.id} model={model} /></Suspense>
          <PresentStage model={model} deck={deck} onExit={() => setStage("conversation")} />
        </div>
      );
      break;
    case "research":
    case "document":
    case "diagram":
    case "data":
    case "code":
    case "film":
    case "voice":
    case "studio":
      body = (
        <Suspense fallback={<StageLoading label={stage} />}>
          <EnvironmentStage stage={stage} conversationId={conversation.id} model={model} messages={conversation.messages} setStage={setStage} />
        </Suspense>
      );
      break;
    case "board":
      body = (
        <Suspense fallback={<StageLoading label="research board" />}>
          <BoardStage conversationId={conversation.id} model={model} />
        </Suspense>
      );
      break;
    case "spatial":
      body = (
        <div className="lst-stack" data-spatial-tab={spatialTab}>
          <div className="lst-subtabs" role="tablist" aria-label="3D">
            <button type="button" role="tab" aria-selected={spatialTab === "scenes"} data-on={spatialTab === "scenes"} onClick={() => setSpatialTab("scenes")}>Scenes &amp; models</button>
            <button type="button" role="tab" aria-selected={spatialTab === "ideas"} data-on={spatialTab === "ideas"} onClick={() => setSpatialTab("ideas")}>Ideas in space</button>
          </div>
          <Suspense fallback={<StageLoading label="3D environment" />}>
            {spatialTab === "ideas" ? <SpatialStage model={model} /> : <ScenesPanel conversationId={conversation.id} model={model} />}
          </Suspense>
        </div>
      );
      break;
    default:
      body = thread;
  }

  return (
    <div
      ref={rootRef}
      className="lcu-win-body lst-root"
      data-lelu-universe-window={conversation.id}
      data-stage={stage}
      data-dropping={dropping || undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false); }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDropping(false);
        void attach(e.dataTransfer.files);
      }}
    >
      <div className="lst-bar">
        <StageSwitcher stage={stage} onChange={setStage} counts={{ media: model.media.length, sections: model.sections.length }} />
        <span className="lcu-win-head-actions" ref={menuRef}>
          {conversation.processing ? <span className="lcu-live" role="status">{phaseWords ?? "Working"}</span> : null}
          {/* The one dial's reserved slot: navigation (and the way back to the primary Cosmos) stays one tap away inside a conversation, never over the composer. */}
          <span className="lelu-module-nav-slot" data-lelu-nav-slot style={{ width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }} />
          {/* The shared circular control (Freebuff's interaction system), opening this window's own controls. */}
          <CircularControl
            label="Chat controls"
            icon={<MoreHorizontal size={18} aria-hidden />}
            size={38}
            active={controlsOpen}
            ariaHasPopup
            ariaExpanded={controlsOpen}
            onPress={() => setControlsOpen((open) => !open)}
            testId="chat-window-controls"
          />
          <span className="lcu-win-controls" data-open={controlsOpen ? "true" : "false"}>
            <span className="lcu-win-controls-row" role="menu" aria-label={`${conversation.title} controls`}>
              {action(conversation.pinned ? <PinOff size={16} aria-hidden /> : <Pin size={16} aria-hidden />, conversation.pinned ? "Unpin conversation" : "Pin conversation", () => MultiChatStore.getInstance().pin(conversation.id), conversation.pinned)}
              {action(<Minus size={16} aria-hidden />, "Minimize", () => genesis.minimizeModule(moduleId))}
              {action(presentation === "expanded" ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />, presentation === "expanded" ? "Restore window" : "Maximize", () => genesis.setModulePresentation(moduleId, presentation === "expanded" ? "inline" : "expanded"))}
              {action(<Settings2 size={16} aria-hidden />, "Chat settings", () => genesis.openPanel("settings"))}
              {action(<X size={16} aria-hidden />, "Close window", onClose)}
            </span>
          </span>
        </span>
      </div>
      {autoNote && autoNote.stage === stage ? (
        <div className="lst-autonote" role="status" data-lelu-auto-environment={autoNote.stage}>
          <span>LÉLU opened <strong>{environmentOf(autoNote.stage).label}</strong> — {autoNote.reason}.</span>
          <button type="button" onClick={() => { setAutoNote(null); setStage("conversation"); }}>Back to chat</button>
          <button type="button" onClick={() => { setAutoNote(null); setAutoEnvironmentsOff(true); }}>Don't switch automatically</button>
          <button type="button" aria-label="Dismiss" onClick={() => setAutoNote(null)}><X size={14} aria-hidden /></button>
        </div>
      ) : null}
      {/* A consent point must be decidable where the person is looking. The
          card lives in GenesisExecutionTimeline, but the chat panel is
          mounted hidden behind this window and draws nothing — so the same
          card, reading the same bus and the same durable ApprovalGate, is
          rendered here. It is inert (renders nothing) without a request. */}
      <GenesisExecutionTimeline key={conversation.id} conversationId={conversation.id} approvalsOnly />
      {/* A view that draws no thread still shows what she is doing. */}
      {conversation.processing && hasVisibleActivity(liveActivity) && !["conversation", "thread", "gallery"].includes(stage) ? (
        <div className="lcu-activity lcu-activity-bar"><ChatActivityCard activity={liveActivity!} /></div>
      ) : null}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={stage}
          className="lst-stage"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {body}
        </motion.div>
      </AnimatePresence>
      <PresenceVoice place="chat" windowId={moduleId} />
      {stage === "present" ? null : composer}
    </div>
  );
}
