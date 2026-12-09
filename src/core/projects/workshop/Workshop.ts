/**
 * ==========================================================
 * LÉLU — DESIGN WORKSHOP (project connection)
 *
 * The two design engines are pure: parameters in, a design and its
 * checks out. This file is what makes the result belong to a project.
 *
 * It reads the project's own record to know where the design stands:
 * how many passes were recorded, which lessons were taught, whether a
 * correction was applied, whether the take-up lesson learned on the
 * copper has reached the fashion seam plan. It reads the project's
 * own text for the cold-weather target, so a recorded decision changes
 * the next design instead of being displayed next to it.
 *
 * It writes through ProjectStore: a design pass as a note, each flaw
 * with its numbers, each correction with the alternatives it beat, the
 * lesson with the principle and its derivation, and — through the same
 * objective, task list and checkpoint the atelier and cognition
 * already read — the state of the design. Nothing here is a second
 * store, and nothing here changes another project's work.
 *
 * Classification is recorded per pass and never upgraded: an attempt
 * is `independent` and `not accepted`; a corrected design is `guided`;
 * the thread plan that applies the take-up lesson is `retained`.
 * ==========================================================
 */

import ProjectStore, { type LeluProject } from "../ProjectStore";
import { detectDomain, type AtelierDomain } from "../ProjectAtelier";
import { bodyLengthFor, designFashion, FASHION_LESSONS, type FashionStage } from "./Fashion";
import { designCopper, COPPER_LESSONS, type CopperStage } from "./Copper";
import { failing, type DesignAttempt, type Lesson } from "./WorkshopTypes";

/* --------------------------------- tags --------------------------------- */

const PASS = "Design pass · ";
const FLAW = "Flaw · ";
const LESSON = "Lesson · ";
const CORRECTION = "Correction · ";
const RETENTION = "Retention · ";

const LESSONS: Record<string, Lesson> = {
  ...FASHION_LESSONS,
  ...COPPER_LESSONS,
} as Record<string, Lesson>;

/* -------------------------------- history -------------------------------- */

export interface WorkshopHistory {
  passes: number;
  corrections: number;
  lessons: string[];
  retentions: number;
  /** At least one pass ended in `accepted`. */
  acceptedPass: boolean;
  /** Temperature of the last recorded fashion pass, when it recorded one. */
  recordedTemperature: number | null;
}

export function workshopHistory(project: LeluProject): WorkshopHistory {
  let passes = 0;
  let corrections = 0;
  let retentions = 0;
  let acceptedPass = false;
  let recordedTemperature: number | null = null;
  const lessons = new Set<string>();
  for (const item of project.items) {
    if (item.title.startsWith(PASS)) {
      passes += 1;
      /* Segments are exact: "not accepted" is not "accepted". */
      if (item.title.split(" · ").includes("accepted")) acceptedPass = true;
      const match = /temp=(-?\d+)/.exec(item.text ?? "");
      if (match) recordedTemperature = Number(match[1]);
    } else if (item.title.startsWith(CORRECTION)) {
      corrections += 1;
    } else if (item.title.startsWith(RETENTION)) {
      retentions += 1;
    } else if (item.title.startsWith(LESSON)) {
      const id = item.title.slice(LESSON.length).split(" ")[0];
      if (id) lessons.add(id);
    }
  }
  return {
    passes,
    corrections,
    lessons: [...lessons],
    retentions,
    acceptedPass,
    recordedTemperature,
  };
}

/** Lessons taught anywhere in the registry — the knowledge she shares. */
export function lessonsTaught(): string[] {
  const ids = new Set<string>();
  for (const project of ProjectStore.getInstance().list()) {
    for (const item of project.items) {
      if (!item.title.startsWith(LESSON)) continue;
      const id = item.title.slice(LESSON.length).split(" ")[0];
      if (id) ids.add(id);
    }
  }
  return [...ids];
}

/* ------------------------------- constraints ------------------------------ */

