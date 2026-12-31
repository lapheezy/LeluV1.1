/**
 * ==========================================================
 * LÉLU
 * PATTERN MEMORY
 * ==========================================================
 */

import type ResponsePattern
  from "./ResponsePattern";

import { CATEGORY_RECALL_SYNONYMS, normalizeMemoryType }
  from "./ResponsePattern";

import IndexedDBStore
  from "../core/memory/IndexedDBStore";

import {
  isEligible,
  type MemoryScopeContext,
} from "../core/memory/MemorySovereignty";

import DeletionGuard
  from "../core/memory/DeletionGuard";

import DeletionLedger
  from "../core/memory/DeletionLedger";

import type {
  MemoryRecord,
} from "../core/memory/MemoryStore";

/**
 * Word-boundary containment — NOT the same as `haystack.includes(needle)`.
 * A plain substring check lets a short common word falsely match inside
 * an unrelated compound word (e.g. the query word "track" substring-
 * matches inside a stored "garden-tracking", which after punctuation
 * stripping becomes "gardentracking" — a completely unrelated request
 * like a bug report would then get "matched" against a stale identity/
 * project memory and answered from it instead of ever reaching the
 * resolver that should actually handle it). `\b` treats the hyphen (and
 * any other non-word character) as a real boundary, so "track" no
 * longer matches inside "gardentracking" or "tracking".
 */
function wordBoundaryIncludes(haystack: string, needle: string): boolean {
  if (needle.length === 0) return false;
  return new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(haystack);
}

/**
 * How many scored matches one recall may return. Comfortably larger than
 * anything the model is shown (MemorySynthesizer caps at 6-14), so
 * ranking and de-duplication downstream still have room to work.
 */
const RECALL_WORKING_SET = 50;

export default class PatternMemory {


  private readonly patterns =
    new Map<string, ResponsePattern>();


  private readonly store =
    new IndexedDBStore();


  private initialized =
    false;

  private initializingPromise: Promise<void> | null = null;





  public async initialize(): Promise<void> {
    if (this.initialized) return;
    if (!this.initializingPromise) {
      this.initializingPromise = this.loadInitial().finally(() => {
        this.initializingPromise = null;
      });
    }
    await this.initializingPromise;
  }

  private async loadInitial():
    Promise<void> {


    if (
      this.initialized
    ) {

      return;

    }



    const memories =
      await this.store.all(

        "user",

      );



    for (

      const memory of memories

    ) {


      const metadata =
        memory.metadata ?? {};



      const pattern:
        ResponsePattern =
      {

        id:
          memory.id,


        category:

          metadata.category ??

          "general",


        prompt:

          metadata.prompt ??

          memory.title,


        response:

          memory.content,


        intent:

          metadata.intent ??

          "general",


                // A hydrated snapshot's tags are not guaranteed to be an array;
        // readers call .join() on this field, so a string here used to be a
        // TypeError rather than a memory.
        keywords:
          Array.isArray(memory.tags)
            ? memory.tags.filter((tag): tag is string => typeof tag === "string")
            : [],


        context:

          metadata.context ??

          {},


        importance:

          memory.importance ?? 0.3,


        confidence:

          metadata.confidence ??

          0.5,


        // A hydrated snapshot can name a layer the type never had (a scope
        // word, or a legacy label). Normalising here keeps every reader of
        // this store from having to defend itself against it.
        memoryType:

          normalizeMemoryType(metadata.memoryType, metadata.category),


        successfulUses:
          1,


        failedUses:
          0,


        createdAt:
          memory.created,


        updatedAt:
          memory.updated,

      };



      this.patterns.set(

        pattern.id,

        pattern,

      );

    }



    this.initialized =
      true;

  }





  public async add(

    pattern:
      ResponsePattern,

  ):
    Promise<void> {


    await this.initialize();


    // DELETION IS STICKY FOR MACHINE-WRITTEN MEMORY (M22.6, WP05.4).
    //
    // Background learning, self-study and system notes read context that was
    // already scrubbed, but a paraphrase can still quote a deleted statement.
    // Re-storing it would make a forgotten memory available again through a
    // new record — the exact failure the ledger exists to prevent. A record the
    // USER just stated is allowed: they are teaching her something now, and
    // refusing their own words would be a different bug.
    // A DELETED ID IS NEVER RESTORED (M22.6, WP02).
    //
    // Hydration merges `memory_items` back into this store, and other devices
    // may still hold the row this deletion removed. Without this check the
    // delete was undone the next time the cloud copy arrived — the record came
    // back with its original id and the tombstone could not tell it apart from
    // the legitimate record it used to be, because it IS that record.
    if (DeletionLedger.getInstance().has(pattern.id)) {
      console.info("[PatternMemory] refused to restore a record whose id was deleted");
      return;
    }

    const sourceType = (pattern.context as
      | { origin?: { sourceType?: string } }
      | undefined)?.origin?.sourceType;
    if (sourceType !== "user-said" && DeletionGuard.getInstance().quotes(`${pattern.prompt}\n${pattern.response}`)) {
      console.info("[PatternMemory] refused a machine-written record that quotes a deleted memory");
      return;
    }


    this.patterns.set(

      pattern.id,

      pattern,

    );



    const memory:
      MemoryRecord =
    {


      id:
        pattern.id,


      space:
        "user",


      title:
        pattern.prompt,


      content:
        pattern.response,


      tags:
        pattern.keywords,


      importance:
        pattern.importance,


      created:
        pattern.createdAt,


      updated:
        pattern.updatedAt,


      metadata:
      {

        category:
          pattern.category,


        prompt:
          pattern.prompt,


        intent:
          pattern.intent,


        context:
          pattern.context,


        confidence:
          pattern.confidence,

        memoryType:
          pattern.memoryType,

      },

    };



    await this.store.save(

      memory,

    );

  }





