/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS CORE
 *
 * Living interface + universe state bridge.
 *
 * Controls:
 * - UI state
 * - chat
 * - panels
 * - cognition
 * - universe simulation state
 *
 * Optimized:
 * - live engine mutation ref
 * - reactive universe snapshots
 * - simulation friendly updates
 * ==========================================================
 */


import type { ChatActivity } from "../../../core/multichat/TurnActivity";
import { BrowserInstanceRegistry } from "../../../core/workspace/BrowserInstances";
import {
  persistWorkspace as persistWorkspaceSnapshot,
  workspaceSnapshotStore,
} from "../../../core/workspace/WorkspaceSnapshot";
import { restoreWorkspace, type RestorationReport } from "../../../core/workspace/WorkspaceRestoration";
import { activeWorld } from "../../../core/worlds/WorldStore";
import {

  createContext,

  useContext,

  useEffect,

  useMemo,

  useCallback,

  useState,

  useRef,

  type ReactNode,

} from "react";


import EventBus from "../../../core/EventBus";

import EngineRuntime from "./engines/EngineRuntime";

import type { EngineStatus } from "./engines/EngineRegistry";

import {

  defaultGenesisState,

  type GenesisState as UniverseState,

} from "./state/GenesisState";


import type {

  GenesisAction,

  GenesisActionStatus,

} from "./GenesisActions";

import type { GenesisTarget } from "./GenesisNavigator";

import type { VoicePhase } from "../../../core/voice/VoiceEngine";

import MultiChatStore, {

  type ChatConversation,

  type ConversationSearchScope,

  type ConversationSearchHit,

} from "../../../core/multichat/MultiChatStore";

import CrossChatResolver, { type CrossChatReference } from "../../../core/multichat/CrossChatResolver";

import NotificationProvider from "../../../core/notifications/NotificationProvider";
import { startNotificationRouting } from "../../../core/notifications/NotificationRouting";

import VisualEngine from "../../../core/visual/VisualEngine";
import { ownerForMessage } from "../../../core/multichat/TurnOwnership";
import { GenesisSceneContext, countRender, type GenesisSceneValue } from "./useGenesisScene";





const multiChat =

  MultiChatStore.getInstance();

const crossChat =

  CrossChatResolver.getInstance();


/* Singleton guard — there must be exactly ONE GenesisCore (one LÉLU
   runtime, one chat, one cognition). Development-only: if a second
   instance ever mounts, it is a duplicate-runtime bug and gets flagged
   immediately instead of silently racing the first. StrictMode's
   mount→unmount→mount dev cycle keeps the count at 1, so only genuine
   simultaneous duplicates trigger the warning. */
let genesisCoreMountCount = 0;



export type GenesisMode =

  | "chat"

  | "engineering"

  | "creative"

  | "research";





export type GenesisPanel =

  | "none"

  | "chat"

  | "history"

  | "logs"

  | "workspaces"

  | "agents"

  | "reasoning"

  | "diagnostics"

  | "executive"

  | "memory"

  | "briefings"

  | "providers"

  | "device"

  | "browser"

  | "visual"

  | "genesisv2"

  // LÉLU V1 creative expansion — dedicated workspaces.

  | "sketch"

  | "render"

  | "video"

  | "avatar"

  // Self-improvement proposals + notifications

  | "notifications"  // Unified Visual Studio — sketch + render + avatar in one environment
  | "visualstudio"

  // Earth Core — LÉLU's native spatial intelligence surface (capability,
  // not a separate app: reachable from chat/voice/palette, no dock tab)
  | "earth"

  | "projects"

  | "settings"

  | "knowledge"

  // Autonomous cognition + engineering layer — persistent mind

  // and the isolated development sandbox.

  | "cognition"

  // Per-turn cognitive evidence chain (recall → inject → route →
  // provider → memory write), read live from CognitiveTrace.
  | "cognitive-trace"

  | "engineering"

  // Self-development engine — architecture map, capability registry,
  // improvement queue, sandbox-first UI evolution.
  | "evolution"
  // Self Evolution — visible research/proposals/experiments dashboard
  | "self-evolution"
  // Cosmos — infinite cosmos map + navigation
  | "cosmos"
  // LÉLU Personality Development — identity, traits, journal
  | "identity"
  // Creation Studio — documents, presentations, spreadsheets (library)
  | "creation"
  // Operational studios — live backend surfaces. Every value they show
  // comes from the server's own probe or record; there are no placeholders.
  | "eng-studio"
  | "voice-studio"
  | "infra-monitor"
  | "security-center"
  // Engineering workforce command center — acquisitions, executive,
  // executor workbench, capability marketplace and creator studio.
  | "command";


/**
 * Unified-module presentation model: every environment (Earth, Browser,
 * Render, …) is ONE instance that can be shown in different presentations.
 * Changing presentation never duplicates the underlying singleton runtime.
 */
/**
 * Chat conversations are presented by the ONE window host too.
 *
 * A module id of `chat:<conversationId>` is the same single conversation
 * the Chat Universe lists, opened as a module window: move, resize,
 * z-order and saved geometry all come from the module state below, so the
 * Universe adds no second window system. The prefix lives here because
 * module ids are this file's vocabulary.
 */
export const CHAT_WINDOW_PREFIX = "chat:";

export function chatWindowId(conversationId: string): string {
  return `${CHAT_WINDOW_PREFIX}${conversationId}`;
}

/** The conversation a module id presents, or null for an application module. */
export function conversationIdOf(moduleId: string): string | null {
  return moduleId.startsWith(CHAT_WINDOW_PREFIX) ? moduleId.slice(CHAT_WINDOW_PREFIX.length) : null;
}

/**
 * Chat windows float ABOVE the Chat Universe overlay (z-index 480): the
 * Universe is where they open from, not a lid over them. Application panels
 * stack among themselves below it, as before.
 */
export const CHAT_WINDOW_Z = 520;

/**
 * Application windows (Settings, Security Center, Studio …) stack just above
 * the persistent chat panel (core/ui/Layers "panel" = 100) and below the
 * navigation (200). At 30 they sat UNDER the chat panel, which covered them.
 */
export const APP_WINDOW_Z = 101;

/**
 * Windows that open FROM a conversation — the chat itself, and the
 * documents and designs LÉLU makes in it — float above the chat panel
 * like chat windows do; application panels stay below it.
 */
export function floatsAboveChat(moduleId: string): boolean {
  return conversationIdOf(moduleId) !== null || moduleId.startsWith("artifact:") || moduleId.startsWith("atelier:");
}

export type ModulePresentation =
  | "closed"      // not rendered anywhere
  | "inline"      // floating window alongside the persistent Chat
  | "expanded"    // primary visual area; Chat remains accessible
  | "minimized";   // compact persistent chip strip (module keeps running)

export type ModuleStatus = "idle" | "active" | "loading" | "complete" | "attention" | "failed";

