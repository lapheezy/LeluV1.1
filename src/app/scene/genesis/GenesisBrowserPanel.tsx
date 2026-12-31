/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS BROWSER PANEL
 *
 * LÉLU's in-app browser layer. A web application cannot launch
 * the user's native Chrome/Firefox from inside a browser sandbox,
 * so this is the honest equivalent the environment permits:
 *
 *   - Navigate: the page renders in an embedded frame.
 *   - Read for Lélu: the page's readable content is extracted via
 *     BrowserTool and pushed through the EXISTING chat/cognition
 *     pipeline (AIService.chat) — the same providers, fallback
 *     chain, memory retrieval and consolidation as any message.
 *     The result is stored through addMessage so it also lands in
 *     History and the invisible dialogue replay.
 *
 * No second browser, no second runtime, no duplicate chat.
 * ==========================================================
 */

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { LayoutGroup, motion } from "framer-motion";
import { createPortal } from "react-dom";
import { chatWindowId, useGenesis, useGenesisState } from "./GenesisCore";
import KvStore from "../../../core/storage/KvStore";
import WorkspaceStewardStore from "../../../core/interface/WorkspaceStewardStore";
import { arrangeWorkspace } from "./layout/stewardActions";
import { addSourceToBoard } from "./chat/stage/boardSources";
import "./browser/browser.css";
import AIService from "../../../core/AIService";
import MultiChatStore from "../../../core/multichat/MultiChatStore";
import { bindMessage, ownerForTask } from "../../../core/multichat/TurnOwnership";
import BrowserTool from "../../../core/browser/BrowserTool";
import { assessAccess, AuthorizationQueue, type PendingAccess } from "../../../core/browser/AuthGate";
import { assessNekoAccess, confirmNekoSession, type NekoSnapshot } from "../../../core/browser/NekoSignInGate";
import NekoFrameView from "./neko/NekoFrameView";
import { getEnvironment } from "../../../core/Environment";
import { browserStorageKey, browserWindowId, DEFAULT_BROWSER_INSTANCE, newBrowserInstance } from "../../../core/workspace/BrowserInstances";
import AgentEventBus, { type AgentEvent, type AgentResultItem } from "../../../core/agent/AgentEvents";
import { useCosmosLanguage } from "./cosmosLanguage/useCosmosLanguage";
import type { CompositionSpec } from "../../../core/interface/CosmosLanguages";
import "./cosmosLanguage/browserLanguage.css";
import useArrangement from "./browser/useArrangement";
import BrowserField, { Mark } from "./browser/BrowserField";
import BrowserTabs from "./browser/BrowserTabs";
import ArrangePanel from "./browser/ArrangePanel";
import { ENV_COMPOSITIONS } from "../../../core/environment/EnvironmentSchema";

const ai = AIService.getInstance();

interface GenesisBrowserPanelProps {
  onClose: () => void;
  /**
   * Which independent Browser session this window is.
   *
   * The default instance keeps the historical module id and storage
   * key, so every existing caller behaves exactly as before. Any
   * other id gets its own tab set, its own url and its own history,
   * which is what makes two Browser windows genuinely independent
   * rather than two panes over one session.
   */
  instanceId?: string;
}

interface LiveResearch {
  taskId: string;
  query: string;
  provider: string;
  status: "running" | "complete" | "blocked" | "error";
  results: AgentResultItem[];
  message?: string;
}

function researchFromEvent(event: AgentEvent): LiveResearch | null {
  if (event.type === "tool_selected" || event.type === "tool_started") {
    if (event.tool !== "research") return null;
    return {
      taskId: event.taskId,
      query: event.label?.replace(/^Searching\s+/i, "") ?? "",
      provider: "research providers",
      status: "running",
      results: [],
    };
  }
  if (event.type === "tool_result" && event.tool === "research") {
    return {
      taskId: event.taskId,
      query: event.query ?? "",
      provider: event.provider ?? "research providers",
      status: event.status === "error" ? "error" : "complete",
      results: event.results ?? [],
      message: event.result,
    };
  }
  return null;
}

interface BrowserTab {
  id: string;
  url: string;
  title: string;
  history: string[];
  index: number;
  /** The page this one was opened from: a branching browser draws it. */
  parent?: string;
  view: "page" | "reader";
  nonce: number;
  loaded?: boolean;
  slow?: boolean;
  hintDismissed?: boolean;
  /** Restored from a previous session: shown as a resume card, nothing mounted until tapped. */
  dormant?: boolean;
  /** The reader's verdict: true/false, null = no reader available to ask, undefined = not asked yet. */
  embeddable?: boolean | null;
  reader?: { status: "loading" | "read" | "failed"; title: string; text: string; error?: string };
}

const TABS_KEY = "lelu.browser.tabs.v1";
/** Set by whoever opens the browser on an address (e.g. a research source). */
export const PENDING_URL_KEY = "lelu.browser.pending-url";
const QUICK = [
  { label: "Wikipedia", url: "https://en.wikipedia.org/wiki/Bioluminescence" },
  { label: "NASA", url: "https://www.nasa.gov" },
  { label: "OpenStreetMap", url: "https://www.openstreetmap.org" },
  { label: "arXiv", url: "https://arxiv.org" },
];

