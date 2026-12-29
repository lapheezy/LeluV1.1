/**
 * ==========================================================
 * LÉLU — CONCEPT MEMORY (H1.21E, WP01/WP02)
 *
 * What this is: the path by which an ordinary sentence teaches
 * her a term. Quotation marks are NOT required.
 *
 * Before this, a term survived only if it was written in double
 * quotes (LanguageObserver.extractLingo reads `"…"`), and even
 * then only the word was stored — `UserLingoEntry.meaning` was
 * never filled from "when I say X, I mean Y". She could learn a
 * word and still not know what it meant. H1.21D measured that:
 * `"gaffer-taped"` was stored with an empty meaning, `'duct-taped'`
 * was not stored at all, and a correction for "sick" was not
 * stored (`storedForSick: null`).
 *
 * This module stores MEANING, not exposure:
 *
 *   • a term can arrive from "I call … X", "the term X", or the
 *     meaning sentence itself;
 *   • a meaning arrives from "it means …", "X means …",
 *     "by X I mean …", "X refers to …";
 *   • a correction ("that's not accurate", "actually …") replaces
 *     the revised understanding and keeps the old one as history;
 *   • relations ("X is a kind of Y") are kept with the concept;
 *   • `exposures` counts how often the term was seen, and
 *     `confirmations` counts how often the user confirmed the
 *     understanding. Retrieval ranks by confirmation, never by
 *     exposure — repetition is not understanding.
 *
 * It is not a second brain. It stores concepts the user taught,
 * and MemoryBridge injects the relevant ones into the same turn
 * context that already carries recalled memory. The storage
 * surface is the existing MediatedStore (KvStore in the browser);
 * a different store can be injected so a separate process can be
 * tested without pretending that localStorage crosses processes.
 * ==========================================================
 */

import MediatedStore from "../persistence/MediatedStore";

export interface ConceptStore {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): boolean;
  remove(key: string): void;
}

export interface ConceptCorrection {
  from: string;
  to: string;
  at: number;
  /** "self-study": she found out herself that her earlier understanding was wrong. */
  by: "user" | "self-study";
}

/** One self-check: what she was asked, how it went, and what she got wrong. */
export interface ConceptCheck {
  at: number;
  asked: number;
  right: number;
  /** Times she declined to answer because her rule says it cannot be known that way. */
  heldBack: number;
  misses: string[];
}

export interface ConceptRelation {
  term: string;
  kind: "kind-of" | "part-of" | "related-to" | "contrasts-with";
  at: number;
}

export interface LearnedConcept {
  id: string;
  /** Normalized lookup key. */
  term: string;
  /** As the user first wrote it. */
  display: string;
  meaning: string;
  /** Where the meaning came from, verbatim. */
  meaningSource: string;
  conversationId: string | null;
  taughtAt: number;
  updatedAt: number;
  revision: number;
  /** Times the term was seen. Deliberately NOT used for ranking. */
  exposures: number;
  /** Times the user confirmed the understanding ("yes", "exactly"). */
  confirmations: number;
  corrections: ConceptCorrection[];
  relations: ConceptRelation[];
  /**
   * Absent for what the user taught. "self-study" marks what she learned on her own: it is hers to use,
   * and is never presented as something the user told her.
   */
  origin?: "self-study";
  /** The field a self-studied concept belongs to, e.g. "astrology". */
  field?: string;
  /** Results of testing herself on it, newest last. */
  checks?: ConceptCheck[];
}

export interface StudiedConceptInput {
  term: string;
  display: string;
  meaning: string;
  source: string;
  relations?: Array<Pick<ConceptRelation, "term" | "kind">>;
}

export interface BeliefCorrection {
  from: string;
  to: string;
  at: number;
  by: "user";
}

/**
 * A factual claim the user made, and any correction to it. The
 * correction experiment is about understanding, not vocabulary, so
 * the original claim must be retrievable as superseded — never
 * silently deleted, and never repeated as current.
 */
export interface LearnedBelief {
  id: string;
  subject: string;
  claim: string;
  conversationId: string | null;
  statedAt: number;
  updatedAt: number;
  status: "provisional" | "corrected";
  corrections: BeliefCorrection[];
}

interface ConceptState {
  version: 1;
  concepts: Record<string, LearnedConcept>;
  beliefs: Record<string, LearnedBelief>;
  /** The concept awaiting a meaning, per conversation. */
  pending: Record<string, string>;
  /** The belief a correction would revise, per conversation. */
  lastBelief: Record<string, string>;
  /** The concept last explained, per conversation, for confirmation. */
  lastExplained: Record<string, string>;
}

