/**
 * ==========================================================
 * LÉLU — PROJECT ATELIER
 *
 * A project is not a folder with a description. For creative work it
 * is a place where a direction is held, decisions accumulate, and the
 * next move follows from what was already decided.
 *
 * What this replaced:
 *
 *   Fashion and Jewelry shipped as two seeded names with an empty
 *   item list. The project panel could rename them, attach a file and
 *   list items, and that was all: no purpose, no construction
 *   knowledge, no memory of a choice. Cognition saw `name — (0 items)`
 *   and, because there was nothing to derive, asked “what should I
 *   prioritize there?” every cycle. A workspace that only answers
 *   questions is a form, not a collaborator.
 *
 * What this is:
 *
 *   - A domain pack (fashion: functional modular clothing; jewelry:
 *     copper-woven and copper-wrapped pieces) with real construction
 *     vocabulary: interfaces, gauges, seams, weaves, finishes.
 *   - A deterministic plan that ADVANCES. The pack is a sequence of
 *     concrete moves; the number of recorded decisions is the index,
 *     so the suggestions after a decision are the ones that build on
 *     it. Nothing is random, so the same project state always yields
 *     the same brief and a repeated view never restarts discovery.
 *   - A writer. `recordDecision` stores the decision as a real project
 *     item and moves the project's objective, task list and checkpoint
 *     to the next concrete step — which is exactly what
 *     ProjectIntent.resolveIntent and MemoryBridge already read. LÉLU
 *     in chat therefore sees the direction and the next step, not a
 *     count.
 *
 * What this is NOT:
 *
 *   - Not an LLM call. No network, no model, no cost. The knowledge is
 *     written down, and the model is free to disagree with it in chat.
 *   - Not a second project store. It reads and writes through
 *     ProjectStore, the one registry.
 *   - Not applied to every project. A project whose domain is neither
 *     fashion nor jewelry gets `null` and keeps exactly the panel it
 *     has today.
 * ==========================================================
 */

import ProjectStore, { type LeluProject } from "./ProjectStore";

export type AtelierDomain = "fashion" | "jewelry";

export type SuggestionKind =
  | "construction"
  | "material"
  | "component"
  | "combination"
  | "improvement"
  | "variation"
  | "test";

/** A design direction that persists across decisions. */
export interface AtelierConcept {
  id: string;
  title: string;
  premise: string;
  status: "exploring" | "committed";
}

export interface AtelierSuggestion {
  id: string;
  /** Domain stage this belongs to; also the concept track it advances. */
  track: string;
  kind: SuggestionKind;
  title: string;
  detail: string;
  /** Why this is the next move for THIS project, citing what it read. */
  why: string;
  /** The concrete thing to do next, phrased as work, not as a question. */
  nextAction: string;
  /** Ids of the recorded decisions this builds on. */
  basedOn: string[];
}

export interface AtelierDecision {
  id: string;
  title: string;
  detail: string;
  at: number;
}

export interface AtelierBrief {
  domain: AtelierDomain;
  /** How the workspace presents itself, e.g. "Fashion atelier". */
  label: string;
  /** What this workspace is for — the project's standing direction. */
  purpose: string;
  concepts: AtelierConcept[];
  suggestions: AtelierSuggestion[];
  nextAction: { title: string; detail: string };
  decisions: AtelierDecision[];
  /** How many project records (items) this brief actually read. */
  groundedIn: number;
}

/* --------------------------- domain knowledge --------------------------- */

interface Stage {
  track: string;
  kind: SuggestionKind;
  title: string;
  detail: string;
  nextAction: string;
  /** Words that mark this track as committed when a decision mentions them. */
  markers: string[];
}

interface DomainPack {
  domain: AtelierDomain;
  label: string;
  purpose: string;
  description: string;
  concepts: Array<{ id: string; title: string; premise: string }>;
  stages: Stage[];
}

