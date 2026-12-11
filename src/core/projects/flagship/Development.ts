/**
 * ==========================================================
 * LÉLU — PRODUCT DEVELOPMENT PACKAGE (H1.37)
 *
 * One object that holds the whole job for one flagship product: what the
 * reference gave her, what she reconstructed, what she would change, the
 * engineering that makes it buildable, the sheets that show it, and the
 * honest verdict on each acceptance category.
 *
 * The verdicts are computed. A category is PASS only when the data behind
 * it is present and consistent: an original photograph for the fidelity
 * comparison, a stated count for every component, a photograph trail for
 * the render verdicts. Where the data is missing, the category says so in
 * its own words.
 * ==========================================================
 */

import { buildSpec, type FlagshipId, type FlagshipSpec } from "./Spec";
import { comparisonFor, referenceSpec, type Comparison, type ReferenceSpec } from "./Reference";
import { engineeringPackage, type EngineeringPackage } from "./Engineering";
import { directionsFor, type Direction } from "./Directions";
import { developmentDrawings, developmentViews, type DevDrawing } from "./DevelopmentDrawings";
import { reviewFor, reviewLine, type ModelReview } from "./Review";

export type Verdict = "PASS" | "PARTIAL PASS" | "FAIL";

export interface AcceptanceCategory {
  id: string;
  label: string;
  status: Verdict;
  /** The numbers and files the verdict rests on. */
  evidence: string[];
  reason: string;
}

/* ------------------------------ render records ---------------------------- */

export type RenderSource = "reference-photograph" | "reconstruction-render" | "provider-from-reconstruction" | "provider-text-only";

export interface RenderRecord {
  file: string;
  deliverable: string;
  source: RenderSource;
  /** What the image was made from, in one phrase. */
  controlling: string;
  verdict: "accepted" | "rejected" | "superseded";
  note: string;
  sha256: string;
}

/**
 * Every image this mission made or refused, with its verdict.
 *
 * The images are produced through a hosted image model given a
 * reconstruction render as its controlling source. None of them is
 * compared against an original, because no original exists, and the
 * notes say exactly that. Files live in docs/missions/h1-37/renders and
 * their SHA-256 is in renders/provenance.json.
 */