  public get(

    id:
      string,

  ):
    ResponsePattern | undefined {


    return this.patterns.get(

      id,

    );

  }





  public async update(

    pattern:
      ResponsePattern,

  ):
    Promise<void> {


    await this.add(

      pattern,

    );

  }





  public async remove(

    id:
      string,

  ):
    Promise<boolean> {


    const removed =

      this.patterns.delete(

        id,

      );



    await this.store.delete(

      id,

    );



    return removed;

  }





  /**
   * Remove the memories written in one conversation (M22.1, WP06).
   *
   * Durable user facts survive unless `keepPersistent: false` is asked for:
   * deleting a chat removes its transcript and its session material, not
   * everything it ever taught her. Origin survives on what remains, so a
   * fact that outlives its chat still says where it came from.
   */
  /**
   * Which records a conversation deletion WOULD remove — without removing them.
   *
   * The caller needs this list to fingerprint the records before they are gone
   * (M22.6, WP02). Reading and deleting are separate so the tombstone can be
   * written in the only moment the text still exists.
   */
  public async previewForgetByConversation(
    conversationId: string,
    options: { keepPersistent?: boolean } = {},
  ): Promise<ResponsePattern[]> {
    await this.initialize();
    return [...this.patterns.values()].filter((pattern) => {
      const origin = (pattern.context as
        | { origin?: { originatingConversationId?: string | null; scope?: string } }
        | undefined)?.origin;
      if (!origin || origin.originatingConversationId !== conversationId) return false;
      // Scope, not `persistence`: an ordinary turn's memory is recorded as
      // current-conversation, which is durable but still belongs to the chat.
      // Only facts explicitly stored as persistent-user outlive their chat.
      if ((options.keepPersistent ?? true) && origin.scope === "persistent-user") return false;
      return true;
    });
  }

  public async forgetByConversation(
    conversationId: string,
    options: { keepPersistent?: boolean } = {},
  ):
    Promise<ResponsePattern[]> {
    await this.initialize();
    const doomed = await this.previewForgetByConversation(conversationId, options);

    for (const pattern of doomed) {
      this.patterns.delete(pattern.id);
      await this.store.delete(pattern.id);
    }

    // The records themselves, not a count: the caller records a tombstone for
    // each one BEFORE they leave memory, which is the only moment their text
    // is still available to fingerprint (M22.6, WP02).
    return doomed;
  }

  /** The stored record for an id, without reading it out of the store. */
  public getById(id: string): ResponsePattern | undefined {
    return this.patterns.get(id);
  }

  public async clear():
    Promise<void> {


    this.patterns.clear();



    await this.store.clear();

  }





  public getAll():
    ResponsePattern[] {


    return [

      ...this.patterns.values(),

    ];

  }


  /** Merge cloud records into the existing memory engine. */
  public async mergeRemote(patterns: ResponsePattern[]): Promise<void> {
    await this.initialize();
    for (const pattern of patterns) {
      const current = this.patterns.get(pattern.id);
      if (!current || pattern.updatedAt > current.updatedAt) {
        await this.add(pattern);
      }
    }
  }





