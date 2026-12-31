/**
 * LÉLU's tools for making environments (Mission 47.1). Same registry, dispatcher and gate as every other tool.
 * There is deliberately no tool that approves, applies or deletes: the person does that.
 *
 *   visual.study    risk 0  what exists, what she tried, what she learned, what is missing
 *   visual.design   risk 1  concept → variants → isolated tests → revisions → saved version → proposal
 *   visual.revise   risk 1  feedback on a design → a new, tested version → proposal
 */
import type { ToolExecutionResult } from "../tools/ToolDispatcher";
import ToolRegistry, { type ToolDefinition } from "../tools/ToolRegistry";
import EnvironmentRegistry from "./EnvironmentRegistry";
import { BROWSER_FORMS, TAB_FORMS } from "./EnvironmentSchema";
import { FORMS } from "./forms";
import VisualAuthor, { learnedBias, type Study } from "./VisualAuthor";

const tool = (id: string, name: string, description: string, riskLevel: 0 | 1, permissions: string[]): ToolDefinition => ({ id, name, description, category: "Interface", permissions, riskLevel, available: true, executionRoute: "front-end:VisualAuthor", verificationMethod: "visual.study" }) as ToolDefinition;
export const VISUAL_TOOLS: ToolDefinition[] = [
  tool("visual.study", "Study Environments", "What visual environments exist, what I designed before, which experiments failed and why, what was approved or refused, and which opportunities the evidence shows. Use before designing.", 0, ["READ"]),
  tool("visual.design", "Design an Environment", "Design a whole new visual environment (universe, world, look of the entire app) from a concept: structure, colours, type, 3D world, windows, browser form, notices and motion. Builds several variants, tests each in an isolated preview, revises failures, saves the version and presents it for the user's approval. It never applies anything by itself.", 1, ["WRITE"]),
  tool("visual.revise", "Revise a Design", "Change an environment I designed after feedback ('calmer', 'darker', 'more like water', other colours): makes a new version, tests it again and presents it for approval.", 1, ["WRITE"]),
];

