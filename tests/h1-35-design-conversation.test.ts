/**
 * ==========================================================
 * LÉLU — H1.35 CONVERSATIONAL VISUAL DESIGN
 *
 * CATEGORY: integration. The real store, the real workshop engines,
 * the real renderer. The model is replaced only by an injected
 * interpreter, so the turns themselves are the code under test.
 *
 * Pinned shut:
 *   - a request moves one named quantity and the drawing is rebuilt;
 *   - a finish or configuration is never called a geometry revision;
 *   - the turn, its provider and its latency are kept on the project;
 *   - original drawings survive a revision and a reload;
 *   - judgement is computed from the design's numbers, not stored;
 *   - the Chat Universe keeps its composer when another module is open.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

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

import ProjectStore from "../src/core/projects/ProjectStore";
import { designFashionSecond } from "../src/core/projects/workshop/Second";
import { runWorkshopStep, workshopState, workshopVisuals } from "../src/core/projects/workshop/Workshop";
import { renderDesign, revisionDesign } from "../src/core/projects/workshop/Visual";
import {
  designArchive,
  designConversation,
  designJudgement,
  judgementBrief,
  readIntent,
  runDesignTurn,
  type DesignIntent,
} from "../src/core/projects/workshop/DesignConversation";

const projects = ProjectStore.getInstance();

function fashion(name: string) {
  const id = projects.create({ name, description: "A modular clothing system for cold weather" }).id;
  const started = runWorkshopStep(id);
  assert.equal(started.ok, true, started.message);
  return id;
}

function jewelry(name: string) {
  const id = projects.create({ name, description: "Copper wirework: wrapped settings and woven forms" }).id;
  const started = runWorkshopStep(id);
  assert.equal(started.ok, true, started.message);
  return id;
}

/** A jewellery project whose accepted pass has its full original drawing set. */
function renderedJewelry(name: string) {
  const id = jewelry(name);
  for (let step = 0; step < 4; step += 1) {
    const result = runWorkshopStep(id);
    assert.equal(result.ok, true, result.message);
  }
  assert.equal(workshopState(projects.get(id)!)!.attempt.accepted, true);
  const drawn = runWorkshopStep(id);
  assert.equal(drawn.ok, true, drawn.message);
  assert.ok(workshopVisuals(projects.get(id)!).length >= 5);
  return id;
}

/* ------------------------------- reading ------------------------------- */

test("the words are read as one named quantity, not as a caption", () => {
  const design = workshopState(projects.get(fashion("Studio H1.35 reading"))!)!.attempt;

  const capelet = readIntent("Make the capelet more dramatic.", design);
  assert.equal(capelet?.kind, "revise");
  assert.equal(capelet?.quantityId, "q2-capelet-depth");

  const hem = readIntent("Cut the capelet hem wider.", design);
  assert.equal(hem?.quantityId, "q2-capelet-hem");

  const compare = readIntent("Show me the original and revised versions together.", design);
  assert.equal(compare?.kind, "compare");

  const critique = readIntent("What do you think is weak here?", design);
  assert.equal(critique?.kind, "critique");

  assert.equal(readIntent("The weather is nice today.", design), null);
});

/* --------------------------- a real revision --------------------------- */

test("a request moves a quantity and the drawing is rebuilt from it", async () => {
  const id = fashion("Studio H1.35 capelet");
  const before = projects.get(id)!;
  const design = workshopState(before)!.attempt;
  const baseSide = renderDesign(design).find((render) => render.view === "side")!;
  assert.equal(
    baseSide.geometry.find((entry) => entry.label === "Capelet fall")?.value,
    290,
    "the drawing starts from the pass's own fall",
  );

  const result = await runDesignTurn(id, "Make the capelet more dramatic.", { inference: false });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.action, "revise");
  assert.equal(result.intent?.source, "reading");

  const change = result.changes.find((entry) => entry.id === "q2-capelet-depth");
  assert.ok(change, "the quantity the drawing reads must move");
  assert.equal(change!.from, 290);
  assert.ok(change!.to > change!.from, "a dramatic capelet has a deeper fall");
  assert.match(result.reply, /290 → \d+ mm/);
  assert.match(result.reply, /The geometry the drawing is built from changed/);

  const after = projects.get(id)!;
  const drawings = workshopVisuals(after);
  const revised = drawings.filter((entry) => entry.revision);
  assert.ok(revised.length >= 1, "a revised drawing was recorded");
  const revisedSide = revised.find((entry) => entry.view === "side")!;
  assert.notEqual(revisedSide.svg, baseSide.svg, "the picture changed, not only the caption");
  assert.match(revisedSide.svg, /<path/, "the revised side is still real geometry");

  /* The original set is still exactly as it was. */
  for (const entry of workshopVisuals(before)) {
    const still = after.items.find((item) => item.id === entry.itemId);
    assert.ok(still, "an original drawing was removed");
    assert.equal(still!.ref, entry.svg, "an original drawing was rewritten");
  }

  const decision = after.items.find((item) => item.title.startsWith("Chat decision ·"));
  assert.ok(decision, "the creative decision keeps its reasoning");
  assert.match(decision!.text ?? "", /Reasoning:/);
  assert.match(decision!.text ?? "", /Cost:/);

  /* The accepted design record is not rewritten by a requested revision. */
  assert.equal(workshopState(after)!.attempt.quantities.some((entry) => entry.id === "q2-capelet-depth"), false);
});

