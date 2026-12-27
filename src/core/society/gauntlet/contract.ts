/**
 * LÉLU SOCIETY — THE ENGINEERING GAUNTLET: WHAT A CHALLENGE IS
 *
 * A challenge is a bounded engineering problem set against the real
 * repository. Agents of the society solve it in their own branch; an
 * outside reviewer decides whether it passes. Nothing here lets the
 * society accept its own work.
 */

export interface ChallengeSpec {
  id: string;
  /** 1 (understanding) to 6 (self-engineering). */
  level: number;
  title: string;
  /** "report" writes a document, "code" changes the source, "proposal" suggests further challenges. */
  kind: "report" | "code" | "proposal";
  objective: string;
  initialState: string;
  expectedOutcome: string;
  /** Capabilities the work calls for, for people reading the queue. */
  capabilities: string[];
  constraints: string[];
  /** Challenges that must have been accepted first. */
  needs: string[];
  /** Exact files or directories (ending in /) that may be written. */
  writes: string[];
  /** Where to start reading. */
  startAt: string[];
  /** Existing tests that must stay green. */
  regression: string[];
  /** The reviewer's own test. Agents see what it reports, never its source. */
  acceptance: string | null;
  /** What has to be seen on screen before a reviewer may accept it. */
  visual: string[];
  /** Source features the change may use although they are normally refused. */
  mayUse?: string[];
  budget: { turns: number; minutes: number; attempts: number };
  /** 1 is done before 2, and so on; without one it is 5. More important work is not held up by what is already going on. */
  priority?: number;
  /** Who set it: "Claude", or the key of the agent that proposed it. */
  setBy: string;
}

export type ChallengeStatus =
  | "locked" // something it needs has not been accepted yet
  | "proposed" // an agent's own idea, waiting for a reviewer to authorise it
  | "ready"
  | "working"
  | "submitted" // waiting for the reviewer
  | "accepted"
  | "failed"; // out of attempts

export interface Contribution {
  at: number;
  agent: string;
  role: "lead" | "investigation" | "implementation" | "governance" | "inspection" | "diagnosis";
  text: string;
  workId: string;
}

export interface ChallengeCheck {
  name: string;
  ok: boolean;
  detail: string;
  ms: number;
}

export interface ChallengeReview {
  at: number;
  by: string;
  verdict: "accepted" | "returned" | "failed" | "authorised";
  notes: string;
  /** 0 to 3 on the questions of the mission, each with its reason in the notes. */
  scores?: Record<string, number>;
  commit?: string;
}

export interface ChallengeRecord {
  id: string;
  spec: ChallengeSpec;
  status: ChallengeStatus;
  attempt: number;
  /** Model turns spent in this attempt, and in all of them. */
  turns: number;
  totalTurns: number;
  calls: number;
  tokens: number;
  /** Turns per provider and model that answered. */
  models: Record<string, number>;
  startedAt: number | null;
  /** Time spent in turns and checks, not waiting. */
  activeMs: number;
  updatedAt: number;
  base: string | null;
  branch: string | null;
  commits: string[];
  files: string[];
  brief: string | null;
  summary: string | null;
  checks: ChallengeCheck[];
  contributions: Contribution[];
  reviews: ChallengeReview[];
  /** One per failed attempt: what went wrong, and what to do differently. */
  diagnoses: Array<{ at: number; attempt: number; by: string; text: string }>;
}

export interface TurnResult {
  ok: boolean;
  /** Provider and model that answered, or "" when nothing did. */
  by: string;
  calls: number;
  tokens: number;
  ms: number;
  /** One line per thing that was done. */
  did: string[];
  /** Set when the agent says this phase is finished. */
  finished: string | null;
  /** The models are all resting: come back after this long. */
  waitMs?: number;
  error?: string;
}

export type ChallengePhase = "investigate" | "build" | "diagnose";

/** One challenge as it is kept in the repository, so that a new server continues instead of starting over. */
export interface SavedChallenge {
  savedAt: number;
  record: Omit<ChallengeRecord, "spec">;
  /** The best version of the unfinished files, by path. Empty once accepted: then they are in the project. */
  work: Record<string, string>;
  /** Every turn of every attempt, by attempt. */
  transcripts: Record<string, unknown[]>;
}

/** The host side of the gauntlet: working copies, models and checks. */
export interface ChallengePort {
  available(): { ok: boolean; reason: string };
  /** True while the strongest writer has used up its day: the last attempts then wait for it. */
  weakened?(): boolean;
  specs(): ChallengeSpec[];
  /** What the repository remembers of a challenge from another server. */
  saved(id: string): SavedChallenge["record"] | null;
  /** Create or reopen the working copy of this attempt. Safe to call again after a crash. */
  open(spec: ChallengeSpec, attempt: number, notes: string): Promise<{ base: string; branch: string }>;
  turn(spec: ChallengeSpec, attempt: number, phase: ChallengePhase, context: { agent: string; brief: string; lessons: string[]; turnsLeft: number }, signal: AbortSignal): Promise<TurnResult>;
  /** Files changed so far in this attempt. */
  changed(spec: ChallengeSpec, attempt: number): Promise<string[]>;
  /** Is the change inside its bounds? */
  govern(spec: ChallengeSpec, attempt: number): Promise<ChallengeCheck[]>;
  /** Run every gate from a clean process, whatever the implementer claims. */
  inspect(spec: ChallengeSpec, attempt: number, signal: AbortSignal): Promise<ChallengeCheck[]>;
  commit(spec: ChallengeSpec, attempt: number, by: { name: string; key: string }, summary: string, models: string[]): Promise<{ sha: string; files: string[] }>;
  /** New challenges an agent wrote down during a "proposal" challenge. */
  proposals(spec: ChallengeSpec, attempt: number, by: string): Promise<ChallengeSpec[]>;
  transcript(id: string, attempt: number): unknown[];
}
