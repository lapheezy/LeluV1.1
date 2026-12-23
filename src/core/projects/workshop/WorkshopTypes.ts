/**
 * ==========================================================
 * LÉLU — DESIGN WORKSHOP TYPES
 *
 * H1.29 gave Fashion and Jewelry a direction and a cursor over
 * authored construction knowledge. That is knowledge retrieval, not
 * design: the answer existed before the project was opened.
 *
 * H1.32 needs the other thing. A design in this file is a set of
 * PARAMETERS that produce quantities the project did not have before:
 * panel areas, fabric consumption, wire length, mass, seam lengths,
 * comfort estimates. Every one of them carries its basis — `assumed`
 * for an input the workshop chose, `derived` for a value computed
 * from those inputs — so an estimate can never be read as a
 * measurement.
 *
 * The same file carries the checks. A check is a claim with numbers
 * in it: two edges that must be equal, a liner that must be smaller
 * than its shell, a rivet hole that must leave a wall. `blocks` says
 * whether the design may be accepted while that check fails, so a
 * plausible-sounding design with a real contradiction cannot pass as
 * successful.
 * ==========================================================
 */

export type Classification = "independent" | "guided" | "retained" | "unproven" | "failed";

export type Basis = "assumed" | "derived";

/** One number the design rests on or produces, with its formula. */
export interface Quantity {
  id: string;
  label: string;
  value: number;
  unit: string;
  basis: Basis;
  formula: string;
  note?: string;
}

export interface DesignCheck {
  id: string;
  /** What is being checked. */
  claim: string;
  status: "pass" | "fail";
  /** The numbers behind the verdict. */
  detail: string;
  /** A failing blocking check stops acceptance. A failing minor one is stated. */
  blocks: boolean;
}

export interface DesignComponent {
  id: string;
  name: string;
  role: string;
  material: string;
  size: string;
}

export interface Flaw {
  id: string;
  title: string;
  evidence: string;
  checkId: string;
}

export interface RemedyOption {
  id: string;
  label: string;
  /** The check this remedy is meant to clear. */
  target: string;
  /** What the remedy changes, in millimetres or grams. */
  change: string;
  accepted: boolean;
  /** Why it was accepted or rejected — with the check and the number. */
  why: string;
  addedMassG: number;
}

export interface Configuration {
  id: string;
  name: string;
  parts: string[];
  /** Comfort estimate from the stated clo model; null when it does not apply. */
  comfortC: number | null;
  note: string;
}

export interface FailurePoint {
  id: string;
  risk: string;
  likelihood: "high" | "medium" | "low";
  mitigation: string;
}

/** A lesson Freebuff taught, and the general principle it carries. */
export interface Lesson {
  id: string;
  title: string;
  /** The general rule, not the answer for one design. */
  principle: string;
  /** Why it is true, with the algebra. */
  derivation: string;
  /** Which design the lesson was learned on. */
  learnedOn: string;
  /** Designs the principle transfers to, without further instruction. */
  transfersTo: string;
}

export interface DesignAttempt {
  domain: "fashion" | "jewelry";
  /** Which turn of the design this is: 1 is the independent attempt. */
  stage: number;
  /** Mk number: increments when a previous design was accepted. */
  version: number;
  /** Which generation of the workshop's model produced it (H1.33). */
  generation?: 1 | 2;
  /** The engine revision the numbers were computed with, when recorded. */
  engineRevision?: number;
  classification: Classification;
  title: string;
  premise: string;
  lessonsApplied: string[];
  components: DesignComponent[];
  quantities: Quantity[];
  checks: DesignCheck[];
  flaws: Flaw[];
  remedies: RemedyOption[];
  chosenRemedy: string | null;
  configurations: Configuration[];
  construction: string[];
  failurePoints: FailurePoint[];
  accepted: boolean;
}

/* ------------------------------- helpers ------------------------------- */

export const mm = (value: number): number => Math.round(value * 10) / 10;

export const grams = (value: number): number => Math.round(value * 10) / 10;

export const celsius = (value: number): number => Math.round(value * 10) / 10;

/** Failing checks, blocking first. */
export function failing(checks: DesignCheck[], blockingOnly = false): DesignCheck[] {
  return checks.filter((check) => check.status === "fail" && (!blockingOnly || check.blocks));
}

export function accepted(checks: DesignCheck[]): boolean {
  return failing(checks).length === 0;
}

/** A design object is accepted only when nothing fails, blocking or not. */
export function finish<T extends DesignAttempt>(attempt: T): T {
  return { ...attempt, accepted: accepted(attempt.checks) };
}