test("a finish is recorded as a finish, never as a geometry revision", async () => {
  const id = jewelry("Studio H1.35 finish");
  const design = workshopState(projects.get(id)!)!.attempt;

  const result = await runDesignTurn(id, "Try oxidized copper instead.", { inference: false });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.action, "variant");
  assert.equal(result.intent?.variant, "oxidised");
  assert.equal(result.changes.length, 0, "a finish does not move geometry");
  assert.match(result.reply, /changes the finish, not the form/);

  const drawings = workshopVisuals(projects.get(id)!).filter((entry) => entry.variant === "oxidised");
  assert.ok(drawings.length >= 5, "the finish is drawn in every view");
  assert.equal(drawings.some((entry) => entry.revision), false, "a finish is not stored as a revision");
  assert.equal(renderDesign(design).length, drawings.length);
});

test("a pendant can be given a sculptural bezel by conversation", async () => {
  const id = jewelry("Studio H1.35 sculptural");
  const baseDetail = renderDesign(workshopState(projects.get(id)!)!.attempt).find((render) => render.view === "detail")!;

  const result = await runDesignTurn(id, "Give this pendant a more sculptural appearance.", { inference: false });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.action, "revise");
  const change = result.changes.find((entry) => entry.id === "q2-bezel-binds");
  assert.ok(change, "the binds move");
  assert.deepEqual([change!.from, change!.to], [4, 6]);

  const revised = workshopVisuals(projects.get(id)!).filter((entry) => entry.revision);
  const detail = revised.find((entry) => entry.view === "detail")!;
  assert.notEqual(detail.svg, baseDetail.svg);
  assert.match(detail.svg, /6 binds/);
});

test("another configuration is drawn, and a sleeve that does not exist is not invented", async () => {
  const id = fashion("Studio H1.35 configuration");
  const result = await runDesignTurn(id, "Show me another sleeve configuration.", { inference: false });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.action, "configuration");
  assert.equal(result.intent?.configuration, "gilet");
  assert.match(result.reply, /records no separate sleeve/);
  assert.equal(result.changes.length, 0);

  assert.equal(result.renders.every((render) => render.configuration === "gilet"), true);
  const drawn = result.renders.find((render) => render.view === "alternate")!;
  assert.match(drawn.svg, /gilet/);
  assert.ok(workshopVisuals(projects.get(id)!).length >= 7, "the configuration set is kept");
});

/* ----------------------------- inference ------------------------------- */

test("an interpreted turn keeps its provider, model and latency on the project", async () => {
  const id = jewelry("Studio H1.35 inference");
  const intent: DesignIntent = {
    kind: "revise",
    quantityId: "q2-bezel-binds",
    targetValue: 8,
    summary: "eight binds",
    source: "model",
  };

  const result = await runDesignTurn(id, "Give the bezel eight binds.", {
    interpret: async () => ({ intent, inference: { provider: "stub-provider", model: "stub-model", latencyMs: 42 } }),
  });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.action, "revise");
  assert.equal(result.changes.find((entry) => entry.id === "q2-bezel-binds")?.to, 8);
  assert.match(result.reply, /stub-provider/);
  assert.match(result.reply, /42 ms/);

  const message = designConversation(projects.get(id)!).filter((entry) => entry.role === "lelu").pop()!;
  assert.equal(message.provider, "stub-provider");
  assert.equal(message.model, "stub-model");
  assert.equal(message.latencyMs, 42);
});

test("a model answer the design cannot do falls back to the words, and says so", async () => {
  const id = fashion("Studio H1.35 fallback");
  const result = await runDesignTurn(id, "Make the capelet more dramatic.", {
    interpret: async () => ({ intent: null, inference: { provider: "stub-provider", model: "stub-model", latencyMs: 7 } }),
  });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.intent?.source, "reading");
  assert.match(result.reply, /read the request from its own words/);
});

test("a turn with nothing to change is not a drawing, and the words are kept", async () => {
  const id = fashion("Studio H1.35 nothing");
  const before = workshopVisuals(projects.get(id)!).length;
  const result = await runDesignTurn(id, "The weather is nice today.", { inference: false });
  assert.equal(result.ok, false);
  assert.equal(result.failed, true);
  assert.equal(result.action, "none");
  assert.match(result.reply, /could not tie that request/);
  assert.equal(workshopVisuals(projects.get(id)!).length, before, "no drawing was invented");
  assert.equal(designConversation(projects.get(id)!).filter((entry) => entry.role === "you").length, 1);
});