/** The cold-weather target, read from what the project already says. */
export function temperatureTarget(project: LeluProject): { celsius: number; source: string } {
  const texts: Array<{ text: string; source: string }> = [
    { text: project.objective ?? "", source: "objective" },
    { text: project.description ?? "", source: "description" },
    { text: project.context ?? "", source: "context" },
    ...project.items.map((item) => ({ text: `${item.title} ${item.text ?? ""}`, source: `item “${item.title.slice(0, 40)}”` })),
  ];
  const found: Array<{ value: number; source: string }> = [];
  for (const entry of texts) {
    const match = /(-?\d{1,2})\s*°\s*c\b/i.exec(entry.text);
    if (!match) continue;
    const value = Number(match[1]);
    if (Number.isFinite(value) && value >= -30 && value <= 30) found.push({ value, source: entry.source });
  }
  if (found.length === 0) return { celsius: 5, source: "workshop assumption (no target recorded on the project)" };
  const coldest = found.reduce((lowest, entry) => (entry.value < lowest.value ? entry : lowest), found[0] as { value: number; source: string });
  return { celsius: coldest.value, source: coldest.source };
}

/* -------------------------------- state --------------------------------- */

export type WorkshopActionId = "attempt" | "correct" | "retain";

export interface WorkshopAction {
  id: WorkshopActionId;
  label: string;
  detail: string;
}

export interface WorkshopState {
  domain: AtelierDomain;
  attempt: DesignAttempt;
  history: WorkshopHistory;
  next: WorkshopAction | null;
  /** Freebuff's explanation for each flaw that is still open. */
  coaching: Array<{ flawId: string; lesson: Lesson }>;
  /** A short reason the design is where it is. */
  note: string;
}

function fashionStage(history: WorkshopHistory): FashionStage {
  if (history.passes === 0 || history.corrections === 0) return "attempt";
  if (history.retentions > 0) return "retained";
  return "corrected";
}

/**
 * The design's Mk number.
 *
 * It stays 1 through the attempt, the correction and the retention,
 * because those are three passes at ONE design. Starting a second design
 * is not offered: a new design needs its own attempt/correct loop, and
 * presenting the same numbers as "Mk 2" would claim work that did not
 * happen.
 */
function designVersion(): number {
  return 1;
}

function copperStage(history: WorkshopHistory): CopperStage {
  return history.passes === 0 || history.corrections === 0 ? "attempt" : "corrected";
}



/**
 * Where the design stands, computed from the project's own record.
 * A design is never shown in a stage it did not reach: if no correction
 * is recorded, the attempt is what the panel shows.
 */