const FASHION: DomainPack = {
  domain: "fashion",
  label: "Fashion atelier",
  purpose:
    "Functional, modular clothing: garments built from parts that detach, swap and layer, with one interface standard across the system.",
  description: "Modular garment system — shells, liners and zip-off parts on a shared attachment standard.",
  concepts: [
    { id: "fashion-modular-shell", title: "Modular shell system", premise: "One outer shell, swappable liners and hoods, one 30 mm interface." },
    { id: "fashion-zipoff-leg", title: "Zip-off lower leg", premise: "Trousers that become shorts on a 25 mm zip above the knee." },
    { id: "fashion-liner", title: "Reversible thermal liner", premise: "A quilted liner that attaches inside the shell and wears face-out." },
  ],
  stages: [
    {
      track: "fashion-modular-shell",
      kind: "component",
      title: "Fix the interface before the garment",
      detail:
        "Standardise one attachment: a 30 mm two-way zip with a 12 mm storm flap, three anchor points per join (two zip ends and one load-bearing tab). Every modular part in the system uses that one interface, so a hood fits the bomber and the parka.",
      nextAction:
        "Cut two 300 mm test joins with the 30 mm zip and flap, sew both, and record which one takes the load without puckering.",
      markers: ["interface", "zip standard", "attachment", "modular"],
    },
    {
      track: "fashion-modular-shell",
      kind: "construction",
      title: "Shell: oversized bomber with a detachable hood",
      detail:
        "320 gsm cotton-nylon ripstop shell, dropped shoulder, raglan sleeve so the hood seam lands on a straight run. Detachable storm hood on a 30 mm zip at the collar stand; the hood's own seam is flat-felled and its tab anchors to the centre-back neck.",
      nextAction:
        "Draft the raglan block with a 12 mm seam allowance and mark the hood zip start 40 mm off centre-back so the flap closes away from the chin.",
      markers: ["bomber", "shell", "hood", "raglan"],
    },
    {
      track: "fashion-zipoff-leg",
      kind: "construction",
      title: "Cargo trousers with a zip-off lower leg",
      detail:
        "Wide leg, 25 mm zip 30 mm above the knee, zip guard behind the teeth so the leg does not catch. Reinforced knee patch sits above the zip, not across it; the hem of the lower leg keeps the same 60 mm width as the shorts it becomes.",
      nextAction:
        "Make one leg in scrap: zip in, guard behind the teeth, then take it off and on ten times and note where the fabric pulls.",
      markers: ["trousers", "cargo", "zip-off", "shorts", "knee"],
    },
    {
      track: "fashion-liner",
      kind: "material",
      title: "Quilted liner that reverses",
      detail:
        "80 gsm recycled wadding quilted at 100 mm to a 180 gsm merino face on one side and a 40 gsm ripstop on the other. Buttons into the shell's inner placket at four points, so it can also be worn alone with the ripstop face out.",
      nextAction:
        "Quilt a 400 × 400 mm sample both ways and record which face pills after a wash.",
      markers: ["liner", "wadding", "quilt", "merino"],
    },
    {
      track: "fashion-modular-shell",
      kind: "combination",
      title: "Three configurations from one purchase",
      detail:
        "Bomber shell alone (18 °C), shell + liner (8 °C), shell + liner + hood (0 °C), and the liner worn reverse as a light jacket. Present it as one garment that becomes four, not four products.",
      nextAction:
        "Write the four configurations as a single line-up shot list with the temperature each covers.",
      markers: ["configuration", "combination", "layer"],
    },
    {
      track: "fashion-modular-shell",
      kind: "improvement",
      title: "Take weight out of the hardware",
      detail:
        "Swap the liner's steel zip for nylon coil, move the hanging loop from the hood to the collar stand, and replace the two cord locks with one. Saves roughly 40 g at the neck, which is where weight is felt.",
      nextAction:
        "Weigh the current hardware set, swap it, weigh again, and record both numbers on the tech pack.",
      markers: ["hardware", "weight", "zip pull", "cord"],
    },
    {
      track: "fashion-liner",
      kind: "variation",
      title: "Colourway from the interface, not the season",
      detail:
        "Keep the shell in one neutral, and put the colour on the swap parts: liner in oxblood, hood in olive, zip tape in black. The system reads as a wardrobe because the constant is the interface.",
      nextAction:
        "Pick the three swap-part colours against the shell swatch in daylight and photograph them together.",
      markers: ["colour", "colorway", "palette", "swatch"],
    },
    {
      track: "fashion-modular-shell",
      kind: "test",
      title: "Fourteen-day wear test with a log",
      detail:
        "Wear the system for two weeks and log every time a part comes off or goes on, with the temperature and what you were doing. That log — not opinion — decides which module gets built next.",
      nextAction:
        "Start the log today: date, temperature, part added or removed, reason. Fourteen entries is enough to rank the modules.",
      markers: ["wear test", "log", "testing", "field"],
    },
  ],
};

