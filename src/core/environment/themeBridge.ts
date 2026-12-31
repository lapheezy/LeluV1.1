/**
 * While an environment is on, it is the one visual authority. The older theme and reference tools used to switch
 * worlds underneath it at once; from a tool that is an unapproved change of an approved environment. Here the same
 * wish becomes a proposal. The person's own controls do not pass through this file.
 */
import InterfaceOrchestrator from "../interface/InterfaceOrchestrator";
import { composeWorld, family } from "../worlds/ThemeFamilies";
import type { WorldConfig } from "../worlds/WorldSchema";
import { designFromColours } from "./designer";
import EnvironmentRegistry from "./EnvironmentRegistry";
import { validateEnvironment } from "./EnvironmentSchema";
import type { Form } from "./forms";

type Answer = { ok: boolean; content: string; data?: unknown };
const asked = (r: ReturnType<InterfaceOrchestrator["propose"]>, what: string): Answer => (r.ok && r.proposal ? { ok: true, content: `${what} You see a preview; nothing changes until you choose Approve.`, data: { proposalId: r.proposal.id, applied: false } } : { ok: false, content: `Not proposed: ${r.reason}` });
const FORM_OF: Array<[RegExp, Form]> = [[/ocean|sea|water|rain|aurora/, "fluid"], [/forest|jungle|autumn|tree/, "branching"], [/flower|garden|spring|sakura|blossom/, "petal"], [/peacock|feather|plume|iridescent/, "plumed"], [/chrom|mirror|liquid metal|mercury/, "chromed"], [/boondocks|suburban|cartoon|cel[ -]?shad/, "inked"], [/crystal|ice|winter|snow/, "crystalline"], [/graffiti|spray|mural/, "sprayed"], [/volcan|lava|fire/, "molten"], [/rain-?code|digital|matrix/, "code"], [/cyber|circuit|city|neon/, "circuit"], [/comic|doodle|sketch|paper/, "handdrawn"]];

export function proposeTheme(id: string | null): Answer {
  const o = InterfaceOrchestrator.getInstance();
  if (!id) return asked(o.propose({ description: "Return to the original Cosmos", definition: null }), "I propose leaving this environment and returning to the original Cosmos.");
  const f = family(id);
  if (!f) return { ok: false, content: `There is no theme called "${id}".` };
  const world = composeWorld([id]), p = world.palette, key = `theme-${id}`;
  const { definition } = designFromColours([p.sky[2], p.accent, p.glow, p.sky[0], p.sky[1]], { id: key, name: f.label, origin: "lelu", form: FORM_OF.find(([r]) => r.test(id))?.[1] ?? "neutral", concept: `The ${f.label} theme as a whole environment.` });
  const saved = EnvironmentRegistry.save({ ...definition, world: { ...world, id: `env-${key}` } });
  if (!saved.definition) return { ok: false, content: `The ${f.label} theme could not be made into an environment: ${saved.issues.join("; ")}` };
  return asked(o.propose({ description: `Turn the app into the ${f.label} theme`, definition: saved.definition }), `I propose the ${f.label} theme for the whole app.`);
}

export function proposeWorldPalette(palette: Partial<WorldConfig["palette"]> & Pick<WorldConfig["palette"], "sky" | "accent" | "glow">, from: string): Answer {
  const o = InterfaceOrchestrator.getInstance(), live = o.view().effective.environment;
  if (!live) return { ok: false, content: "No environment is on." };
  const { definition } = designFromColours([palette.sky[2], palette.accent, palette.glow, palette.sky[0]], { id: live.id, name: live.name, origin: "lelu", form: live.geometry.form, light: live.tone === "light" });
  const next = validateEnvironment({ ...live, version: live.version + 1, origin: "lelu", palette: definition.palette, world: { ...live.world, palette: { ...live.world.palette, ...palette } } });
  return next.definition ? asked(o.propose({ description: `Colour ${live.name} from ${from}`, definition: next.definition }), `I propose the colours of ${from} for ${live.name}.`) : { ok: false, content: next.issues.join("; ") };
}