export function workshopState(project: LeluProject): WorkshopState | null {
  const domain = detectDomain(project);
  if (!domain) return null;
  const history = workshopHistory(project);
  const taught = lessonsTaught();

  if (domain === "fashion") {
    const target = temperatureTarget(project);
    const stage = fashionStage(history);
    const attempt = designFashion({
      stage,
      version: designVersion(),
      temperatureC: target.celsius,
    });
    const blocking = failing(attempt.checks, true);
    let next: WorkshopAction | null = null;
    if (history.passes === 0) {
      next = { id: "attempt", label: "Attempt the design", detail: `Independent pass at ${target.celsius} °C — ${target.source}.` };
    } else if (history.corrections === 0) {
      next = { id: "correct", label: "Take the lesson and correct it", detail: `${blocking.length} blocking contradiction(s) open. Freebuff's explanation is shown with each flaw.` };
    } else if (history.retentions === 0) {
      next = {
        id: "retain",
        label: "Apply the take-up lesson to the thread plan",
        detail: taught.includes("geometry-take-up")
          ? "The principle learned on the copper weave is the same one the seam plan needs."
          : "This needs the take-up lesson on the copper first: the seam plan is the same geometry. Attempting it now is refused, not faked.",
      };
    }
    return {
      domain,
      attempt,
      history,
      next,
      coaching: blocking.map((check) => ({ flawId: `flaw-${check.id}`, lesson: lessonForFlaw(check.id) })).filter((entry): entry is { flawId: string; lesson: Lesson } => Boolean(entry.lesson)),
      note:
        history.passes === 0
          ? "No design pass recorded yet. The atelier's knowledge is unchanged; this pass is hers."
          : history.acceptedPass
            ? "The accepted design stands at this target; a second design is not started from the same constraint."
            : history.corrections > 0
              ? "Corrected after the checks rejected the attempt. Still not accepted until the thread plan is right."
              : "Attempt recorded and rejected by its own checks. No correction has been applied yet.",
    };
  }

  const stage = copperStage(history);
  const attempt = designCopper({ stage, version: designVersion() });
  const blocking = failing(attempt.checks, true);
  let next: WorkshopAction | null = null;
  if (history.passes === 0) {
    next = { id: "attempt", label: "Attempt the design", detail: "Independent pass on the copper cuff." };
  } else if (history.corrections === 0) {
    next = { id: "correct", label: "Take the lesson and correct it", detail: `${blocking.length} blocking contradiction(s) open. Freebuff's explanation is shown with each flaw.` };
  }
  return {
    domain,
    attempt,
    history,
    next,
    coaching: blocking.map((check) => ({ flawId: `flaw-${check.id}`, lesson: lessonForFlaw(check.id) })).filter((entry): entry is { flawId: string; lesson: Lesson } => Boolean(entry.lesson)),
    note:
      history.passes === 0
        ? "No design pass recorded yet. The atelier's wirework knowledge is the starting point, not the answer."
        : history.acceptedPass
          ? "Accepted after correction; the corrections and their rejected alternatives stay on the project."
          : history.corrections > 0
            ? "Corrected after the checks rejected the attempt."
            : "Attempt recorded and rejected by its own checks. No correction has been applied yet.",
  };
}

function lessonForFlaw(checkId: string): Lesson | null {
  switch (checkId) {
    case "f-hood-neckline":
    case "f-hood-face":
      return LESSONS["edge-length-matching"] ?? null;
    case "f-liner-clearance":
    case "f-skirt-layering":
      return LESSONS["layer-clearance"] ?? null;
    case "j-wire-reserve":
      return LESSONS["geometry-take-up"] ?? null;
    case "j-stone-clearance":
      return LESSONS["material-clearance"] ?? null;
    case "j-rivet-wall":
      return LESSONS["joint-wall"] ?? null;
    case "f-thread-reserve":
      return LESSONS["geometry-take-up"] ?? null;
    default:
      return null;
  }
}

/* -------------------------------- writing -------------------------------- */

function summaryText(design: DesignAttempt, temperature?: number): string {
  const passed = design.checks.filter((check) => check.status === "pass").length;
  const blocking = failing(design.checks, true).length;
  const key = design.domain === "fashion"
    ? [
        `shell fabric ${design.quantities.find((q) => q.id === "q-shell-fabric")?.value ?? 0} m`,
        `total mass ${design.quantities.find((q) => q.id === "q-total-weight")?.value ?? 0} g`,
        `thread ${design.quantities.find((q) => q.id === "q-thread")?.value ?? 0} m`,
      ]
    : [
        `weave ${design.quantities.find((q) => q.id === "q-weave-total")?.value ?? 0} m`,
        `mass ${design.quantities.find((q) => q.id === "q-total-mass")?.value ?? 0} g`,
        `${design.quantities.find((q) => q.id === "q-anneals")?.value ?? 0} anneals`,
      ];
  return [
    `${design.title} — ${design.premise}`,
    `checks ${passed}/${design.checks.length} · blocking ${blocking}${temperature !== undefined ? ` · temp=${Math.round(temperature)}` : ""}`,
    `${key.join(" · ")}`,
    `classification: ${design.classification}`,
  ].join("\n");
}