const JEWELRY: DomainPack = {
  domain: "jewelry",
  label: "Jewelry atelier",
  purpose:
    "Copper-woven and copper-wrapped pieces: forms built by hand from wire, where the wrap is the structure and the finish is part of the design.",
  description: "Copper wirework — wrapped settings, woven bands and hammered forms in one gauge family.",
  concepts: [
    { id: "jewelry-wrapped-pendant", title: "Wrapped cabochon pendant", premise: "A square-wire frame with half-round binding, no solder." },
    { id: "jewelry-woven-band", title: "Woven copper band", premise: "A 3-2-3 weave in 24-gauge wire, annealed as it work-hardens." },
    { id: "jewelry-hammered-cuff", title: "Hammered cuff", premise: "A coiled disc, planished edge, wire-wrapped terminals." },
  ],
  stages: [
    {
      track: "jewelry-wrapped-pendant",
      kind: "construction",
      title: "First piece: a wrapped cabochon pendant",
      detail:
        "1.5 mm square copper for the frame, 0.6 mm half-round for the binding, a 26 mm cabochon. Four frame corners filed to 45°, the stone seated on a 0.8 mm wire cradle, binding pulled tight over the girdle and the tail tucked under the frame — not left proud.",
      nextAction:
        "Wrap one 26 mm stone end to end, then check the frame cannot rock on a flat surface with the bail held.",
      markers: ["pendant", "cabochon", "wrap", "frame", "bail"],
    },
    {
      track: "jewelry-woven-band",
      kind: "construction",
      title: "Woven band, 3-2-3",
      detail:
        "24-gauge dead-soft copper, three base wires, weave 3-2-3 for a 12 mm band. Anneal every 30 mm of length: the weave work-hardens faster than the base and that is where it snaps.",
      nextAction:
        "Weave 40 mm, anneal, weave another 40 mm, and record where the first crack appears if it does.",
      markers: ["weave", "band", "gauge", "anneal"],
    },
    {
      track: "jewelry-hammered-cuff",
      kind: "variation",
      title: "Hammered cuff from a coiled disc",
      detail:
        "0.8 mm wire coiled to a 30 mm disc, edges planished on a bench block with a cross-peen, then the coil bound at four points so it holds its shape. The hammer marks are the surface — do not file them out.",
      nextAction:
        "Coil, bind, hammer one disc and photograph it under raking light to see whether the marks read as texture or as damage.",
      markers: ["cuff", "hammer", "coil", "disc"],
    },
    {
      track: "jewelry-wrapped-pendant",
      kind: "material",
      title: "One gauge family, three jobs",
      detail:
        "0.6 mm half-round for binding, 0.8 mm round for cradles and coils, 1.5 mm square for frames. Buying in these three and nothing else keeps every piece repairable from the same stock.",
      nextAction:
        "List what you actually have by gauge and temper; note any gap before the next piece starts.",
      markers: ["gauge", "wire", "stock", "temper"],
    },
    {
      track: "jewelry-woven-band",
      kind: "component",
      title: "Bail and terminals that do not catch",
      detail:
        "A wire-wrapped bail with four wraps, cut ends filed and turned inside the coil. On a band, the terminal is flattened, drilled and riveted rather than looped — a loop in 24-gauge is the first thing to open.",
      nextAction:
        "Make one bail and one terminal, then run a chain and a finger over each to find the catch point.",
      markers: ["bail", "terminal", "clasp", "rivet"],
    },
    {
      track: "jewelry-wrapped-pendant",
      kind: "improvement",
      title: "Finish: patina on purpose",
      detail:
        "Liver of sulfur dip for 15–20 seconds, stop in water, neutralise in baking soda, then wax. Test on an offcut every time — copper takes patina unevenly and a piece that goes too dark loses the wrap's shadow line.",
      nextAction:
        "Patina three offcuts at 10, 20 and 40 seconds, wax them, and keep them as the reference set.",
      markers: ["patina", "finish", "liver", "wax"],
    },
    {
      track: "jewelry-woven-band",
      kind: "improvement",
      title: "Say what copper does to skin",
      detail:
        "Copper leaves a green mark on some skin, and lacquer on the wear face wears through. Either coat the reverse only and say so, or leave it bare and say that too — a piece sold with that stated is not a complaint later.",
      nextAction:
        "Decide coat-or-bare for the band, write the one sentence, and put it on the piece's record.",
      markers: ["skin", "tarnish", "lacquer", "care"],
    },
    {
      track: "jewelry-hammered-cuff",
      kind: "combination",
      title: "One capsule, three stones",
      detail:
        "The wrapped frame repeats in malachite, moonstone and garnet at the same 26 mm size, with the band and cuff in the same gauge family. Three pieces that read as a set without matching.",
      nextAction:
        "Set the three stones side by side in the same frame and check they read as one family at arm's length.",
      markers: ["capsule", "set", "stone", "collection"],
    },
  ],
};

