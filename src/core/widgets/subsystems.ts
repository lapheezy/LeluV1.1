/**
 * LÉLU — THE OTHER SUBSYSTEMS AS WIDGET SOURCES
 *
 * One reader per subsystem store on main. Each reads the real store and says
 * "none yet" when it is empty; a store that throws is reported by the caller.
 * `watch` is how the store itself announces a change, so the card follows it
 * at once instead of waiting for its timer.
 */

export interface SubsystemReading {
  title: string;
  lines: string[];
  meta?: Record<string, string | number | boolean | undefined>;
}

type Unsubscribe = () => void;

export interface SubsystemSource {
  read: () => Promise<SubsystemReading>;
  watch?: (changed: () => void) => Promise<Unsubscribe>;
}

const clip = (text: string | null | undefined, max = 90): string => {
  const line = (text ?? "").replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};
const orNone = (lines: string[], none: string): string[] => (lines.length ? lines : [none]);
const newest = <T extends { updatedAt?: number; createdAt?: number }>(items: T[]): T[] =>
  [...items].sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));

const executive = async () => (await import("../executive/ExecutiveRuntime")).default.getInstance();
const briefings = async () => (await import("../proactive/BriefingStore")).default.getInstance();
const conversations = async () => (await import("../multichat/MultiChatStore")).default.getInstance();
const voice = async () => (await import("../voice/VoiceEngine")).default.getInstance();
const curiosity = async () => (await import("../curiosity/CuriosityLedger")).default.getInstance();
const workflows = async () => (await import("../workflows/WorkflowStore")).default.getInstance();
const improvements = async () => (await import("../selfdev/ImprovementQueue")).default.getInstance();
const journal = async () => (await import("../identity/DailyRecord")).default.getInstance();
const sentinel = async () => (await import("../sentinel/Sentinel")).default.getInstance();
const usage = async () => (await import("../observability/UsageLedger")).default.getInstance();
const studio = async () => (await import("../studio/StudioStore")).default.getInstance();
const renders = async () => (await import("../creative/RenderStore")).default.getInstance();

