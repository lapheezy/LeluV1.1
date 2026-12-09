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
import {
  designCopperSecond,
  designFashionSecond,
  evaluateFashionSecond,
  ENGINE_FINDINGS,
  FASHION_SECOND_DEFAULTS,
} from "./Second";
import { failing, type DesignAttempt, type Lesson } from "./WorkshopTypes";
import {
  renderDesign,
  renderRevision,
  visualPlan,
  visualPlanSummary,
  visualRevision,
  type DesignRender,
  type VisualRevision,
} from "./Visual";

/* --------------------------------- tags --------------------------------- */

const PASS = "Design pass · ";
const FLAW = "Flaw · ";
const LESSON = "Lesson · ";
const CORRECTION = "Correction · ";
const RETENTION = "Retention · ";
const IMPROVEMENT = "Improvement · ";
const APPLICATION = "Lesson applied · ";
const RENDER = "Render · ";
const VISUAL = "Visual revision · ";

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
  /** H1.33: passes of the second design (Mk 2), and how far they went. */
  mk2Passes: number;
  mk2Corrections: number;
  mk2Retentions: number;
  mk2Accepted: boolean;
  /** Engine revisions proposed and recorded by her, with the before/after evidence. */
  improvements: number;
  /** Lessons carried to a different design or discipline, with the new application. */
  applications: number;
}

