/**
 * LÉLU — the ONE way the workspace gets re-organised on purpose.
 *
 * Called by the workspace bar (a person's tap), by UIActionBus
 * `arrange_workspace` (LÉLU's `workspace.arrange` tool and her local intent
 * recogniser) — so a button and LÉLU produce exactly the same change.
 * Deterministic; never calls a model.
 */

import ModuleLayoutStore from "./ModuleLayoutStore";
import WorkspaceStewardStore from "../../../../core/interface/WorkspaceStewardStore";
import { STAGE_MODES, STEWARD_MODES, type StageMode, type StewardMode } from "../../../../core/interface/WorkspaceSteward";
import type { UIActionResult } from "../../../../core/cognition/UIActionBus";
import type { ModuleState } from "../GenesisCore";
import { DEFAULT_LOOK, DEFAULT_SHARE, describeChange, type WindowChange } from "../../../../core/interface/WindowForms";

export interface StewardHost {
  modules(): Record<string, ModuleState>;
  openModule(id: string): void;
  setModulePresentation(id: string, presentation: "inline" | "expanded" | "minimized"): void;
  raiseModule(id: string): void;
  closeModule?(id: string): void;
  labelOf?(id: string): string;
  activeConversationId(): string | null;
}

const open = (m: ModuleState) => m.presentation === "inline" || m.presentation === "expanded";

export function arrangeWorkspace(host: StewardHost, rawMode: string, modules: string[], by: "lelu" | "user"): UIActionResult {
  const mode = (STEWARD_MODES as string[]).includes(rawMode) ? (rawMode as StewardMode) : null;
  if (!mode) return { ok: false, detail: `Unknown layout "${rawMode}". Layouts: ${STEWARD_MODES.join(", ")}.` };

  // Open/raise the named modules, last named first so the first ends on top.
  for (const id of [...modules].reverse()) {
    const m = host.modules()[id];
    if (!m || !open(m)) host.openModule(id);
    host.setModulePresentation(id, "inline");
    host.raiseModule(id);
  }
  // An explicit layout overrides hand placements and maximised windows;
  // pins are the person's and stay.
  const store = ModuleLayoutStore.getInstance();
  for (const [id, m] of Object.entries(host.modules())) {
    if (!open(m)) continue;
    const entry = store.entry(id);
    // Tabs stay tabs: the frame is arranged as one window.
    if (entry && !entry.pinned && (entry.manual || entry.form)) store.present(id, { manual: false, form: undefined, edge: undefined, share: undefined });
    if (m.presentation === "expanded" && mode !== "fullscreen") host.setModulePresentation(id, "inline");
  }
  const focus = modules[0] ?? null;
  WorkspaceStewardStore.setMode(mode, focus, modules);
  const count = Object.values(host.modules()).filter(open).length + modules.filter((id) => !host.modules()[id]).length;
  const detail = `Workspace arranged as "${mode}"${focus ? ` with ${focus} in focus` : ""} — ${count} window(s). Done locally, no model call.`;
  WorkspaceStewardStore.record({ by, what: `layout → ${mode}${focus ? ` (${focus})` : ""}`, reasons: [detail] });
  return { ok: true, detail };
}

/**
 * Change ONE window: its form, place, surface, tabs or state.
 *
 * The window menu, a snap, a pulled sheet and LÉLU's `workspace.window` tool
 * all end here, so whoever asks, the same state changes and the same thing is
 * saved. The window's content is never touched.
 */