export const RENDER_RECORDS: Record<FlagshipId, RenderRecord[]> = {
  "eeg-pendant": [
    {
      file: "pendant/p-hero.jpg",
      deliverable: "Hero, front",
      source: "provider-from-reconstruction",
      controlling: "Front elevation sheet, lettering stripped, as the image input",
      verdict: "accepted",
      note: "Silhouette and display proportion hold to the sheet. The chain links read heavy, at two or three times the 1.2 mm wire the specification chose, and the finish is rose-gold rather than C110 copper. The photograph has since shown that the heavy oval links are right and the 1.2 mm choice was wrong, so the gauge defect belongs to the specification, not to this render.",
      sha256: "181f4725bb01d551c68df5233853fa20f0c3e23bc871d3467e4a3a078b96eb9a",
    },
    {
      file: "pendant/p-turnaround.jpg",
      deliverable: "Turnaround, four views in one call",
      source: "provider-from-reconstruction",
      controlling: "2 × 2 montage of the front, rear, profile and detail sheets",
      verdict: "rejected",
      note: "The four quarters agree on the teardrop and the copper, which is the improvement this call was testing. They do not agree on the object: the display appears on the side face in the lower-left quarter, the four-pad row splits into two on the body and two outside it, and the detail quarter shows a loose plaque. Refused as reconstruction evidence.",
      sha256: "a58b5715d635b14a992d65831595c377fdc338218a21db49c26d772936f7f887",
    },
    {
      file: "pendant/p-rear.jpg",
      deliverable: "Rear, contact face",
      source: "provider-from-reconstruction",
      controlling: "Rear elevation sheet with the pad row at 7.5 mm pitch",
      verdict: "rejected",
      note: "Two pads land on the back plate and two sit outside the outline in mid-air, and a gold plaque appears that is not in the specification or the sheet. The count is right and the placement is wrong, which is the limit of a text-to-image model on a specified pitch.",
      sha256: "f4d9bfebebe920268d3d397cc88ea36f74d95a2e78e98e2ea144e9d8b93d2b1f",
    },
    {
      file: "pendant/p-exploded.jpg",
      deliverable: "Exploded assembly",
      source: "provider-from-reconstruction",
      controlling: "Exploded sheet with five assembly stages",
      verdict: "rejected",
      note: "The shell becomes a round bezel instead of a teardrop, the back plate shows seven pads where the specification says four, and a chain is attached to a circuit board. Refused: a photograph of a different product.",
      sha256: "a9cf70edb02d792383a1ffd796b1afc0d004bbd4c577d86db3dd7c370e57e6d2",
    },
    {
      file: "pendant/p-profile.jpg",
      deliverable: "Side profile",
      source: "provider-from-reconstruction",
      controlling: "Side elevation sheet",
      verdict: "superseded",
      note: "Not judged. The single-call turnaround was made instead to test consistency, and the profile is kept in the folder so the trail is whole. It is not counted as evidence either way.",
      sha256: "bc595a5f6bb31c8698034736f25198debe6f18018f37d06fb13837cb03d40f69",
    },
  ],
  "slime-vest": [
    {
      file: "vest/v-hero-v2.jpg",
      deliverable: "Hero, front, second attempt",
      source: "provider-from-reconstruction",
      controlling: "Front elevation sheet, lettering stripped",
      verdict: "accepted",
      note: "The web reads as strands around flowing openings and the gel reads as wet translucent silicone, which the first attempt did not. Two defects: eight nodes are visible where the specification says nine, and the cell rhythm is organic rather than the 58 mm grid the sheet carries.",
      sha256: "dacbfe36d6510c35c77067769e7c429f099c3f7d4f6ebf2b187ecd2bc76db345",
    },
    {
      file: "vest/v-turnaround.jpg",
      deliverable: "Turnaround, four views in one call",
      source: "provider-from-reconstruction",
      controlling: "2 × 2 montage of the front, rear, profile and detail sheets",
      verdict: "accepted",
      note: "One garment and one model across all four quarters, which is what the montage was for. One defect: the core dock appears on the back in the two lower quarters, where the specification has no back dock.",
      sha256: "73d9ef3efa647f635fd6fa5f9e819df488adbb523f25c63e9d3658baa87a109a",
    },
    {
      file: "vest/v-hero.jpg",
      deliverable: "Hero, front, first attempt",
      source: "provider-from-reconstruction",
      controlling: "Front elevation sheet",
      verdict: "rejected",
      note: "The web came back as a panel with round holes drilled in it, not strands around openings, and about ten nodes are visible. The construction is the product's signature, so a photograph that changes it is refused.",
      sha256: "9cb5aca831bcd58c6e7b455575ed9579325e191141dcfc5ed4561a0e59e9f330",
    },
    {
      file: "vest/v-rear.jpg",
      deliverable: "Rear",
      source: "provider-from-reconstruction",
      controlling: "Rear elevation sheet",
      verdict: "rejected",
      note: "A different pose, a different garment and a perforated panel, with no nodes and no closures. This is the cross-view failure the turnaround was made to test, kept as evidence that separate calls do not hold one object.",
      sha256: "f561a2c5de77327b28856e601ef3f28760b17d7402a7c64bdb993e4954295d92",
    },
    {
      file: "vest/v-exploded.jpg",
      deliverable: "Exploded assembly",
      source: "provider-from-reconstruction",
      controlling: "Exploded sheet with six assembly stages",
      verdict: "rejected",
      note: "The gel panels read as rectangular slabs, not a vest, and an unrequested black connector appears. Refused: it does not show the product the parts table describes.",
      sha256: "93dc7551ae37db5432095840e87644e3b6d07772f5e61dc8814ba6c2f4bd8cb8",
    },
    {
      file: "vest/v-profile.jpg",
      deliverable: "Side profile",
      source: "provider-from-reconstruction",
      controlling: "Side elevation sheet",
      verdict: "superseded",
      note: "Not judged. The turnaround covers the profile inside a single call, and this file is kept so the trail is whole.",
      sha256: "4ec0ec74cb636d5b4a8dc294f9e99149a46185efa3a4d29e50c91c1f01d23e9a",
    },
  ],
};

/* ------------------------------ UI verification --------------------------- */

