/**
 * LÉLU's hands on the themes (Mission 47.1, round 2). Same registry, dispatcher and gate as every other tool:
 *
 *   visual.themes   a theme for the cosmos, another for the browsers, fixed / cycle / random for each, the pace and
 *                   the transition time. It PROPOSES: the person sees it and approves. Without arguments it reports.
 *   visual.stop     stops a running cycle or random mode. The look on screen stays; nothing needs approval to stand still.
 *
 * themesIn() reads the same wishes from a sentence, so they work with no model at all.
 */
import InterfaceOrchestrator from "../interface/InterfaceOrchestrator";
import type { ToolExecutionResult } from "../tools/ToolDispatcher";
import ToolRegistry, { type ToolDefinition } from "../tools/ToolRegistry";
import EnvironmentRegistry from "./EnvironmentRegistry";
import type { EnvironmentDefinition } from "./EnvironmentSchema";
import { EVERY_RANGE, SHOW_MODES, SHOW_SLOTS, secondsLabel, TRANSITION_RANGE, TRANSITION_STEPS, transitionLabel, type ShowMode, type ThemeShow } from "./themeShow";

export interface ThemeWish { cosmos?: string; browsers?: string; cosmosMode?: ShowMode; browsersMode?: ShowMode; cosmosDistort?: boolean; browsersDistort?: boolean; cosmosInvert?: boolean; browsersInvert?: boolean; everySeconds?: number; transitionSeconds?: number }

const tool = (id: string, name: string, description: string): ToolDefinition => ({ id, name, description, category: "Interface", permissions: ["WRITE"], riskLevel: 1, available: true, executionRoute: "front-end:ThemeShow", verificationMethod: "the stored settings are read back and returned" });
export const THEME_SHOW_TOOLS: ToolDefinition[] = [
  tool("visual.themes", "Themes for Cosmos and Browsers", "Choose which environment the cosmos wears and which one the browser windows wear (any pair, e.g. volcano cosmos with crystal browsers), set each to fixed, cycle (every theme in turn) or random, how many seconds between themes and how many seconds a transition takes. Proposes it with a preview; the person approves. No arguments: reports the current themes, modes and choices."),
  tool("visual.stop", "Stop Changing Themes", "Stop a running theme cycle or random mode, for the cosmos, the browsers or both. The look on screen stays."),
];

const words = (d: EnvironmentDefinition): string[] => [...new Set([d.name.toLowerCase(), d.name.toLowerCase().replace(/\s+(galaxy|universe|cosmos|world|environment)$/, ""), d.id.replace(/-/g, " ")])].filter((w) => w.length > 2);
const find = (name: string): EnvironmentDefinition | null => { const n = name.toLowerCase().trim(); return EnvironmentRegistry.list().find((d) => d.id === n || words(d).includes(n)) ?? null; };
const step = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : TRANSITION_STEPS.find((s) => s.id === String(v).toLowerCase())?.seconds);
const mode = (v: unknown): ShowMode | undefined => SHOW_MODES.find((m) => m === String(v ?? "").toLowerCase());
const state = (): string => {
  const l = InterfaceOrchestrator.getInstance().getLive(), s = l.show;
  return `Cosmos: ${l.environment?.name ?? "the original"} (${s.cosmos}${s.cosmosDistort ? ", distort" : ""}${s.cosmosInvert ? ", invert" : ""}). Browsers: ${l.browserEnvironment?.name ?? "the same as the cosmos"} (${s.browsers}${s.browsersDistort ? ", distort" : ""}${s.browsersInvert ? ", invert" : ""}). ${s.cosmos !== "fixed" || s.browsers !== "fixed" ? `A new theme every ${secondsLabel(s.everySeconds)}. ` : ""}A change takes ${transitionLabel(s.transitionSeconds)}.`;
};