function pendingSteps(design: DesignAttempt): string[] {
  const blocking = design.flaws.filter((flaw) => design.checks.find((check) => check.id === flaw.checkId)?.blocks);
  if (blocking.length > 0) {
    return [`Resolve: ${blocking[0]?.title ?? "the open flaw"}`, ...design.construction.slice(0, 2)].slice(0, 3);
  }
  return design.construction.slice(0, 3);
}

/**
 * Write one design pass and everything the design decided, then move the
 * project's objective, tasks and checkpoint to what the design needs next.
 */
function writePass(
  project: LeluProject,
  design: DesignAttempt,
  passNumber: number,
  stageLabel: "attempt" | "corrected" | "retained",
  temperature?: number,
  before?: DesignAttempt,
): void {
  const store = ProjectStore.getInstance();
  const acceptedLabel = design.accepted ? "accepted" : "not accepted";
  store.addNote(
    project.id,
    `${PASS}${passNumber} · ${design.domain} · ${stageLabel} · ${acceptedLabel} · Mk ${design.version}`,
    summaryText(design, temperature),
  );

  if (stageLabel === "attempt") {
    for (const flaw of design.flaws) {
      const check = design.checks.find((entry) => entry.id === flaw.checkId);
      store.addNote(project.id, `${FLAW}${flaw.title}`, `${flaw.evidence}${check ? ` [${check.blocks ? "blocking" : "minor"}]` : ""}`);
    }
  }

  if (stageLabel === "corrected" || stageLabel === "retained") {
    /* The lessons are recorded once, with the principle and its derivation. */
    for (const lessonId of design.lessonsApplied) {
      const lesson = LESSONS[lessonId];
      if (!lesson) continue;
      if (project.items.some((item) => item.title.startsWith(`${LESSON}${lessonId}`))) continue;
      store.addNote(project.id, `${LESSON}${lessonId} — taught by Freebuff`, `${lesson.title}\n${lesson.principle}\nWhy: ${lesson.derivation}\nTransfers to: ${lesson.transfersTo}`);
    }
    if (stageLabel === "corrected") {
      /* Each flaw the attempt recorded, with the remedy that cleared it and the
         alternatives that lost on their own numbers. */
      const prior = before ?? design;
      for (const flaw of prior.flaws) {
        const remedy = design.remedies.find((option) => option.target === flaw.checkId && option.accepted);
        if (!remedy) continue;
        if (project.items.some((item) => item.title === `${CORRECTION}${flaw.title}`)) continue;
        const rejected = design.remedies.filter((option) => option.target === flaw.checkId && !option.accepted);
        store.addNote(
          project.id,
          `${CORRECTION}${flaw.title}`,
          `Chosen: ${remedy.label} — ${remedy.change}. ${remedy.why}. Rejected: ${rejected
            .map((option) => `${option.label} (${option.why})`)
            .join("; ")}`,
        );
      }
    }
    if (stageLabel === "retained") {
      store.addNote(
        project.id,
        `${RETENTION}geometry-take-up → seam thread plan`,
        `Thread plan multiplied by 2 threads × 1.08 stitch take-up × 1.15 waste = ${design.quantities.find((q) => q.id === "q-thread")?.value} m. No further instruction was given; the same principle was applied to a different design.`,
      );
    }
  }

  const next = pendingSteps(design);
  store.update(project.id, {
    objective: `${design.title} — ${design.premise}`.slice(0, 300),
    actionableTasks: next,
    context: [
      project.context,
      `${design.domain}: ${stageLabel} Mk ${design.version}, ${design.checks.filter((check) => check.status === "pass").length}/${design.checks.length} checks.`,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 900),
  });
  store.checkpoint(project.id, {
    status: "active",
    summary: `${design.title} · ${design.checks.filter((check) => check.status === "pass").length}/${design.checks.length} checks`,
    completed: (design.chosenRemedy ?? "")
      .split(", ")
      .filter(Boolean)
      .map((id) => design.remedies.find((remedy) => remedy.id === id)?.label ?? id),
    pending: next,
    blockers: design.flaws
      .filter((flaw) => design.checks.find((check) => check.id === flaw.checkId)?.blocks)
      .map((flaw) => flaw.title),
    nextAction: next[0] ?? null,
  });
}

