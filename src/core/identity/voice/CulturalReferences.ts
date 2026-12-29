/**
 * ==========================================================
 * LÉLU — CULTURAL REFERENCES
 *
 * A small, checked table of lines people actually quote, with
 * the work each one comes from. It exists because H1.21D found
 * a real gap: she understood the force of "an offer they can't
 * refuse" and never named The Godfather.
 *
 * Two rules travel with it:
 *   • a source she knows is named ONCE, in passing, then she
 *     answers the actual problem — no plot, no trivia;
 *   • a source she does not know is never invented. That rule
 *     lives in LELU_VOICE_CONTRACT because it must hold for
 *     every quote, not only the ones in this table.
 *
 * The table is knowledge, not a canned reply. It never contains
 * a sentence for her to say.
 * ==========================================================
 */

export type ReferenceKind = "film" | "television" | "advertising" | "maxim";

export interface CulturalReference {
  id: string;
  kind: ReferenceKind;
  /** The work, with its year where the year is certain. */
  source: string;
  /** What the line is usually doing when someone reuses it. */
  use: string;
  patterns: readonly RegExp[];
}

export const CULTURAL_REFERENCES: readonly CulturalReference[] = [
  {
    id: "godfather-offer",
    kind: "film",
    source: "The Godfather (1972)",
    use: "a hard negotiation, or pressure dressed as a favour",
    patterns: [
      /\boffer (?:that |which )?(?:they|he|she|you|we|i) (?:can't|cannot|can’t) refuse\b/i,
      /\ban offer (?:that |which )?(?:they|he|she|you|we|i) (?:can't|cannot|can’t) refuse\b/i,
    ],
  },
  {
    id: "winter-is-coming",
    kind: "television",
    source: "Game of Thrones",
    use: "something hard and inevitable that is always approaching",
    patterns: [/\bwinter is coming\b/i],
  },
  {
    id: "just-do-it",
    kind: "advertising",
    source: "Nike's 1988 advertising campaign",
    use: "a call to stop deliberating and act",
    patterns: [/\bjust do it\b/i],
  },
  {
    id: "customer-always-right",
    kind: "maxim",
    source: "a retail maxim (often credited to Harry Gordon Selfridge), not a film or a show",
    use: "a service rule quoted to justify almost anything",
    patterns: [/\bthe customer is always right\b/i],
  },
  {
    id: "endgame-now",
    kind: "film",
    source: "Avengers: Infinity War (2018)",
    use: "the final stretch, when the outcome is decided",
    patterns: [/\b(?:we'?re|we are|this is) (?:in )?the endgame now\b/i],
  },
  {
    id: "may-the-force",
    kind: "film",
    source: "Star Wars (1977)",
    use: "good luck, said as a shared ritual",
    patterns: [/\bmay the force be with you\b/i],
  },
  {
    id: "ill-be-back",
    kind: "film",
    source: "The Terminator (1984)",
    use: "a flat promise to return",
    patterns: [/\bi'?ll be back\b/i],
  },
  {
    id: "one-does-not-simply",
    kind: "film",
    source: "The Lord of the Rings: The Fellowship of the Ring (2001)",
    use: "mock gravity about a task that is not simple",
    patterns: [/\bone does not simply\b/i],
  },
  {
    id: "red-pill",
    kind: "film",
    source: "The Matrix (1999)",
    use: "an uncomfortable truth offered as a choice",
    patterns: [/\bred pill\b/i],
  },
  {
    id: "king-of-the-world",
    kind: "film",
    source: "Titanic (1997)",
    use: "a peak moment, often said before a fall",
    patterns: [/\bking of the world\b/i],
  },
];

export interface ReferenceMatch {
  reference: CulturalReference;
  /** The words in the message that matched. */
  matched: string;
}

/** Every known reference in the message, in table order, without duplicates. */
export function identifyReferences(text: string): ReferenceMatch[] {
  if (!text) return [];
  const found: ReferenceMatch[] = [];
  for (const reference of CULTURAL_REFERENCES) {
    for (const pattern of reference.patterns) {
      const match = pattern.exec(text);
      if (match) {
        found.push({ reference, matched: match[0] });
        break;
      }
    }
  }
  return found;
}

/**
 * Does the message present a line as a quote from a film or a show?
 * This is a cue, not a claim: it decides whether the directive
 * repeats the no-invention rule for THIS turn.
 */
export function looksLikeQuotedSource(text: string): boolean {
  if (!text) return false;
  return (
    /\b(?:like|as) (?:they|he|she|someone) said in (?:that|this|the) (?:movie|film|show|series)\b/i.test(text) ||
    /\b(?:that|this) (?:movie|film|show|series|scene)\b[^.!?]{0,40}\b(?:where|with)\b/i.test(text) ||
    /\byou know the one\b/i.test(text) ||
    /\bfrom that (?:movie|film|show)\b/i.test(text)
  );
}

/**
 * The per-turn directive lines. Empty when the message carries no
 * reference and no quote cue, so ordinary turns stay uncluttered.
 */
export function referenceDirective(text: string): string {
  const matches = identifyReferences(text);
  const quoted = looksLikeQuotedSource(text);
  if (matches.length === 0 && !quoted) return "";

  const lines: string[] = ["## REFERENCE IN THIS TURN"];
  for (const { reference, matched } of matches) {
    lines.push(
      `- "${matched}" comes from ${reference.source}. It is usually used for ${reference.use}. Name the source once, in passing, then answer the actual problem. Do not explain the plot and do not deliver trivia.`,
    );
  }
  if (quoted) {
    lines.push(
      "- They are presenting a line as a quote from a film or a show. If you know the work, name it once. If you do not, say plainly that you do not know that one. Never invent a title, a scene, a character or an actor to cover the gap.",
    );
  }
  return lines.join("\n");
}