export const THEME_SHOW_EXECUTORS: Array<{ id: string; parameters: Record<string, unknown>; run: (args: Record<string, unknown>) => Promise<ToolExecutionResult> }> = [
  {
    id: "visual.themes",
    parameters: { type: "object", required: [], properties: {
      cosmos: { type: "string", description: "environment id or name, or \"original\"" }, browsers: { type: "string", description: "environment id or name, or \"same\" to follow the cosmos" },
      cosmosMode: { type: "string", enum: [...SHOW_MODES] }, browsersMode: { type: "string", enum: [...SHOW_MODES] },
      cosmosDistort: { type: "boolean", description: "Distort the cosmos theme's shapes over time" }, browsersDistort: { type: "boolean", description: "Distort the browser themes' shapes over time" },
      cosmosInvert: { type: "boolean", description: "Invert the cosmos theme's colours and light over time" }, browsersInvert: { type: "boolean", description: "Invert the browser themes' colours and light over time" },
      everySeconds: { type: "number", description: `${EVERY_RANGE[0]} to ${EVERY_RANGE[1]}` }, transitionSeconds: { type: "number", description: `${TRANSITION_RANGE[0]} to ${TRANSITION_RANGE[1]}; named steps: ${TRANSITION_STEPS.map((s) => `${s.id} ${s.seconds}`).join(", ")}` },
    } },
    run: async (a) => {
      const choices = EnvironmentRegistry.list().map((d) => d.name).join(", "), o = InterfaceOrchestrator.getInstance();
      const show: Partial<ThemeShow> = {}, change: Parameters<typeof o.propose>[0] = { description: "" }, said: string[] = [];
      for (const slot of SHOW_SLOTS) {
        const name = a[slot], m = mode(a[`${slot}Mode`]);
        if (typeof name === "string" && name.trim()) {
          const none = slot === "cosmos" ? /^(original|none|primary)/i.test(name) : /^(same|follow|none|original)/i.test(name), d = none ? null : find(name);
          if (!none && !d) return { ok: false, content: `There is no environment called "${name}". Choices: ${choices}.` };
          change[slot === "cosmos" ? "definition" : "browserDefinition"] = d;
          show[slot] = m ?? "fixed";
          said.push(slot === "cosmos" ? `${d?.name ?? "the original cosmos"}` : d ? `${d.name} browsers` : "browsers the same as the cosmos");
        } else if (m) show[slot] = m;
        if (m && m !== "fixed") said.push(`${slot === "cosmos" ? "the cosmos" : "the browsers"} ${m === "cycle" ? "going through every theme in turn" : "in a random theme each time"}`);
      }
      for (const key of ["cosmosDistort", "browsersDistort", "cosmosInvert", "browsersInvert"] as const) {
        if (typeof a[key] === "boolean") { show[key] = a[key] as boolean; said.push(`${key.startsWith("cosmos") ? "the cosmos" : "the browsers"} ${key.endsWith("Distort") ? "distorted" : "inverted"} ${a[key] ? "on" : "off"}`); }
      }
      const every = typeof a.everySeconds === "number" ? a.everySeconds : undefined, time = a.transitionSeconds === undefined ? undefined : step(a.transitionSeconds);
      if (every !== undefined) { show.everySeconds = every; said.push(`a new theme every ${secondsLabel(every)}`); }
      if (time !== undefined) { show.transitionSeconds = time; said.push(`a transition of ${transitionLabel(time)}`); }
      if (!said.length && !Object.keys(show).length) return { ok: true, content: `${state()} Choices: ${choices}.`, data: { show: o.getLive().show } };
      change.show = show;
      change.description = said.join(", ") || "Keep the theme that is on";
      const r = o.propose(change, { origin: "lelu" });
      return r.ok && r.proposal ? { ok: true, content: `I propose: ${change.description}. ${change.definition !== undefined || change.browserDefinition !== undefined ? "You see a preview; it" : "It"} becomes real when you choose Approve.`, data: { proposalId: r.proposal.id, applied: false } } : { ok: false, content: `Not proposed: ${r.reason}` };
    },
  },
  {
    id: "visual.stop", parameters: { type: "object", required: [], properties: { slot: { type: "string", enum: ["cosmos", "browsers", "both"] } } },
    run: async (a) => {
      const o = InterfaceOrchestrator.getInstance(), s = o.getLive().show, which = SHOW_SLOTS.filter((x) => (a.slot === "cosmos" || a.slot === "browsers" ? a.slot === x : true) && s[x] !== "fixed");
      if (!which.length) return { ok: true, content: `Nothing is changing by itself. ${state()}` };
      const r = o.applyDirect({ description: "Stop changing themes", show: Object.fromEntries(which.map((x) => [x, "fixed"])) });
      return { ok: r.ok, content: r.ok ? `Stopped. ${state()}` : `Not stopped: ${r.reason}`, data: { show: o.getLive().show } };
    },
  },
];
export function registerThemeShowTools(): void { for (const t of THEME_SHOW_TOOLS) ToolRegistry.getInstance().register(t); }

const COSMOS = "(?:cosmos|world|galaxy|universe|environment|background)", BROWSERS = "(?:browsers?(?: windows?)?|browser tabs)";
const seconds = (n: string, unit: string) => Number(n) * (/^m/i.test(unit) ? 60 : 1);