export const SUBSYSTEMS: Record<string, SubsystemSource> = {
  executive: {
    read: async () => {
      const state = (await executive()).get();
      return {
        title: "Executive",
        lines: [
          `Mode: ${state.currentMode} · waiting for you: ${state.pendingApprovals}`,
          `Goal: ${clip(state.currentGoal) || "none set"}`,
          `Now: ${clip(state.currentTask?.label ?? state.currentAction) || "nothing running"} (${state.taskStatus})`,
          `Next: ${clip(state.nextPlannedAction) || "nothing planned"}`,
          `${state.activeErrors.length} error(s) · ${state.activeWarnings.length} warning(s)`,
        ],
        meta: { mode: state.currentMode },
      };
    },
    watch: async (changed) => (await executive()).subscribe(changed),
  },
  briefings: {
    read: async () => {
      const list = newest((await briefings()).list());
      return {
        title: "Briefings",
        lines: [`${list.length} briefing(s) · ${list.filter((item) => !item.readAt).length} unread`, ...orNone(list.slice(0, 5).map((item) => `${item.title}: ${clip(item.summary)}`), "No briefings yet.")],
        meta: { total: list.length },
      };
    },
    watch: async (changed) => (await briefings()).subscribe(changed),
  },
  conversations: {
    read: async () => {
      const store = await conversations();
      const list = newest(store.list());
      const active = store.getActiveId();
      return {
        title: "Conversations",
        lines: [`${list.length} conversation(s)`, ...orNone(list.slice(0, 5).map((chat) => `${chat.id === active ? "▸ " : ""}${clip(chat.title, 60)} · ${chat.messages.length} message(s)`), "No conversations yet.")],
        meta: { total: list.length },
      };
    },
    watch: async (changed) => (await conversations()).subscribe(changed),
  },
  voice: {
    read: async () => {
      const state = (await voice()).getDiagnostics();
      return {
        title: "Voice",
        lines: [
          `Microphone: ${state.micAvailable ? "available" : "not available"} · permission ${state.micPermission}`,
          `Listening: ${state.recognitionActive ? "yes" : "no"} · speaking: ${state.audioPlaying ? "yes" : "no"}`,
          `Speech in: ${state.sttSupported ? "ready" : "not ready"} · speech out: ${state.ttsAvailable ? "ready" : "not ready"}`,
          `First sound after your turn: ${state.firstAudioLatencyMs === null ? "not measured yet" : `${Math.round(state.firstAudioLatencyMs)} ms`}`,
        ],
      };
    },
    watch: async (changed) => (await voice()).onStateChange(changed),
  },
  curiosity: {
    read: async () => {
      const store = await curiosity();
      const list = newest(store.list());
      const counts = Object.entries(store.counts()).map(([status, count]) => `${count} ${status}`);
      return { title: "Curiosity", lines: [counts.join(" · ") || "No questions followed yet.", ...list.slice(0, 5).map((item) => `${item.status}: ${clip(item.question)}`)], meta: { total: list.length } };
    },
    watch: async (changed) => (await curiosity()).subscribe(changed),
  },
  workflows: {
    read: async () => {
      const list = newest((await workflows()).list());
      return { title: "Workflows", lines: [`${list.length} workflow(s)`, ...orNone(list.slice(0, 5).map((item) => `${clip(item.name, 60)} · ${item.steps.length} step(s)`), "No workflows saved yet.")], meta: { total: list.length } };
    },
    watch: async (changed) => (await workflows()).subscribe(changed),
  },
  improvements: {
    read: async () => {
      const store = await improvements();
      const list = [...store.list()].sort((a, b) => b.updated - a.updated);
      return { title: "Self-improvement", lines: [`${list.length} proposal(s) · ${store.open().length} open`, ...orNone(list.slice(0, 5).map((item) => `${item.status}: ${clip(item.title)}`), "No proposals yet.")], meta: { total: list.length } };
    },
    watch: async (changed) => (await improvements()).subscribe(changed),
  },
  journal: {
    read: async () => {
      const today = (await journal()).getRecent(1)[0];
      const lines = today ? [...today.experiences, ...today.lessons, ...today.questions].filter(Boolean).slice(-6).reverse().map((line) => clip(line, 120)) : [];
      return { title: "Daily Journal", lines: [today ? `Record of ${today.date}` : "No record yet", ...orNone(lines, "Nothing written for this day yet.")] };
    },
    watch: async (changed) => (await journal()).subscribe(changed),
  },
  sentinel: {
    read: async () => {
      const state = (await sentinel()).getSnapshot();
      return {
        title: "Sentinel",
        lines: [`${state.activeErrors} active error(s) · ${state.activeWarnings} active warning(s)`, ...orNone([...state.events].sort((a, b) => b.timestamp - a.timestamp).slice(0, 5).map((event) => `${event.severity}: ${clip(event.message)}`), "Nothing caught.")],
        meta: { errors: state.activeErrors, warnings: state.activeWarnings },
      };
    },
    watch: async (changed) => (await sentinel()).subscribe(changed),
  },
  usage: {
    read: async () => {
      const ledger = await usage();
      const day = ledger.totals("day");
      const bySource = ledger.summary("day").sort((a, b) => b.totals.calls - a.totals.calls).slice(0, 4);
      return {
        title: "Usage today",
        lines: [
          `${day.calls} call(s): ${day.ok} ok · ${day.failed} failed · ${day.rateLimited} rate limited`,
          `Tokens reported: ${(day.inputTokens + day.outputTokens).toLocaleString()} · cost reported: $${day.reportedCostUsd.toFixed(4)}`,
          ...bySource.map((row) => `${row.source} (${row.kind}): ${row.totals.calls}`),
        ],
        meta: { calls: day.calls },
      };
    },
    watch: async (changed) => (await usage()).subscribe(changed),
  },
  studio: {
    read: async () => {
      const list = newest((await studio()).list());
      return { title: "Studio", lines: [`${list.length} design(s)`, ...orNone(list.slice(0, 5).map((item) => `${clip(item.title, 60)} · ${item.kind} · ${item.revisions.length} revision(s)`), "Nothing made yet.")], meta: { total: list.length } };
    },
    watch: async (changed) => (await studio()).subscribe(changed),
  },
  renders: {
    read: async () => {
      const list = newest((await renders()).list());
      return { title: "Renders", lines: [`${list.length} render(s)`, ...orNone(list.slice(0, 5).map((item) => `${clip(item.name, 60)} · ${item.kind} · ${item.engine}`), "No renders yet.")], meta: { total: list.length } };
    },
    watch: async (changed) => (await renders()).subscribe(changed),
  },
  worlds: {
    read: async () => {
      const { savedWorlds, activeWorld } = await import("../worlds/WorldStore");
      const list = savedWorlds();
      return { title: "Worlds", lines: [`Active: ${activeWorld()?.name ?? "the Cosmos"}`, `${list.length} saved world(s)`, ...list.slice(0, 5).map((world) => `${clip(world.name, 60)} · ${world.families.join(" + ")}`)], meta: { total: list.length } };
    },
    watch: async (changed) => (await import("../worlds/WorldStore")).subscribeWorlds(changed),
  },
  skills: {
    read: async () => {
      const list = (await import("../skills/SkillRegistry")).default.getInstance().list();
      return { title: "Skills", lines: [`${list.length} skill file(s)`, ...orNone(list.slice(0, 6).map((skill) => `${skill.name}: ${clip(skill.description, 70)}`), "No skill files found.")], meta: { total: list.length } };
    },
  },
  learning: {
    read: async () => {
      const list = [...(await import("../learning/ConceptMemory")).default.getInstance().all()].sort((a, b) => b.taughtAt - a.taughtAt);
      return { title: "Learning", lines: [`${list.length} thing(s) learned`, ...orNone(list.slice(0, 5).map((item) => `${item.display}: ${clip(item.meaning)}`), "Nothing taught yet.")], meta: { total: list.length } };
    },
  },
};

/** Change announcements of the stores the built-in readers in providers.ts use. */
const WATCHED: Record<string, NonNullable<SubsystemSource["watch"]>> = {
  tasks: async (changed) => (await import("../tasks/TaskEngine")).default.getInstance().subscribe(changed),
  agents: async (changed) => (await import("../agents/AgentStore")).default.getInstance().subscribe(changed),
  missions: async (changed) => (await import("../projects/ProjectStore")).default.getInstance().subscribe(changed),
  cosmos: async (changed) => (await import("../cosmos/CosmosEntityRegistry")).default.getInstance().subscribe(changed),
  earth: async (changed) => (await import("../earth/EarthCore")).default.getInstance().subscribe(changed),
  notifications: async (changed) => (await import("../notifications/NotificationProvider")).default.getInstance().subscribeHistory(changed),
};

export function watchers(): Array<[source: string, watch: NonNullable<SubsystemSource["watch"]>]> {
  return [
    ...Object.entries(WATCHED),
    ...Object.entries(SUBSYSTEMS).flatMap(([source, subsystem]): Array<[string, NonNullable<SubsystemSource["watch"]>]> => (subsystem.watch ? [[source, subsystem.watch]] : [])),
  ];
}
