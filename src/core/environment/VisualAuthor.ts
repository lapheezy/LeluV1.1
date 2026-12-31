/**
 * ==========================================================
 * LÉLU — THE AUTHOR (Mission 47.1, directive section 10)
 *
 * How LÉLU makes an environment of her own:
 *
 *   notice an opportunity → study what exists and what earlier attempts taught → read the concept →
 *   write several variants (structure, components, browser) → build each in an isolated preview and measure →
 *   revise what failed → save the version → present it for approval → learn from the decision
 *
 * She never approves. Every design reaches the app only as an InterfaceOrchestrator proposal, which the person
 * keeps or refuses; until then the live environment is untouched. What she learns goes to the learning stores
 * that already exist (EngineeringMemory, DevelopmentJournal, ImprovementQueue); this file keeps only the
 * working record of each study, failed experiments included.
 * ==========================================================
 */
import InterfaceOrchestrator from "../interface/InterfaceOrchestrator";
import KvStore from "../storage/KvStore";
import DevelopmentJournal from "../selfdev/DevelopmentJournal";
import EngineeringMemory from "../selfdev/EngineeringMemory";
import ImprovementQueue from "../selfdev/ImprovementQueue";
import ConceptMemory from "../learning/ConceptMemory";
import { isHexColor } from "../interface/DesignTokens";
import { readConcept, type ConceptReading } from "./concept";
import { designFromColours, KITS, type Designed } from "./designer";
import EnvironmentRegistry from "./EnvironmentRegistry";
import { BROWSER_FORMS, TAB_FORMS, validateEnvironment, type BrowserForm, type EnvironmentDefinition, type TabForm } from "./EnvironmentSchema";
import { evaluateEnvironment, loadOf, LOAD_LIMIT, reviseFor, type Evaluation, type Trial } from "./evaluate";
import { FORMS, type Form } from "./forms";

export const STUDIES_KEY = "lelu.visual-studies.v1";
const MAX_STUDIES = 40, MAX_REVISIONS = 3;

export interface Variant { form: Form; browser: BrowserForm; tabs: TabForm; score: number; passed: boolean; failed: string[]; trialRan: boolean }
export interface Revision { version: number; score: number; failed: string[]; fixes: string[] }
export interface Study {
  id: string; at: number; concept: string; name: string; trigger: "asked" | "noticed";
  studied: string[]; because: string[]; unknown: string[];
  variants: Variant[]; revisions: Revision[]; checks: Evaluation["checks"]; trialRan: boolean;
  environment: { id: string; version: number } | null; proposalId: string | null;
  outcome: "presented" | "saved" | "approved" | "rejected" | "superseded" | "failed"; lessons: string[]; decidedAt?: number;
}
export interface DesignRequest {
  concept: string; name?: string; form?: string; colours?: string[]; light?: boolean; energy?: number; browser?: string; tabs?: string;
  /** Show it on the whole app for a decision. False keeps it in the library. */
  present?: boolean; trigger?: Study["trigger"]; /** A picture already turned into a design, by the app. */ from?: EnvironmentDefinition;
}

/** Building is quick; timing a 3D world takes seconds, so only the chosen variant and its revisions are timed. */
let tester: ((d: EnvironmentDefinition, o: { time: boolean }) => Promise<Trial>) | null = null;
/** Tools have 45 seconds. She stops revising before that and says so, instead of being cut off mid-thought. */
const BUDGET_MS = 32_000;
/** The app gives her a real isolated preview. Without one (a server, a test) designs are judged on paper, and say so. */
export const setVisualTester = (fn: typeof tester): void => { tester = fn; };