function blankTab(): BrowserTab {
  return { id: `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, url: "", title: "", history: [], index: -1, view: "page", nonce: 0 };
}

function hostOf(url: string): string {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    return url;
  }
}

/** What a page is called: its title when known, otherwise the last part of its address. */
function nameOf(t: BrowserTab): string {
  const host = hostOf(t.url);
  if (t.title && t.title !== host) return t.title;
  try {
    const tail = decodeURIComponent(new URL(t.url).pathname.split("/").filter(Boolean).at(-1) ?? "").replace(/\.\w{2,5}$/, "").replace(/[-_+]+/g, " ").trim();
    return tail && tail.length < 60 ? tail.charAt(0).toUpperCase() + tail.slice(1) : host;
  } catch { return host; }
}

function loadTabs(storageKey: string = TABS_KEY): BrowserTab[] {
  try {
    const saved = KvStore.getInstance().get<{ tabs?: BrowserTab[] }>(storageKey);
    const tabs = (saved?.tabs ?? []).filter((t) => t && typeof t.id === "string").map((t) => ({ ...t, view: "page" as const, nonce: t.nonce ?? 0, dormant: Boolean(t.url) }));
    return tabs.length ? tabs : [blankTab()];
  } catch {
    return [blankTab()];
  }
}

function loadActive(tabs: BrowserTab[], storageKey: string = TABS_KEY): string {
  try {
    const id = KvStore.getInstance().get<{ activeId?: string }>(storageKey)?.activeId;
    return id && tabs.some((t) => t.id === id) ? id : tabs[0].id;
  } catch {
    return tabs[0].id;
  }
}


/**
 * How the Browser speaks the active composition (Infinite Cosmos). The
 * navigation, tabs, reader and every action are the same code in every
 * composition; what changes is where the tabs live, what the address
 * line is, how actions are labelled and whether a masthead reads out the
 * page. Labels keep their accessible names, so nothing a person or a
 * test reaches for moves out from under them.
 */
interface BrowserVoice {
  placeholder: string;
  go: string;
  back: string;
  forward: string;
  reload: string;
  action: (key: "reader" | "read" | "beside" | "board", text: string) => string;
}

const FKEY: Record<"reader" | "read" | "beside" | "board", string> = { reader: "F2", read: "F3", beside: "F4", board: "F5" };
const FOOTNOTE: Record<"reader" | "read" | "beside" | "board", string> = { reader: "¹", read: "²", beside: "³", board: "⁴" };
const SWITCH: Record<"reader" | "read" | "beside" | "board", string> = { reader: "READER", read: "READ", beside: "DOCK", board: "BOARD" };

function browserVoice(composition: CompositionSpec): BrowserVoice {
  // An environment's browser differs in structure, not in jargon: the words stay the plain ones.
  if ((ENV_COMPOSITIONS as readonly string[]).includes(composition.id)) return { placeholder: "Search or enter an address", go: "→", back: "‹", forward: "›", reload: "↻", action: (_k, t) => t.replace(/^[^A-Za-z]+/, "") };
  switch (composition.browser.address) {
    case "prompt":
      return { placeholder: "open <address or search>", go: "↵", back: "<-", forward: "->", reload: "r", action: (k, t) => `${FKEY[k]} ${t.replace(/^[^A-Za-z]+/, "")}` };
    case "headline":
      return composition.browser.actions === "footnotes"
        ? { placeholder: "Search the record, or enter an address", go: "Go", back: "‹", forward: "›", reload: "↻", action: (k, t) => `${FOOTNOTE[k]} ${t.replace(/^[^A-Za-z]+/, "")}` }
        : { placeholder: "Address / Search", go: "Go →", back: "←", forward: "→", reload: "↻", action: (_k, t) => t.replace(/^[^A-Za-z]+/, "") };
    case "block":
      return { placeholder: "TYPE AN ADDRESS!", go: "GO!", back: "◀", forward: "▶", reload: "↻", action: (_k, t) => t.replace(/^[^A-Za-z]+/, "").toUpperCase() };
    case "reticle":
      return { placeholder: "ACQUIRE TARGET — address or query", go: "⌖", back: "◁", forward: "▷", reload: "⟲", action: (_k, t) => t.replace(/^[^A-Za-z]+/, "").toUpperCase() };
    case "plate":
      return { placeholder: "ENTER ADDRESS", go: "EXEC", back: "◂", forward: "▸", reload: "RST", action: (k) => SWITCH[k] };
    case "pebble":
      return { placeholder: "Where shall we wander?", go: "❀", back: "‹", forward: "›", reload: "↻", action: (_k, t) => t.replace(/^[^A-Za-z]+/, "") };
    default:
      if (composition.browser.actions === "stamps") {
        return { placeholder: "所 · address or search", go: "→", back: "‹", forward: "›", reload: "↻", action: (_k, t) => `「${t.replace(/^[^A-Za-z]+/, "")}」` };
      }
      return { placeholder: "Search or enter a web address", go: "→", back: "‹", forward: "›", reload: "⟳", action: (_k, t) => t };
  }
}

/** The masthead / readout above the page, for compositions that draw one. */
function BrowserMasthead({ composition, host, url, tabIndex, tabCount, historyLength }: { composition: CompositionSpec; host: string; url: string; tabIndex: number; tabCount: number; historyLength: number }) {
  const secure = url.startsWith("https://");
  const where = host || "nowhere yet";
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  switch (composition.id) {
    case "console":
      return (
        <div className="lbr-mast" data-cl-mast="console">
          <span>lelu@cosmos:~/browser$ open {url || "--"}</span>
          <span>tab {tabIndex}/{tabCount} · hist {historyLength} · {secure ? "tls" : "plain"}</span>
        </div>
      );
    case "grid":
      return (
        <div className="lbr-mast" data-cl-mast="grid">
          <b>{String(tabIndex).padStart(2, "0")}</b>
          <span>
            <strong>{where}</strong>
            <small>Tab {tabIndex} of {tabCount} · {historyLength} visited</small>
          </span>
        </div>
      );
    case "editorial":
      return (
        <div className="lbr-mast" data-cl-mast="editorial">
          <small>{date}</small>
          <strong>The Browser</strong>
          <small>{where} · Vol. {tabIndex}, No. {Math.max(1, historyLength)}</small>
        </div>
      );
    case "hud":
      return (
        <div className="lbr-mast" data-cl-mast="hud">
          <span>TGT ▸ {where.toUpperCase()}</span>
          <span>LINK {tabIndex}/{tabCount}</span>
          <span>TRACE {historyLength}</span>
          <span data-secure={secure}>{secure ? "SECURE" : "OPEN"}</span>
        </div>
      );
    case "bezel":
      return (
        <div className="lbr-mast" data-cl-mast="bezel">
          <span className="lbr-led">{where.toUpperCase().slice(0, 28)}</span>
          <span className="lbr-led lbr-led-2">CH {String(tabIndex).padStart(2, "0")}</span>
          <span className="lbr-lamp" data-on={secure} title={secure ? "secure" : "not secure"} />
        </div>
      );
    default:
      return null;
  }
}

export default function GenesisBrowserPanel({
  onClose: _onClose,
  instanceId = DEFAULT_BROWSER_INSTANCE,
}: GenesisBrowserPanelProps) {
  /*
   * THIS session's storage key. Scoping it per instance is the whole
   * fix for shared mutable state: two Browser windows no longer read
   * and write one `lelu.browser.tabs.v1` entry.
   */
  const storageKey = browserStorageKey(instanceId);
  const cosmos = useCosmosLanguage();
  const voice = browserVoice(cosmos.composition);
  const { a: arrangement, apply: rearrange, form: browserForm, tabForm, toolbar, shape, inWorld } = useArrangement(storageKey);
  const [arranging, setArranging] = useState(false);
  const [chromeOpen, setChromeOpen] = useState(false);
  const { addMessage, notify } = useGenesisState();
  // Neko (m1k1o/neko) self-hosted virtual browser: when VITE_NEKO_URL is
  // configured the panel can switch the embedded surface to the LIVE Neko
  // web client — a real, rendered browser session (WebRTC), not an iframe
  // of the target page. The join password stays server-side; the client
  // embeds the public client URL as-is.
  const nekoUrl = getEnvironment().nekoUrl.trim();
  const [mode, setMode] = useState<"inline" | "neko">("inline");
  const [nekoStatus, setNekoStatus] = useState<"checking" | "reachable" | "unavailable" | "unconfigured">(
    nekoUrl ? "checking" : "unconfigured",
  );
  // Nothing is fetched until someone navigates. The panel used to mount a
  // live wikipedia.org frame on open, so every arrival in the Cosmos carried
  // a third-party page, its network retries and its own renderer into a
  // spatial transition — measured: the renderer died during the next scene
  // change with the embedded page mounted.
  const [address, setAddress] = useState("");
  /*
   * Tabs: several real browsing sessions, each with its own back/forward
   * history and its own view (the page, or LÉLU's reader of it). Persisted,
   * so a reload — or the Workspace Steward folding this window into a tab —
   * never loses what was open.
   */
  const [tabs, setTabs] = useState<BrowserTab[]>(() => loadTabs(storageKey));
  const [activeId, setActiveId] = useState<string>(() => loadActive(tabs, storageKey));
  const [notice, setNotice] = useState<string | null>(null);
  const genesis = useGenesis();
  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const current = activeTab?.url ?? "";
  // Neko live: join with the client URL the server prepares for this machine, and open
  // whatever address is current inside Neko's own browser (it is a separate, real
  // Chromium: Google, ChatGPT and other sites that refuse embedding render there).
  const [nekoClient, setNekoClient] = useState<string | null>(null);
  const [nekoFrames, setNekoFrames] = useState(false);
  const [nekoNav, setNekoNav] = useState<{ url: string; ok: boolean; detail: string } | null>(null);
  // Read the page Neko's Chromium currently shows (through the server, never exposing cookies).
  const inspectNekoPage = useCallback(async (): Promise<NekoSnapshot> => {
    try {
      const response = await fetch("/api/neko/inspect", { signal: AbortSignal.timeout(7000) });
      const payload = (await response.json().catch(() => ({ ok: false }))) as NekoSnapshot;
      return { ...payload, ok: Boolean(response.ok && payload.ok) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }, []);
  useEffect(() => {
    if (mode !== "neko" || nekoClient) return;
    void fetch("/api/neko/client")
      .then((r) => r.json() as Promise<{ url?: string; frameFallback?: boolean }>)
      .then((j) => {
        setNekoClient(j.url ?? null);
        setNekoFrames(Boolean(j.frameFallback));
      })
      .catch(() => setNekoClient(null));
  }, [mode, nekoClient]);
  useEffect(() => {
    if (mode !== "neko" || !current || !/^https?:/i.test(current)) return;
    let live = true;
    void (async () => {
      try {
        const response = await fetch("/api/neko/navigate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: current }) });
        const j = (await response.json().catch(() => ({}))) as { ok?: boolean; detail?: string };
        const ok = response.ok && Boolean(j.ok);
        if (!live) return;
        setNekoNav({ url: current, ok, detail: j.detail ?? "" });
        if (!ok) return;
        // Let Chromium render the page, then check whether it is a sign-in wall
        // (Freebuff account, expired session). If it is, pause beside the live view.
        await new Promise((resolve) => setTimeout(resolve, 2500));
        if (!live) return;
        const snapshot = await inspectNekoPage();
        if (!live || !snapshot.ok) return;
        const verdict = assessNekoAccess(snapshot);
        if (verdict.verdict === "auth-required") {
          const pending = AuthorizationQueue.getInstance().request({ ...verdict, url: snapshot.url || current });
          setPendingSource("neko");
          setPendingAccess(pending);
          setSummary(verdict.reason);
        }
      } catch (error) {
        if (live) setNekoNav({ url: current, ok: false, detail: error instanceof Error ? error.message : String(error) });
      }
    })();
    return () => {
      live = false;
    };
  }, [inspectNekoPage, mode, current]);
  useEffect(() => {
    try {
      KvStore.getInstance().set(storageKey, { tabs: tabs.map(({ reader: _r, slow: _s, embeddable: _e, hintDismissed: _h, dormant: _d, ...t }) => t), activeId });
    } catch {
      /* best-effort */
    }
  }, [tabs, activeId, storageKey]);

  const patchTab = useCallback((id: string, patch: Partial<BrowserTab> | ((t: BrowserTab) => Partial<BrowserTab>)) => {
    setTabs((all) => all.map((t) => (t.id === id ? { ...t, ...(typeof patch === "function" ? patch(t) : patch) } : t)));
  }, []);
  /** Navigate the active tab (pushes its history). */
  const setCurrent = useCallback((url: string) => {
    // A new address cancels an old sign-in pause; the pause belongs to the page that raised it.
    setPendingAccess(null);
    setSignInStage(false);
    setTabs((all) => {
      const id = all.some((t) => t.id === activeIdRef.current) ? activeIdRef.current : all[0]?.id;
      return all.map((t) => {
        if (t.id !== id || t.history[t.index] === url) return t;
        const history = [...t.history.slice(0, t.index + 1), url];
        return { ...t, url, title: hostOf(url), history, index: history.length - 1, view: "page", reader: undefined, slow: false, loaded: false, embeddable: undefined, dormant: false, nonce: t.nonce + 1 };
      });
    });
  }, []);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  /** Pages in the order they were last read. Only the latest few stay running; the rest wait for a tap. */
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => setRecent((r) => (r[0] === activeId ? r : [activeId, ...r.filter((x) => x !== activeId)].slice(0, 24))), [activeId]);
  const selectTab = (id: string) => {
    setActiveId(id);
    setAddress(tabs.find((t) => t.id === id)?.url ?? "");
  };
  const newTab = (url?: string) => {
    const tab: BrowserTab = { ...blankTab(), ...(url && activeTab?.url ? { parent: activeTab.id } : {}) };
    setTabs((all) => [...all, tab]);
    setActiveId(tab.id);
    activeIdRef.current = tab.id;
    setAddress("");
    if (url) setTimeout(() => go(url), 0);
  };
  const closeTab = (id: string) => {
    rearrange({ op: "forget", id });
    setTabs((all) => {
      const rest = all.filter((t) => t.id !== id);
      const next = rest.length ? rest : [blankTab()];
      if (id === activeIdRef.current) {
        setActiveId(next[next.length - 1].id);
        setAddress(next[next.length - 1].url);
      }
      return next;
    });
  };
  /** Brings a saved layout back, opening again any of its pages that were closed since. */
  const restoreLayout = (name: string) => {
    const saved = arrangement.saved.find((x) => x.name === name);
    if (!saved) return;
    const ids: Record<string, string> = {}, add: BrowserTab[] = [];
    for (const p of saved.pages) {
      if (tabs.some((t) => t.id === p.id) || !p.url) continue;
      const tab: BrowserTab = { ...blankTab(), url: p.url, title: p.title, history: [p.url], index: 0 };
      ids[p.id] = tab.id;
      add.push(tab);
    }
    if (add.length) setTabs((all) => [...all.filter((t) => t.url || all.length === 1 || t.id === activeIdRef.current), ...add]);
    rearrange({ op: "load", name, ids });
  };
  const step = (delta: number) => {
    if (!activeTab) return;
    const index = Math.max(0, Math.min(activeTab.history.length - 1, activeTab.index + delta));
    const url = activeTab.history[index];
    patchTab(activeTab.id, { index, url, title: hostOf(url), view: "page", reader: undefined, slow: false, loaded: false, embeddable: undefined, dormant: false, nonce: activeTab.nonce + 1 });
    setAddress(url);
  };
  const reload = () => activeTab && patchTab(activeTab.id, (t) => ({ nonce: t.nonce + 1, loaded: false, slow: false, dormant: false }));
  const markLoaded = (id: string) => {
    patchTab(id, { loaded: true, slow: false });
    // The "blank?" hint is a moment's offer, not a fixture over the page.
    setTimeout(() => patchTab(id, { hintDismissed: true }), 7000);
  };
  // Before trusting the frame, ask the reader whether this site may be
  // embedded at all. A refusal switches the tab to Reader with the text
  // already fetched; no answer (no reader here) leaves the hint strip.
  useEffect(() => {
    const tab = activeTab;
    if (!tab?.url || tab.dormant || tab.embeddable !== undefined || mode === "neko") return;
    let cancelled = false;
    const { id, url } = tab;
    void BrowserTool.probe(url).then((verdict) => {
      if (cancelled) return;
      if (!verdict) {
        patchTab(id, (t) => (t.url === url ? { embeddable: null } : {}));
        // No answer (Google blocks the reader as well): with Neko up, show the real page there.
        if (nekoStatus === "reachable") {
          setMode("neko");
          setNotice(`${hostOf(url)} can't be embedded here — opened live in Neko`);
          setTimeout(() => setNotice(null), 4000);
        }
        return;
      }
      patchTab(id, (t) =>
        t.url !== url
          ? {}
          : verdict.embeddable
            ? { embeddable: true }
            : { embeddable: false, view: "reader", title: verdict.title || t.title, reader: { status: verdict.text ? "read" : "failed", title: verdict.title, text: verdict.text, error: "The site refuses to be embedded and returned no readable text." } },
      );
      if (!verdict.embeddable && nekoStatus === "reachable") {
        // A real page beats a text reader: Neko renders it in its own browser.
        setMode("neko");
        setNotice(`${hostOf(url)} refuses to be embedded — opened live in Neko`);
        setTimeout(() => setNotice(null), 4000);
      } else if (!verdict.embeddable) {
        setNotice(`${hostOf(url)} refuses to be embedded — showing LÉLU's reader`);
        setTimeout(() => setNotice(null), 4000);
      }
    });
    return () => {
      cancelled = true;
    };
    // Keyed on the tab's identity and URL, not on every change to the tab object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab?.id, activeTab?.url, activeTab?.embeddable, mode, patchTab, nekoStatus]);

  // A page that never reports loading is most often a site refusing to be
  // embedded: say so and offer the reader instead of a blank white box.
  useEffect(() => {
    if (!activeTab?.url || activeTab.dormant || activeTab.loaded || activeTab.view !== "page") return;
    const id = activeTab.id;
    const timer = setTimeout(() => patchTab(id, (t) => (t.loaded ? {} : { slow: true })), 9000);
    return () => clearTimeout(timer);
  }, [activeTab?.id, activeTab?.url, activeTab?.nonce, activeTab?.loaded, activeTab?.view, activeTab?.dormant, patchTab]);
  const toggleReader = async (activeTab: BrowserTab | undefined) => {
    if (!activeTab?.url) return;
    if (activeTab.view === "reader") {
      patchTab(activeTab.id, { view: "page" });
      return;
    }
    const id = activeTab.id;
    patchTab(id, { view: "reader", slow: false, reader: activeTab.reader ?? { status: "loading", title: "", text: "" } });
    if (activeTab.reader && activeTab.reader.status !== "loading") return;
    const page = await BrowserTool.visit(activeTab.url);
    patchTab(id, {
      title: page.title || hostOf(page.url),
      reader: page.status === "read" ? { status: "read", title: page.title, text: page.text } : { status: "failed", title: page.title, text: "", error: page.error ?? "The page could not be read." },
    });
  };
  /** Browser beside the conversation: the Workspace Steward's split, locally. */
  const besideChat = () => {
    const conversationId = genesis.state.activeConversationId;
    const result = arrangeWorkspace(
      {
        modules: () => genesis.state.modules,
        openModule: genesis.openModule,
        setModulePresentation: genesis.setModulePresentation,
        raiseModule: genesis.raiseModule,
        activeConversationId: () => conversationId ?? null,
      },
      "split",
      ["browser", ...(conversationId ? [chatWindowId(conversationId)] : [])],
      "user",
    );
    setNotice(result.ok ? "Beside the chat" : result.detail);
    setTimeout(() => setNotice(null), 2500);
  };
  /** Browser → canvas: this page becomes a source on the conversation's research board. */
  const toBoard = () => {
    const conversationId = genesis.state.activeConversationId;
    if (!activeTab?.url || !conversationId) return;
    addSourceToBoard(conversationId, { title: activeTab.title || hostOf(activeTab.url), href: activeTab.url });
    WorkspaceStewardStore.setStage(conversationId, "board");
    besideChat();
    setNotice("Added to the research board");
    setTimeout(() => setNotice(null), 2500);
  };
  const [reading, setReading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [pendingAccess, setPendingAccess] = useState<PendingAccess | null>(null);
  const [pendingSource, setPendingSource] = useState<"reader" | "neko">("reader");
  const [resumingAccess, setResumingAccess] = useState(false);
  // After Heru presses the sign-in button, the Browser window shows the real
  // sign-in page beside the card so he types his own username and password there.
  const [signInStage, setSignInStage] = useState(false);
  // The sign-in card is rendered in a portal above every decoration (the LÉLU
  // companion hologram is fixed at z 145, above module windows). It is anchored
  // to the right side of the stage so it sits BESIDE the live video / page,
  // never over it, and its retry/cancel buttons are always on top and clickable.
  const SIGNIN_CARD_W = 320;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [cardBox, setCardBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useEffect(() => {
    if (!signInStage || !pendingAccess) {
      setCardBox(null);
      return;
    }
    const measure = () => {
      const node = stageRef.current;
      if (!node) return;
      const r = node.getBoundingClientRect();
      setCardBox({ left: Math.max(0, r.right - SIGNIN_CARD_W), top: Math.max(0, r.top), width: SIGNIN_CARD_W, height: Math.max(120, r.height) });
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (observer && stageRef.current) observer.observe(stageRef.current);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [pendingAccess, signInStage]);
  const clearPendingAccess = useCallback(() => {
    setPendingAccess(null);
    setSignInStage(false);
  }, []);
  // Heru's rule: one clear button opens (or brings to the front) the Browser window
  // on the sign-in page. The Browser window is the one place to type credentials;
  // LÉLU has no username or password field and never sees or stores them.
  const openSignInBrowser = useCallback(() => {
    if (!pendingAccess) return;
    const module = genesis.state.modules["browser"];
    const presentation = module?.presentation;
    if (!module || presentation === "closed" || presentation === "minimized") {
      genesis.openModule("browser");
    } else if (presentation === "inline" && typeof window !== "undefined") {
      const width = Math.min(980, Math.max(320, window.innerWidth - 24));
      const height = Math.min(600, Math.max(260, window.innerHeight - 96));
      if (module.size && (module.size.width < width - 40 || module.size.height < height - 40)) {
        genesis.resizeModule("browser", { width, height });
      }
    }
    // Bring the existing window ABOVE every decoration (the LÉLU companion
    // hologram is fixed at z 145) without changing presentation (a remount
    // would drop the live pause state). The sign-in card then sits above all
    // art, and in Neko mode it stays in the flex column beside the live video.
    const keepPresentation = module && presentation !== "closed" && presentation !== "minimized" ? presentation : "inline";
    genesis.applyModuleLayout({ browser: { presentation: keepPresentation, zIndex: 5000 } });
    const target = pendingAccess.url || activeTab?.url || "";
    if (activeTab && target && activeTab.url !== target) {
      patchTab(activeTab.id, { url: target, title: hostOf(target), view: "page", reader: undefined, embeddable: undefined, dormant: false, loaded: false, nonce: activeTab.nonce + 1 });
      setAddress(target);
    } else if (activeTab && (activeTab.view !== "page" || activeTab.dormant)) {
      patchTab(activeTab.id, { view: "page", dormant: false, nonce: activeTab.nonce + 1 });
    }
    if (pendingSource === "neko" && nekoStatus === "reachable") setMode("neko");
    setSignInStage(true);
  }, [activeTab, genesis, nekoStatus, patchTab, pendingAccess, pendingSource]);
  // Retry: for the public reader this re-fetches the page; for the Neko path it
  // reads Neko's own page again to confirm the session Heru created himself.
  const retryPendingAccess = useCallback(async () => {
    if (!pendingAccess) return;
    setResumingAccess(true);
    try {
      if (pendingSource === "neko") {
        const snapshot = await inspectNekoPage();
        const confirmation = confirmNekoSession(snapshot, pendingAccess.url);
        if (confirmation.ok) {
          AuthorizationQueue.getInstance().cancel(pendingAccess.id);
          clearPendingAccess();
          setSummary(confirmation.reason);
        } else {
          setSummary(confirmation.reason);
        }
        return;
      }
      const resumed = await AuthorizationQueue.getInstance().resume(pendingAccess.id);
      if (resumed.ok) {
        clearPendingAccess();
        setSummary("Access granted — reading it now.");
      } else {
        setSummary(resumed.reason);
      }
    } finally {
      setResumingAccess(false);
    }
  }, [clearPendingAccess, inspectNekoPage, pendingAccess, pendingSource]);
  const cancelPendingAccess = useCallback(() => {
    if (pendingAccess) AuthorizationQueue.getInstance().cancel(pendingAccess.id);
    clearPendingAccess();
    setSummary("Paused read cancelled.");
  }, [clearPendingAccess, pendingAccess]);
  const [research, setResearch] = useState<LiveResearch | null>(null);

  useEffect(() => {
    if (!nekoUrl) return;
    let cancelled = false;
    void fetch("/api/neko/status", { signal: AbortSignal.timeout(7000) })
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as { reachable?: boolean };
        if (!cancelled) setNekoStatus(response.ok && payload.reachable ? "reachable" : "unavailable");
      })
      .catch(() => {
        if (!cancelled) setNekoStatus("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [nekoUrl]);

  // Hydrate from the real event history, then follow the same live bus so
  // a fast request cannot disappear between tool completion and mount.
  useEffect(() => {
    const bus = AgentEventBus.getInstance();
    const recent = bus.recent(60);
    for (const event of recent) {
      const next = researchFromEvent(event);
      if (next) setResearch((current) => current?.taskId === next.taskId
        ? { ...current, ...next }
        : next);
      if (event.type === "browser_result") {
        setAddress(event.url);
        setCurrent(event.url);
        setSummary(event.excerpt ?? event.error ?? null);
      }
    }
    return bus.subscribe((event) => {
      // Another conversation's page is not this view's to show: following
      // it navigated this panel (and its iframe) to whatever any chat's
      // turn was reading.
      const owner = ownerForTask(event.taskId);
      if (owner && owner !== MultiChatStore.getInstance().getActiveId()) return;
      const next = researchFromEvent(event);
      if (next) setResearch((current) => current?.taskId === next.taskId
        ? { ...current, ...next }
        : next);
      if (event.type === "browser_result") {
        setAddress(event.url);
        setCurrent(event.url);
        setSummary(event.excerpt ?? event.error ?? null);
      }
    });
  }, [setCurrent]);

  // Real navigation → real event: the canonical bus records it, the
  // surface controller opens this panel, and chat renders the browser
  // surface inline — one execution state, many views.
  const go = useCallback((raw?: string) => {
    const target = BrowserTool.normalizeUrl(raw ?? address);
    if (!target) {
      return;
    }
    setAddress(target);
    setCurrent(target);
    setSummary(null);
    AgentEventBus.getInstance().emit({
      type: "browser_opened",
      taskId: `browser-${Date.now()}`,
      url: target,
    });
  }, [address, setCurrent]);

  // Chat surfaces (search results, page cards) navigate this panel by
  // dispatching genesis-browser-goto — the same surface the user sees.
  useEffect(() => {
    function onGoto(event: Event) {
      const detail = (event as CustomEvent).detail as { url?: string } | null;
      const url = detail?.url;
      if (url && BrowserTool.normalizeUrl(url)) {
        setAddress(url);
        setCurrent(url);
        setSummary(null);
        AgentEventBus.getInstance().emit({
          type: "browser_opened",
          taskId: `browser-${Date.now()}`,
          url: BrowserTool.normalizeUrl(url)!,
        });
      }
    }
    window.addEventListener("genesis-browser-goto", onGoto);
    // An address left for a browser that was not mounted yet (or remounting):
    // collected here, so a hand-off can never be lost to timing.
    try {
      const pending = window.sessionStorage.getItem(PENDING_URL_KEY);
      if (pending) {
        window.sessionStorage.removeItem(PENDING_URL_KEY);
        onGoto(new CustomEvent("genesis-browser-goto", { detail: { url: pending } }));
      }
    } catch {
      /* storage unavailable: the event path still works */
    }
    return () => window.removeEventListener("genesis-browser-goto", onGoto);
  }, [setCurrent]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      go();
    }
  };

  /*
   * Read the page and push it through the ONE chat pipeline: the
   * extracted content becomes a message to LÉLU, providers/fallback/
   * cognition/memory run exactly as in chat, and the reply is stored
   * through addMessage (History + dialogue replay) and shown here.
   */
  const readForLelu = useCallback(async () => {
    if (reading) {
      return;
    }
    if (!current) {
      notify("Lélu Browser", "Navigate to a page first.");
      return;
    }
    setReading(true);
    setSummary(null);
    try {
      const result = await BrowserTool.visit(current);
      const taskId = `browser-${Date.now()}`;
      AgentEventBus.getInstance().emit({
        type: "browser_result",
        taskId,
        url: result.url,
        title: result.title,
        excerpt: result.excerpt,
        status: result.status,
        error: result.error,
      });
      const assessment = assessAccess(result);
      if (assessment.verdict === "auth-required") {
        const pending = AuthorizationQueue.getInstance().request(assessment);
        setPendingSource("reader");
        setPendingAccess(pending);
        setSummary(assessment.reason);
        return;
      }
      if (result.status !== "read") {
        setSummary(result.error ?? "I couldn't read that page.");
        return;
      }

      const request = [
        `I opened a page in my in-app browser. Read it and tell me what it's about in a few sentences.`,
        ``,
        `Page: ${result.title}`,
        `URL: ${result.url}`,
        ``,
        result.excerpt,
      ].join("\n");

      // The REAL page result is emitted on the canonical bus so the chat
      // exchange renders the actual read inline (same event the timeline
      // and workspace layer consume).
      AgentEventBus.getInstance().emit({
        type: "tool_result",
        taskId,
        tool: "browser",
        result: result.excerpt.slice(0, 1200),
        results: [{ title: result.title, url: result.url, type: "page", content: result.excerpt }],
      });

      // The conversation this read was asked from owns its record and the
      // reply, even if the user switches before it arrives.
      const conversationId = MultiChatStore.getInstance().getActiveId();
      const userId = crypto.randomUUID();
      bindMessage(userId, conversationId);
      addMessage({
        id: userId,
        role: "user",
        text: `[Browser] Read ${result.url}`,
        timestamp: Date.now(),
        source: "local",
      });
      const response = await ai.chat(request, undefined, undefined, { conversationId, surface: "browser" });
      const reply = response.text.trim();
      // The reply was already emitted (and stored) under its own id; writing
      // a second copy under a new id showed it twice.
      if (typeof response.metadata?.messageId !== "string") {
        const replyId = crypto.randomUUID();
        bindMessage(replyId, conversationId);
        addMessage({
          id: replyId,
          role: "assistant",
          text: reply,
          timestamp: Date.now(),
          source: response.provider === "brain" || response.provider === "offline" ? "local" : "ai",
          provider: response.provider,
        });
      }

      setSummary(reply);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      setSummary(text);
      notify("Lélu Error", text);
    } finally {
      setReading(false);
    }
  }, [addMessage, current, notify, reading]);

  const active = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const host = (() => {
    try {
      return active?.url ? new URL(active.url).hostname.replace(/^www\./, "") : "";
    } catch {
      return active?.url ?? "";
    }
  })();

  const at = new Map(arrangement.order.map((id, i) => [id, i]));
  const ordered = [...tabs].sort((p, q) => (at.get(p.id) ?? 1e3 + tabs.indexOf(p)) - (at.get(q.id) ?? 1e3 + tabs.indexOf(q)));
  const pages = ordered.map((t) => ({ id: t.id, url: t.url, title: nameOf(t), parent: t.parent }));
  const running = new Set([...new Set([active.id, ...recent])].filter((id) => tabs.some((t) => t.id === id)).slice(0, typeof window !== "undefined" && window.innerWidth < 720 ? 4 : 8));
  const wake = (id: string) => { selectTab(id); patchTab(id, (t) => ({ dormant: false, loaded: false, slow: false, nonce: t.nonce + 1 })); };
  const renderPage = (tab: BrowserTab) => {
    const name = hostOf(tab.url);
    if (!tab.url) return (
          <div className="lbr-idle" data-lelu-browser-idle>
            <h2>Where to?</h2>
            <p>Type an address or a search. Nothing loads until you do.</p>
            <div className="lbr-quick">
              {QUICK.map((q) => <button key={q.url} type="button" className="lbr-chip" onClick={() => go(q.url)}>{q.label}</button>)}
            </div>
          </div>
    );
    if (tab.dormant || !running.has(tab.id)) return (
          <div className="lbr-idle" data-lelu-browser-idle data-dormant>
            <h2>{tab.title || name}</h2>
            <p>{tab.dormant ? "Kept from your last session. Nothing is loaded until you resume it." : "Resting, so the pages you are reading stay quick."}</p>
            <div className="lbr-quick">
              <button type="button" className="lbr-chip" onClick={() => wake(tab.id)}>Resume {name}</button>
            </div>
          </div>
    );
    return (
          <>
            <iframe
              key={`${tab.id}:${tab.url}:${tab.nonce}`}
              src={tab.url}
              title="Lélu in-app browser"
              referrerPolicy="no-referrer-when-downgrade"
              loading="lazy"
              onLoad={() => markLoaded(tab.id)}
              style={{ visibility: tab.view === "reader" ? "hidden" : undefined }}
            />
            {tab.view === "reader" ? (
              <article className="lbr-reader" data-lelu-browser-reader data-status={tab.reader?.status ?? "loading"}>
                {!tab.reader || tab.reader.status === "loading" ? (
                  <p className="lbr-muted">Reading {name} with LÉLU's page reader…</p>
                ) : tab.reader.status === "read" ? (
                  <>
                    <span className="lbr-eyebrow">{name} · reader view</span>
                    <h1>{tab.reader.title}</h1>
                    {tab.reader.text.split(/\n{2,}/).slice(0, 80).map((para, i) => <p key={i}>{para}</p>)}
                  </>
                ) : (
                  <>
                    <span className="lbr-eyebrow">{name}</span>
                    <h1>This page couldn't be read here</h1>
                    <p>{tab.reader.error}</p>
                    <p className="lbr-muted">The page view above may still show it; sites that refuse embedding and reading can be opened in your own browser.</p>
                    <a href={tab.url} target="_blank" rel="noreferrer" className="lbr-chip">Open {name} in a new browser tab ↗</a>
                  </>
                )}
              </article>
            ) : null}
            {tab.view === "page" && !tab.slow && tab.embeddable === null && tab.loaded && !tab.hintDismissed ? (
              <div className="lbr-hint" role="note">
                Blank?
                <button type="button" className="lbr-chip" onClick={() => void toggleReader(tab)}>Reader</button>
                <a className="lbr-chip" href={tab.url} target="_blank" rel="noreferrer">Open ↗</a>
                <button type="button" className="lbr-x" aria-label="Dismiss" onClick={() => patchTab(tab.id, { hintDismissed: true })}>×</button>
              </div>
            ) : null}
            {tab.view === "page" && tab.slow ? (
              <div className="lbr-slow" role="status">
                {name} hasn't finished showing — some sites refuse to be embedded.
                <button type="button" className="lbr-chip" onClick={() => void toggleReader(tab)}>Open Reader</button>
                <a className="lbr-chip" href={tab.url} target="_blank" rel="noreferrer">Open externally ↗</a>
              </div>
            ) : null}
          </>
    );
  };
  const tabButtons = (
    <>
          <button type="button" className="lbr-new" aria-label="New tab" onClick={() => newTab()}>+</button>
          {/*
            * H1.1 — a NEW WINDOW is a new SESSION, not another tab and not
            * another pane over this one. It gets its own instance id, so it
            * has its own url, history, scroll and storage key.
            */}
          <button
            type="button"
            className="lbr-new"
            aria-label="New Browser window"
            title="Open another independent Browser window"
            onClick={() => {
              const next = newBrowserInstance(Object.keys(genesis.state.modules ?? {}));
              // A closed window's number is used again; its old tabs are not.
              KvStore.getInstance().remove(browserStorageKey(next));
              genesis.openModule(browserWindowId(next));
            }}
          >
            ⧉
          </button>
    </>
  );

  return (
    <div
      className="lbr"
      data-lelu-browser
      data-view={active?.view ?? "page"}
      data-cl-browser={cosmos.composition.id}
      data-cl-tabs={cosmos.composition.browser.tabs}
      data-cl-address={cosmos.composition.browser.address}
      data-cl-actions={cosmos.composition.browser.actions}
      data-browser-form={browserForm}
      data-toolbar={toolbar}
      data-chrome={chromeOpen ? "open" : undefined}
    >
      {cosmos.composition.browser.masthead ? (
        <BrowserMasthead
          composition={cosmos.composition}
          host={host}
          url={active?.url ?? ""}
          tabIndex={Math.max(1, tabs.findIndex((t) => t.id === active?.id) + 1)}
          tabCount={tabs.length}
          historyLength={active?.history.length ?? 0}
        />
      ) : null}
      {/* Tabs: real sessions, each with its own history; kept across reloads. */}
      {tabForm === "strip" ? (
      <LayoutGroup id="lbr-tabs">
        <div className="lbr-tabs" role="tablist" aria-label="Browser tabs">
          {ordered.map((t) => (
            <motion.div layout key={t.id} className="lbr-tab" data-on={t.id === active?.id} role="tab" aria-selected={t.id === active?.id} onClick={() => selectTab(t.id)}>
              {t.id === active?.id ? <motion.span layoutId="lbr-tab-glow" className="lbr-tab-glow" transition={{ type: "spring", stiffness: 420, damping: 34 }} /> : null}
              <span className="lbr-fav" aria-hidden>{cosmos.composition.browser.tabs === "line" ? `${tabs.indexOf(t) + 1}:` : (nameOf(t) || "N").slice(0, 1).toUpperCase()}</span>
              <span className="lbr-tab-title">{nameOf(t) || "New tab"}</span>
              {tabs.length > 1 ? (
                <button type="button" className="lbr-x" aria-label={`Close tab ${t.title || hostOf(t.url) || "New tab"}`} onClick={(e) => { e.stopPropagation(); closeTab(t.id); }}>×</button>
              ) : null}
            </motion.div>
          ))}
          {tabButtons}
        </div>
      </LayoutGroup>
      ) : (
        <BrowserTabs pages={pages} active={active.id} form={tabForm} a={arrangement} apply={rearrange} onSelect={selectTab} onClose={closeTab} extra={tabButtons} />
      )}

      <div className="lbr-bar">
        <button type="button" className="lbr-ico" aria-label="Back" disabled={!active || active.index <= 0} onClick={() => step(-1)}>{voice.back}</button>
        <button type="button" className="lbr-ico" aria-label="Forward" disabled={!active || active.index >= active.history.length - 1} onClick={() => step(1)}>{voice.forward}</button>
        <button type="button" className="lbr-ico" aria-label="Reload" disabled={!active?.url} onClick={reload}>{voice.reload}</button>
        <div className="lbr-address">
          <span aria-hidden className="lbr-lock">{cosmos.composition.browser.address === "prompt" ? "$" : cosmos.composition.browser.address === "reticle" ? "⌖" : active?.url.startsWith("https://") ? "🔒" : "◌"}</span>
          <input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={(e) => e.currentTarget.select()}
            enterKeyHint="go"
            spellCheck={false}
            aria-label="Browser address"
            placeholder={voice.placeholder}
          />
          <button type="button" className="lbr-go" onClick={() => go()} aria-label="Go">{voice.go}</button>
        </div>
        <button type="button" className="lbr-ico" data-browser-arrange aria-label="Arrange the browser" aria-expanded={arranging} onClick={() => setArranging((x) => !x)}><Mark d="M2 2h5v10H2zM9 2h3v4H9zM9 8h3v4H9z" /></button>
      </div>
      <div className="lbr-actions">
        <button type="button" className="lbr-chip" aria-label="Reader" data-on={active?.view === "reader"} aria-pressed={active?.view === "reader"} disabled={!active?.url || mode === "neko"} onClick={() => void toggleReader(activeTab)}>
          {voice.action("reader", "☰ Reader")}
        </button>
        <button type="button" className="lbr-chip" aria-label={reading ? "Reading…" : "Read for Lélu"} onClick={readForLelu} disabled={reading || mode === "neko"} title="Extract this page's content and have Lélu read it through her chat pipeline">
          {reading ? "Reading…" : voice.action("read", "✦ Read for Lélu")}
        </button>
        <button type="button" className="lbr-chip" onClick={besideChat} title="Put this browser beside the conversation" aria-label="Beside chat">{voice.action("beside", "◫ Beside chat")}</button>
        <button type="button" className="lbr-chip" onClick={toBoard} disabled={!active?.url} title="Add this page to the conversation's research board" aria-label="To board">{voice.action("board", "⌘ To board")}</button>
        {nekoStatus === "reachable" ? (
          <button type="button" className="lbr-chip" data-on={mode === "neko"} onClick={() => setMode((m) => (m === "neko" ? "inline" : "neko"))} title="Switch to the verified live Neko (m1k1o/neko) virtual browser session">
            {mode === "neko" ? "◉ Neko live" : "Neko live browser"}
          </button>
        ) : null}
        {notice ? <span className="lbr-notice" role="status">{notice}</span> : null}
      </div>

      {research ? (
        <details className="lbr-research" data-lelu-live-research open={research.status === "running"}>
          <summary>
            <strong>LÉLU · Research</strong>
            <span data-status={research.status}>{research.status === "running" ? "live" : research.status}</span>
            <span className="lbr-research-q">{research.query || "current request"} · {research.provider}</span>
          </summary>
          {research.results.length > 0 ? (
            <div className="lbr-results">
              {research.results.slice(0, 10).map((item, index) => (
                <div key={`${item.url ?? item.title ?? "result"}-${index}`} className="lbr-result">
                  <div>
                    <span>{item.type ?? "result"}</span>
                    <strong>{item.title ?? "Untitled result"}</strong>
                    {item.url ? <button type="button" onClick={() => newTab(item.url!)}>Open</button> : null}
                  </div>
                  {item.content ? <p>{item.content.slice(0, 280)}</p> : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="lbr-muted">{research.status === "running" ? "Waiting for the real provider response..." : research.message ?? "No structured results were returned."}</p>
          )}
        </details>
      ) : null}

      {/* The page. NEKO mode is the LIVE Neko virtual browser session (m1k1o/neko). */}
      <div className="lbr-page" data-mode={signInStage && pendingAccess ? "signin" : mode}>
        {pendingAccess && !signInStage ? (
          <div className="lbr-auth-pause" data-lelu-auth-pause data-signin-card role="alertdialog" aria-label="Sign-in needed">
            <span className="lbr-eyebrow">Paused · sign-in needed</span>
            <h2 style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", textShadow: "0 1px 2px rgba(0,0,0,0.55)" }}>LÉLU needs you to sign in</h2>
            <p data-signin-rule style={{ color: "#f1f5f9", WebkitTextFillColor: "#f1f5f9" }}>
              Type your username and password in the browser window. LÉLU never sees or stores them.
            </p>
            <div className="lbr-quick lbr-quick-left">
              <button type="button" className="lbr-chip lbr-chip-primary" data-signin-open-browser onClick={openSignInBrowser}>
                Open the Browser window to sign in
              </button>
              <button type="button" className="lbr-chip" data-signin-retry disabled={resumingAccess} onClick={retryPendingAccess}>
                {resumingAccess ? "Checking access…" : "I've signed in — retry"}
              </button>
              <button type="button" className="lbr-chip" onClick={cancelPendingAccess}>
                Cancel
              </button>
            </div>
            <p style={{ color: "#f1f5f9", WebkitTextFillColor: "#f1f5f9" }}>{pendingAccess.reason}</p>
            <p className="lbr-muted" style={{ color: "#cbd5e1", WebkitTextFillColor: "#cbd5e1" }}>
              Press the button to open the Browser window on the sign-in page. When you have typed your details there, press retry.
            </p>
          </div>
        ) : null}
        {pendingAccess && signInStage ? (
          <div ref={stageRef} className="lbr-neko-stage" data-signin-stage data-signin-source={pendingSource} style={{ paddingRight: SIGNIN_CARD_W + 10 }}>
            {mode === "neko" && nekoUrl ? (
              <>
                <div className="lbr-neko-signin-bar" data-neko-signin-bar>
                  <span>Sign in on the live screen</span>
                  <button type="button" className="lbr-chip lbr-chip-primary" onClick={retryPendingAccess} disabled={resumingAccess}>{resumingAccess ? "Checking Neko…" : "I've signed in — retry"}</button>
                  <button type="button" className="lbr-chip" onClick={cancelPendingAccess}>Cancel</button>
                </div>
                {nekoFrames ? (
                  <NekoFrameView>
                    <iframe src={nekoClient ?? nekoUrl} data-neko-live={nekoNav?.ok ? nekoNav.url : ""} data-neko-nav={nekoNav ? (nekoNav.ok ? "ok" : "failed") : ""} title="Neko virtual browser (m1k1o/neko)" allow="clipboard-read; clipboard-write; fullscreen; autoplay; camera; microphone" />
                  </NekoFrameView>
                ) : (
                  <div className="lbr-neko-live-wrap">
                    <iframe src={nekoClient ?? nekoUrl} data-neko-live={nekoNav?.ok ? nekoNav.url : ""} data-neko-nav={nekoNav ? (nekoNav.ok ? "ok" : "failed") : ""} title="Neko virtual browser (m1k1o/neko)" allow="clipboard-read; clipboard-write; fullscreen; autoplay; camera; microphone" />
                  </div>
                )}
              </>
            ) : active?.url ? (
              <iframe
                key={`${active.id}:${active.url}:${active.nonce}:signin`}
                src={active.url}
                data-signin-page
                title="Browser sign-in page"
                referrerPolicy="no-referrer-when-downgrade"
              />
            ) : null}
            {cardBox && typeof document !== "undefined" ? createPortal(
              <div className="lbr-auth-pause lbr-auth-pause-side" style={{ position: "fixed", inset: "auto", left: cardBox.left, top: cardBox.top, width: cardBox.width, height: cardBox.height, zIndex: 2147483000 }} data-lelu-auth-pause data-neko-pause={pendingSource === "neko" ? "true" : undefined} data-signin-side role="alertdialog" aria-label="Sign-in needed">
                <span className="lbr-eyebrow">Paused · sign in in the browser window</span>
                <h2 style={{ color: "#ffffff", WebkitTextFillColor: "#ffffff", textShadow: "0 1px 2px rgba(0,0,0,0.55)" }}>LÉLU needs you to sign in</h2>
                <p data-signin-rule style={{ color: "#f1f5f9", WebkitTextFillColor: "#f1f5f9" }}>
                  Type your username and password in the browser window. LÉLU never sees or stores them.
                </p>
                <div className="lbr-quick lbr-quick-left">
                  <button type="button" className="lbr-chip lbr-chip-primary" data-signin-retry data-neko-retry={pendingSource === "neko" ? "true" : undefined} disabled={resumingAccess} onClick={retryPendingAccess}>
                    {resumingAccess ? (pendingSource === "neko" ? "Checking Neko…" : "Checking access…") : "I've signed in — retry"}
                  </button>
                  <button type="button" className="lbr-chip" onClick={cancelPendingAccess}>
                    Cancel
                  </button>
                </div>
                <p style={{ color: "#f1f5f9", WebkitTextFillColor: "#f1f5f9" }}>{pendingAccess.reason}</p>
                <p className="lbr-muted" style={{ color: "#cbd5e1", WebkitTextFillColor: "#cbd5e1" }}>
                  {pendingSource === "neko" ? "The live Neko view beside this card is the browser window. " : "The page beside this card is the browser window. "}
                  When you have typed your details and the page shows you are signed in, press retry.
                </p>
              </div>, document.body) : null}
          </div>
        ) : mode === "neko" && nekoUrl ? (
          <div className="lbr-neko-stage" data-neko-stage>
            {nekoFrames ? (
              <NekoFrameView>
                <iframe src={nekoClient ?? nekoUrl} data-neko-live={nekoNav?.ok ? nekoNav.url : ""} data-neko-nav={nekoNav ? (nekoNav.ok ? "ok" : "failed") : ""} title="Neko virtual browser (m1k1o/neko)" allow="clipboard-read; clipboard-write; fullscreen; autoplay; camera; microphone" />
              </NekoFrameView>
            ) : (
              <div className="lbr-neko-live-wrap">
                <iframe src={nekoClient ?? nekoUrl} data-neko-live={nekoNav?.ok ? nekoNav.url : ""} data-neko-nav={nekoNav ? (nekoNav.ok ? "ok" : "failed") : ""} title="Neko virtual browser (m1k1o/neko)" allow="clipboard-read; clipboard-write; fullscreen; autoplay; camera; microphone" />
              </div>
            )}
          </div>
        ) : (
          <BrowserField pages={pages} active={active.id} recent={recent} form={browserForm} shape={shape} a={arrangement} apply={rearrange} onSelect={selectTab} onClose={closeTab} render={(id) => renderPage(tabs.find((t) => t.id === id) ?? active)} />
        )}
      </div>

      {summary && !pendingAccess ? (
        <div className="lbr-summary">
          <strong>Lélu read it</strong>
          <div>{summary}</div>
        </div>
      ) : null}

      {browserForm === "immersive" ? <button type="button" className="lbr-call" data-browser-chrome aria-expanded={chromeOpen} onClick={() => setChromeOpen((x) => !x)}>{chromeOpen ? "Only the page" : active.title || host || "Address and tabs"}</button> : null}
      {arranging ? <ArrangePanel a={arrangement} form={browserForm} tabForm={tabForm} toolbar={toolbar} inWorld={inWorld} pages={pages} active={active.id} apply={rearrange} onRestore={restoreLayout} onClose={() => setArranging(false)} /> : null}

      <p className="lbr-foot">
        {mode === "neko" && nekoUrl && nekoStatus === "reachable"
          ? `Verified Neko web client at ${nekoUrl}. WebRTC still requires Neko's UDP 52000–52100 ports and NAT address to be reachable.`
          : nekoUrl && nekoStatus === "unavailable"
            ? "Neko is configured but its web client is not reachable; the live mode is disabled until the separate service responds."
            : nekoUrl && nekoStatus === "checking"
              ? "Checking the configured Neko web client…"
              : BrowserTool.nativeLaunchAvailable()
                ? "Native browser launch detected."
                : "In-app layer: some sites block embedding or direct reading — Reader and “Read for Lélu” report exactly what happened."}
      </p>
    </div>
  );
}