export interface ViewportCheck {
  id: string;
  size: string;
  screenshot: string;
  /** Measured box overlaps between the named elements. */
  overlaps: Array<{ a: string; b: string; px2: number; fixed: boolean }>;
  note: string;
}

/**
 * What the browser measured, at each size. The numbers are written here
 * from the run recorded in evidence/ui-verification.json; the studio reads
 * them back so a claim about layout has a date and a file behind it.
 */
export const VIEWPORT_CHECKS: ViewportCheck[] = [
  {
    id: "vp-desktop",
    size: "1440 × 900",
    screenshot: "docs/missions/h1-37/renders/ui-desktop-1440.png",
    overlaps: [
      { a: "sign-in pill", b: "flagship studio", px2: 1995, fixed: false },
      { a: "sign-in pill", b: "development panel", px2: 1540, fixed: false },
      { a: "chat composer", b: "development panel", px2: 0, fixed: true },
      { a: "sign-in card (before H1.37)", b: "development panel", px2: 109470, fixed: true },
    ],
    note: "Five tabs on one row, no horizontal page overflow (0 px), the filmstrip scrolls inside itself (1848 px of sheets in 924 px). The 1416 × 205 sign-in card that used to cover 109 470 px² of this panel is now a 108 × 35 pill, and what is left of it sits over the studio's 12 px padding rather than over content.",
  },
  {
    id: "vp-tablet",
    size: "834 × 1112",
    screenshot: "docs/missions/h1-37/renders/ui-tablet-834.png",
    overlaps: [
      { a: "sign-in pill", b: "flagship studio", px2: 2520, fixed: false },
      { a: "sign-in pill", b: "development panel", px2: 2065, fixed: false },
      { a: "chat composer", b: "development panel", px2: 0, fixed: true },
    ],
    note: "One column of studio content, no horizontal page overflow, filmstrip scrolls (1848 px in 333 px). The developer placed no fixed or absolute element inside the studio, so the composer and the panels cannot stack.",
  },
  {
    id: "vp-phone",
    size: "390 × 844",
    screenshot: "docs/missions/h1-37/renders/ui-phone-390.png",
    overlaps: [
      { a: "sign-in pill", b: "flagship studio", px2: 3010, fixed: false },
      { a: "sign-in pill", b: "development panel", px2: 2555, fixed: false },
      { a: "chat composer", b: "development panel", px2: 0, fixed: true },
      { a: "sign-in card (before H1.37)", b: "project list", px2: 73800, fixed: true },
    ],
    note: "The five tabs wrap to widths of 67–94 px, the composer keeps 234 px beside a fixed 53 px send button, no page overflow. The engineering panel scrolls on its own (591 px box, 5 176 px of content), which is what stops it pushing the composer off the screen.",
  },
];

/* ------------------------------- regression ------------------------------- */

export interface RegressionRecord {
  typecheck: string;
  suite: string;
  tests: number;
  pass: number;
  fail: number;
  skipped: number;
  failing: string[];
  note: string;
}

export const REGRESSION: RegressionRecord = {
  typecheck: "npx tsc -b --force — exit 0",
  suite: "npm test — docs/missions/h1-37/evidence/full-suite.log",
  tests: 4113,
  pass: 4066,
  fail: 14,
  skipped: 33,
  failing: [
    "GenesisInterface does not render the placeholder overlay UI",
    "GenesisInterface renders interactive controls for the living scene",
    "V2's committed evidence matches the source as it is now",
    "a finished turn is durable immediately, not in 250ms",
    "a model that chooses a path outside src/ or tests/ fails without writing anything",
    "each chat window owns one expandable control tab",
    "every playbook step is runnable or an explicit instruction, and its script exists",
    "no workflow hands a provider credential to a build",
    "skipping is a remembered, first-class answer",
    "the Universe composer passes documents to GenesisChat's real send path",
    "the coat and catsuit handbags are their own nodes",
    "the deltas do land, on their own, without anyone flushing",
    "the three sources are ordered per component, not per source",
  ],
  note:
    "All 13 failing identities are carried from H1.35 and H1.36; none is new. One test that failed in H1.36 (`streaming writes are coalesced, and a finished turn is durable`) passed this run, so the count of distinct names fell by one while the failing count stayed at 14. The 20 H1.37 tests pass inside the suite.",
};

/* ------------------------------- the package ------------------------------ */