const listeners = new Set<() => void>();
const read = (): Study[] => { const v = KvStore.getInstance().get<Study[]>(STUDIES_KEY); return Array.isArray(v) ? v : []; };
const write = (s: Study): void => { KvStore.getInstance().set(STUDIES_KEY, [s, ...read().filter((x) => x.id !== s.id)].slice(0, MAX_STUDIES)); listeners.forEach((l) => l()); };
const oneOf = <T extends string>(v: string | undefined, all: readonly T[]): T | undefined => all.find((x) => x === v);
const titled = (concept: string) => { const w = concept.replace(/^(a|an|the)\s+/i, "").replace(/[^\p{L}\p{N}\s'-]/gu, "").split(/\s+/).filter((x) => !/^(of|in|at|with|and|for|the|a|like|under|over|inside)$/i.test(x)).slice(0, 3).join(" "); return (w || "New world").replace(/\b\p{L}/gu, (c) => c.toUpperCase()); };

/** What earlier studies say about a structure: approvals pull towards it, refusals and slow trials away. */
export function learnedBias(form: Form, studies = read()): { bias: number; why: string | null } {
  const mine = studies.filter((s) => s.variants.some((v) => v.form === form)), chosen = mine.filter((s) => s.variants[0]?.form === form);
  const yes = chosen.filter((s) => s.outcome === "approved").length, no = chosen.filter((s) => s.outcome === "rejected").length;
  const bad = mine.filter((s) => s.variants.some((v) => v.form === form && !v.passed)).length;
  const bias = Math.max(-0.2, Math.min(0.2, yes * 0.06 - no * 0.09 - bad * 0.02));
  return { bias, why: yes || no || bad ? `${form}: ${yes} approved, ${no} refused, ${bad} failed a check before` : null };
}
/** If thinner worlds were needed last time, start thinner this time. */
function learnedLoad(studies = read()): number {
  const thinned = studies.slice(0, 8).filter((s) => s.revisions.some((r) => r.fixes.some((f) => f.startsWith("thinned")))).length;
  return thinned ? Math.max(0.5, 1 - thinned * 0.15) : 1;
}

async function judge(d: EnvironmentDefinition, others: EnvironmentDefinition[], time = true): Promise<{ e: Evaluation; note: string | null }> {
  if (!tester) return { e: evaluateEnvironment(d, others), note: "there was no isolated preview here, so it was judged on paper only" };
  try { return { e: evaluateEnvironment(d, others, await tester(d, { time })), note: null }; }
  catch (err) { return { e: evaluateEnvironment(d, others), note: `the isolated preview could not be built (${err instanceof Error ? err.message : String(err)}), so it was judged on paper only` }; }
}
const failed = (e: Evaluation) => e.checks.filter((c) => !c.ok).map((c) => `${c.label}: ${c.detail}`);

/** One component variant: the structure decides most parts, the browser and tabs are tried separately. */
function variant(reading: ConceptReading, colours: string[], q: DesignRequest, id: string, name: string, form: Form, browser: BrowserForm, tabs: TabForm, thin: number): Designed {
  const made = designFromColours(colours, { id, name, origin: "lelu", form, light: q.light ?? reading.light, energy: q.energy ?? reading.energy, concept: q.concept.slice(0, 400) });
  const d = structuredClone(made.definition);
  d.browser = { ...d.browser, form: browser, tabs };
  d.world.layers = d.world.layers.map((l) => ({ ...l, params: Object.fromEntries(Object.entries(l.params).map(([k, v]) => [k, (k === "points" || k === "count") && typeof v === "number" ? Math.max(4, Math.round(v * thin)) : v])) }));
  // Things the concept names join the world the structure brings.
  for (const [slot, kind, params] of reading.layers) if (!d.world.layers.some((l) => l.kind === kind)) d.world.layers.push({ id: `${id}-${kind}`, slot, kind, label: kind, enabled: true, opacity: 1, depth: d.world.layers.length, params, transform: { x: 0, y: 0, z: 0, scale: 1, rotation: 0 }, family: id } as EnvironmentDefinition["world"]["layers"][number]);
  const { definition, issues } = validateEnvironment(d);
  if (!definition) throw new Error(issues.join("; "));
  return { definition, decisions: made.decisions };
}

const VisualAuthor = {
  subscribe(fn: () => void): () => void { listeners.add(fn); return () => void listeners.delete(fn); },
  studies: read,
  study: (id: string) => read().find((s) => s.id === id) ?? null,

  /** Real reasons to make something, each with its evidence. Empty when there are none. */
  opportunities(): Array<{ title: string; concept: string; evidence: string; form?: Form }> {
    const out: Array<{ title: string; concept: string; evidence: string; form?: Form }> = [], all = EnvironmentRegistry.list(), live = InterfaceOrchestrator.getInstance().view().live.environment;
    if (live) {
      const e = evaluateEnvironment(live, all.filter((d) => d.id !== live.id && d.id !== live.parent)), bad = e.checks.filter((c) => !c.ok && c.id !== "own");
      if (bad.length) out.push({ title: `Improve ${live.name}`, concept: live.concept, evidence: bad.map((c) => `${c.label}: ${c.detail}`).join("; "), form: live.geometry.form });
    }
    const light = all.filter((d) => d.tone === "light"), dark = all.filter((d) => d.tone === "dark");
    const IDEAS: Array<[Form, "light" | "dark", string]> = [["fluid", "light", "a pale lagoon at dawn"], ["crystalline", "light", "winter glass in white daylight"], ["petal", "dark", "a night garden of lotus flowers"], ["branching", "light", "a spring wood in the morning"], ["circuit", "light", "a paper machine drawn in daylight"], ["handdrawn", "dark", "chalk stars on a midnight notebook"]];
    const gap = IDEAS.filter(([f, tone]) => !(tone === "light" ? light : dark).some((d) => d.geometry.form === f)).sort((a, b) => learnedBias(b[0]).bias - learnedBias(a[0]).bias)[0];
    if (gap) out.push({ title: `A ${gap[1]} ${gap[0]} environment`, concept: gap[2], evidence: `none of the ${all.length} environments is both ${gap[0]} and ${gap[1]}`, form: gap[0] });
    return out;
  },

  /** Puts what she noticed where all her improvement ideas go. Nothing is designed or shown by this. */
  fileOpportunities(): string[] {
    const queue = ImprovementQueue.getInstance(), filed: string[] = [];
    for (const o of this.opportunities()) {
      const title = `Visual: ${o.title}`;
      if (queue.hasOpenSimilar(title) || queue.list().some((p) => p.title === title)) continue;
      queue.add({ title, kind: "Opportunity", problem: o.evidence, observation: "Measured over the environment library and the live environment.", evidence: o.evidence, proposedSolution: `Design "${o.concept}", test it in an isolated preview and present it for approval.`, expectedBenefit: "An environment that works where none does now.", dependencies: [], risk: "None to the live app: it is only ever a proposal.", requiredTools: ["visual.design"], requiredAgents: ["Designer"], complexity: "low", capabilityId: "visual", version: "1.0", testPlan: "The author's own checks: contrast, colours, load, difference, built preview." });
      filed.push(title);
    }
    return filed;
  },

  async design(q: DesignRequest): Promise<{ ok: boolean; study: Study; definition: EnvironmentDefinition | null; reason?: string }> {
    const until = Date.now() + BUDGET_MS, library = EnvironmentRegistry.list(), past = read(), memory = EngineeringMemory.getInstance(), concept = q.concept.trim().slice(0, 400), studied: string[] = [], because: string[] = [];
    // Words the person taught her mean what they said they mean.
    let words = concept;
    for (const w of new Set(concept.toLowerCase().match(/[a-zà-ÿ-]{4,}/g) ?? [])) { const c = ConceptMemory.getInstance().getConcept(w); if (c?.meaning && !c.origin) { words += ` ${c.meaning}`; studied.push(`what you taught me about "${c.display}"`); } }
    const reading = readConcept(words);
    const near = memory.retrieve(`visual ${concept}`, 40).filter((m) => m.topic.startsWith("visual-"));
    if (near.length) studied.push(`${near.length} earlier visual experiment(s) (${near.filter((m) => m.outcome === "failure").length} failed)`);
    studied.push(`${library.length} environments in the library`);
    const study: Study = { id: `study-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), concept, name: q.name?.trim().slice(0, 40) || titled(concept), trigger: q.trigger ?? "asked", studied, because, unknown: reading.unknown.slice(0, 6), variants: [], revisions: [], checks: [], trialRan: false, environment: null, proposalId: null, outcome: "failed", lessons: [] };
    const fail = (reason: string) => { study.lessons.push(reason); write(study); memory.record({ kind: "ui-experiment", topic: "visual-design-failed", summary: `"${study.name}" was not made: ${reason}`, outcome: "failure", detail: concept }); return { ok: false, study, definition: null, reason }; };
    if (!concept && !q.from) return fail("there was no concept to work from");

    const id = q.from?.id ?? EnvironmentRegistry.freeId(study.name), thin = learnedLoad(past);
    if (thin < 1) because.push(`started with ${Math.round((1 - thin) * 100)}% fewer particles: recent worlds had to be thinned after testing`);
    because.push(...reading.because);
    let best: { d: EnvironmentDefinition; e: Evaluation; note: string | null } | null = null;
    if (q.from) {
      const j = await judge(q.from, library.filter((o) => o.id !== q.from!.id && o.id !== q.from!.parent));
      best = { d: { ...q.from, name: study.name }, ...j };
      study.variants.push({ form: q.from.geometry.form, browser: q.from.browser.form, tabs: q.from.browser.tabs, score: j.e.score, passed: j.e.passed, failed: failed(j.e), trialRan: j.e.trialRan });
    } else {
      const asked = (q.colours ?? []).filter(isHexColor), colours = [...asked, ...reading.colours].slice(0, 7);
      if (!colours.length) {
        // Nothing named a colour: take one that the library does not use yet, so it is not a copy.
        const used = library.map((d) => d.palette.accent), seed = [...concept].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7), pick = Object.values({ a: ["#1b1a2e", "#f29f67", "#6fc3df"], b: ["#12241f", "#d6e264", "#5fb3b3"], c: ["#2a1424", "#f26d9d", "#f4c95d"], d: ["#141c2f", "#7fa8ff", "#f0a6ca"] });
        colours.push(...pick[seed % pick.length].filter((c) => !used.includes(c)));
        because.push("no colour was named or implied, so I chose a set the library does not have");
      }
      const wanted = oneOf(q.form, FORMS), ranked: Form[] = wanted ? [wanted] : reading.forms.map((f) => f.form);
      // The structures the words suggest, then the one that experience favours.
      const rest = FORMS.filter((f) => f !== "neutral" && !ranked.includes(f)).sort((a, b) => learnedBias(b, past).bias - learnedBias(a, past).bias);
      const forms = wanted ? [wanted, wanted, wanted] : [...ranked, ...rest].slice(0, 2);
      if (!wanted && !ranked.length) because.push(`no word named a structure; ${learnedBias(forms[0], past).why ?? "nothing learned yet, so I tried two"}`);
      const browsers = (f: Form): BrowserForm[] => [...new Set([oneOf(q.browser, BROWSER_FORMS) ?? KITS[f].browser, "spatial" as const, "floating" as const, "documents" as const])];
      const plans: Array<[Form, BrowserForm, TabForm]> = wanted ? browsers(wanted).slice(0, 3).map((b) => [wanted, b, oneOf(q.tabs, TAB_FORMS) ?? KITS[wanted].tabs]) : [[forms[0], browsers(forms[0])[0], oneOf(q.tabs, TAB_FORMS) ?? KITS[forms[0]].tabs], [forms[0], browsers(forms[0])[1], KITS[forms[0]].tabs], [forms[1], browsers(forms[1])[0], KITS[forms[1]].tabs]];
      const tried: Array<{ v: Variant; d: EnvironmentDefinition; e: Evaluation; note: string | null; rank: number }> = [];
      for (const [form, browser, tabs] of plans) {
        try {
          const { definition: d } = variant(reading, colours, q, id, study.name, form, browser, tabs, thin), j = await judge(d, library, false);
          const meant = wanted ? 1 : reading.forms.length ? (reading.forms.find((f) => f.form === form)?.score ?? 0) / reading.forms[0].score : 0.5, b = learnedBias(form, past);
          tried.push({ v: { form, browser, tabs, score: j.e.score, passed: j.e.passed, failed: failed(j.e), trialRan: j.e.trialRan }, d, ...j, rank: j.e.score + meant * 0.25 + b.bias + (browser === KITS[form].browser ? 0.03 : 0) });
        } catch (err) { study.lessons.push(`the ${form} variant could not be assembled: ${err instanceof Error ? err.message : String(err)}`); }
      }
      tried.sort((a, b) => b.rank - a.rank);
      study.variants = tried.map((t) => t.v);
      if (!tried.length) return fail(study.lessons.join("; ") || "no variant could be assembled");
      best = tried[0];
      because.push(`of ${tried.length} variants I kept ${best.d.geometry.form} with a ${best.d.browser.form} browser and ${best.d.browser.tabs} tabs (${tried.map((t) => `${t.v.form}/${t.v.browser} ${Math.round(t.v.score * 100)}`).join(", ")}${tried.some((t) => t.v.score > tried[0].v.score) ? "; how close it is to your words and what I learned before count beside the checks" : ""})`);
    }

    // Revise until it passes. Every version is kept, the failed ones with their reasons.
    const against = library.filter((o) => o.id !== id && o.id !== best!.d.parent);
    if (!q.from && tester) best = { d: best.d, ...(await judge(best.d, against)) };
    let saved = EnvironmentRegistry.save(best.d).definition;
    study.revisions.push({ version: saved?.version ?? 0, score: best.e.score, failed: failed(best.e), fixes: [] });
    for (let n = 0; n < MAX_REVISIONS && !best.e.passed; n++) {
      if (Date.now() > until) { study.lessons.push("I ran out of time before the next revision"); break; }
      const { next, fixes } = reviseFor(best.d, best.e);
      if (!fixes.length) break;
      const checked = validateEnvironment(next).definition;
      if (!checked) break;
      const j = await judge(checked, against);
      saved = EnvironmentRegistry.save(checked).definition ?? saved;
      study.revisions.push({ version: saved?.version ?? 0, score: j.e.score, failed: failed(j.e), fixes });
      for (const f of fixes) memory.record({ kind: "ui-experiment", topic: `visual-${checked.geometry.form}`, summary: `${study.name}: ${f}`, outcome: j.e.score > best.e.score || j.e.passed ? "success" : "failure", detail: `before: ${failed(best.e).join("; ")} | after: ${failed(j.e).join("; ") || "all checks passed"}` });
      best = { d: checked, ...j };
    }
    study.checks = best.e.checks;
    study.trialRan = best.e.trialRan;
    if (best.note) study.lessons.push(best.note);
    if (!saved) return fail("the version could not be saved");
    study.environment = { id: saved.id, version: saved.version };
    if (!best.e.passed) return fail(`after ${study.revisions.length - 1} revision(s) it still fails: ${failed(best.e).join("; ")}. Version ${saved.version} is kept in the library as a failed experiment and was not presented`);

    study.outcome = "saved";
    const load = loadOf(saved);
    study.lessons.push(`${saved.geometry.form} at ${load} moving parts (${Math.round((load / LOAD_LIMIT) * 100)}% of the limit) passed ${best.e.checks.length} checks${study.revisions.length > 1 ? ` after ${study.revisions.length - 1} revision(s)` : " the first time"}`);
    memory.record({ kind: "ui-experiment", topic: `visual-${saved.geometry.form}`, summary: `${study.name} v${saved.version}: ${study.lessons.at(-1)}`, outcome: "success", detail: concept });
    DevelopmentJournal.getInstance().record({ title: `Designed ${saved.name}`, detail: `Concept: ${concept}. ${because.join(". ")}. ${study.lessons.join(". ")}.`, capabilities: ["visual"], evidence: best.e.checks.map((c) => `${c.label}: ${c.detail}`), verified: best.e.trialRan, kind: "explicit" });
    if (q.present !== false) {
      const r = InterfaceOrchestrator.getInstance().propose({ description: `${saved.name}, an environment I designed: ${concept.slice(0, 120)}`, rationale: because.slice(0, 4).join(". "), definition: saved }, { origin: "lelu", preview: true });
      if (!r.ok || !r.proposal) { study.lessons.push(`it could not be presented: ${r.reason}`); write(study); return { ok: false, study, definition: saved, reason: r.reason }; }
      study.proposalId = r.proposal.id;
      study.outcome = "presented";
    }
    write(study);
    return { ok: true, study, definition: saved };
  },

  /** The person's words about a design become a new version of it, tested again and presented again. */
  async revise(studyId: string | undefined, feedback: string, changes: { colours?: string[]; form?: string; browser?: string; tabs?: string; light?: boolean; energy?: number } = {}): Promise<{ ok: boolean; study: Study | null; definition: EnvironmentDefinition | null; reason?: string }> {
    const old = studyId ? this.study(studyId) : read().find((s) => s.environment);
    const d = old?.environment ? EnvironmentRegistry.get(old.environment.id, old.environment.version) : null;
    if (!old || !d) return { ok: false, study: null, definition: null, reason: "there is no design to revise yet" };
    const f = feedback.toLowerCase(), read2 = readConcept(feedback), light = changes.light ?? (/\b(lighter|brighter|day)\b/.test(f) ? true : /\b(darker|night)\b/.test(f) ? false : d.tone === "light");
    const form = oneOf(changes.form, FORMS) ?? read2.forms[0]?.form ?? d.geometry.form;
    const energy = changes.energy ?? (/\b(calm|slow|quiet|less busy)/.test(f) ? 0.1 : /\b(livel|fast|more movement)/.test(f) ? 0.8 : 0.4);
    const colours = [...(changes.colours ?? []).filter(isHexColor), ...read2.colours, ...(light === (d.tone === "light") ? [d.palette.paper] : []), d.palette.accent, d.palette.accent2, d.palette.accent3].slice(0, 7);
    const made = designFromColours(colours, { id: d.id, name: d.name, origin: "lelu", form, light, energy, concept: d.concept });
    const next = { ...made.definition, browser: { ...made.definition.browser, form: oneOf(changes.browser, BROWSER_FORMS) ?? (form === d.geometry.form ? d.browser.form : made.definition.browser.form), tabs: oneOf(changes.tabs, TAB_FORMS) ?? made.definition.browser.tabs } };
    return this.design({ concept: `${old.concept} (${feedback.slice(0, 120)})`, name: d.name, from: next, trigger: "asked" });
  },

  /** What the person decided is the strongest lesson there is. Called once at startup; returns the way to stop. */
  watchDecisions(): () => void {
    const o = InterfaceOrchestrator.getInstance();
    const look = () => {
      const waiting = read().filter((s) => s.outcome === "presented" && s.proposalId);
      if (!waiting.length) return;
      const log = o.log();
      for (const s of waiting) {
        const p = log.find((x) => x.id === s.proposalId);
        if (!p || p.status === "pending") continue;
        const outcome = p.status === "approved" ? "approved" : p.status === "rejected" ? "rejected" : "superseded";
        write({ ...s, outcome, decidedAt: p.decidedAt ?? Date.now(), lessons: [...s.lessons, outcome === "approved" ? "you kept it" : outcome === "rejected" ? "you did not want it" : "it was replaced before you decided"] });
        if (outcome !== "superseded") EngineeringMemory.getInstance().record({ kind: "ui-experiment", topic: `visual-${s.variants[0]?.form ?? "design"}`, summary: `${s.name} was ${outcome} by the person`, outcome: outcome === "approved" ? "success" : "failure", detail: s.concept });
      }
    };
    look();
    return o.subscribe(look);
  },
};
export default VisualAuthor;