export function workshopHistory(project: LeluProject): WorkshopHistory {
  let passes = 0;
  let corrections = 0;
  let retentions = 0;
  let acceptedPass = false;
  let recordedTemperature: number | null = null;
  let mk2Passes = 0;
  let mk2Corrections = 0;
  let mk2Retentions = 0;
  let mk2Accepted = false;
  let improvements = 0;
  let applications = 0;
  const lessons = new Set<string>();
  for (const item of project.items) {
    if (item.title.startsWith(PASS)) {
      passes += 1;
      /* Segments are exact: "not accepted" is not "accepted". */
      const segments = item.title.split(" · ");
      const accepted = segments.includes("accepted");
      if (accepted) acceptedPass = true;
      if (segments.includes("Mk 2")) {
        mk2Passes += 1;
        if (accepted) mk2Accepted = true;
        if (segments.includes("corrected")) mk2Corrections += 1;
        if (segments.includes("retained")) mk2Retentions += 1;
      }
      const match = /temp=(-?\d+)/.exec(item.text ?? "");
      if (match) recordedTemperature = Number(match[1]);
    } else if (item.title.startsWith(CORRECTION)) {
      corrections += 1;
    } else if (item.title.startsWith(RETENTION)) {
      retentions += 1;
    } else if (item.title.startsWith(LESSON)) {
      const id = item.title.slice(LESSON.length).split(" ")[0];
      if (id) lessons.add(id);
    } else if (item.title.startsWith(IMPROVEMENT)) {
      improvements += 1;
    } else if (item.title.startsWith(APPLICATION)) {
      applications += 1;
    }
  }
  return {
    passes,
    corrections,
    lessons: [...lessons],
    retentions,
    acceptedPass,
    recordedTemperature,
    mk2Passes,
    mk2Corrections,
    mk2Retentions,
    mk2Accepted,
    improvements,
    applications,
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

export type WorkshopActionId = "attempt" | "correct" | "retain" | "attempt2" | "improve" | "correct2" | "retain2" | "render" | "visualise";

export interface WorkshopAction {
  id: WorkshopActionId;
  label: string;
  detail: string;
}

export interface WorkshopState {
  domain: AtelierDomain;
  attempt: DesignAttempt;
  /** Earlier generations, kept so Mk 1 is never replaced by its successor. */
  earlier: DesignAttempt[];
  history: WorkshopHistory;
  next: WorkshopAction | null;
  /** What the engine cannot do yet, when a design pass has proved it. */
  engineFinding: { id: string; title: string; limitation: string; plan: string; verification: string } | null;
  /** Freebuff's explanation for each flaw that is still open. */
  coaching: Array<{ flawId: string; lesson: Lesson }>;
  /** A short reason the design is where it is. */
  note: string;
  /** H1.34: drawings recorded on the project for this exact pass. */
  visuals: RecordedVisual[];
  /** What the drawings themselves say should change, when they say anything. */
  revision: VisualRevision | null;
  /** The revision has been drawn and recorded, beside the accepted design. */
  revisionRecorded: boolean;
  /** Accepted and drawn: passing checks alone do not make a design visually complete. */
  visuallyComplete: boolean;
}

/** One drawing as it is stored on the project, tied to the pass it came from. */
export interface RecordedVisual {
  itemId: string;
  passKey: string;
  view: DesignRender["view"];
  viewLabel: string;
  variant: string;
  variantLabel: string;
  configuration: string;
  kind: DesignRender["kind"];
  svg: string;
  note: string;
  revision: string | null;
  /** The drawing's stable hash, so two versions are named by their own bytes. */
  hash: string;
  createdAt: number;
}

/** Identity of one pass, so a drawing can never attach itself to another design. */
export function passKey(design: DesignAttempt): string {
  return `${design.domain}-mk${design.version}-${design.stage}-gen${design.generation ?? 1}-rev${design.engineRevision ?? 0}`;
}

/** Every drawing recorded on the project, newest first; filtered to one pass when asked. */
export function workshopVisuals(project: LeluProject, key?: string): RecordedVisual[] {
  const found: RecordedVisual[] = [];
  for (const item of project.items) {
    if (item.kind !== "render" || !item.ref || item.meta?.source !== "design-render") continue;
    const stored = item.meta.passKey;
    if (typeof stored !== "string") continue;
    if (key && stored !== key) continue;
    found.push({
      itemId: item.id,
      passKey: stored,
      view: (item.meta.view as DesignRender["view"]) ?? "front",
      viewLabel: String(item.meta.viewLabel ?? "Front"),
      variant: String(item.meta.variant ?? "midnight"),
      variantLabel: String(item.meta.variantLabel ?? "Midnight"),
      configuration: String(item.meta.configuration ?? "shell"),
      kind: (item.meta.kind as DesignRender["kind"]) ?? "concept",
      svg: item.ref,
      note: item.text ?? "",
      revision: typeof item.meta.revision === "string" ? item.meta.revision : null,
      hash: typeof item.meta.hash === "string" ? item.meta.hash : "",
      createdAt: item.createdAt,
    });
  }
  return found.sort((a, b) => a.createdAt - b.createdAt);
}

function mk1Stage(history: WorkshopHistory): FashionStage {
  if (history.passes === 0 || history.corrections === 0) return "attempt";
  return history.retentions > 0 ? "retained" : "corrected";
}

function copperStage(history: WorkshopHistory): CopperStage {
  return history.passes === 0 || history.corrections === 0 ? "attempt" : "corrected";
}

/** The Mk 2 pass a project has reached, from its own record. */
function secondStage(history: WorkshopHistory): "attempt" | "corrected" | "retained" {
  if (history.mk2Retentions > 0) return "retained";
  return history.mk2Corrections > 0 ? "corrected" : "attempt";
}

/**
 * The revision the Mk 2 numbers are computed with.
 *
 * Revision 2 exists only after the improvement is recorded, and the Mk 2
 * attempt keeps the revision it was recorded with: an accepted pass is
 * never recomputed under a newer model and shown as if it had passed then.
 */
function secondRevision(history: WorkshopHistory): 1 | 2 {
  return history.mk2Corrections > 0 || history.mk2Retentions > 0 ? 2 : 1;
}

/**
 * What the project has drawn for this exact pass, and what the drawings say.
 *
 * A drawing is recorded against a pass key, so a later design never inherits
 * an earlier design's pictures. `visuallyComplete` needs both an accepted
 * design and its drawings: passing maths is not evidence that anything was
 * ever seen.
 */
function visualState(project: LeluProject, design: DesignAttempt) {
  const key = passKey(design);
  const visuals = workshopVisuals(project, key);
  const revision = design.accepted ? visualRevision(design) : null;
  const revisionRecorded = project.items.some((item) => item.title.startsWith(VISUAL) && item.meta?.passKey === key);
  return {
    visuals,
    revision,
    revisionRecorded,
    visuallyComplete: design.accepted && visuals.length >= visualPlan(design).views.length && (!revision || revisionRecorded),
  };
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
  const secondStarted = history.mk2Passes > 0;

  if (domain === "fashion") {
    const target = temperatureTarget(project);
    const mk1 = designFashion({ stage: mk1Stage(history), version: 1, temperatureC: target.celsius });
    const second = secondStarted
      ? designFashionSecond({ stage: secondStage(history), version: 2, revision: secondRevision(history), temperatureC: target.celsius })
      : null;
    const attempt = second ?? mk1;
    const blocking = failing(attempt.checks, true);
    const engineGap = secondStarted ? second?.checks.find((check) => check.id === "f2-edge-finish" && check.status === "fail") : undefined;
    let next: WorkshopAction | null = null;
    if (!secondStarted) {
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
      } else {
        next = {
          id: "attempt2",
          label: "Develop the second design",
          detail: "A different configuration on the same 30 mm interface, built from the recorded lessons — not Mk 1 renamed.",
        };
      }
    } else if (history.improvements === 0) {
      next = {
        id: "improve",
        label: "Improve the engine where it cannot price this design",
        detail: engineGap?.detail ?? "The Mk 2 attempt exposed a limit in the design engine.",
      };
    } else if (history.mk2Corrections === 0) {
      next = { id: "correct2", label: "Correct the second design", detail: `${blocking.length} blocking contradiction(s) open; the engine revision is recorded.` };
    } else if (history.mk2Retentions === 0) {
      next = {
        id: "retain2",
        label: "Carry the take-up principle to the tape and thread",
        detail: "The tape on an armhole follows the curve, not the chord — the copper lesson on a consumable that did not exist in Mk 1.",
      };
    }
    const visual = visualState(project, attempt);
    if (!next && attempt.accepted) {
      if (visual.visuals.length === 0) {
        next = {
          id: "render",
          label: "Render the design",
          detail: `${visualPlan(attempt).views.length} views drawn from this record's own numbers — front, back, side, detail, and the configurations.`,
        };
      } else if (visual.revision && !visual.revisionRecorded) {
        next = { id: "visualise", label: "Inspect the drawings and revise", detail: `${visual.revision.title}. ${visual.revision.change}` };
      }
    }
    return {
      ...visual,
      domain,
      attempt,
      earlier: second ? [mk1] : [],
      history,
      next,
      engineFinding: engineGap ? ENGINE_FINDINGS["f-edge-finish"] : null,
      coaching: blocking.map((check) => ({ flawId: `flaw-${check.id}`, lesson: lessonForFlaw(check.id) })).filter((entry): entry is { flawId: string; lesson: Lesson } => Boolean(entry.lesson)),
      note:
        !secondStarted
          ? history.passes === 0
            ? "No design pass recorded yet. The atelier's knowledge is unchanged; this pass is hers."
            : history.acceptedPass
              ? "Mk 1 is accepted. A second design is a new configuration, not the same numbers under a new name."
              : "Attempt recorded and rejected by its own checks. No correction has been applied yet."
          : history.mk2Accepted
            ? "Mk 2 accepted. Mk 1's passes and this one stay on the project side by side."
            : "Mk 2 in progress. Its passes are separate from Mk 1's and are never merged into them.",
    };
  }

  const mk1 = designCopper({ stage: copperStage(history), version: 1 });
  const second = secondStarted ? designCopperSecond({ stage: secondStage(history), version: 2 }) : null;
  const attempt = second ?? mk1;
  const blocking = failing(attempt.checks, true);
  let next: WorkshopAction | null = null;
  if (!secondStarted) {
    if (history.passes === 0) {
      next = { id: "attempt", label: "Attempt the design", detail: "Independent pass on the copper cuff." };
    } else if (history.corrections === 0) {
      next = { id: "correct", label: "Take the lesson and correct it", detail: `${blocking.length} blocking contradiction(s) open. Freebuff's explanation is shown with each flaw.` };
    } else {
      next = {
        id: "attempt2",
        label: "Develop the second design",
        detail: "A different piece: no band, no rivets — a wrapped oval on a coiled bail and a braided collar.",
      };
    }
  } else if (history.mk2Corrections === 0) {
    next = { id: "correct2", label: "Correct the second design", detail: `${blocking.length} blocking contradiction(s) open on the pendant.` };
  } else if (history.mk2Retentions === 0) {
    next = {
      id: "retain2",
      label: "Carry the take-up principle to the braid",
      detail: "A braid is a path: three strands over one length take more wire than the collar's chord.",
    };
  }
  const visual = visualState(project, attempt);
  if (!next && attempt.accepted) {
    if (visual.visuals.length === 0) {
      next = {
        id: "render",
        label: "Render the piece",
        detail: `${visualPlan(attempt).views.length} views drawn from this record's own numbers — front, side, bail top, bezel detail and the faceted variant.`,
      };
    } else if (visual.revision && !visual.revisionRecorded) {
      next = { id: "visualise", label: "Inspect the drawings and revise", detail: `${visual.revision.title}. ${visual.revision.change}` };
    }
  }
  return {
    ...visual,
    domain,
    attempt,
    earlier: second ? [mk1] : [],
    history,
    next,
    engineFinding: null,
    coaching: blocking.map((check) => ({ flawId: `flaw-${check.id}`, lesson: lessonForFlaw(check.id) })).filter((entry): entry is { flawId: string; lesson: Lesson } => Boolean(entry.lesson)),
    note:
      !secondStarted
        ? history.passes === 0
          ? "No design pass recorded yet. The atelier's wirework knowledge is the starting point, not the answer."
          : history.acceptedPass
            ? "Mk 1 accepted. The second piece is a different geometry and a different join."
            : "Attempt recorded and rejected by its own checks. No correction has been applied yet."
        : history.mk2Accepted
          ? "Mk 2 accepted. The cuff and the pendant keep separate passes and separate numbers."
          : "Mk 2 in progress: a new geometry, judged by its own checks.",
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
    case "f2-thread-reserve":
    case "f2-tape-reserve":
    case "j2-collar-takeup":
      return LESSONS["geometry-take-up"] ?? null;
    case "f2-armhole-match":
      return LESSONS["edge-length-matching"] ?? null;
    case "f2-capelet-interface":
      return LESSONS["layer-clearance"] ?? null;
    case "j2-bail-bore":
      return LESSONS["material-clearance"] ?? null;
    case "j2-joint-wraps":
      return LESSONS["joint-wall"] ?? null;
    default:
      return null;
  }
}

/* -------------------------------- writing -------------------------------- */

function summaryText(design: DesignAttempt, temperature?: number): string {
  const passed = design.checks.filter((check) => check.status === "pass").length;
  const blocking = failing(design.checks, true).length;
  const key = design.domain === "fashion" && design.generation === 2
    ? [
        `shell fabric ${design.quantities.find((q) => q.id === "q2-shell-fabric")?.value ?? 0} m`,
        `total mass ${design.quantities.find((q) => q.id === "q2-total-weight")?.value ?? 0} g`,
        `tape ${design.quantities.find((q) => q.id === "q2-tape")?.value ?? 0} m`,
        `thread ${design.quantities.find((q) => q.id === "q2-thread")?.value ?? 0} m`,
      ]
    : design.domain === "fashion"
    ? [
        `shell fabric ${design.quantities.find((q) => q.id === "q-shell-fabric")?.value ?? 0} m`,
        `total mass ${design.quantities.find((q) => q.id === "q-total-weight")?.value ?? 0} g`,
        `thread ${design.quantities.find((q) => q.id === "q-thread")?.value ?? 0} m`,
      ]
    : design.generation === 2
    ? [
        `collar wire ${design.quantities.find((q) => q.id === "q2-collar-wire")?.value ?? 0} m`,
        `mass ${design.quantities.find((q) => q.id === "q2-total-mass")?.value ?? 0} g`,
        `bail bore ${design.quantities.find((q) => q.id === "q2-bail-bore")?.value ?? 0} mm`,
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
  retention?: { title: string; text: string },
): void {
  const store = ProjectStore.getInstance();
  const acceptedLabel = design.accepted ? "accepted" : "not accepted";
  const revision = design.generation === 2 && design.engineRevision ? ` · rev ${design.engineRevision}` : "";
  store.addNote(
    project.id,
    `${PASS}${passNumber} · ${design.domain} · ${stageLabel} · ${acceptedLabel} · Mk ${design.version}${revision}`,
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
      const note =
        retention ?? {
          title: "geometry-take-up → seam thread plan",
          text: `Thread plan multiplied by 2 threads × 1.08 stitch take-up × 1.15 waste = ${design.quantities.find((q) => q.id === "q-thread")?.value} m. No further instruction was given; the same principle was applied to a different design.`,
        };
      store.addNote(project.id, `${RETENTION}${note.title}`, note.text);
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

  /* ------------------------- visual representation ------------------------- */

  if (state.next.id === "render" || state.next.id === "visualise") {
    const design = state.attempt;
    const key = passKey(design);

    if (state.next.id === "render") {
      const renders = renderDesign(design);
      if (renders.length === 0) return { ok: false, message: "The renderer produced no geometry for this design; nothing was recorded." };
      for (const render of renders) {
        store.addItem(project.id, {
          kind: "render",
          title: `${RENDER}${design.title} · ${render.viewLabel} · ${render.variantLabel}`,
          ref: render.svg,
          text: `${render.note} ${render.geometry.map((entry) => `${entry.label} ${entry.value} ${entry.unit}`).join(" · ")}`,
          meta: {
            source: "design-render",
            passKey: key,
            view: render.view,
            viewLabel: render.viewLabel,
            variant: render.variant,
            variantLabel: render.variantLabel,
            configuration: render.configuration,
            kind: render.kind,
            hash: render.hash,
          },
        });
      }
      const first = renders[0];
      store.addNote(
        project.id,
        `${RENDER}${design.title} · ${renders.length} views`,
        [
          `${visualPlanSummary(design)} drawn from this pass (${key}).`,
          `Geometry: ${first ? first.geometry.map((entry) => `${entry.label} ${entry.value} ${entry.unit} [${entry.source}]`).join("; ") : "none"}.`,
          `Every view is vector geometry computed from the design record. No image model was used, and no photograph or stock image is shown as a render.`,
        ].join("\n"),
      );
      return { ok: true, message: `Recorded ${renders.length} drawings for ${design.title}: ${renders.map((render) => render.viewLabel).join(", ")}.` };
    }

    const revision = visualRevision(design);
    if (!revision) {
      return { ok: false, message: "The drawings show no proportional conflict that a revision would fix; nothing was drawn." };
    }
    const revised = renderRevision(design, revision).filter((render) => render.note.includes("Revision:"));
    for (const render of revised) {
      store.addItem(project.id, {
        kind: "render",
        title: `${VISUAL}${design.title} · ${render.viewLabel} · revised`,
        ref: render.svg,
        text: `${render.note} ${revision.evidence}`,
        meta: {
          source: "design-render",
          passKey: key,
          view: render.view,
          viewLabel: render.viewLabel,
          variant: render.variant,
          variantLabel: render.variantLabel,
          configuration: render.configuration,
          kind: render.kind,
          hash: render.hash,
          revision: revision.id,
        },
      });
    }
    store.addNote(
      project.id,
      `${VISUAL}${revision.title}`,
      [
        `Observation: ${revision.observation}`,
        `Evidence: ${revision.evidence}`,
        `Change: ${revision.change}`,
        `Cost: ${revision.cost}`,
        `Drawn: ${revised.map((render) => render.viewLabel).join(", ")}. The earlier drawings stay on the project unchanged; this revision is drawn beside them.`,
        `Ownership: the drawings are generated by the project's own renderer from its design record; the renderer code was written by Freebuff and is classified guided.`,
      ].join("\n\n"),
    );
    return { ok: true, message: `Visual revision recorded: ${revision.title}. ${revised.length} revised drawing(s) kept beside the originals.` };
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

    /* ------------------------- second generation ------------------------- */

    if (state.next.id === "attempt2") {
      const design = designFashionSecond({ stage: "attempt", version: 2, revision: 1, temperatureC: target.celsius });
      writePass(project, design, passNumber, "attempt", target.celsius);
      const blocking = failing(design.checks, true).length;
      return { ok: true, message: `Mk 2 attempt recorded at ${target.celsius} °C: ${blocking} blocking contradiction(s), including the engine's missing edge-finish model — not accepted.` };
    }

    if (state.next.id === "improve") {
      const before = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 1, curveTakeUp: false });
      const after = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 2, curveTakeUp: false });
      const beforeCheck = before.checks.find((check) => check.id === "f2-edge-finish");
      const afterCheck = after.checks.find((check) => check.id === "f2-edge-finish");
      if (beforeCheck?.status !== "fail" || afterCheck?.status !== "pass") {
        return { ok: false, message: "The engine revision changes nothing on identical parameters; nothing was recorded." };
      }
      const finding = ENGINE_FINDINGS["f-edge-finish"];
      store.addNote(
        project.id,
        `${IMPROVEMENT}f-edge-finish — the engine can price a bound edge`,
        [
          `Limitation: ${finding.limitation}`,
          `Evidence at revision 1: ${beforeCheck.detail}`,
          `Plan: ${finding.plan}`,
          `After revision 2: ${afterCheck.detail}`,
          `Verification: identical parameters, two revisions — revision 1 fails f2-edge-finish, revision 2 passes. ${finding.verification}`,
          `Ownership: the limitation was found by this project's own pass and the before/after run is its evidence; the code change was written by Freebuff and is classified guided.`,
        ].join("\n\n"),
      );
      return { ok: true, message: `Engine revision 2 recorded: ${afterCheck.detail}. Revision 1 failed on the same parameters.` };
    }

    if (state.next.id === "correct2") {
      const before = designFashionSecond({ stage: "attempt", version: 2, revision: 2, temperatureC: target.celsius });
      const design = designFashionSecond({ stage: "corrected", version: 2, revision: 2, temperatureC: target.celsius });
      writePass(project, design, passNumber, "corrected", target.celsius, before);
      const blocking = failing(design.checks, true).length;
      const open = design.checks.filter((check) => check.status === "fail").length;
      return { ok: true, message: `Mk 2 correction recorded: ${design.checks.length - open}/${design.checks.length} checks pass, ${blocking} blocking open — the tape and thread plans still need the principle.` };
    }

    if (state.next.id === "retain2") {
      if (!taught.includes("geometry-take-up")) {
        return { ok: false, message: "The take-up lesson has not been taught on any project yet." };
      }
      const design = designFashionSecond({ stage: "retained", version: 2, revision: 2, temperatureC: target.celsius });
      const tape = design.quantities.find((quantity) => quantity.id === "q2-tape")?.value ?? 0;
      const required = design.quantities.find((quantity) => quantity.id === "q2-tape-required")?.value ?? 0;
      const thread = design.quantities.find((quantity) => quantity.id === "q2-thread")?.value ?? 0;
      const armhole = design.quantities.find((quantity) => quantity.id === "q2-armhole-arc")?.value ?? 0;
      writePass(project, design, passNumber, "retained", target.celsius, undefined, {
        title: "geometry-take-up → binding tape on a curve",
        text: `The armhole edge is ${armhole} mm on its arc; tape crossing it at R ${Math.round((armhole * armhole) / (8 * 50) + 25)} mm is (R + 10)/R longer than the edge. Tape plan ${tape} m against ${required} m required; thread plan ${thread} m at 2 × 1.08 × 1.15. The principle was learned on the copper weave; a bound edge is a consumable Mk 1 never had.`,
      });
      store.addNote(
        project.id,
        `${APPLICATION}geometry-take-up → binding tape and seam thread on Mk 2`,
        `Same principle, two new consumables: tape on a curve, and thread on a seam. No new instruction was given; the check f2-tape-reserve is the test.`,
      );
      return { ok: true, message: `Mk 2 accepted: ${design.checks.filter((check) => check.status === "pass").length}/${design.checks.length}. Tape ${tape} m, thread ${thread} m.` };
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
    if (state.next.id === "attempt2") {
      const design = designCopperSecond({ stage: "attempt", version: 2 });
      writePass(project, design, passNumber, "attempt");
      const blocking = failing(design.checks, true).length;
      return { ok: true, message: `Mk 2 attempt recorded: ${design.checks.length - design.checks.filter((check) => check.status === "fail").length}/${design.checks.length} checks pass, ${blocking} blocking — not accepted.` };
    }
    if (state.next.id === "correct2") {
      const before = designCopperSecond({ stage: "attempt", version: 2 });
      const design = designCopperSecond({ stage: "corrected", version: 2 });
      writePass(project, design, passNumber, "corrected", undefined, before);
      const blocking = failing(design.checks, true).length;
      return { ok: true, message: `Mk 2 correction recorded: ${blocking} blocking open — the collar wire is still planned as a chord.` };
    }
    if (state.next.id === "retain2") {
      if (!taught.includes("geometry-take-up")) {
        return { ok: false, message: "The take-up lesson has not been taught on any project yet." };
      }
      const design = designCopperSecond({ stage: "retained", version: 2 });
      const wire = design.quantities.find((quantity) => quantity.id === "q2-collar-wire")?.value ?? 0;
      const required = design.quantities.find((quantity) => quantity.id === "q2-collar-required")?.value ?? 0;
      writePass(project, design, passNumber, "retained", undefined, undefined, {
        title: "geometry-take-up → braided collar wire",
        text: `Three strands over a ${design.quantities.find((quantity) => quantity.id === "q2-collar-length")?.value ?? 0} mm collar travel 1.35 × their chord. Wire plan ${wire} m against ${required} m required. The principle was learned on the woven cuff; a braid is a new path, not the old weave.`,
      });
      store.addNote(
        project.id,
        `${APPLICATION}geometry-take-up → braided collar on Mk 2`,
        `Same principle, a different path: a three-strand braid, not a band weave. The check j2-collar-takeup is the test; the plan was 1.45 m before the transfer.`,
      );
      return { ok: true, message: `Mk 2 accepted: ${design.checks.filter((check) => check.status === "pass").length}/${design.checks.length}. Collar wire ${wire} m.` };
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