/* -------------------------------- running -------------------------------- */

export interface WorkshopResult {
  ok: boolean;
  message: string;
}

/**
 * Advance the design by one honest step: her attempt, the correction that
 * applies what was taught, or the retention that applies it elsewhere.
 */
export function runWorkshopStep(projectId: string): WorkshopResult {
  const store = ProjectStore.getInstance();
  const project = store.get(projectId);
  if (!project) return { ok: false, message: "This project does not exist." };
  const state = workshopState(project);
  if (!state) return { ok: false, message: "This project has no design workshop." };
  if (!state.next) {
    return {
      ok: false,
      message: state.attempt.accepted
        ? "The accepted design stands. A new pass needs a new constraint recorded on the project."
        : "Nothing to run: the next step needs a lesson that has not been taught yet.",
    };
  }

  const passNumber = state.history.passes + 1;
  const taught = lessonsTaught();

  if (state.domain === "fashion") {
    const target = temperatureTarget(project);
    if (state.next.id === "attempt") {
      const design = designFashion({ stage: "attempt", version: 1, temperatureC: target.celsius });
      writePass(project, design, passNumber, "attempt", target.celsius);
      const blocking = failing(design.checks, true).length;
      return { ok: true, message: `Attempt recorded at ${target.celsius} °C: ${blocking} blocking contradiction(s) — not accepted.` };
    }
    if (state.next.id === "correct") {
      const before = designFashion({ stage: "attempt", version: 1, temperatureC: target.celsius });
      const design = designFashion({ stage: "corrected", version: 1, temperatureC: target.celsius });
      writePass(project, design, passNumber, "corrected", target.celsius, before);
      return { ok: true, message: "Correction recorded: three flaws cleared by computed remedies; the thread plan is still open." };
    }
    if (state.next.id === "retain") {
      if (!taught.includes("geometry-take-up")) {
        return { ok: false, message: "The take-up lesson has not been taught on any project yet." };
      }
      const design = designFashion({ stage: "retained", version: 1, temperatureC: target.celsius });
      writePass(project, design, passNumber, "retained", target.celsius);
      return { ok: true, message: `Take-up applied to the seam plan: ${design.quantities.find((q) => q.id === "q-thread")?.value} m of thread. The design is accepted.` };
    }
  }

  if (state.domain === "jewelry") {
    if (state.next.id === "attempt") {
      const design = designCopper({ stage: "attempt", version: 1 });
      writePass(project, design, passNumber, "attempt");
      const blocking = failing(design.checks, true).length;
      return { ok: true, message: `Attempt recorded: ${blocking} blocking contradiction(s) — not accepted.` };
    }
    if (state.next.id === "correct") {
      const before = designCopper({ stage: "attempt", version: 1 });
      const design = designCopper({ stage: "corrected", version: 1 });
      writePass(project, design, passNumber, "corrected", undefined, before);
      return { ok: true, message: `Correction recorded: ${design.checks.filter((check) => check.status === "pass").length}/${design.checks.length} checks pass.` };
    }
  }

  return { ok: false, message: "No step was run." };
}

/** Lesson text for a flaw, exposed for the panel. */
export function lessonFor(checkId: string): Lesson | null {
  return lessonForFlaw(checkId);
}

/** What the design says the next cut is, without changing anything. */
export function designNextAction(project: LeluProject): string | null {
  const state = workshopState(project);
  if (!state) return null;
  return state.attempt.construction[0] ?? null;
}

/** The cold-weather length the design would use for a target, for the panel. */
export function plannedLengthFor(temperatureC: number): number {
  return bodyLengthFor(temperatureC);
}
