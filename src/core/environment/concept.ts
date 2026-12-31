/**
 * ==========================================================
 * LÉLU — FROM AN IDEA IN WORDS TO A DESIGN BRIEF (Mission 47.1, directive section 10)
 *
 * A small vocabulary of materials, places, light and moods, each with the structure, colours and energy it
 * implies. With a model available the model can name any of these itself; without one, this is what she
 * reasons with, and it says which words decided what. Words it does not know are returned as unknown.
 * Pure.
 * ==========================================================
 */
import type { Form } from "./forms";

interface Sense { words: RegExp; forms?: Partial<Record<Form, number>>; colours?: string[]; light?: boolean; energy?: number; layers?: Array<[slot: string, kind: string, params: Record<string, number | string | boolean>]>; note: string }
const S = (words: RegExp, note: string, s: Omit<Sense, "words" | "note">): Sense => ({ words, note, ...s });

const SENSES: Sense[] = [
  S(/\b(sea|ocean|water|tide|tidal|river|lagoon|wave|current|deep|reef|coral|lake|rain)\w*\b/, "water moves in curved, level lines", { forms: { fluid: 3 }, colours: ["#0b3a4f", "#2fd3c6", "#5b9bff"], energy: 0.35, layers: [["atmosphere", "bubbles", { count: 220 }]] }),
  S(/\b(coral|reef|shell|pearl)\w*\b/, "coral is warm against cold water", { forms: { fluid: 1, petal: 1 }, colours: ["#ff8a73", "#ffd9c7", "#1f7f8c"], layers: [["objects3d", "coral", { count: 14 }]] }),
  S(/\b(forest|wood|tree|moss|root|branch|leaf|leaves|canopy|jungle|fern|vine)\w*\b/, "it grows by branching", { forms: { branching: 3 }, colours: ["#1d3322", "#8fd46a", "#d9a441"], energy: 0.45, layers: [["atmosphere", "leaves", { count: 70 }]] }),
  S(/\b(flower|petal|bloom|blossom|garden|rose|lotus|orchid|peony|tulip)\w*\b/, "it opens from a middle", { forms: { petal: 3 }, colours: ["#ffe9ee", "#e8447a", "#ffb45e"], energy: 0.4 }),
  S(/\b(crystal|gem|ice|glacier|quartz|diamond|prism|glass|amethyst|geode|frost)\w*\b/, "flat faces meeting at hard edges", { forms: { crystalline: 3 }, colours: ["#1a1840", "#9fdcff", "#b79bff"], energy: 0.3 }),
  S(/\b(circuit|machine|chip|signal|city|grid|neon|electric|robot|wire|data|cyber)\w*\b/, "straight runs and right angles", { forms: { circuit: 3 }, colours: ["#08130f", "#35f08a", "#ffb547"], energy: 0.6 }),
  S(/\b(matrix|code|codes|source ?code|variable|algorithm|terminal|hacker|digital rain|glyph|symbol)\w*\b/, "everything is written, in columns", { forms: { code: 3 }, colours: ["#020a04", "#3dff6e", "#b9ff63"], light: false, energy: 0.6 }),
  S(/\b(mirror|mirrors|mirrored|parallel mirrors?|hall of mirrors|mirror corridor|mirror cosmos|facing mirrors?)\w*\b/, "two facing rows of mirrors repeating into depth", { forms: { mirrored: 3.5 }, colours: ["#080a18", "#8fe9ff", "#ffd166", "#ff8fd8"], light: false, energy: 0.5, layers: [["objects3d", "mirror-corridor", { color: "#8fe9ff", color2: "#ffd166", color3: "#ff8fd8" }]] }),
  S(/\b(graffiti|graffito|spray|aerosol|mural|street ?art|tag|tags|tagger|stencil|paint drip)\w*\b/, "paint thrown at a wall at night", { forms: { sprayed: 3.5 }, colours: ["#14101c", "#ff5cab", "#2ee6ff", "#ffe14a"], light: false, energy: 0.75, layers: [["atmosphere", "aerosol", { count: 220 }]] }),
  S(/\b(boondocks|suburban|cartoon|cel[ -]?shad\w*|sitcom|animated show|dusk street)\w*\b/, "a story told in half-hour episodes", { forms: { inked: 3.5 }, colours: ["#241712", "#f08a24", "#ffd166", "#5fb85a"], light: true, energy: 0.65, layers: [["objects3d", "suburban-street", { glow: "#ffd166" }]] }),
  S(/\b(chrom(e|ium)|liquid metal|mirror|mercury|polish|metal)\w*\b/, "one polished skin with no flat face", { forms: { chromed: 3.5 }, colours: ["#0d1117", "#9fb8d1", "#e8f3ff", "#ffb45e"], light: false, energy: 0.55, layers: [["objects3d", "liquid-chrome", { cool: "#5fd0ff", warm: "#ffb45e" }]] }),
  S(/\b(peacock|peafowl|plume|feather|feathers|iridescent|teal|tail ?fan)\w*\b/, "feathers opening round an eye", { forms: { plumed: 3.5 }, colours: ["#06202a", "#1fc9b2", "#3f7bff", "#f2c14e"], light: false, energy: 0.65, layers: [["atmosphere", "glints", { count: 140, color: "#f2c14e" }]] }),
  S(/\b(paper|sketch|drawn|drawing|doodle|ink|pencil|notebook|crayon|comic|storybook)\w*\b/, "a hand made it", { forms: { handdrawn: 3 }, colours: ["#fffaf0", "#2b2640", "#e0457b"], light: true, energy: 0.5 }),
  S(/\b(library|book|archive|study|scroll|letter)\w*\b/, "quiet reading rooms: order, paper, lamplight", { forms: { branching: 1, crystalline: 0.5 }, colours: ["#2c1d18", "#e7b76a"], energy: 0.2 }),
  S(/\b(aurora|northern lights|polar)\b/, "curtains of light over a dark horizon", { forms: { fluid: 1.5 }, colours: ["#0a1430", "#54f0b0", "#a26bff"], energy: 0.35, layers: [["atmosphere", "aurora", {}]] }),
  S(/\b(volcan|lava|ember|fire|magma|forge|flame)\w*\b/, "heat under a dark crust", { forms: { molten: 3 }, colours: ["#1d0d0c", "#ff6a2b", "#ffc24d"], energy: 0.65, layers: [["atmosphere", "fireflies", { count: 260, color: "#ff8a3d" }]] }),
  S(/\b(desert|dune|sand|canyon|clay|terracotta)\w*\b/, "layers worn smooth by wind", { forms: { fluid: 1.6 }, colours: ["#3a1f18", "#e79a5b", "#6fb3c9"], energy: 0.25 }),
  S(/\b(moon|lunar|silver|night|midnight|star|cosmic|nebula)\w*\b/, "night: the surfaces stay dark and the light is small", { colours: ["#0d1230", "#cfd9ff", "#8f7bff"], light: false }),
  S(/\b(dusk|sunset|twilight|evening)\b/, "low warm light over a cooling sky", { colours: ["#2a1b3d", "#ff9a6b", "#7f6bd9"], light: false }),
  S(/\b(dawn|sunrise|morning|spring)\b/, "pale, clean light", { colours: ["#fdf3ea", "#e2784f", "#5a8fc4"], light: true }),
  S(/\b(snow|winter|cloud|white|bright|daylight|airy)\w*\b/, "light surfaces", { colours: ["#f3f7fb", "#4a83b8", "#8a9fc9"], light: true }),
  S(/\b(honey|amber|gold|golden|bee|hive|honeycomb)\w*\b/, "gold light through repeating cells", { forms: { crystalline: 1.6 }, colours: ["#2a1a07", "#ffb52e", "#ffe2a1"], energy: 0.35 }),
  S(/\b(mushroom|fung|mycel|spore|lichen)\w*\b/, "threads underground joining what stands above", { forms: { branching: 2.4 }, colours: ["#1c1626", "#ff8f6b", "#7ee0c0"], energy: 0.4, layers: [["atmosphere", "fireflies", { count: 260, color: "#7ee0c0" }]] }),
  S(/\b(music|jazz|song|rhythm|sound|concert)\w*\b/, "movement with a beat", { energy: 0.7, colours: ["#1b1030", "#ff5da2", "#5de1ff"] }),
  S(/\b(calm|quiet|gentle|soft|slow|peace|still|restful|meditat)\w*\b/, "slower and simpler", { energy: 0.12 }),
  S(/\b(lively|energetic|wild|playful|busy|festival|party|fast)\w*\b/, "quicker and fuller", { energy: 0.85 }),
];
const COLOURS: Record<string, string> = { red: "#e5484d", crimson: "#c62a4b", orange: "#f5853f", amber: "#ffb52e", yellow: "#f7d046", lime: "#a8e04a", green: "#3fbf6f", emerald: "#1fae7e", teal: "#1fb5a8", turquoise: "#3fd6cc", cyan: "#4fdcff", blue: "#4a86f5", navy: "#1a2a5e", indigo: "#4c4fd6", violet: "#8a5cf6", purple: "#8f4fd9", lavender: "#b9a5f5", magenta: "#e14bb4", pink: "#f77fb0", brown: "#7a4a2f", copper: "#c7764a", bronze: "#a8763e", silver: "#c9d3e0", black: "#101116", ivory: "#fbf4e4" };