/* ------------------------------ compare -------------------------------- */

test("the original and the revision are shown together, like for like", async () => {
  const id = renderedJewelry("Studio H1.35 compare");
  const revised = await runDesignTurn(id, "Give this pendant a more sculptural appearance.", { inference: false });
  assert.equal(revised.ok, true, revised.reply);

  const result = await runDesignTurn(id, "Show me the original and revised versions together.", { inference: false });
  assert.equal(result.ok, true, result.reply);
  assert.equal(result.action, "compare");
  assert.equal(result.recorded, 0, "a comparison draws nothing new");
  assert.match(result.reply, /original drawings are still on the project/);
  assert.match(result.reply, /revised drawings kept beside them/);
  assert.match(result.reply, /jewelry-mk2-\d/);
});

/* ------------------------------ judgement ------------------------------ */

test("judgement comes from the design's numbers and changes when they do", () => {
  /* The capelet is a Mk 2 part: its hem is cut to the chest line by construction. */
  const design = designFashionSecond({ stage: "retained", version: 2, revision: 2 });
  const findings = designJudgement(design);
  const silhouette = findings.find((finding) => finding.id === "capelet-flat-silhouette");
  assert.ok(silhouette, "1100 mm hem on a 1100 mm chest is a real finding");
  assert.match(silhouette!.evidence, /1,?100 mm against chest 1,?100 mm/);
  assert.equal(judgementBrief(design)[0]?.request, "Make the capelet more dramatic.");

  const jewelryDesign = workshopState(projects.get(jewelry("Studio H1.35 judgement jewelry"))!)!.attempt;
  const bare = designJudgement(jewelryDesign).find((finding) => finding.id === "bezel-bare");
  assert.ok(bare, "37.9 mm over four binds is wide spacing");
  assert.match(bare!.evidence, /9\.\d mm spacing/);

  const revised = revisionDesign(jewelryDesign, {
    id: "chat-q2-bezel-binds",
    title: "Bezel binds: 4 → 6 binds",
    observation: "more wraps",
    evidence: "4 → 6",
    change: "4 → 6",
    cost: "wire",
    view: "detail",
    quantityId: "q2-bezel-binds",
    targetValue: 6,
    quantityLabel: "Bezel binds",
    unit: "binds",
  });
  assert.equal(
    designJudgement(revised).some((finding) => finding.id === "bezel-bare"),
    false,
    "the finding disappears when the numbers answer it",
  );
});

/* ------------------------------- archive ------------------------------- */

test("every drawing is grouped by its pass, and a revision never replaces an original", async () => {
  const id = renderedJewelry("Studio H1.35 archive");
  await runDesignTurn(id, "Give this pendant a more sculptural appearance.", { inference: false });
  const project = projects.get(id)!;
  const archive = designArchive(project);
  assert.equal(archive.length, 1, "one pass, one group");
  const group = archive[0]!;
  assert.match(group.passKey, /^jewelry-mk\d+-/);
  assert.equal(group.drawings.length, group.originals.length + group.revisions.length);
  assert.ok(group.originals.length >= 1);
  assert.ok(group.revisions.length >= 1);
  assert.ok(group.variants.length >= 1);
  assert.ok(group.configurations.length >= 1);
  assert.ok(group.lastAt >= group.firstAt);
});

test("drawings and turns survive the store's own bytes, which is what a reload reads", async () => {
  const id = fashion("Studio H1.35 reload");
  await runDesignTurn(id, "Make the capelet more dramatic.", { inference: false });
  const project = projects.get(id)!;
  const svgs = project.items.filter((item) => item.kind === "render").map((item) => item.ref ?? "");
  assert.ok(svgs.length >= 1);

  const raw = localStorage.getItem("lelu.projects.v1");
  assert.ok(raw, "the project store wrote its bytes");
  for (const svg of svgs) {
    assert.ok(raw!.includes(JSON.stringify(svg).slice(1, 60)), "an SVG is missing from the stored bytes");
  }
  assert.ok(raw!.includes("Chat decision"), "the reasoning is stored with the drawings");
  assert.ok(raw!.includes("Design chat"), "the turn is part of the project conversation");
});

/* ------------------------------- routing ------------------------------- */

test("the Chat Universe keeps its composer while another module is open", () => {
  const source = readFileSync(new URL("../src/app/scene/genesis/chat/universe/ChatUniverse.tsx", import.meta.url), "utf8");
  assert.match(
    source,
    /Object\.entries\(modules\)\.some\(\s*\(\[id, m\]\) => conversationIdOf\(id\) !== null/,
    "only a chat window may retire the Universe's own composer",
  );
  assert.doesNotMatch(
    source,
    /const sheetOpen = Object\.values\(modules\)\.some/,
    "counting every module removed the composer when Projects was open",
  );
  assert.match(source, /data-lelu-composer/);
  assert.match(source, /placeholder=\{target \? "Message LÉLU…" : "Tap a chat first"\}/);
});