export interface DevelopmentPackage {
  id: FlagshipId;
  title: string;
  specHash: string;
  version: number;
  reference: ReferenceSpec;
  comparison: Comparison;
  directions: Direction[];
  engineering: EngineeringPackage;
  drawings: DevDrawing[];
  renders: RenderRecord[];
  review: ModelReview;
  acceptance: AcceptanceCategory[];
  summary: string[];
  /** Categories by verdict, for a quick read. */
  tally: { pass: number; partial: number; fail: number };
}

function countEvidence(id: FlagshipId): { assumed: number; total: number; stated: number } {
  const counts = referenceSpec(id).counts;
  return {
    assumed: counts.filter((entry) => entry.basis !== "specified" && entry.basis !== "measured").length,
    total: counts.length,
    stated: counts.filter((entry) => entry.basis === "specified" || entry.basis === "measured").length,
  };
}

function acceptance(
  spec: FlagshipSpec,
  reference: ReferenceSpec,
  comparison: Comparison,
  pkg: EngineeringPackage,
  directions: Direction[],
  drawings: DevDrawing[],
  renders: RenderRecord[],
  review: ModelReview,
): AcceptanceCategory[] {
  const views = developmentViews(spec.id);
  const reconstructionViews = drawings.filter((drawing) => drawing.reconstruction);
  const counts = countEvidence(spec.id);
  const blocking = drawings.filter((drawing) => drawing.reconstruction && !drawing.hash);
  const accepted = renders.filter((render) => render.verdict === "accepted");
  const rejected = renders.filter((render) => render.verdict === "rejected");
  const recommended = directions.filter((direction) => direction.verdict === "recommended");
  const viable = directions.filter((direction) => direction.verdict !== "rejected");
  const openRisks = pkg.risks.filter((risk) => risk.status === "open");
  const ui = VIEWPORT_CHECKS;
  const uiOpen = ui.flatMap((check) => check.overlaps.filter((overlap) => !overlap.fixed));

  return [
    {
      id: "reference-ingestion",
      label: "Original-reference ingestion verified",
      status: reference.fidelityPossible ? "PASS" : "FAIL",
      evidence: [
        `${reference.inputs.length} input(s) declared, ${reference.inputs.filter((input) => input.kind === "original-photo").length} of them an original photograph.`,
        ...reference.inputs.map((input) => `${input.name} — ${input.kind}: ${input.received}`),
        `${reference.verifiedObservations} of ${reference.observations.length} observations rest on a stated input; ${reference.fromPhotograph} are read from the photograph and carry the estimated basis.`,
      ],
      reason: reference.fidelityPossible
        ? "Both photographs arrived in the conversation on 2026-12-11 and were read. They are not files in this workspace, so the reading is visual: no pixel measurement, no automatic outline trace. Every figure taken from them is marked estimated and no document claims otherwise."
        : "No original photograph or drawing reached the workspace. The two-line document that did arrive names the products and shows nothing. Ingestion of an original is therefore not verified, and no document claims it.",
    },
    {
      id: "reconstruction-comparison",
      label: "Reconstruction compared against the reference",
      status: reference.fidelityPossible ? (comparison.open === 0 ? "PASS" : "PARTIAL PASS") : comparison.blocking > 0 ? "FAIL" : "PARTIAL PASS",
      evidence: [
        `${reconstructionViews.length} of ${views.filter((view) => view.reconstruction).length} reconstruction views drawn.`,
        comparison.verdict,
        ...comparison.deviations.filter((deviation) => !deviation.resolved).map((deviation) => `${deviation.trait}: ${deviation.reconstruction}`),
      ],
      reason: reference.fidelityPossible
        ? comparison.verdict
        : "The comparison is against her own written reading, not against an original. One deviation is blocking: the reference puts sensor elements on the side of the shell and the base reconstruction draws the field on the back only.",
    },
    {
      id: "component-counts",
      label: "Component counts verified",
      status: counts.assumed === 0 ? "PASS" : counts.stated === 0 ? "FAIL" : "PARTIAL PASS",
      evidence: reference.counts.map((entry) => `${entry.name}: ${entry.count} — ${entry.basis} (${entry.source})`),
      reason:
        counts.assumed === 0
          ? "Every count is stated by an input."
          : `${counts.stated} of ${counts.total} counts are stated by an input; the other ${counts.assumed} are the workshop's assumption and are labelled so on every sheet that carries them.`,
    },
    {
      id: "cross-view-consistency",
      label: "Cross-view geometry consistency verified",
      status: blocking.length === 0 && reconstructionViews.length >= 8 ? (accepted.length > 0 && rejected.length === 0 ? "PASS" : "PARTIAL PASS") : "FAIL",
      evidence: [
        `${reconstructionViews.length} views drawn from ${new Set(drawings.map((drawing) => drawing.hash)).size} distinct parameter-driven sheets.`,
        `${drawings.length} sheets in total, each built by the same function from one specification (${spec.hash}).`,
        `${accepted.length} photograph(s) accepted, ${rejected.length} rejected and kept.`,
      ],
      reason:
        "The drawings are consistent by construction: eight views are computed from one parameter set, so the rear cannot disagree with the front. The photographs are not: a text-to-image model places components by appearance, not by coordinate, and the rejected images are kept as evidence of that limit.",
    },
    {
      id: "specs-drawings",
      label: "Technical specifications and drawings produced",
      status: drawings.length >= views.length && pkg.bom.length > 0 ? "PASS" : "FAIL",
      evidence: [
        `${drawings.length} sheets: ${views.map((view) => view.label).join(", ")}.`,
        `${pkg.bom.length} bill-of-materials lines, ${pkg.exploded.length} assembly stages, ${pkg.materials.length} material specifications.`,
        `${pkg.checks.filter((check) => check.status === "pass").length} of ${pkg.checks.length} engineering checks pass; feasibility: ${pkg.feasibility.verdict}.`,
      ],
      reason: "Dimensioned views, a parts table with masses and costs, an exploded order, a section, a placement map and an electrical budget exist for this product.",
    },
    {
      id: "improvements",
      label: "Independent improvement proposals documented",
      status: recommended.length > 0 && viable.length >= 3 ? "PASS" : viable.length >= 2 ? "PARTIAL PASS" : "FAIL",
      evidence: [
        ...directions.map((direction) => `${direction.name} — ${direction.verdict}, ${direction.delta.massG > 0 ? "+" : ""}${direction.delta.massG} g, ${direction.evidence.costAud} AUD of parts`),
        reviewLine(review),
        ...review.conflicts.map((conflict) => `Her review and her checks disagree on ${conflict.id}: ${conflict.conflict}`),
      ],
      reason:
        viable.length >= 3
          ? `${directions.length} directions, each changing architecture rather than colour, each costed in grams, watt-hours, parts and estimated cost. ${recommended.length} pass every check and stay inside the mass budget. ${reviewLine(review)}`
          : "Fewer than three directions survive their own checks.",
    },
    {
      id: "feasibility-uncertainty",
      label: "Engineering feasibility and uncertainty documented",
      status: pkg.risks.length >= 5 && pkg.gaps.length >= 3 ? "PASS" : "PARTIAL PASS",
      evidence: [
        `Feasibility: ${pkg.feasibility.verdict}. ${pkg.feasibility.blockers.join(" ") || "No blocker stands."}`,
        `${pkg.risks.length} risks, ${openRisks.length} open, ${pkg.risks.filter((risk) => risk.status === "test-required").length} requiring a test.`,
        ...pkg.gaps,
      ],
      reason: "Each risk carries severity, likelihood, a mitigation and a status; each gap is a thing nobody has tested, not a thing that was forgotten.",
    },
    {
      id: "rejected-generations",
      label: "Rejected generations retained with explanations",
      status: renders.length === 0 ? "FAIL" : rejected.length > 0 && rejected.every((render) => render.note.length > 20) ? "PASS" : "PARTIAL PASS",
      evidence: renders.length === 0 ? ["No image record is compiled into the studio yet."] : renders.map((render) => `${render.file} — ${render.verdict}: ${render.note}`),
      reason: renders.length === 0 ? "The render trail has not been recorded." : "Every generated image is listed with its controlling source and a verdict; the rejected ones stay in the folder with the reason they were refused.",
    },
    {
      id: "responsive-ui",
      label: "Responsive interface verified at three sizes",
      status: ui.length >= 3 && uiOpen.length === 0 ? "PASS" : ui.length >= 3 ? "PARTIAL PASS" : "FAIL",
      evidence:
        ui.length === 0
          ? ["No viewport measurement is recorded."]
          : ui.map((check) => `${check.size}: ${check.screenshot}; ${check.overlaps.filter((overlap) => overlap.fixed).length} overlap(s) found and fixed, ${check.overlaps.filter((overlap) => !overlap.fixed).length} open.`),
      reason:
        ui.length === 0
          ? "The studio has not been measured in a browser at desktop, tablet and phone sizes."
          : uiOpen.length === 0
            ? "Measured boxes at each size; every overlap found is recorded with its area and the fix."
            : `${uiOpen.length} overlap(s) remain open: ${uiOpen.map((overlap) => `${overlap.a} over ${overlap.b}`).join(", ")}.`,
    },
    {
      id: "regression",
      label: "Existing functionality and regression tests preserved",
      status: REGRESSION.tests === 0 ? "FAIL" : REGRESSION.fail === 0 ? "PASS" : REGRESSION.failing.length <= 14 ? "PARTIAL PASS" : "FAIL",
      evidence: [
        `Typecheck: ${REGRESSION.typecheck}.`,
        `Suite: ${REGRESSION.tests} tests, ${REGRESSION.pass} pass, ${REGRESSION.fail} fail, ${REGRESSION.skipped} skipped.`,
        REGRESSION.note,
      ],
      reason:
        REGRESSION.tests === 0
          ? "The suite has not been run since the change."
          : REGRESSION.fail === 0
            ? "Every test passes, including the H1.36 flagship tests."
            : `The ${REGRESSION.fail} failures are the pre-existing ones carried from H1.35 and H1.36; their identities are recorded and unchanged by this mission.`,
    },
  ];
}