const PACKS: Record<AtelierDomain, DomainPack> = { fashion: FASHION, jewelry: JEWELRY };

const DECISION_PREFIX = "Decision · ";

/* ------------------------------ detection ------------------------------ */

const FASHION_WORDS = [
  "fashion", "garment", "clothing", "clothes", "couture", "apparel", "textile",
  "sewing", "tailoring", "drape", "silhouette", "wardrobe", "fabric",
];
const JEWELRY_WORDS = [
  "jewelry", "jewellery", "jewel", "pendant", "necklace", "bracelet", "bangle",
  "cuff", "copper", "wire", "cabochon", "bail", "brooch", "earring", "silversmith",
];

function words(text: string): string[] {
  return text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
}

function countMatches(tokens: string[], lexicon: string[]): number {
  return tokens.reduce((total, token) => total + (lexicon.includes(token) ? 1 : 0), 0);
}

/**
 * Which atelier, if any, this project belongs to.
 *
 * The project's own name wins over its prose, and prose wins over item
 * text — a project called "Fashion" is a fashion project even if a note
 * mentions a copper fitting. A tie returns null rather than guessing,
 * because a wrong atelier is worse than none: it would put construction
 * advice about zips on a piece of jewellery.
 */
export function detectDomain(project: LeluProject): AtelierDomain | null {
  const nameTokens = words(project.name);
  const nameFashion = countMatches(nameTokens, FASHION_WORDS);
  const nameJewelry = countMatches(nameTokens, JEWELRY_WORDS);
  if (nameFashion !== nameJewelry) return nameFashion > nameJewelry ? "fashion" : "jewelry";

  const prose = [project.description, project.objective, project.originalRequest, project.context]
    .filter(Boolean)
    .join(" ");
  const proseTokens = words(prose);
  const proseFashion = countMatches(proseTokens, FASHION_WORDS);
  const proseJewelry = countMatches(proseTokens, JEWELRY_WORDS);
  if (proseFashion !== proseJewelry) return proseFashion > proseJewelry ? "fashion" : "jewelry";

  const itemText = project.items.map((item) => `${item.title} ${item.text ?? ""}`).join(" ");
  const itemTokens = words(itemText);
  const itemFashion = countMatches(itemTokens, FASHION_WORDS);
  const itemJewelry = countMatches(itemTokens, JEWELRY_WORDS);
  if (itemFashion !== itemJewelry) return itemFashion > itemJewelry ? "fashion" : "jewelry";

  return null;
}

/** The pack for a project, or null when this project has no atelier. */
export function packFor(project: LeluProject): DomainPack | null {
  const domain = detectDomain(project);
  return domain ? PACKS[domain] : null;
}

/* ------------------------------- reading ------------------------------- */

function decisionsOf(project: LeluProject): AtelierDecision[] {
  return project.items
    .filter((item) => item.title.startsWith(DECISION_PREFIX))
    .map((item) => ({
      id: item.id,
      title: item.title.slice(DECISION_PREFIX.length),
      detail: item.text ?? "",
      at: item.createdAt,
    }))
    .sort((a, b) => a.at - b.at);
}

function conceptsOf(pack: DomainPack, decisions: AtelierDecision[]): AtelierConcept[] {
  const said = decisions.map((decision) => `${decision.title} ${decision.detail}`.toLowerCase());
  return pack.concepts.map((concept) => {
    const stage = pack.stages.find((entry) => entry.track === concept.id);
    const committed = stage
      ? said.some((text) => stage.markers.some((marker) => text.includes(marker)))
      : false;
    return { ...concept, status: committed ? "committed" : "exploring" };
  });
}

function lastDecision(decisions: AtelierDecision[]): AtelierDecision | null {
  return decisions.length > 0 ? decisions[decisions.length - 1] : null;
}

/**
 * The brief for a project.
 *
 * `decisions.length` is the cursor. Stage 0 is always the first move,
 * and every recorded decision advances the plan by one, so the
 * suggestions after a decision are literally the next three moves that
 * build on it. This is why viewing the workspace twice cannot restart
 * discovery: the state, not the view, decides where the work is.
 */