  public async search(

    prompt:
      string,

    scope?:
      MemoryScopeContext,

  ):
    Promise<ResponsePattern[]> {


    await this.initialize();



    const query =

      prompt

        .toLowerCase()

        .replace(

          /[^a-z0-9\s]/g,

          "",

        );



    const STOPWORDS =
      new Set([
        "the", "a", "an", "of", "in", "on", "at", "to", "for", "and",
        "or", "but", "not", "is", "are", "was", "were", "am", "be",
        "what", "whats", "who", "whos", "how", "why", "when", "where",
        "do", "does", "did", "can", "could", "would", "should", "will",
        "you", "your", "my", "me", "we", "our", "us", "i", "it", "its",
        "with", "about", "tell", "please", "latest", "current", "recent",
        "have", "has", "had", "been", "being", "this", "that", "these",
        "those", "from", "out", "all", "any", "some", "just", "know",
        "think", "like", "want", "need", "get", "make", "would", "could",
      ]);



    const words =

      query

        .split(/\s+/)

        .filter(

          word =>

            word.length > 2 &&

            !STOPWORDS.has(word),

        );





    const stem =

      (word: string):
        string => {


        const singular =

          word.endsWith("ies")
            ? `${word.slice(0, -3)}y`
            : word.endsWith("es")
              ? word.slice(0, -2)
              : word.endsWith("s")
                ? word.slice(0, -1)
                : word;



        return singular.length >= 4
          ? singular
          : word;

      };





    // Deterministic records (e.g. the LÉLU foundational identity,
    // flagged context.searchable === false) answer through explicit
    // intent handling, not fuzzy keyword search — excluding them here
    // keeps a shared word from hijacking unrelated queries or blocking
    // real user-memory consolidation.
    const searchable =

      this.getAll()

        .filter(

          pattern =>

            pattern.context?.searchable !== false,

        )

        // DELETION-AWARE RETRIEVAL (M22.6, WP05.1).
        //
        // The record itself is gone after forgetMemory, but a DIFFERENT record
        // can carry its text — a superseded correction keeps the earlier
        // statement, and a merged memory keeps the fuller content. If that text
        // quotes a deletion, the record is not a candidate at all: it cannot
        // rank, cannot enter the working set, and cannot reach a prompt.
        .filter(

          pattern =>

            !DeletionGuard.getInstance().quotes(`${pattern.prompt}\n${pattern.response}`),

        )

        // MEMORY SOVEREIGNTY, enforced at retrieval rather than after it.
        // A memory that fails ownership, session isolation or provenance
        // integrity is not a candidate at all — it cannot influence ranking,
        // the working set, or any downstream consumer that was handed this
        // recall. The softer relevance/authorization decision happens in
        // MemorySovereignty.decide(), on what survives this filter.
        .filter(

          pattern =>

            !scope ||

            isEligible(pattern, scope),

        );



    const now =
      Date.now();



    return searchable

      .map(

        pattern => {


          let score = 0;


          let matched =
            false;



                    const searchable =
            (
              pattern.prompt +
              " " +
              pattern.response +
              " " +
              (Array.isArray(pattern.keywords) ? pattern.keywords.join(" ") : "")
            )
            .toLowerCase();





          for (

            const word of words

          ) {


            if (

              wordBoundaryIncludes(searchable, word)

            ) {

              score += 5;

              matched =
                true;

            }

            else {


              const stemmed =

                stem(

                  word,

                );



              if (

                stemmed !== word &&

                wordBoundaryIncludes(searchable, stemmed)

              ) {

                score += 4;

                matched =
                  true;

              }

            }

          }





          // Adjacent word pairs (phrases) are stronger evidence
          // than single words.

          for (

            let i = 0;

            i < words.length - 1;

            i += 1

          ) {


            const phrase =
              `${words[i]} ${words[i + 1]}`;



            if (

              wordBoundaryIncludes(searchable, phrase)

            ) {

              score += 4;

              matched =
                true;

            }

          }



          // Category-synonym bridge: "what are my hobbies" should find
          // a stored "I love hiking" preference even though "hobbies"
          // never appears in it — without this, that memory never even
          // reaches ranking, let alone the response. See
          // ResponsePattern.CATEGORY_RECALL_SYNONYMS for why this is
          // shared with MemorySynthesizer rather than a second guess.
          if (!matched) {

            const synonyms =
              CATEGORY_RECALL_SYNONYMS[pattern.category];

            if (
              synonyms?.some(synonym => words.includes(synonym))
            ) {

              score += 4;

              matched =
                true;

            }

          }




          if (

            searchable.includes(query)

          ) {

            score += 20;

            matched =
              true;

          }





          if (

            pattern.category === "conversation"

          ) {

            score -= 2;

          }





          // Strong, important, recently-touched memories surface
          // ahead of stale or weak ones.

          score +=

            pattern.confidence +

            pattern.importance * 3;



          if (

            pattern.memoryType === "system"

          ) {

            score -= 1;

          }



          const age =
            now -
            (pattern.updatedAt ?? pattern.createdAt ?? 0);



          if (

            age < 7 * 24 * 3600 * 1000

          ) {

            score += 2;

          }





          return {

            pattern,

            score,

            matched,

          };

        },

      )

      .filter(

        item =>

          item.matched &&

          item.score >= 5,

      )

      .sort(

        (

          a,

          b,

        ) =>

          b.score -

          a.score,

      )

      // Attention: keep the most relevant working set, not every match.
      // Scoring and sorting happen FIRST, so this keeps the best results
      // rather than an arbitrary slice. Without it a store with hundreds
      // of memories on one topic returned all of them from a single
      // recall — measured at 220/220 in verify-attention-bounds.ts — and
      // AIService.chat() then awaited user.learn() once per result,
      // sequentially, on every turn. The synthesizer narrows this to
      // 6-14 for the model; this bounds the retrieval itself.

      .slice(

        0,

        RECALL_WORKING_SET,

      )

      .map(

        item =>

          item.pattern,

      );

  }

}