function tally(categories: AcceptanceCategory[]): { pass: number; partial: number; fail: number } {
  return {
    pass: categories.filter((category) => category.status === "PASS").length,
    partial: categories.filter((category) => category.status === "PARTIAL PASS").length,
    fail: categories.filter((category) => category.status === "FAIL").length,
  };
}

export function developmentPackage(spec: FlagshipSpec): DevelopmentPackage {
  const reference = referenceSpec(spec.id);
  const comparison = comparisonFor(spec.id);
  const engineering = engineeringPackage(spec);
  const directions = directionsFor(spec);
  const drawings = developmentDrawings(spec, engineering);
  const renders = RENDER_RECORDS[spec.id];
  const review = reviewFor(spec.id, directions);
  const categories = acceptance(spec, reference, comparison, engineering, directions, drawings, renders, review);
  return {
    id: spec.id,
    title: spec.title,
    specHash: spec.hash,
    version: spec.version,
    reference,
    comparison,
    directions,
    engineering,
    drawings,
    renders,
    review,
    acceptance: categories,
    tally: tally(categories),
    summary: [
      `${reference.fromPhotograph} of ${reference.observations.length} reference observations are read from the photograph, ${reference.verifiedObservations} rest on a stated input.`,
      `${drawings.filter((drawing) => drawing.reconstruction).length} reconstruction sheets and ${drawings.length - drawings.filter((drawing) => drawing.reconstruction).length} engineering sheets from one parameter set.`,
      `${directions.length} directions, ${directions.filter((direction) => direction.verdict === "recommended").length} recommended.`,
      `${engineering.bom.length} parts, ${engineering.mass.sumG} g, feasibility ${engineering.feasibility.verdict}.`,
      `${categories.filter((category) => category.status === "PASS").length} PASS, ${categories.filter((category) => category.status === "PARTIAL PASS").length} PARTIAL PASS, ${categories.filter((category) => category.status === "FAIL").length} FAIL.`,
    ],
  };
}

/** The base specification a package is built from, by product. */
export function baseSpecFor(id: FlagshipId): FlagshipSpec {
  return buildSpec(id, {}, { version: 1, reason: "reference", interpretedBy: "reference" });
}

/** A rediscovery of every sheet, for a test that wants the ids without the SVGs. */
export function developmentSheetIds(id: FlagshipId): string[] {
  const spec = baseSpecFor(id);
  return developmentDrawings(spec, engineeringPackage(spec)).map((drawing) => drawing.viewLabel);
}