export function brief(project: LeluProject): AtelierBrief | null {
  const pack = packFor(project);
  if (!pack) return null;

  const decisions = decisionsOf(project);
  const cursor = Math.min(decisions.length, pack.stages.length - 1);
  const window = pack.stages.slice(cursor, Math.min(cursor + 3, pack.stages.length));
  const previous = lastDecision(decisions);

  const suggestions = window.map((stage, index) => {
    const why = previous
      ? index === 0
        ? `Builds on “${previous.title}”. ${decisions.length} decision(s) recorded on this project.`
        : `Follows “${previous.title}” and the ${decisions.length} decision(s) already on this project.`
      : `Nothing has been recorded yet, so this is the first move for ${pack.label.toLowerCase()} — not a question about what you want.`;

    return {
      id: `${pack.domain}:${stage.track}:${cursor + index}`,
      track: stage.track,
      kind: stage.kind,
      title: stage.title,
      detail: stage.detail,
      why,
      nextAction: stage.nextAction,
      basedOn: previous ? [previous.id] : [],
    };
  });

  return {
    domain: pack.domain,
    label: pack.label,
    purpose: pack.purpose,
    concepts: conceptsOf(pack, decisions),
    suggestions,
    nextAction: suggestions[0]
      ? { title: suggestions[0].title, detail: suggestions[0].nextAction }
      : { title: "Review the recorded decisions", detail: `Read the ${decisions.length} decisions on this project and choose what to test next.` },
    decisions,
    groundedIn: project.items.length,
  };
}

/** The next recorded step for cognition, or null when project is not creative. */
export function nextActionOf(project: LeluProject): string | null {
  return brief(project)?.nextAction.detail ?? null;
}

/* ------------------------------- writing ------------------------------- */

/**
 * Give a creative project its standing direction, once.
 *
 * A seed or an older install can have a name and nothing else. That is
 * the state that makes cognition ask "what should I prioritize there?"
 * forever. This writes the pack's purpose as the project's objective and
 * its first move as the checkpoint's next action — the two fields
 * ProjectIntent reads first — so the same cycle derives work instead of
 * asking. It writes only when both are empty, so a direction the user or
 * LÉLU already set is never overwritten.
 */
export function ensureDirection(projectId: string): boolean {
  const store = ProjectStore.getInstance();
  const project = store.get(projectId);
  if (!project) return false;
  const pack = packFor(project);
  if (!pack) return false;

  const hasObjective = (project.objective ?? "").trim().length > 0;
  const hasNext = (project.checkpoint?.nextAction ?? "").trim().length > 0;
  if (hasObjective && hasNext) return false;

  const first = pack.stages[0];
  const patch: Partial<LeluProject> = {
    objective: hasObjective ? project.objective : pack.purpose,
    description: (project.description ?? "").trim() || pack.description,
    actionableTasks:
      project.actionableTasks && project.actionableTasks.length > 0
        ? project.actionableTasks
        : [first.nextAction],
  };
  store.update(projectId, patch);
  if (!hasNext) {
    store.checkpoint(projectId, {
      status: "active",
      summary: patch.objective ?? pack.purpose,
      completed: [],
      pending: [first.nextAction],
      blockers: [],
      nextAction: first.nextAction,
    });
  }
  return true;
}

/**
 * Record a decision on a project, and move the project to the step that
 * follows it.
 *
 * The decision becomes a real `note` item (that is the history the panel
 * and `ProjectStore.contextFor` already render), and the project's
 * objective, task list and checkpoint are advanced so chat-side cognition
 * and the next cycle see the new direction. Returns the stored brief, or
 * null when the project or suggestion is not real.
 */
export function recordDecision(projectId: string, suggestionId: string): AtelierBrief | null {
  const store = ProjectStore.getInstance();
  const project = store.get(projectId);
  if (!project) return null;
  const before = brief(project);
  if (!before) return null;
  const suggestion = before.suggestions.find((entry) => entry.id === suggestionId);
  if (!suggestion) return null;

  store.addItem(projectId, {
    kind: "note",
    title: `${DECISION_PREFIX}${suggestion.title}`,
    text: suggestion.detail,
  });

  const after = brief(store.get(projectId) as LeluProject);
  if (!after) return null;

  store.update(projectId, {
    objective: before.purpose,
    actionableTasks: [after.nextAction.detail, ...(project.actionableTasks ?? [])].slice(0, 12),
    context: [
      project.context,
      `${before.label}: decided “${suggestion.title}”; next ${after.nextAction.title.toLowerCase()}.`,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 900),
  });
  store.checkpoint(projectId, {
    status: "active",
    summary: after.nextAction.title,
    completed: [...(project.checkpoint?.completed ?? []), suggestion.title],
    pending: [after.nextAction.detail],
    blockers: [],
    nextAction: after.nextAction.detail,
  });

  return after;
}

/** Ids the panel can offer, for a test or a caller that only has a title. */
export function suggestionIds(project: LeluProject): string[] {
  return brief(project)?.suggestions.map((suggestion) => suggestion.id) ?? [];
}