/** The wish in a sentence: a pair, a mode, a pace, a transition time, or stop. Null when it is about something else. */
export function themesIn(text: string): { stop?: "cosmos" | "browsers" | "both"; wish?: ThemeWish } | null {
  const t = text.toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ").trim();
  if (t.length > 220) return null;
  const has = (r: string) => new RegExp(`\\b${r}\\b`).test(t), c = has(COSMOS), b = has(BROWSERS), only = c && !b ? "cosmos" : b && !c ? "browsers" : "both";
  const about = /\b(themes?|environments?|worlds?|styles?|looks?|fiesta|cosmos|browsers?|shuffl\w+|transitions?)\b/.test(t);
  if (/\b(stop|end|pause|freeze|halt)\b.{0,30}\b(cycl\w*|random\w*|rotat\w*|shuffl\w*|fiesta|changing (?:the )?(?:themes?|worlds?|cosmos|browsers?|looks?))\b/.test(t) && !/\b(bicycle|motorcycle)\b/.test(t)) return { stop: only };
  const w: ThemeWish = {};
  for (const d of EnvironmentRegistry.list()) for (const n of words(d)) {
    const e = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!w.cosmos && (has(`${e}(?: theme(?:d)?)? ${COSMOS}`) || has(`cosmos (?:to|into|in|as|=) (?:the |a |an )?${e}`)) && !(n === d.name.toLowerCase() && has(`${e} ${BROWSERS}`))) w.cosmos = d.id;
    if (!w.browsers && (has(`${e}(?: galaxy| universe| cosmos)?(?: theme(?:d)?| style)? ${BROWSERS}`) || has(`${BROWSERS} (?:to|into|in|as|=|wear|wearing) (?:the |a |an )?${e}`))) w.browsers = d.id;
    if (!w.cosmos && !w.browsers && has(`(?:both|everything|all) (?:to |in |into |as )?(?:the )?${e}`)) { w.cosmos = d.id; w.browsers = "same"; }
  }
  if (has(`${BROWSERS}.{0,20} (?:same as|follow|match)(?:ing|es|s)? (?:the )?${COSMOS}`)) w.browsers = "same";
  const doing = !/\b(open|search|find|visit|number|page|website|site|image|picture|bicycle|motorcycle|life ?cycle)\b/.test(t) && about;
  const how: ShowMode | null = doing && /\b(cycle|cycling|rotate|go through|one after (?:the )?(?:other|another)|in turn)\b/.test(t) ? "cycle" : doing && /\b(random\w*|shuffle|fiesta|surprise)\b/.test(t) ? "random" : null;
  if (how) for (const s of SHOW_SLOTS) if ((only === "both" || only === s) && !w[s]) w[`${s}Mode`] = how;
  const every = /\bevery (\d+(?:\.\d+)?)? ?(s|secs?|seconds?|m|mins?|minutes?)\b/.exec(t);
  if (every && (how || about)) w.everySeconds = seconds(every[1] ?? "1", every[2]);
  if (/\b(transitions?|theme changes?|changes? between (?:themes|worlds))\b/.test(t) && !/\b(css|video|slide|scene|clip)\b/.test(t)) {
    const n = /(\d+(?:\.\d+)?) ?(s|secs?|seconds?|m|mins?|minutes?)\b/.exec(t.replace(every?.[0] ?? "\0", "")), named = TRANSITION_STEPS.find((x) => has(x.id)), now = InterfaceOrchestrator.getInstance().getLive().show.transitionSeconds ?? 2.4;
    const at = [...TRANSITION_STEPS].reverse().find((x) => x.seconds < now)?.seconds ?? TRANSITION_STEPS[0].seconds, up = TRANSITION_STEPS.find((x) => x.seconds > now)?.seconds ?? now;
    const v = n ? seconds(n[1], n[2]) : /\bslower\b/.test(t) ? up : /\b(faster|quicker)\b/.test(t) ? at : /\bfast\b/.test(t) ? 1.2 : named?.seconds;
    if (v !== undefined) w.transitionSeconds = v;
  }
  const asked = Object.keys(w);
  // "The volcano theme" for the cosmos alone is the older theme switch's own phrase, and making a world is the world engine's.
  if (asked.length === 1 && w.cosmos && /\btheme\b|\b(create|build|new|compose|combine|design|make me|invent)\b/.test(t)) return null;
  return asked.length ? { wish: w } : null;
}