export interface ModuleState {
  presentation: ModulePresentation;
  status: ModuleStatus;
  updatedAt: number;
  /** Floating-window geometry — persisted per module so move/resize
      survives presentation changes (inline ↔ expanded ↔ minimized). */
  position?: { x: number; y: number };
  size?: { width: number; height: number };
  /** Stacking order among floating windows (raise = top-most). */
  zIndex?: number;
  /** Tilt in degrees (interface orchestration: organic layouts). */
  rotation?: number;
  /** Windows sharing a group id move and arrange together. */
  group?: string;
}

/** One module's target state in an approved interface layout. */
export interface ModuleLayoutTarget {
  presentation: ModulePresentation;
  position?: { x: number; y: number };
  size?: { width: number; height: number };
  zIndex?: number;
  rotation?: number;
  group?: string;
}

/** Who decides module presentation: LÉLU (auto), LÉLU+approval (assisted), or the user (manual). */
export type UiControlMode = "auto" | "assisted" | "manual";





/**
 * The interaction phase of the invisible dialogue layer. The ONE Core
 * reads this every frame to express the conversation state through its
 * existing breathing/rotation behavior — no second chat state machine.
 */
export type DialoguePhase =

  | "idle"

  | "listening"

  | "typing"

  | "processing"

  | "responding"

  | "complete";





export interface GenesisMessage {

  id:string;

  role:

    | "user"

    | "assistant";

  text:string;

  timestamp:number;

  source:

    | "ai"

    | "local";

  provider?:string;

  confidence?:number;

  reasoning?:unknown;

  plan?:unknown;

  /** What LÉLU did for this reply, recorded from real events. */
  activity?:ChatActivity;

  /** The chat this message was first written in (a merged chat keeps its sources apart). */
  origin?:{ conversationId:string; title:string };

}





export interface GenesisNotification {

  id:string;

  title:string;

  description?:string;

  created:number;

}





export interface GenesisCognitionState {

  agents:unknown[];

  workspaces:unknown[];

  nodes:unknown[];

  reasoning?:unknown;

  plan?:unknown;

}





export interface GenesisEcosystemState {

  biodiversity:number;

  vegetation:number;

  biomass:number;

  stability:number;

  adaptation:number;

  extinction:number;

}





export interface GenesisUIState {

  initialized:boolean;

  thinking:boolean;

  speaking:boolean;

  listening:boolean;

  online:boolean;

  mode:GenesisMode;

  /** Invisible-dialogue interaction phase (see DialoguePhase). */
  dialogue:DialoguePhase;

  /** App-level voice conversation phase (see VoicePhase). */
  voice:VoicePhase;

  messages:GenesisMessage[];

  /** Per-conversation workspace (the active chat's messages mirror `messages`). */
  conversations:ChatConversation[];

  activeConversationId:string;

  notifications:GenesisNotification[];

  activePanel:GenesisPanel;

  /** The active workspace scene — independent of which panel is open inside it.
      Scene changes are presentation only: the unified interface (chat, dock,
      side panel, modules) stays mounted above the scene switch, so opening
      chat or a module never tears down the current scene. */
  activeScene:"genesis"|"genesisv2";

  minimized:boolean;

  activeWorkspace:string | null;  activeDestination:string | null;
  cognition:GenesisCognitionState | null;
  actions:GenesisAction[];
  ecosystem:GenesisEcosystemState;
  engineStatuses:EngineStatus[];
  runtimeReady:boolean;
  /** Whether Self Exploration (autonomous LÉLU attention) is enabled. */
  selfExplorationEnabled:boolean;

  /** Unified modules — the authoritative "what is open / minimized / detached" state LÉLU reads. */
  modules:Record<string, ModuleState>;

  /** AUTO / ASSISTED / MANUAL presentation control. */
  uiControl:UiControlMode;


}





export interface GenesisContextValue {


  state:GenesisUIState;


  universe:UniverseState;

  /**
   * Read the mutable simulation snapshot from animation-frame code without
   * waiting for the throttled React publication used by the interface.
   */
  getLiveUniverse:()=>UniverseState;

  engineRuntime:EngineRuntime | null;

  engineStatuses:EngineStatus[];

  runtimeReady:boolean;

  activeDestination:string | null;

  eventBus:EventBus;

  dispatch(event:string, payload?:unknown):void;

  selectDestination(destination:GenesisTarget):void;


  updateUniverse(

    updater:

    (

      state:UniverseState,

    )=>void,

  ):void;



  setMode(

    mode:GenesisMode,

  ):void;



  addMessage(

    message:GenesisMessage,

  ):void;



  /** Replace-by-id or append — used for streaming assistant output. */

  upsertMessage(

    message:GenesisMessage,

  ):void;



  clearConversation():void;


  /** Multi-Chat workspace — one LÉLU cognition, many conversations. */
  createConversation(title?:string):string;

  switchConversation(id:string):void;

  renameConversation(id:string,title:string):void;

  closeConversation(id:string):void;

  archiveConversation(id:string):void;

  unarchiveConversation(id:string):void;

  duplicateConversation(id:string):void;

  /**
   * A new chat holding the histories of two or more conversations, each
   * message labelled by the chat it came from. The originals stay
   * unchanged. Returns the merged chat's id ("" when it could not be made).
   */
  mergeConversations(ids:string[],title?:string):string;

  pinConversation(id:string):void;

  linkConversations(a:string,b:string):void;

  unlinkConversations(a:string,b:string):void;

  setConversationProject(id:string,projectId:string|null):void;

  reorderConversations(ids:string[]):void;

  searchConversations(query:string,scope?:ConversationSearchScope):ConversationSearchHit[];

  /**
   * Compact cross-chat context for a conversation/query. A turn passes its
   * own conversation: it may have started after the user switched away.
   */
  crossChatContext(query:string, conversationId?:string):string;

  /** The same, with which chats were used (authorized) and which were only offered. */
  crossChatReference(query:string, conversationId?:string):CrossChatReference;



  setThinking(

    value:boolean,

  ):void;



  setSpeaking(

    value:boolean,

  ):void;



  setListening(

    value:boolean,

  ):void;



  setDialogue(

    phase:DialoguePhase,

  ):void;  setVoice(
    phase:VoicePhase,
  ):void;


  setSelfExploration(
    enabled:boolean,
  ):void;


  openPanel(
    panel:GenesisPanel,
  ):void;

  /** Unified module presentation control — one instance, many presentations. */
  setModulePresentation(id:string, presentation:ModulePresentation):void;
  openModule(id:string):void;
  expandModule(id:string):void;
  minimizeModule(id:string):void;
  closeModule(id:string):void;
  restoreModule(id:string):void;
  setModuleStatus(id:string, status:ModuleStatus):void;
  setUiControl(mode:UiControlMode):void;

  /** Window geometry + z-order for floating module windows — the canonical
      move/resize/stack operations LÉLU and the user share. */
  moveModule(id:string, position:{x:number;y:number}):void;
  resizeModule(id:string, size:{width:number;height:number}):void;
  raiseModule(id:string):void;
  /** Apply a whole approved layout (presentation + geometry + depth +
      tilt + group for many modules) in ONE state update — the
      InterfaceOrchestrator's apply path, so a layout never renders
      half-applied. */
  applyModuleLayout(layout:Record<string, ModuleLayoutTarget>):void;