const KEY = "h1.21e.concepts.v1";
const MAX_CONCEPTS = 300;
const MAX_BELIEFS = 200;
const MAX_CHECKS = 12;

const STOP = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for", "with",
  "is", "are", "was", "were", "be", "been", "being", "it", "this", "that",
  "these", "those", "i", "we", "you", "your", "my", "our", "me", "us",
  "call", "called", "name", "named", "term", "word", "means", "mean",
  "process", "act", "practice", "idea", "thing", "when", "what", "why",
  "how", "not", "just", "what", "which", "who", "can", "could", "would",
]);

const TEACHING = /(?:^|[.!?]\s*)(?:i|we)\s+(?:call|name)\s+(.+?)[.!?]?$/i;
const MEANING =
  /(?:^|[.!?]\s*)(?:it|this|that|the term|the word)\s+(?:means|refers to|is defined as)\s+(.+?)[.!?]?$/i;
const MEANING_TERM =
  /(?:^|[.!?]\s*)["“']?(.+?)["”']?\s+(?:means|refers to|is defined as)\s+(.+?)[.!?]?$/i;
const BY_MEANING = /(?:^|[.!?]\s*)by\s+["“']?(.+?)["”']?\s+i\s+mean\s+(.+?)[.!?]?$/i;
const CORRECTION =
  /\b(?:that'?s (?:not (?:accurate|right|correct|true)|wrong|incorrect)|no,? (?:it'?s|it is) not|you got that wrong|that is not (?:accurate|right|correct))\b/i;
const CONFIRMATION = /^(?:yes|yeah|yep|exactly|that'?s right|that'?s correct|correct|right|precisely|you'?ve got it)\b/i;
const RELATION =
  /(?:^|[.!?]\s*)(.+?)\s+(?:is|are)\s+(?:a|an)?\s*(kind of|type of|part of|related to|the same as|the opposite of)\s+(.+?)[.!?]?$/i;
const UNIVERSAL = /\b(always|every|all|never)\b/i;

function normalize(text: string): string {
  return text.toLowerCase().replace(/[“”"']/g, "").replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
}

function contentWords(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((word) => word.length > 2 && !STOP.has(word));
}

/** The trailing words of a taught phrase, which are the term itself. */
export function termFromTeaching(remainder: string): string {
  let phrase = remainder.trim().replace(/[.!?,;:]+$/, "");
  phrase = phrase.replace(/^(?:it|this|that)\s+/i, "");
  // "the process of …" is a description of the term, not part of it. It must
  // be removed before the leading article, or the article goes first and this
  // no longer matches.
  phrase = phrase.replace(/^the (?:process|act|practice|idea) of\s+/i, "");
  phrase = phrase.replace(/^(?:a|an|the)\s+/i, "");
  const words = phrase.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length <= 2) return words.join(" ");
  // A term is short. The last two words are the term when the rest is a
  // description ("the process of remembering … contextual anchoring").
  return words.slice(-2).join(" ");
}

function isQuestion(text: string): boolean {
  return /\?\s*$/.test(text.trim());
}

export default class ConceptMemory {
  private static instance: ConceptMemory | null = null;

  private readonly store: ConceptStore;
  private state: ConceptState;

  private constructor(store: ConceptStore = MediatedStore.getInstance()) {
    this.store = store;
    const stored = store.get<Partial<ConceptState>>(KEY);
    this.state = {
      version: 1,
      concepts:
        stored?.version === 1 && stored.concepts && typeof stored.concepts === "object"
          ? (stored.concepts as Record<string, LearnedConcept>)
          : {},
      beliefs:
        stored?.version === 1 && stored.beliefs && typeof stored.beliefs === "object"
          ? (stored.beliefs as Record<string, LearnedBelief>)
          : {},
      pending:
        stored?.version === 1 && stored.pending && typeof stored.pending === "object"
          ? (stored.pending as Record<string, string>)
          : {},
      lastBelief:
        stored?.version === 1 && stored.lastBelief && typeof stored.lastBelief === "object"
          ? (stored.lastBelief as Record<string, string>)
          : {},
      lastExplained:
        stored?.version === 1 && stored.lastExplained && typeof stored.lastExplained === "object"
          ? (stored.lastExplained as Record<string, string>)
          : {},
    };
  }

  public static getInstance(): ConceptMemory {
    if (!ConceptMemory.instance) ConceptMemory.instance = new ConceptMemory();
    return ConceptMemory.instance;
  }

  /** A separate runtime (another process) over its own durable store. */
  public static create(store: ConceptStore): ConceptMemory {
    return new ConceptMemory(store);
  }

  public static resetForTests(): void {
    ConceptMemory.instance = null;
  }

  private persist(): void {
    const conceptIds = Object.keys(this.state.concepts);
    if (conceptIds.length > MAX_CONCEPTS) {
      for (const id of conceptIds
        // What she studied herself can be studied again; what the user taught cannot. Hers goes first.
        .sort((a, b) =>
          Number(this.state.concepts[b]!.origin === "self-study") - Number(this.state.concepts[a]!.origin === "self-study") ||
          this.state.concepts[a]!.updatedAt - this.state.concepts[b]!.updatedAt)
        .slice(0, conceptIds.length - MAX_CONCEPTS)) {
        delete this.state.concepts[id];
      }
    }
    const beliefIds = Object.keys(this.state.beliefs);
    if (beliefIds.length > MAX_BELIEFS) {
      for (const id of beliefIds
        .sort((a, b) => this.state.beliefs[a]!.updatedAt - this.state.beliefs[b]!.updatedAt)
        .slice(0, beliefIds.length - MAX_BELIEFS)) {
        delete this.state.beliefs[id];
      }
    }
    try {
      this.store.set(KEY, this.state);
    } catch {
      // A concept that cannot be stored must never break the turn.
    }
  }

  private key(term: string): string {
    return normalize(term).replace(/\s+/g, "-");
  }

  /** Every concept, newest revision first. For tests and diagnostics. */
  public all(): LearnedConcept[] {
    return Object.values(this.state.concepts).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /** Only what the user taught her: the concepts that may be called "you told me". */
  public taughtByUser(): LearnedConcept[] {
    return this.all().filter((concept) => concept.origin !== "self-study");
  }

  /* ------------------------------ self-study ------------------------------ */

  /** Studied concepts live under "field:term", a key no taught sentence can produce. */
  private studiedKey(field: string, term: string): string {
    return `${this.key(field)}:${this.key(term)}`;
  }

  public studied(field: string): LearnedConcept[] {
    return this.all().filter((concept) => concept.origin === "self-study" && concept.field === field);
  }

  public studiedConcept(field: string, term: string): LearnedConcept | null {
    return this.state.concepts[this.studiedKey(field, term)] ?? null;
  }

  /**
   * Record what one study session taught her, in one write. A meaning that differs from what she held is a
   * correction she made herself: the old one stays as history, exactly like a user's correction.
   */
  public study(field: string, inputs: StudiedConceptInput[], at = Date.now()): { added: string[]; revised: string[] } {
    const added: string[] = [];
    const revised: string[] = [];
    for (const input of inputs) {
      const id = this.studiedKey(field, input.term);
      const relations = (input.relations ?? []).map((relation) => ({ ...relation, at }));
      const existing = this.state.concepts[id];
      if (!existing) {
        this.state.concepts[id] = {
          id, term: normalize(input.term), display: input.display, meaning: input.meaning, meaningSource: input.source,
          conversationId: null, taughtAt: at, updatedAt: at, revision: 1, exposures: 1, confirmations: 0,
          corrections: [], relations, origin: "self-study", field, checks: [],
        };
        added.push(input.display);
        continue;
      }
      existing.exposures += 1;
      existing.updatedAt = at;
      if (existing.meaning !== input.meaning) {
        existing.corrections.push({ from: existing.meaning, to: input.meaning, at, by: "self-study" });
        existing.meaning = input.meaning;
        existing.meaningSource = input.source;
        existing.revision += 1;
        revised.push(input.display);
      }
      if (relations.length > 0) existing.relations = relations;
    }
    this.persist();
    return { added, revised };
  }

  /** Record how a self-check went. A clean check is the only thing that confirms a studied concept. */
  public recordCheck(field: string, term: string, check: ConceptCheck): void {
    const concept = this.state.concepts[this.studiedKey(field, term)];
    if (!concept) return;
    concept.checks = [...(concept.checks ?? []), check].slice(-MAX_CHECKS);
    if (check.misses.length === 0) concept.confirmations += 1;
    concept.updatedAt = check.at;
    this.persist();
  }

  public beliefs(): LearnedBelief[] {
    return Object.values(this.state.beliefs).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public getConcept(term: string): LearnedConcept | null {
    return this.state.concepts[this.key(term)] ?? null;
  }

  public getBelief(subject: string): LearnedBelief | null {
    return this.state.beliefs[this.key(subject)] ?? null;
  }

  /**
   * Read one completed exchange. The user's words only: her own reply must
   * never teach her a fact about the user.
   */
  public observeTurn(input: {
    prompt: string;
    conversationId?: string;
    at?: number;
  }): void {
    const prompt = (input.prompt ?? "").trim();
    if (!prompt) return;
    const at = input.at ?? Date.now();
    const conversationId = input.conversationId ?? null;
    const convKey = conversationId ?? "unscoped";
    let changed = false;

    // 1. A correction revises the last belief in this conversation.
    if (CORRECTION.test(prompt)) {
      const beliefId = this.state.lastBelief[convKey];
      const belief = beliefId ? this.state.beliefs[beliefId] : null;
      if (belief) {
        const revised = this.revisedStatement(prompt);
        if (revised) {
          belief.corrections.push({ from: belief.claim, to: revised, at, by: "user" });
          belief.status = "corrected";
          belief.updatedAt = at;
          changed = true;
        }
      }
      // A correction aimed at a concept's meaning revises that concept.
      const explainedId = this.state.lastExplained[convKey];
      const explained = explainedId ? this.state.concepts[explainedId] : null;
      if (explained && !belief) {
        const revised = this.revisedStatement(prompt);
        if (revised) {
          explained.corrections.push({ from: explained.meaning, to: revised, at, by: "user" });
          explained.meaning = revised;
          explained.meaningSource = prompt;
          explained.revision += 1;
          explained.updatedAt = at;
          changed = true;
        }
      }
    }

    // 2. A teaching sentence names a term even if no quotes surround it.
    const teaching = TEACHING.exec(prompt);
    if (teaching) {
      const term = termFromTeaching(teaching[1] ?? "");
      if (term && contentWords(term).length > 0) {
        const id = this.key(term);
        const existing = this.state.concepts[id];
        if (existing) {
          existing.exposures += 1;
          existing.updatedAt = at;
        } else {
          this.state.concepts[id] = {
            id,
            term: normalize(term),
            display: term,
            meaning: "",
            meaningSource: "",
            conversationId,
            taughtAt: at,
            updatedAt: at,
            revision: 0,
            exposures: 1,
            confirmations: 0,
            corrections: [],
            relations: [],
          };
        }
        this.state.pending[convKey] = id;
        changed = true;
      }
    }

    // 3. A meaning sentence attaches to the concept awaiting one.
    const pendingId = this.state.pending[convKey];
    const pending = pendingId ? this.state.concepts[pendingId] : null;
    if (pending) {
      const by = BY_MEANING.exec(prompt);
      const it = MEANING.exec(prompt);
      const explicit = MEANING_TERM.exec(prompt);
      let meaning: string | null = null;
      let source = prompt;
      if (by && normalize(by[1] ?? "") === pending.term) {
        meaning = (by[2] ?? "").trim();
      } else if (it) {
        meaning = (it[1] ?? "").trim();
      } else if (explicit && normalize(explicit[1] ?? "").includes(pending.term.split(" ")[0]!)) {
        meaning = (explicit[2] ?? "").trim();
      }
      if (meaning && meaning.length > 3) {
        pending.meaning = meaning;
        pending.meaningSource = source;
        pending.updatedAt = at;
        pending.revision += 1;
        pending.exposures += 1;
        this.state.lastExplained[convKey] = pending.id;
        delete this.state.pending[convKey];
        changed = true;
      }
    }

    // 4. A relation between two concepts.
    const relation = RELATION.exec(prompt);
    if (relation) {
      const left = this.state.concepts[this.key(termFromTeaching(relation[1] ?? ""))];
      const right = this.state.concepts[this.key(termFromTeaching(relation[3] ?? ""))];
      if (left && right && left.id !== right.id) {
        const kind =
          /kind of|type of/.test(relation[2] ?? "")
            ? "kind-of"
            : /part of/.test(relation[2] ?? "")
              ? "part-of"
              : /opposite of/.test(relation[2] ?? "")
                ? "contrasts-with"
                : "related-to";
        if (!left.relations.some((item) => item.term === right.term && item.kind === kind)) {
          left.relations.push({ term: right.term, kind, at });
          left.updatedAt = at;
          changed = true;
        }
      }
    }

    // 5. A universal factual claim. It becomes revisable, not permanent.
    if (!isQuestion(prompt) && UNIVERSAL.test(prompt) && !teaching && !CORRECTION.test(prompt)) {
      const subject = this.subjectOf(prompt);
      if (subject) {
        const id = this.key(subject);
        this.state.beliefs[id] = {
          id,
          subject,
          claim: prompt,
          conversationId,
          statedAt: at,
          updatedAt: at,
          status: "provisional",
          corrections: [],
        };
        this.state.lastBelief[convKey] = id;
        changed = true;
      }
    }

    // 6. Confirmation raises confidence; another exposure does not.
    if (CONFIRMATION.test(prompt)) {
      const explainedId = this.state.lastExplained[convKey];
      const explained = explainedId ? this.state.concepts[explainedId] : null;
      if (explained) {
        explained.confirmations += 1;
        explained.updatedAt = at;
        changed = true;
      }
      const beliefId = this.state.lastBelief[convKey];
      const belief = beliefId ? this.state.beliefs[beliefId] : null;
      if (belief && belief.status === "corrected") {
        belief.updatedAt = at;
        changed = true;
      }
    }

    if (changed) this.persist();
  }

  /**
   * The corrected statement is the user's own wording, with the correction
   * preamble removed. Never invented.
   */
  private revisedStatement(prompt: string): string | null {
    const withoutCue = prompt
      .replace(
        /^(?:that'?s (?:not (?:accurate|right|correct|true)|wrong|incorrect)|no,? (?:it'?s|it is) not|that is not (?:accurate|right|correct))\s*[.!?,-]*\s*/i,
        "",
      )
      .trim();
    return withoutCue.length > 8 ? withoutCue : null;
  }

  /** The thing a universal claim is about: the first content noun. */
  private subjectOf(prompt: string): string | null {
    const sentence = prompt.split(/[.!?]/)[0] ?? prompt;
    for (const word of sentence.split(/\s+/)) {
      const clean = word.replace(/[^A-Za-z-]/g, "");
      if (clean.length > 2 && !STOP.has(clean.toLowerCase())) return clean.toLowerCase();
    }
    return null;
  }

  /**
   * The concepts and corrected beliefs a turn needs, in the same shape as
   * recalled memory. Empty when nothing matches — she must not claim to know
   * a term she was never taught.
   */
  public briefingFor(query: string, limit = 3): string | null {
    const asked = new Set(contentWords(query));
    if (asked.size === 0) return null;

    const scored: Array<{ text: string; score: number; at: number }> = [];

    for (const concept of Object.values(this.state.concepts)) {
      // This block says "taught by the user". Self-studied concepts reach a turn through their own field's
      // context, so "house on fire" or "my dad has cancer" never pulls in astrology.
      if (!concept.meaning || concept.origin === "self-study") continue;
      const own = new Set([
        ...contentWords(concept.term),
        ...contentWords(concept.display),
        ...contentWords(concept.meaning).slice(0, 20),
      ]);
      let shared = 0;
      for (const word of asked) if (own.has(word)) shared += 1;
      if (shared === 0) continue;
      const score = shared / Math.max(1, Math.min(asked.size, 4)) + Math.min(0.2, concept.confirmations * 0.1);
      const lines = [`- “${concept.display}”: ${concept.meaning}`];
      if (concept.corrections.length > 0) {
        lines.push(`  The user corrected this ${concept.corrections.length} time(s); use the meaning above, not the earlier one.`);
      }
      if (concept.relations.length > 0) {
        lines.push(`  Related: ${concept.relations.map((relation) => `${relation.term} (${relation.kind})`).join("; ")}.`);
      }
      scored.push({ text: lines.join("\n"), score, at: concept.updatedAt });
    }

    for (const belief of Object.values(this.state.beliefs)) {
      const own = new Set([...contentWords(belief.subject), ...contentWords(belief.claim).slice(0, 20)]);
      let shared = 0;
      for (const word of asked) if (own.has(word)) shared += 1;
      if (shared === 0) continue;
      const lines = [`- ${belief.subject}: you first said “${belief.claim}”`];
      if (belief.status === "corrected") {
        for (const correction of belief.corrections) {
          lines.push(`  The user corrected that: ${correction.to}`);
        }
        lines.push("  Do not repeat the original claim as current understanding.");
      }
      scored.push({ text: lines.join("\n"), score: shared / Math.max(1, Math.min(asked.size, 4)), at: belief.updatedAt });
    }

    if (scored.length === 0) return null;
    const top = scored.sort((a, b) => b.score - a.score || b.at - a.at).slice(0, limit);
    return [
      "## What I Have Learned",
      "Taught by the user in an earlier exchange. Use it; do not ask the user to explain it again.",
      ...top.map((item) => item.text),
    ].join("\n");
  }

  /** Test seam: forget everything (the store is untouched only if it is external). */
  public reset(): void {
    this.state = { version: 1, concepts: {}, beliefs: {}, pending: {}, lastBelief: {}, lastExplained: {} };
    this.persist();
  }
}

export { ConceptMemory };