export interface ConceptReading { forms: Array<{ form: Form; score: number }>; colours: string[]; light: boolean | undefined; energy: number; layers: NonNullable<Sense["layers"]>; because: string[]; unknown: string[] }
const FILLER = new Set("a an the of in on at to for with and or by from new design make create build universe world environment galaxy theme place that is are like where some something my your me her she it its as into under over inside made please lélu lelu want need full whole very more less old look feel".split(" "));

export function readConcept(text: string): ConceptReading {
  const t = ` ${text.toLowerCase()} `, score = new Map<Form, number>(), colours: string[] = [], because: string[] = [], layers: ConceptReading["layers"] = [];
  let light: boolean | undefined, energy = 0, hits = 0, known = t;
  for (const [name, hex] of Object.entries(COLOURS)) if (new RegExp(`\\b${name}\\b`).test(t)) { colours.push(hex); because.push(`"${name}" is named, so it leads the colours`); known = known.replace(new RegExp(`\\b${name}\\b`, "g"), " "); }
  for (const s of SENSES) {
    const m = t.match(s.words);
    if (!m) continue;
    known = known.replace(new RegExp(s.words.source, "g"), " ");
    because.push(`"${m[0].trim()}": ${s.note}`);
    for (const [f, n] of Object.entries(s.forms ?? {})) score.set(f as Form, (score.get(f as Form) ?? 0) + (n as number));
    for (const c of s.colours ?? []) if (!colours.includes(c)) colours.push(c);
    if (s.light !== undefined && light === undefined) light = s.light;
    if (s.energy !== undefined) { energy += s.energy; hits++; }
    for (const l of s.layers ?? []) if (!layers.some((x) => x[1] === l[1])) layers.push(l);
  }
  const forms = [...score].map(([form, n]) => ({ form, score: n })).sort((a, b) => b.score - a.score);
  return { forms, colours, light, energy: hits ? energy / hits : 0.4, layers: layers.slice(0, 2), because, unknown: [...new Set(known.match(/[a-zà-ÿ]{3,}/g) ?? [])].filter((w) => !FILLER.has(w)) };
}