  /** Switch the workspace SCENE without touching open panels/chat — scene
      changes are presentation only (v1 ↔ Gen V2), same LÉLU runtime. */
  setActiveScene(scene:"genesis"|"genesisv2"):void;



  minimize():void;



  expand():void;



  focusWorkspace(

    id:string,

  ):void;



  updateCognition(

    cognition:GenesisCognitionState,

  ):void;



  updateEcosystem(

    ecosystem:GenesisEcosystemState,

  ):void;



  addAction(

    action:GenesisAction,

  ):void;



  updateAction(

    id:string,

    status:GenesisActionStatus,

  ):void;



  notify(

    title:string,

    description?:string,

  ):void;


  dismissNotification(

    id:string,

  ):void;


}





/** The context value without the 10 Hz universe snapshot. */
export type GenesisStateValue = Omit<GenesisContextValue, "universe">;

/** Action functions — identity-stable for the provider's lifetime. */
type GenesisActions = Omit<
  GenesisStateValue,
  "state" | "engineRuntime" | "engineStatuses" | "runtimeReady" | "activeDestination"
>;

export const GenesisContext =

  createContext<GenesisContextValue | null>(

    null,

  );

/**
 * State-only context. DOM chrome that does not draw the universe (chat,
 * tabs, dock, module windows) subscribes here so the simulation tick does
 * not re-render it — that churn competed with typing on phones.
 */
export const GenesisStateContext =
  createContext<GenesisStateValue | null>(null);

/**
 * ACTIONS ONLY, and stable: the action memo's identity does not change when
 * the simulation ticks, so chrome that only CALLS the Core (chat, tabs,
 * module windows, the dock) can drop its subscription to state it does not
 * draw. Before this they read the whole context and re-rendered on every
 * frame of the universe.
 */
export const GenesisActionsContext = createContext<GenesisActions | null>(null);

export function useGenesisActions(): GenesisActions {
  const context = useContext(GenesisActionsContext);
  if (!context) {
    throw new Error("useGenesisActions must be used inside GenesisCore");
  }
  return context;
}

export function useGenesisState(): GenesisStateValue {
  const context = useContext(GenesisStateContext);
  if (!context) {
    throw new Error("useGenesisState must be used inside GenesisCore");
  }
  return context;
}





export function useGenesis(){


  const context =

    useContext(

      GenesisContext,

    );


  if(!context){

    throw new Error(

      "useGenesis must be used inside GenesisCore",

    );

  }


  // Dev-only render ledger — see useGenesisScene.countRender. Counting
  // both contexts is what makes the comparison meaningful: chat
  // consumers SHOULD re-render on a token, scene consumers should not.
  countRender("chat");


  return context;

}





interface GenesisCoreProps {

  children?:ReactNode;

}





/** Shallow equality for the 1 s engine-status poll. */
function sameEngineStatuses(a: EngineStatus[], b: EngineStatus[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] as unknown as Record<string, unknown>;
    const y = b[i] as unknown as Record<string, unknown>;
    const keys = Object.keys(x);
    if (keys.length !== Object.keys(y).length) return false;
    for (const key of keys) {
      if (x[key] !== y[key]) return false;
    }
  }
  return true;
}

export default function GenesisCore({

  children,

}:GenesisCoreProps){

/* ------- workspace persistence (survives mobile tab minimize/reload) ------- */

const WORKSPACE_KEY = "lelu.workspace";

/**
 * Workspace persistence across THREE backends, in order:
 *   1. localStorage   — survives reload and tab close/reopen
 *   2. sessionStorage — survives reload in the same tab even when
 *      localStorage is blocked (sandboxed preview iframes)
 *   3. window.name    — survives reload even when both storages are
 *      blocked (WebContainer preview iframes, strict private modes)
 * Each backend is independently try/caught, so one blocked backend
 * can never take the app down — and the value is read FRESH at mount,
 * never captured once at module load.
 */
function readStoredWorkspace(): "genesisv2" | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(WORKSPACE_KEY);
    if (v === "genesisv2") return "genesisv2";
  } catch {
    /* backend blocked — try the next one */
  }
  try {
    const v = window.sessionStorage.getItem(WORKSPACE_KEY);
    if (v === "genesisv2") return "genesisv2";
  } catch {
    /* backend blocked — try the next one */
  }
  try {
    if (window.name === `lelu:${WORKSPACE_KEY}:genesisv2`) return "genesisv2";
  } catch {
    /* backend blocked */
  }
  return null;
}

function persistWorkspace(workspace: "genesisv2" | null): void {
  if (typeof window === "undefined") return;
  try {
    if (workspace === null) {
      window.localStorage.removeItem(WORKSPACE_KEY);
    } else {
      window.localStorage.setItem(WORKSPACE_KEY, workspace);
    }
  } catch {
    /* backend blocked */
  }
  try {
    if (workspace === null) {
      window.sessionStorage.removeItem(WORKSPACE_KEY);
    } else {
      window.sessionStorage.setItem(WORKSPACE_KEY, workspace);
    }
  } catch {
    /* backend blocked */
  }
  try {
    window.name = workspace === null ? "" : `lelu:${WORKSPACE_KEY}:genesisv2`;
  } catch {
    /* backend blocked */
  }
}

/* ------- H1.1: durable workspace identity and restoration ------- */

/**
 * Stable id of this workspace, so a snapshot can be attributed.
 *
 * The snapshot store itself comes from `workspaceSnapshotStore()`:
 * it reuses LocalPersistenceProvider (the `lelu.persistence.`
 * namespace) rather than opening a second storage system, and it
 * rotates a previous known-valid copy on every write.
 */
const WORKSPACE_ID = "lelu.workspace.primary";

const MODULE_STATUSES = ["idle", "active", "loading", "complete", "attention", "failed"] as const;

function restoredStatus(value: string): ModuleStatus {
  return (MODULE_STATUSES as readonly string[]).includes(value) ? (value as ModuleStatus) : "idle";
}

/**
 * Turn a restored snapshot into the module map the host renders.
 * Geometry, stacking, rotation and grouping all survive, because
 * every one of them is part of the window's identity here.
 */
function moduleStateFromSnapshot(report: RestorationReport): Record<string, ModuleState> {
  const modules: Record<string, ModuleState> = {};
  const snapshot = report.snapshot;
  if (!snapshot) return modules;
  for (const entry of snapshot.modules) {
    modules[entry.id] = {
      presentation: entry.presentation,
      status: restoredStatus(entry.status),
      updatedAt: entry.updatedAt,
      ...(entry.position ? { position: entry.position } : {}),
      ...(entry.size ? { size: entry.size } : {}),
      ...(typeof entry.zIndex === "number" ? { zIndex: entry.zIndex } : {}),
      ...(typeof entry.rotation === "number" ? { rotation: entry.rotation } : {}),
      ...(entry.group ? { group: entry.group } : {}),
    };
  }
  return modules;
}