export function transformWindow(host: StewardHost, id: string, change: WindowChange, by: "lelu" | "user"): UIActionResult {
  const store = ModuleLayoutStore.getInstance();
  const label = host.labelOf?.(id) ?? id;
  const module = host.modules()[id];
  const done = (): UIActionResult => {
    const detail = describeChange(label, change);
    WorkspaceStewardStore.record({ by, what: detail, reasons: [detail] });
    return { ok: true, detail: `${detail}. Done locally, no model call.` };
  };

  if (change.state === "closed") {
    if (!module || !host.closeModule) return { ok: false, detail: `${label} is not open.` };
    host.closeModule(id);
    return done();
  }
  if (change.state === "minimized") {
    if (!module) return { ok: false, detail: `${label} is not open.` };
    host.setModulePresentation(id, "minimized");
    return done();
  }
  if (change.tabWith) {
    if (change.tabWith === id) return { ok: false, detail: "A window cannot share a frame with itself." };
    if (!host.modules()[change.tabWith] || !open(host.modules()[change.tabWith])) host.openModule(change.tabWith);
  }

  if (!module || !open(module)) host.openModule(id);
  // "expanded" is a form now; the module itself is simply on screen.
  host.setModulePresentation(id, "inline");

  if (change.tabWith) store.tabWith(id, change.tabWith);
  else if (change.tabWith === null) store.untab(id);
  if (change.pinned !== undefined) store.pin(id, change.pinned);
  if (change.look) store.present(id, { look: change.look === DEFAULT_LOOK ? undefined : change.look });

  const form = change.form ?? (change.rect ? "floating" : change.edge ? "docked" : change.share !== undefined ? store.entry(id)?.form : undefined);
  if (form) {
    const entry = store.entry(id);
    const rect = change.rect && entry ? { ...entry.rect, ...change.rect } : undefined;
    const whole = (f?: string) => f === "expanded" || f === "focused" || f === "fullscreen";
    const sided = form === "docked" || form === "split";
    store.present(id, {
      form: form === "auto" ? undefined : form,
      edge: sided ? change.edge ?? entry?.edge ?? (form === "docked" ? "right" : "left") : undefined,
      share: sided ? change.share ?? (entry?.form === form ? entry.share : undefined) ?? DEFAULT_SHARE[form] : undefined,
      manual: rect ? true : form === "floating" ? entry?.manual ?? false : false,
      ...(rect ? { rect } : {}),
      back: !whole(form) ? undefined : whole(entry?.form) ? entry?.back : { manual: entry?.manual ?? false, form: entry?.form, edge: entry?.edge, share: entry?.share },
    });
    // One window taking the whole workspace (a presentation) hands it back.
    if (WorkspaceStewardStore.get().mode === "fullscreen") WorkspaceStewardStore.setMode("auto", null, []);
  }
  host.raiseModule(id);
  return done();
}

/** Give the screen back: the window returns to what it was before it took all of it. */
export function restoreWindow(host: StewardHost, id: string, by: "lelu" | "user"): UIActionResult {
  const store = ModuleLayoutStore.getInstance();
  const back = store.entry(id)?.back;
  const result = transformWindow(host, id, { form: "auto" }, by);
  if (back) store.present(id, { ...back, back: undefined });
  return result;
}

export function setStage(host: StewardHost, rawStage: string, conversationId: string | undefined, by: "lelu" | "user"): UIActionResult {
  const stage = (STAGE_MODES as string[]).includes(rawStage) ? (rawStage as StageMode) : null;
  if (!stage) return { ok: false, detail: `Unknown stage "${rawStage}". Stages: ${STAGE_MODES.join(", ")}.` };
  const id = conversationId ?? host.activeConversationId();
  if (!id) return { ok: false, detail: "There is no conversation to stage." };
  // The conversation must be on screen to be staged: open its window.
  const moduleId = `chat:${id}`;
  const m = host.modules()[moduleId];
  if (!m || !open(m)) host.openModule(moduleId);
  host.raiseModule(moduleId);
  WorkspaceStewardStore.setStage(id, stage);
  // Presentations and 3D want the room.
  if (stage === "present" || stage === "spatial" || stage === "cinematic") WorkspaceStewardStore.setMode("fullscreen", moduleId);
  else if (WorkspaceStewardStore.get().mode === "fullscreen" && WorkspaceStewardStore.get().focusId === moduleId) WorkspaceStewardStore.setMode("auto", moduleId);
  const detail = `Conversation staged as "${stage}". Done locally, no model call.`;
  WorkspaceStewardStore.record({ by, what: `stage → ${stage}`, reasons: [detail] });
  return { ok: true, detail };
}
