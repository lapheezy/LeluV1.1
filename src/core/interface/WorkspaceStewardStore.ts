/**
 * LÉLU — the Workspace Steward's state (one tiny store).
 *
 *   mode        how the windows share the screen (WorkspaceSteward)
 *   focusId     which window a focus/split centres on
 *   stages      per conversation: how the conversation itself is staged
 *               (conversation, cinematic, board, gallery, present, spatial)
 *   needs       measured content widths (a panel wider than its window)
 *   log         the last decisions, with reasons and `modelCalls: 0` —
 *               the visible proof that organising cost nothing
 *
 * Written by the steward bridge (automatic), by the person (buttons) and by
 * LÉLU through UIActionBus → `workspace.arrange` / `workspace.stage`. Read by
 * GenesisModuleHost and the Chat Universe. Persisted through KvStore.
 */

import MediatedStore from "../persistence/MediatedStore";
import { type StageMode, type StewardMode } from "./WorkspaceSteward";
import {
  quarantineWorkspaceValues,
  validateStageSelection,
  validateStewardSnapshot,
  WORKSPACE_SCHEMA_VERSION,
  type WorkspaceValidationResult,
} from "../workspace/workspaceValidation";

export interface StewardDecision {
  at: number;
  by: "lelu" | "user" | "auto";
  what: string;
  reasons: string[];
  /** Always 0: organising runs locally. Kept so the UI can show it. */
  modelCalls: 0;
}

export interface WorkspaceStewardState {
  mode: StewardMode;
  focusId: string | null;
  /** Windows named together by the last explicit arrangement, in order. */
  focusIds: string[];
  stages: Record<string, StageMode>;
  needs: Record<string, number>;
  log: StewardDecision[];
}

const KEY = "lelu.workspace.steward.v1";
type Listener = () => void;

/** Boot recovery for this domain, as observed. */
let recovery: WorkspaceValidationResult<unknown> | null = null;

/**
 * Restore the steward state through the validator.
 *
 * This used to filter unknown stages out in silence. Now an unknown stage is
 * reported and quarantined, an old version is migrated, unknown fields are
 * carried through, and a version this build cannot read is refused instead of
 * being overwritten with defaults.
 */
function load(): WorkspaceStewardState {
  let raw: unknown = null;
  try {
    raw = MediatedStore.getInstance().get<unknown>(KEY);
  } catch {
    raw = null;
  }
  const result = validateStewardSnapshot(raw);
  recovery = result;
  if (result.quarantined.length > 0) {
    quarantineWorkspaceValues("workspace.steward", result.issues, result.quarantined);
  }
  const validated = result.data;
  if (!validated) {
    return { mode: "auto", focusId: null, focusIds: [], stages: {}, needs: {}, log: [] };
  }
  return {
    mode: validated.mode,
    focusId: validated.focusId,
    focusIds: validated.focusIds,
    stages: validated.stages,
    needs: {}, // measured, not restored: a stale width must not reshape a new screen
    log: [],
  };
}

let state: WorkspaceStewardState | null = null;
const listeners = new Set<Listener>();

function current(): WorkspaceStewardState {
  if (!state) state = load();
  return state;
}

function commit(next: WorkspaceStewardState): void {
  state = next;
  try {
    MediatedStore.getInstance().set(KEY, {
      // The version is written, not inferred: a future build must be able to
      // tell which rules produced this snapshot.
      version: WORKSPACE_SCHEMA_VERSION,
      mode: next.mode,
      focusId: next.focusId,
      focusIds: next.focusIds,
      stages: next.stages,
    });
  } catch {
    /* persistence is best-effort; the live state still changed */
  }
  for (const l of listeners) l();
}

const WorkspaceStewardStore = {
  get: current,
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  setMode(mode: StewardMode, focusId?: string | null, focusIds?: string[]): void {
    const s = current();
    commit({ ...s, mode, focusId: focusId === undefined ? s.focusId : focusId, focusIds: focusIds ?? (focusId ? [focusId] : s.focusIds) });
  },
  setFocus(focusId: string | null): void {
    commit({ ...current(), focusId, focusIds: focusId ? [focusId] : [] });
  },
  stageOf(conversationId: string): StageMode {
    return current().stages[conversationId] ?? "conversation";
  },
  setStage(conversationId: string, stage: StageMode): void {
    // TypeScript's union is erased at runtime, so the check still has to
    // happen here; setStageResult is the one path that writes a stage.
    WorkspaceStewardStore.setStageResult(conversationId, stage);
  },
  /**
   * Select a stage for a conversation.
   *
   * Returns whether the value was accepted. An unknown stage is REFUSED at
   * this boundary: the state is unchanged, nothing is written, and the reason
   * is returned so the caller can tell the person or the model. Previously any
   * string was stored and then quietly removed on the next reload.
   */
  setStageResult(conversationId: string, stage: unknown): { ok: boolean; reason?: string } {
    const verdict = validateStageSelection(stage);
    if (!verdict.ok) return { ok: false, reason: verdict.reason };
    if (!conversationId || typeof conversationId !== "string") {
      return { ok: false, reason: "A stage needs a conversation id." };
    }
    const s = current();
    if (s.stages[conversationId] === verdict.stage) return { ok: true };
    commit({ ...s, stages: { ...s.stages, [conversationId]: verdict.stage } });
    return { ok: true };
  },

  /** Boot recovery for this domain: status, migrated fields and rejections. */
  recoveryReport(): { status: string; issues: Array<{ path: string; code: string; detail: string }> } {
    current();
    return {
      status: recovery?.status ?? "valid",
      issues: (recovery?.issues ?? []).map((issue) => ({ ...issue })),
    };
  },

  /** Content measured wider than its window. Only grows, rounded, to avoid feedback loops. */
  reportNeed(moduleId: string, width: number): void {
    const s = current();
    const w = Math.round(width / 20) * 20;
    if ((s.needs[moduleId] ?? 0) >= w) return;
    state = { ...s, needs: { ...s.needs, [moduleId]: w } };
    for (const l of listeners) l();
  },
  record(decision: Omit<StewardDecision, "at" | "modelCalls">): void {
    const s = current();
    const last = s.log[s.log.length - 1];
    if (last && last.what === decision.what && last.by === decision.by && Date.now() - last.at < 1500) return;
    state = { ...s, log: [...s.log.slice(-19), { ...decision, at: Date.now(), modelCalls: 0 }] };
    for (const l of listeners) l();
  },
  /** Test hook. */
  reset(): void {
    state = { mode: "auto", focusId: null, focusIds: [], stages: {}, needs: {}, log: [] };
    for (const l of listeners) l();
  },
};

export default WorkspaceStewardStore;