const pct = (n: number) => `${Math.round(n * 100)}/100`;
export function studyReport(s: Study): string {
  const env = s.environment ? EnvironmentRegistry.get(s.environment.id, s.environment.version) : null, out: string[] = [];
  if (s.outcome === "presented") out.push(`I designed "${s.name}" (version ${s.environment!.version}). You are looking at a preview; nothing is changed until you choose Approve.`);
  else if (s.outcome === "failed") out.push(`I did not get "${s.name}" to a state worth showing. Nothing in the app changed.`);
  else out.push(`"${s.name}": ${s.outcome}.`);
  out.push(`Idea: ${s.concept}`);
  if (env) out.push(`Design: ${env.geometry.form} structure, ${env.tone} surfaces, ${env.windows.composition} windows, ${env.browser.form} browser with ${env.browser.tabs} tabs, notices that ${env.notifications.entry}, ${env.typography.heading} with ${env.typography.body}.`);
  if (s.because.length) out.push(`Why: ${s.because.join("; ")}.`);
  if (s.unknown.length) out.push(`Words I had no visual meaning for: ${s.unknown.join(", ")}.`);
  if (s.variants.length > 1) out.push(`Variants tried: ${s.variants.map((v) => `${v.form}/${v.browser} ${pct(v.score)}${v.failed.length ? ` (failed: ${v.failed.map((f) => f.split(":")[0]).join(", ")})` : ""}`).join("; ")}.`);
  for (const r of s.revisions.slice(1)) out.push(`Version ${r.version}: ${r.fixes.join("; ")} → ${r.failed.length ? `still failing: ${r.failed.join("; ")}` : "passed"}.`);
  out.push(`Checks (${s.trialRan ? "read from the design and measured in an isolated preview" : "on paper only"}): ${s.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.label} (${c.detail})`).join("; ")}.`);
  if (s.lessons.length) out.push(`Learned: ${s.lessons.join("; ")}.`);
  return out.join("\n");
}

const OBJ = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required });
const text = (a: Record<string, unknown>, ...keys: string[]) => keys.map((k) => (typeof a[k] === "string" ? (a[k] as string).trim() : "")).find(Boolean);
const colours = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined);
const SHAPE = {
  form: { type: "string", enum: [...FORMS], description: "the structure everything is built on; leave out to let the concept decide" },
  colours: { type: "array", items: { type: "string" }, description: "#rrggbb, surface first, then accents" },
  light: { type: "boolean" }, energy: { type: "number", description: "0 calm to 1 lively" },
  browser: { type: "string", enum: [...BROWSER_FORMS] }, tabs: { type: "string", enum: [...TAB_FORMS] },
};
const shape = (a: Record<string, unknown>) => ({ form: text(a, "form", "structure"), colours: colours(a.colours ?? a.colors ?? a.palette), light: typeof a.light === "boolean" ? a.light : undefined, energy: typeof a.energy === "number" ? Math.max(0, Math.min(1, a.energy)) : undefined, browser: text(a, "browser"), tabs: text(a, "tabs") });

export const VISUAL_EXECUTORS: Array<{ id: string; parameters: Record<string, unknown>; run: (args: Record<string, unknown>) => Promise<ToolExecutionResult> }> = [
  {
    id: "visual.study", parameters: OBJ({ study: { type: "string", description: "one study id, for its full record" } }),
    run: async (a) => {
      const one = text(a, "study", "id");
      if (one) { const s = VisualAuthor.study(one); return s ? { ok: true, content: studyReport(s), data: s } : { ok: false, content: `There is no study "${one}".` }; }
      const all = EnvironmentRegistry.list(), studies = VisualAuthor.studies(), chances = VisualAuthor.opportunities();
      return { ok: true, content: [
        `Environments: ${all.map((d) => `${d.name} (${d.geometry.form}, ${d.tone}, v${d.version}, ${d.origin})`).join("; ")}.`,
        studies.length ? `My designs: ${studies.slice(0, 10).map((s) => `${s.name} [${s.id}] ${s.outcome}`).join("; ")}.` : "I have not designed one yet.",
        `Learned: ${FORMS.map((f) => learnedBias(f).why).filter(Boolean).join("; ") || "nothing from decisions yet"}.`,
        chances.length ? `Opportunities: ${chances.map((o) => `${o.title}, because ${o.evidence}; idea: ${o.concept}`).join(" | ")}.` : "No opportunity stands out from the evidence.",
      ].join("\n"), data: { studies: studies.slice(0, 10), opportunities: chances } };
    },
  },
  {
    id: "visual.design", parameters: OBJ({ concept: { type: "string", description: "the idea in a sentence: place, material, light, mood" }, name: { type: "string" }, ...SHAPE, present: { type: "boolean", description: "false keeps it in the library without showing it" } }, ["concept"]),
    run: async (a) => {
      let concept = text(a, "concept", "idea", "description", "prompt"), trigger: Study["trigger"] = "asked";
      if (!concept) {
        const o = VisualAuthor.opportunities()[0];
        if (!o) return { ok: false, content: "Give me an idea to design from: a place, a material, a kind of light, a mood." };
        concept = o.concept; trigger = "noticed";
      }
      const r = await VisualAuthor.design({ concept, trigger, name: text(a, "name", "title"), ...shape(a), present: a.present !== false });
      return { ok: r.ok, content: r.ok || r.study.outcome === "failed" ? studyReport(r.study) : `Not presented: ${r.reason}`, data: { study: r.study.id, environment: r.study.environment, proposalId: r.study.proposalId } };
    },
  },
  {
    id: "visual.revise", parameters: OBJ({ feedback: { type: "string" }, study: { type: "string" }, ...SHAPE }, ["feedback"]),
    run: async (a) => {
      const feedback = text(a, "feedback", "change", "request");
      if (!feedback) return { ok: false, content: "Tell me what should be different." };
      const r = await VisualAuthor.revise(text(a, "study", "id"), feedback, shape(a));
      return r.study ? { ok: r.ok, content: studyReport(r.study), data: { study: r.study.id, environment: r.study.environment, proposalId: r.study.proposalId } } : { ok: false, content: r.reason ?? "It could not be revised." };
    },
  },
];
export function registerVisualTools(): void { for (const t of VISUAL_TOOLS) ToolRegistry.getInstance().register(t); }