function restoredPanel(report: RestorationReport): GenesisPanel {
  const panel = report.snapshot?.activePanel;
  return typeof panel === "string" && panel.trim() ? (panel as GenesisPanel) : "none";
}



  /**
   * Follow MultiChatStore's own idea of which conversation is active.
   *
   * GenesisCore kept `state.activeConversationId` as React state and wrote
   * every message to it, while MultiChatStore kept its own `activeId`.
   * Nothing synchronised the two, so anything that switched conversation
   * outside this component — Workstream.openWorkstream(), which cognition
   * calls when a suggestion is explored — moved the store's pointer and
   * left the UI's behind.
   *
   * Measured: the store reported one conversation active while the message
   * just sent had been written into a different one. That is the reported
   * "switching workspace does not switch workspace state": two sources of
   * truth for one fact.
   *
   * The store is the source of truth; this makes the view follow it.
   */
  useEffect(() => {
    const multiChat = MultiChatStore.getInstance();
    return multiChat.subscribe((conversations) => {
      const activeId = multiChat.getActiveId();
      setState((current) => {
        if (current.activeConversationId === activeId) {
          // Same conversation — only the list changed.
          return { ...current, conversations };
        }
        const active = multiChat.get(activeId);
        return {
          ...current,
          conversations,
          activeConversationId: activeId,
          messages: active?.messages ?? current.messages,
        };
      });
    });
  }, []);

  /* Duplicate-runtime assertion — see genesisCoreMountCount above. */
  useEffect(() => {
    genesisCoreMountCount += 1;
    if (genesisCoreMountCount > 1) {
      console.warn(
        `[GenesisCore] DUPLICATE RUNTIME: ${genesisCoreMountCount} GenesisCore instances mounted. ` +
        "There must be exactly ONE LÉLU runtime — this is a duplicate-system bug.",
      );
    }
    return () => {
      genesisCoreMountCount -= 1;
    };
  }, []);

  const initialWorkspace = multiChat.restoreWorkspace();

  /*
   * H1.1 — RESTORE THE WORKSPACE, NOT JUST THE SCENE.
   *
   * Before this, GenesisCore restored one fact (`activeScene`) and
   * rebuilt `modules: {}` on every boot, so every open window, its
   * geometry, its stacking order and its thread died with the tab.
   * The snapshot is read ONCE here, inside a lazy initialiser, so a
   * re-render can never re-read and clobber live edits.
   */
  const [restored] = useState<RestorationReport>(() => {
    const report = restoreWorkspace(workspaceSnapshotStore(), {
      knownConversationIds: initialWorkspace.conversations.map((conversation) => conversation.id),
    });
    if (report.snapshot && report.snapshot.browsers.length) {
      BrowserInstanceRegistry.getInstance().fromSnapshot(report.snapshot.browsers);
    }
    return report;
  });

  /*
   * A thread the snapshot names is only honoured when this install
   * actually has it. A missing conversation is reported by the
   * restoration report; it is never invented and never silently
   * substituted for a different thread.
   */
  const restoredActiveConversationId = (() => {
    const snapshotId = restored.snapshot?.activeConversationId;
    if (snapshotId && initialWorkspace.conversations.some((conversation) => conversation.id === snapshotId)) {
      return snapshotId;
    }
    return initialWorkspace.activeId;
  })();

  const [

    state,

    setState,

  ] = useState<GenesisUIState>({


    initialized:true,

    thinking:false,

    speaking:false,

    listening:false,

    online:true,

    mode:"chat",

    dialogue:"idle",

    voice:"idle",

    messages:initialWorkspace.messages,

    conversations:initialWorkspace.conversations,

    activeConversationId:restoredActiveConversationId,

    notifications:[],

    // Restore the last immersive workspace (Genesis v2) so a mobile
    // tab minimize / page reload returns there instead of v1.
    activePanel:restoredPanel(restored),

    // The workspace scene is independent of the open panel: entering
    // Gen V2 changes the scene, but opening chat/earth/modules keeps
    // the current scene and floats the panel above it — one interface,
    // many scenes.
    activeScene:restored.snapshot?.scene ?? (readStoredWorkspace() === "genesisv2" ? "genesisv2" : "genesis"),

    // The interface opens on the home (home/CosmosHome) over the Cosmos.
    // The chat still stays closed until the user opens it — the home is
    // what the person sees first, not the conversation. (This used to start
    // minimized to keep the chat closed, which left a bare scene and a chip.)
    minimized:false,

    activeWorkspace:null,

    activeDestination:null,    engineStatuses:[],
    runtimeReady:false,
    selfExplorationEnabled:true,

    modules:moduleStateFromSnapshot(restored),

    // MANUAL by default: nothing opens or moves unless the user (or an
    // explicit command) says so. AUTO lets LÉLU's orchestrator choose.
    uiControl:restored.snapshot?.uiControl ?? "manual",




    cognition:{


      agents:[

        {

          id:"lelu",

          name:"Lélu",

          role:"Primary companion",

        },

      ],


      workspaces:[

        {

          id:"core",

          name:"Genesis Core",

        },


        {

          id:"research",

          name:"Research Lab",

        },


        {

          id:"creation",

          name:"Creation Studio",

        },

      ],


      nodes:[

        {

          id:"node-core",

          name:"Core node",

        },

      ],

    },


    actions:[],


    ecosystem:{


      biodiversity:0.1,

      vegetation:0.1,

      biomass:0.1,

      stability:0.8,

      adaptation:0,

      extinction:0,


    },


  });







  const universeRef =

    useRef<UniverseState>(

      structuredClone(

        defaultGenesisState,

      ),

    );

  /*
   * H1.1 — PERSIST THE DURABLE WORKSPACE.
   *
   * Only durable facts are written: which windows exist, their
   * presentation, geometry and stacking, the active thread, the
   * active destination, the scene, the control mode, the theme and
   * each independent Browser session.
   *
   * Transient UI state — hover, drag deltas, spinners, notices,
   * per-frame values — has no field in the snapshot, so restoring it
   * as though it were durable is not possible.
   *
   * Debounced: dragging a window writes once, not once per frame.
   */
  const workspaceSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const durableStateRef = useRef(state);
  durableStateRef.current = state;

  useEffect(() => {
    if (workspaceSaveTimer.current) clearTimeout(workspaceSaveTimer.current);
    workspaceSaveTimer.current = setTimeout(() => {
      workspaceSaveTimer.current = null;
      const live = durableStateRef.current;
      persistWorkspaceSnapshot({
        workspaceId: WORKSPACE_ID,
        scene: live.activeScene,
        uiControl: live.uiControl,
        activePanel: live.activePanel,
        activeConversationId: live.activeConversationId,
        activeWorkspace: live.activeWorkspace,
        activeDestination: live.activeDestination,
        theme: activeWorld()?.id ?? null,
        modules: live.modules,
        browsers: BrowserInstanceRegistry.getInstance().toSnapshot(),
        conversationRefs: live.conversations.map((conversation) => conversation.id),
      });
    }, 400);
    return () => {
      if (workspaceSaveTimer.current) {
        clearTimeout(workspaceSaveTimer.current);
        workspaceSaveTimer.current = null;
      }
    };
  }, [
    state.activeScene,
    state.uiControl,
    state.activePanel,
    state.activeConversationId,
    state.activeWorkspace,
    state.activeDestination,
    state.modules,
    state.conversations,
  ]);

  /*
   * A debounce that is cancelled by a closing tab loses the last move.
   * Flush on the way out so the workspace a person left is the one
   * they return to.
   */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const flush = () => {
      const live = durableStateRef.current;
      persistWorkspaceSnapshot({
        workspaceId: WORKSPACE_ID,
        scene: live.activeScene,
        uiControl: live.uiControl,
        activePanel: live.activePanel,
        activeConversationId: live.activeConversationId,
        activeWorkspace: live.activeWorkspace,
        activeDestination: live.activeDestination,
        theme: activeWorld()?.id ?? null,
        modules: live.modules,
        browsers: BrowserInstanceRegistry.getInstance().toSnapshot(),
        conversationRefs: live.conversations.map((conversation) => conversation.id),
      });
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, []);

  const eventBusRef = useRef(new EventBus());

  /**
   * The live UI state, for the scene.
   *
   * Frame-loop consumers need the current dialogue flags but must not
   * re-render when they change — a streamed token is not a reason to
   * rebuild a starfield. They read this through
   * useGenesisScene().getLiveState() instead of subscribing to `state`.
   */
  const stateRef = useRef<GenesisUIState | null>(null);

  const runtimeRef = useRef<EngineRuntime | null>(null);  const [

    universeVersion,

    setUniverseVersion,

  ] = useState(0);
  const lastUniversePublishRef = useRef(0);
  const publishUniverseRef = useRef<() => void>(() => undefined);

  useEffect(() => {

    let disposed = false;
    const runtime = new EngineRuntime();
    runtimeRef.current = runtime;

    void runtime.initialize()
      .then(() => {
        if (disposed) {
          return;
        }

        setState(current => ({
          ...current,
          online: true,
          runtimeReady: true,
          engineStatuses: runtime.getRegistry().getStatus(),
        }));

        if (!disposed) {
          void runtime.dispatch("genesis:ready", { state: universeRef.current });
        }
      })
      .catch((error: unknown) => {
        if (disposed) {
          return;
        }

        setState(current => ({
          ...current,
          online: false,
          runtimeReady: false,
          engineStatuses: runtime.getRegistry().getStatus(),
        }));
        console.error("Genesis runtime initialization failed", error);
      });

    const statusTimer = typeof window === "undefined"
      ? undefined
      : window.setInterval(() => {
        if (disposed) {
          return;
        }

        const next = runtime.getRegistry().getStatus();
        setState(current =>
          sameEngineStatuses(current.engineStatuses, next)
            ? current
            : { ...current, engineStatuses: next },
        );
      }, 1000);

    return () => {
      disposed = true;
      if (statusTimer !== undefined) {
        window.clearInterval(statusTimer);
      }
      if (runtimeRef.current === runtime) {
        runtimeRef.current = null;
      }
      runtime.getRegistry().clear();
    };

  }, []);







  /*
   * Reactive snapshot.
   *
   * Engines mutate universeRef.
   * React receives fresh data.
   */


  /*
   * Notification provider integration — one abstraction for dedup,
   * history, and deep-linking:
   *   1. in-app surface: route every notification into the existing
   *      state.notifications list (rendered by the notification center);
   *   2. deep-link: a proactive notification for a specific conversation
   *      opens that chat — never the wrong conversation.
   */
  useEffect(() => {
    const provider = NotificationProvider.getInstance();

    // Side questions, other chats' replies and approvals go to the Chats
    // panel's NOTIFICATIONS (silent records) rather than over the chat.
    const stopRouting = startNotificationRouting();

    const removeNotifications = provider.subscribe((record) => {
      setState((current) => ({
        ...current,
        notifications: [
          ...current.notifications,
          {
            id: record.id,
            title: record.title,
            description: record.body,
            created: record.timestamp,
          },
        ],
      }));
    });

    const removeDeepLink = provider.subscribeDeepLink((link) => {
      if (link.conversationId) {
        multiChat.switchActive(link.conversationId);
      }
      setState((current) => {
        const active = multiChat.get(link.conversationId ?? current.activeConversationId);
        return {
          ...current,
          activeConversationId: link.conversationId ?? current.activeConversationId,
          messages: active ? active.messages : current.messages,
          conversations: multiChat.list(),
          activePanel: link.openChat ? "chat" : current.activePanel,
          minimized: link.openChat ? false : current.minimized,
        };
      });
    });

    return () => {
      stopRouting();
      removeNotifications();
      removeDeepLink();
    };
  }, []);


  const universe =

    useMemo(()=>({


      ...universeRef.current,


      astrology:{

        ...universeRef.current.astrology,

      },


      celestial:{

        ...universeRef.current.celestial,

      },


      ocean:{

        ...universeRef.current.ocean,

      },


      evolutionSystem:{

        ...universeRef.current.evolutionSystem,

      },


      memory:{

        ...universeRef.current.memory,

      },


      timeline:{

        ...universeRef.current.timeline,

      },


      coreTransform:{

        ...universeRef.current.coreTransform,

        history:

          universeRef.current.coreTransform.history.map(

            entry => ({ ...entry }),

          ),

      },


      pulse:{

        ...universeRef.current.pulse,

      },


    }),


    [

      universeVersion,

    ],


  );







  const updateUniverse = useCallback(
    (
      updater: (state: UniverseState) => void,
    ) => {
      updater(universeRef.current);
      publishUniverseRef.current();
    },
    [],
  );







  publishUniverseRef.current = () => {
    const now = Date.now();
    // 5 publishes a second, not 10.
    //
    // Every publish rebuilds the context value for every DOM consumer of
    // useGenesis(), and this runs while a reply streams — during typing.
    // The 3D scene reads the stable scene context now, so what is left is
    // chrome, where 200ms is below what anyone can see in an ambient
    // reading and halves the render work while a message arrives.
    if (now - lastUniversePublishRef.current < 200) {
      return;
    }

    lastUniversePublishRef.current = now;
    setUniverseVersion(value => value + 1);
  };


  const dispatch = useCallback((event:string, payload?:unknown) => {
    void eventBusRef.current.emit(event, payload);

    if (runtimeRef.current) {
      void runtimeRef.current.dispatch(event, payload);
    }
  }, []);


  const selectDestination = useCallback((destination:GenesisTarget) => {
    setState(current => ({
      ...current,
      activeDestination: destination.id,
      activeWorkspace: destination.type === "workspace"
        ? destination.id
        : current.activeWorkspace,
    }));

    dispatch("genesis:destination-selected", destination);
    dispatch("genesis:navigation-request", destination);
    dispatch("genesis:interaction", {
      kind: "destination",
      target: destination,
    });
  }, [dispatch]);


  /*
   * STABLE ACTIONS.
   *
   * The action functions below used to be rebuilt inside the same
   * useMemo as `state` and `universe`, so every universe publish (up to
   * 10×/s) and every keystroke (setDialogue) gave every action a new
   * identity. GenesisChat's mount effect depends on `exit`, which closes
   * over `openPanel`/`setDialogue`; a new identity re-ran that effect,
   * whose cleanup + setup each called setDialogue — a new state, new
   * actions, and the effect ran again. That feedback loop froze typing
   * and replayed the last exchange over in-flight replies.
   *
   * Actions only use functional setState updaters, plus stateRef for the
   * few that need the live active conversation id, so they can be built
   * once per provider.
   */

  const actions =

    useMemo<GenesisActions>(

      ()=>({
        getLiveUniverse: () => universeRef.current,

        eventBus: eventBusRef.current,

        dispatch,

        selectDestination,


        updateUniverse,



        setMode(mode){


          setState(current=>({


            ...current,


            mode,


          }));


        },



        addMessage(message){


          // The STORE decides which conversation is active, not this
          // component's mirror of it. `state` here is captured from the
          // render that created this callback, so after any switch that did
          // not originate in React — Workstream.openWorkstream(), a deep
          // link, a restored session — it names the previous conversation
          // and the message lands in the wrong one.
          //
          // A reply still arriving from an earlier turn belongs to the
          // conversation that turn was asked in, which is what
          // ownerForMessage reports; with no turn in flight there is no
          // owner and the active conversation is right.
          const targetId = ownerForMessage(message.id) ?? multiChat.getActiveId();
          multiChat.addMessage(targetId, message);


          setState(current=>{


            const activeId = multiChat.getActiveId();


            const active = multiChat.get(activeId);


            return {


              ...current,


              // Only the VISIBLE conversation's messages mirror into state.
              // A message routed to a conversation the user is not looking
              // at must change that conversation and nothing on screen.
              messages: targetId === activeId && active ? active.messages : current.messages,


              conversations: multiChat.list(),


            };


          });


        },



        upsertMessage(message){


          // The STORE decides which conversation is active, not this
          // component's mirror of it. `state` here is captured from the
          // render that created this callback, so after any switch that did
          // not originate in React — Workstream.openWorkstream(), a deep
          // link, a restored session — it names the previous conversation
          // and the message lands in the wrong one.
          //
          // This is the path a streamed reply takes, and it is the one that
          // was measurably wrong: a reply asked for in chat A and arriving
          // after the user opened chat B was written into B. The turn's
          // owner decides, not the selected tab. See core/multichat/
          // TurnOwnership.
          const targetId = ownerForMessage(message.id) ?? multiChat.getActiveId();
          multiChat.upsertMessage(targetId, message);


          setState(current=>{


            const activeId = multiChat.getActiveId();


            const active = multiChat.get(activeId);


            return {


              ...current,


              // Only the VISIBLE conversation's messages mirror into state.
              messages: targetId === activeId && active ? active.messages : current.messages,


              conversations: multiChat.list(),


            };


          });


        },



        clearConversation(){


          multiChat.clear(multiChat.getActiveId());


          setState(current=>({


            ...current,


            messages:[],


            conversations:multiChat.list(),


          }));


        },


        createConversation(title){


          const conversation = multiChat.create(title);


          setState(current=>({


            ...current,


            activeConversationId:conversation.id,


            messages:conversation.messages,


            conversations:multiChat.list(),


          }));


          return conversation.id;


        },


        switchConversation(id){


          const conversation = multiChat.switchActive(id);


          if(conversation){


            setState(current=>({


              ...current,


              activeConversationId:id,


              messages:conversation.messages,


              conversations:multiChat.list(),


            }));


          }


        },


        renameConversation(id,title){


          multiChat.rename(id,title);


          setState(current=>({ ...current, conversations:multiChat.list() }));


        },


        closeConversation(id){


          const nextActiveId = multiChat.remove(id);

          // DELETION PROPAGATES (M22.1, WP06). The transcript is gone; its
          // session memories and graph observations go with it, or the chat
          // would still be readable through recall after being deleted.
          // Loaded on demand: a static import here put the whole cognition
          // and tool graph (AIService → AIRuntime → AIRouter → ToolDispatcher)
          // into the entry chunk — 478 kB → 2.8 MB on first paint.
          void import("../../../core/AIService").then(({ default: AIService }) => AIService.getInstance().forgetConversation(id)).catch((error) => {
            console.warn("[Lélu] conversation purge failed (contained)", error);
          });


          setState(current=>{


            const active = multiChat.get(nextActiveId);


            return {


              ...current,


              activeConversationId:nextActiveId,


              messages:active ? active.messages : [],


              conversations:multiChat.list(),


            };


          });


        },


        archiveConversation(id){


          const nextActiveId = multiChat.archive(id);


          setState(current=>{


            const active = multiChat.get(nextActiveId);


            return {


              ...current,


              activeConversationId:nextActiveId,


              messages:active ? active.messages : [],


              conversations:multiChat.list(),


            };


          });


        },


        unarchiveConversation(id){


          multiChat.unarchive(id);


          setState(current=>({ ...current, conversations:multiChat.list() }));


        },


        duplicateConversation(id){


          const conversation = multiChat.duplicate(id);


          if(conversation){


            setState(current=>({


              ...current,


              activeConversationId:conversation.id,


              messages:conversation.messages,


              conversations:multiChat.list(),


            }));


          }


        },


        mergeConversations(ids,title){
          const merged = multiChat.merge(ids,title);
          if(!merged) return "";
          setState(current=>({
            ...current,
            activeConversationId:merged.id,
            messages:merged.messages,
            conversations:multiChat.list(),
          }));
          return merged.id;
        },


        pinConversation(id){


          multiChat.pin(id);


          setState(current=>({ ...current, conversations:multiChat.list() }));


        },


        linkConversations(a,b){


          multiChat.link(a,b);


          setState(current=>({ ...current, conversations:multiChat.list() }));


        },


        unlinkConversations(a,b){


          multiChat.unlink(a,b);


          setState(current=>({ ...current, conversations:multiChat.list() }));


        },


        setConversationProject(id,projectId){


          multiChat.setProject(id,projectId);


          setState(current=>({ ...current, conversations:multiChat.list() }));


        },


        reorderConversations(ids){


          multiChat.reorder(ids);


          setState(current=>({ ...current, conversations:multiChat.list() }));


        },


        searchConversations(query,scope){


          return multiChat.search(query,scope);


        },


        crossChatContext(query, conversationId){


          // Cognition reads the same authority the writes use.
          return crossChat.buildContext(conversationId ?? multiChat.getActiveId(), query);


        },


        crossChatReference(query, conversationId){
          return crossChat.reference(conversationId ?? multiChat.getActiveId(), query);
        },



        setThinking(value){


          setState(current=>({


            ...current,


            thinking:value,


          }));


        },



        setSpeaking(value){


          setState(current=>({


            ...current,


            speaking:value,


          }));


        },



        setListening(value){


          setState(current=>({


            ...current,


            listening:value,


          }));


        },



        setDialogue(phase){

          // Called on every keystroke — a same-phase update must not
          // produce a new state object (and a re-render of every consumer).
          setState(current=>
            current.dialogue === phase
              ? current
              : { ...current, dialogue:phase });


        },



        setVoice(phase){


          setState(current=>({


            ...current,


            voice:phase,


          }));


        },


        setSelfExploration(enabled){

          setState(current=>({

            ...current,

            selfExplorationEnabled:enabled,

          }));

        },



        openPanel(panel){

          // "Open the chat" — from the spatial nav, the companion, voice, a
          // deep link, a briefing or LÉLU herself — opens the Chat Universe
          // (the glass, windowed chat), not the old single-panel chat with
          // the browser-style tab strip. That panel no longer exists.
          if (panel === "chat") {
            dispatch("genesis:panel-open", { panel });
            window.dispatchEvent(new CustomEvent("lelu-open-universe"));
            return;
          }

          dispatch("genesis:panel-open", { panel });

          // Closing everything ("none") clears the module set, returns to
          // the Genesis (v1) scene, and forgets the restored v2 workspace.
          if (panel === "none") {
            persistWorkspace(null);
            setState(current=>({
              ...current,
              activePanel:"none",
              // Conversation windows are MINIMIZED, not destroyed (unification v3 §3: dismissing hides a
              // surface, it never severs it). Measured: returning to the primary Cosmos emptied the Chat
              // Universe's open windows, so they could not come back. Every other panel closes as before.
              modules:Object.fromEntries(
                Object.entries(current.modules)
                  .filter(([id, m]) => id.startsWith("chat:") && m.presentation !== "closed")
                  .map(([id, m]) => [id, { ...m, presentation:"minimized" as ModulePresentation, updatedAt: m.updatedAt }]),
              ),
              activeScene: current.activeScene === "genesisv2" ? "genesis" : current.activeScene,
            }));
            return;
          }

          // Entering Gen V2 changes the SCENE, not just a panel: the v2
          // workspace owns the viewport while the unified interface (chat,
          // dock, side panel, modules) stays mounted above it. The System
          // environment focus is cleared so v2 wins and returning to the
          // Genesis scene goes home, not into System.
          if (panel === "genesisv2") {
            persistWorkspace("genesisv2");
            VisualEngine.getInstance().setInterfaceFocus("genesis");
            setState(current=>{
              const existing = current.modules[panel];
              return {
                ...current,
                activeScene:"genesisv2",
                activePanel:panel,
                minimized:false,
                modules:{
                  ...current.modules,
                  [panel]: {
                    presentation:
                      existing && existing.presentation !== "closed"
                        ? existing.presentation
                        : ("inline" as ModulePresentation),
                    status: existing?.status ?? "idle",
                    updatedAt: Date.now(),
                  },
                },
              };
            });
            return;
          }

          setState(current=>{
            const existing = current.modules[panel];
            return {
              ...current,
              activePanel:panel,
              minimized:false,
              modules:{
                ...current.modules,
                [panel]: {
                  // Preserve an existing presentation (a detached Earth
                  // stays detached when a chat command drives it — the
                  // same single instance just updates its state). On
                  // phones a freshly opened tool becomes the primary
                  // expanded surface so it can never overlap the chat
                  // or the composer (see openModule for the same rule).
                  presentation:
                    existing && existing.presentation !== "closed"
                      ? existing.presentation
                      : typeof window !== "undefined" && window.innerWidth < 768
                        ? ("expanded" as ModulePresentation)
                        : ("inline" as ModulePresentation),
                  status: existing?.status ?? "idle",
                  updatedAt: Date.now(),
                },
              },
            };
          });

        },

        /* -------- unified module presentation (one instance per module) -------- */

        setModulePresentation(id, presentation){
          setState(current=>{
            // Persisted/legacy callers may still send the retired detached
            // mode. Collapse it into the canonical inline window instead of
            // allowing a second tab presentation to reappear.
            const normalizedPresentation = presentation === ("detached" as ModulePresentation) ? "inline" : presentation;
            const modules = {
              ...current.modules,
              [id]: {
                ...current.modules[id],
                presentation: normalizedPresentation,
                status: current.modules[id]?.status ?? "idle",
                updatedAt: Date.now(),
              },
            };
            const anyOpen = Object.values(modules).some(m=>m.presentation !== "closed");
            return {
              ...current,
              modules,
              minimized:false,
              activePanel: conversationIdOf(id)
                ? current.activePanel
                : normalizedPresentation === "closed"
                  ? (anyOpen ? current.activePanel : "none")
                  : (id as GenesisPanel),
            };
          });
        },

        openModule(id){
          setState(current=>{
            const currentPresentation = current.modules[id]?.presentation;
            const presentation: ModulePresentation =
              currentPresentation === "minimized"
                ? "expanded"
                : currentPresentation && currentPresentation !== "closed"
                  ? currentPresentation
                  : typeof window !== "undefined" && window.innerWidth < 768
                    ? "expanded"
                    : "inline";
            // Opening brings it to the front: the Workspace Steward orders
            // windows by this, so what was just opened is what you see.
            const floor = floatsAboveChat(id) ? CHAT_WINDOW_Z : APP_WINDOW_Z;
            const top = Math.max(floor, ...Object.values(current.modules).map(m => m.zIndex ?? floor)) + 1;
            const modules = {
              ...current.modules,
              [id]: { ...current.modules[id], presentation, status: current.modules[id]?.status ?? "idle", updatedAt: Date.now(), zIndex: top },
            };
            // A chat window is not an application panel: opening it must not
            // take the panel slot from the app behind it (that slot drives
            // the home and the single-chat surface).
            return { ...current, modules, minimized:false, activePanel:conversationIdOf(id) ? current.activePanel : id as GenesisPanel };
          });
        },

        expandModule(id){
          setState(current=>{
            const modules = {
              ...current.modules,
              [id]: { ...current.modules[id], presentation:"expanded" as ModulePresentation, status: current.modules[id]?.status ?? "idle", updatedAt: Date.now(),
                zIndex: Math.max(floatsAboveChat(id) ? CHAT_WINDOW_Z : APP_WINDOW_Z, ...Object.values(current.modules).map(m => m.zIndex ?? 0)) + 1 },
            };
            return { ...current, modules, minimized:false, activePanel:conversationIdOf(id) ? current.activePanel : id as GenesisPanel };
          });
        },

        minimizeModule(id){
          setState(current=>{
            const modules = {
              ...current.modules,
              [id]: { ...current.modules[id], presentation:"minimized" as ModulePresentation, status: current.modules[id]?.status ?? "idle", updatedAt: Date.now() },
            };
            return { ...current, modules, activePanel:id as GenesisPanel };
          });
        },

        closeModule(id){
          setState(current=>{
            const modules = { ...current.modules };
            delete modules[id];
            const anyOpen = Object.values(modules).some(m=>m.presentation !== "closed");
            return { ...current, modules, activePanel:conversationIdOf(id) || anyOpen ? current.activePanel : "none" };
          });
        },

        restoreModule(id){
          setState(current=>{
            const modules = {
              ...current.modules,
              [id]: { ...current.modules[id], presentation:"expanded" as ModulePresentation, status: current.modules[id]?.status ?? "idle", updatedAt: Date.now(),
                zIndex: Math.max(floatsAboveChat(id) ? CHAT_WINDOW_Z : APP_WINDOW_Z, ...Object.values(current.modules).map(m => m.zIndex ?? 0)) + 1 },
            };
            return { ...current, modules, minimized:false, activePanel:conversationIdOf(id) ? current.activePanel : id as GenesisPanel };
          });
        },

        setModuleStatus(id, status){
          setState(current=>{
            const existing = current.modules[id];
            if (!existing) return current;
            return {
              ...current,
              modules: {
                ...current.modules,
                [id]: { ...existing, status, updatedAt: Date.now() },
              },
            };
          });
        },

        setUiControl(mode){
          setState(current=>({ ...current, uiControl:mode }));
        },

        moveModule(id, position){
          setState(current=>{
            const existing = current.modules[id];
            if (!existing) return current;
            return {
              ...current,
              modules: {
                ...current.modules,
                [id]: { ...existing, position, updatedAt: Date.now() },
              },
            };
          });
        },

        resizeModule(id, size){
          setState(current=>{
            const existing = current.modules[id];
            if (!existing) return current;
            return {
              ...current,
              modules: {
                ...current.modules,
                [id]: { ...existing, size, updatedAt: Date.now() },
              },
            };
          });
        },

        raiseModule(id){
          setState(current=>{
            const existing = current.modules[id];
            if (!existing) return current;
            // The stacking FLOOR depends on what the window is: application
            // panels stack among panels, chat windows above the Universe.
            const floor = floatsAboveChat(id) ? CHAT_WINDOW_Z : APP_WINDOW_Z;
            const top = Math.max(floor, ...Object.values(current.modules)
              .map(m => m.zIndex ?? floor)) + 1;
            return {
              ...current,
              modules: {
                ...current.modules,
                [id]: { ...existing, zIndex: top, updatedAt: Date.now() },
              },
            };
          });
        },

        applyModuleLayout(layout){
          setState(current=>{
            const modules = { ...current.modules };
            for (const [id, target] of Object.entries(layout)) {
              if (target.presentation === "closed") {
                delete modules[id];
                continue;
              }
              const existing = modules[id];
              modules[id] = {
                ...existing,
                presentation: target.presentation,
                status: existing?.status ?? "idle",
                updatedAt: Date.now(),
                ...(target.position ? { position: target.position } : {}),
                ...(target.size ? { size: target.size } : {}),
                ...(typeof target.zIndex === "number" ? { zIndex: target.zIndex } : {}),
                rotation: target.rotation ?? 0,
                ...(target.group ? { group: target.group } : { group: undefined }),
              };
            }
            const open = Object.entries(modules).filter(([, m]) => m.presentation !== "closed");
            const top = open.sort((a, b) => (b[1].zIndex ?? 0) - (a[1].zIndex ?? 0))[0]?.[0];
            return {
              ...current,
              modules,
              minimized:false,
              // Chat stays mounted while any module is open; with none open
              // the active surface is left exactly as it was.
              activePanel: open.length ? (top as GenesisPanel) : current.activePanel,
            };
          });
        },

        setActiveScene(scene){
          dispatch("genesis:scene-change", { scene });
          persistWorkspace(scene === "genesisv2" ? "genesisv2" : null);
          // Entering v2 also clears the System environment focus so v2
          // owns the viewport cleanly.
          if (scene === "genesisv2") {
            VisualEngine.getInstance().setInterfaceFocus("genesis");
          }
          setState(current=>({
            ...current,
            activeScene:scene,
            minimized:false,
          }));
        },



        minimize(){


          setState(current=>({


            ...current,


            // Minimizing hides the ENTIRE interface: the active panel
            // (chat dialogue, memory, browser, …) must unmount too, or
            // it stays floating over the scene after collapse.
            activePanel:"none",


            minimized:true,


            modules:{},


          }));


        },        expand(){



          setState(current=>({



            ...current,



            minimized:false,

            // Tapping the Core/Genesis chip opens the interface AND
            // shows the chat — the user expects the chat to appear
            // when they open the interface, not just the bare scene.
            activePanel:"chat",

          }));



        },



        focusWorkspace(id){

          dispatch("genesis:workspace-focused", { id });

          setState(current=>({


            ...current,


            activeWorkspace:id,


          }));


        },



        updateCognition(cognition){


          setState(current=>({


            ...current,


            cognition,


          }));


        },



        updateEcosystem(ecosystem){


          setState(current=>({


            ...current,


            ecosystem,


          }));


        },



        addAction(action){


          setState(current=>({


            ...current,


            actions:[

              ...current.actions,

              action,

            ],


          }));


        },



        updateAction(id,status){


          setState(current=>({


            ...current,


            actions:

              current.actions.map(

                action =>


                  action.id === id


                    ? {


                      ...action,

                      status,


                    }


                    :


                      action,


              ),


          }));


        },



        notify(title,description){


          setState(current=>({


            ...current,


            notifications:[


              ...current.notifications,


              {


                id:

                  crypto.randomUUID(),


                title,


                description,


                created:

                  Date.now(),


              },


            ],


          }));


        },


        dismissNotification(id){

          setState(current=>({

            ...current,

            notifications:
              current.notifications.filter(
                notification => notification.id !== id,
              ),

          }));

        },
      }),
      [
        dispatch,
        selectDestination,
        updateUniverse,
      ],
    );

  /* State-only value — what DOM chrome (chat, dock, tabs, module host)
     needs. It changes with UI state, NOT with the 10 Hz universe tick. */
  const stateValue =
    useMemo<GenesisStateValue>(
      () => ({
        ...actions,
        state,
        engineRuntime: runtimeRef.current,
        engineStatuses: state.engineStatuses,
        runtimeReady: state.runtimeReady,
        activeDestination: state.activeDestination,
      }),
      [actions, state],
    );

  const value =
    useMemo<GenesisContextValue>(
      () => ({ ...stateValue, universe }),
      [stateValue, universe],
    );







  // Kept in step every render, read on demand rather than subscribed to.
  stateRef.current = state;

  /**
   * STABLE, deliberately: no dependencies, so its identity never
   * changes and no scene consumer re-renders because chat state moved.
   * Every member reads the same refs and the same state the main
   * context exposes — this is a second VIEW, not a second source.
   */
  const sceneValue = useMemo<GenesisSceneValue>(
    () => ({
      getLiveUniverse: () => universeRef.current,
      getLiveState: () => stateRef.current ?? state,
      get engineRuntime() {
        return runtimeRef.current;
      },
      eventBus: eventBusRef.current,
      updateUniverse,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (

    <GenesisActionsContext.Provider value={actions}>
    <GenesisStateContext.Provider value={stateValue}>
      <GenesisContext.Provider value={value}>
        <GenesisSceneContext.Provider value={sceneValue}>
          {children}
        </GenesisSceneContext.Provider>
      </GenesisContext.Provider>
    </GenesisStateContext.Provider>
    </GenesisActionsContext.Provider>

  );

}