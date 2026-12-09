/**
 * H1.35 — headless evidence for the conversational design workshop.
 *
 * Runs the real store, the real workshop steps and the real renderer, with
 * inference turned off (`inference: false`) so the run is reproducible and
 * needs no provider. The browser run records the provider turns; this run
 * records the designs, the geometry that moved and every drawing.
 *
 *   npx tsx scripts/h1-35/conversation.ts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..", "..");
const out = join(root, "docs", "missions", "h1-35", "evidence");

if (typeof globalThis.window === "undefined") {
  (globalThis as Record<string, unknown>).window = globalThis;
}
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      for (const key of Object.keys(store)) delete store[key];
    },
    get length() {
      return Object.keys(store).length;
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
  };
}

const ProjectStore = (await import("../../src/core/projects/ProjectStore")).default;
const { runWorkshopStep, workshopState, workshopVisuals } = await import("../../src/core/projects/workshop/Workshop");
const { designArchive, designConversation, designJudgement, runDesignTurn } = await import(
  "../../src/core/projects/workshop/DesignConversation"
);

const store = ProjectStore.getInstance();
mkdirSync(join(out, "svg"), { recursive: true });

const journal: Array<Record<string, unknown>> = [];

function step(projectId: string, times: number): void {
  for (let i = 0; i < times; i += 1) {
    const result = runWorkshopStep(projectId);
    journal.push({ kind: "workshop-step", projectId, ok: result.ok, message: result.message });
    if (!result.ok) throw new Error(result.message);
  }
}

const jewelryId = store.create({ name: "H1.35 evidence · Jewelry", description: "Copper wirework: wrapped settings and woven forms" }).id;
step(jewelryId, 5); // attempt, correct, Mk 2 attempt, Mk 2 correction, accepted
step(jewelryId, 1); // render the accepted pass
const fashionId = store.create({ name: "H1.35 evidence · Fashion", description: "A modular clothing system for cold weather" }).id;
step(fashionId, 7); // Mk 1 and Mk 2 through to the accepted pass
step(fashionId, 1); // render the accepted pass

const turns: Array<{ projectId: string; text: string; action: string; ok: boolean; changes: unknown; recorded: number; reply: string }> = [];
const requests = [
  { projectId: jewelryId, text: "Give this pendant a more sculptural appearance." },
  { projectId: jewelryId, text: "Try oxidized copper instead." },
  { projectId: jewelryId, text: "Show me the original and revised versions together." },
  { projectId: fashionId, text: "Make the capelet more dramatic." },
  { projectId: fashionId, text: "Show me another sleeve configuration." },
  { projectId: fashionId, text: "Make the capelet more dramatic." }, // same request, same numbers
];

for (const request of requests) {
  const result = await runDesignTurn(request.projectId, request.text, { inference: false });
  turns.push({
    projectId: request.projectId,
    text: request.text,
    action: result.action,
    ok: result.ok,
    changes: result.changes,
    recorded: result.recorded,
    reply: result.reply,
  });
}

function snapshot(projectId: string) {
  const project = store.get(projectId)!;
  const state = workshopState(project)!;
  return {
    project: { id: project.id, name: project.name },
    design: {
      title: state.attempt.title,
      domain: state.attempt.domain,
      version: state.attempt.version,
      stage: state.attempt.stage,
      accepted: state.attempt.accepted,
    },
    judgements: designJudgement(state.attempt),
    archive: designArchive(project).map((group) => ({
      passKey: group.passKey,
      drawings: group.drawings.length,
      originals: group.originals.length,
      revisions: group.revisions.length,
      variants: group.variants,
      configurations: group.configurations,
    })),
    conversation: designConversation(project).map((message) => ({
      role: message.role,
      action: message.action,
      provider: message.provider,
      text: message.text,
    })),
    drawings: workshopVisuals(project).map((drawing) => ({
      itemId: drawing.itemId,
      view: drawing.viewLabel,
      variant: drawing.variantLabel,
      hash: drawing.hash,
      revision: drawing.revision,
    })),
  };
}

const fashion = store.get(fashionId)!;
const jewelry = store.get(jewelryId)!;
function writeDrawings(prefix: string, drawings: ReturnType<typeof workshopVisuals>): void {
  drawings.forEach((drawing, index) => {
    const view = drawing.view.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const name = `${prefix}-${String(index + 1).padStart(2, "0")}-${view}-${drawing.variant}-${drawing.revision ?? "original"}-${drawing.hash}.svg`;
    writeFileSync(join(out, "svg", name), drawing.svg);
  });
}
writeDrawings("fashion", workshopVisuals(fashion));
writeDrawings("jewelry", workshopVisuals(jewelry));

const evidence = {
  mission: "H1.35",
  at: new Date().toISOString(),
  inference: "off",
  note: "Every action below was read from the request's own words. No model was called in this run. The browser run records the provider turns separately.",
  turns,
  fashion: snapshot(fashionId),
  jewelry: snapshot(jewelryId),
  journal,
};

writeFileSync(join(out, "design.json"), JSON.stringify(evidence, null, 2));
console.log(`wrote ${out}/design.json with ${turns.length} turn(s) and ${workshopVisuals(fashion).length + workshopVisuals(jewelry).length} drawing(s)`);
