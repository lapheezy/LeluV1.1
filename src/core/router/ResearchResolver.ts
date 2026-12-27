/**
 * ==========================================================
 * LÉLU
 * RESEARCH RESOLVER
 *
 * Connects cognition to the EXISTING knowledge-provider registry
 * (news, Wikipedia, weather, academic, geo, space, code, video).
 *
 * When the request needs current or external information:
 *
 *   COGNITION → recognizes need → selects existing tools
 *     → executes them → receives results → evaluates results
 *     → incorporates relevant information → answers
 *
 * If an AI provider is available, the retrieved data is attached
 * to the request context and the provider synthesizes the final
 * answer from REAL data (never "I can't access current
 * information"). If every provider is down, a deterministic
 * digest with sources is returned instead.
 *
 * No duplicate knowledge system: it drives the same
 * ProviderRegistry the rest of the runtime uses.
 * ==========================================================
 */

import type RouterContext from "./RouterContext";
import type { ResearchResult } from "./RouterResults";
import type { KnowledgeResult } from "../../providers/Provider";
import type { AIIntent } from "./AIIntent";
import IntentDetector from "./IntentDetector";
import AgentEventBus from "../agent/AgentEvents";
import { isIdentityOrProfileQuestion } from "../../brain/LeluIdentity";
import { withDeadline } from "../runtime/BackgroundTimer";
import { isChartQuestion } from "../astro/topic";
import UsageLedger from "../observability/UsageLedger";

import { isInstruction, querySubject } from "./RequestQuery";
/** Current-information phrases: these force a live tool call.
 *  Deliberately NARROW — a bare "update", "now", "today" or "current"
 *  must never drag a local/execution command ("update your avatar…",
 *  "use the current saved avatar…") into knowledge retrieval. The bare
 *  word has to be paired with an actual current-events frame
 *  ("current news", "today's headlines", "update me on X").
 *  "Update me on X" / "any updates on X" still qualify because they
 *  genuinely ask for current information. */
const CURRENT_INFO =
  /(news|breaking|headlines?|current\s+(?:news|events?|info|information|update|updates|status|situation|weather|scores?|prices?|headlines?)|happening(?:\s+(?:right\s+now|today|now))?|what\s+happened|happened\s+(?:today|recently|yesterday|last\s+night|this\s+week)|today'?s?\s+(?:news|headlines?|weather|events?|stories?)|latest\s+(?:news|headlines?|updates?|info|information|on)|update\s+(?:me|us|on)|updates?\s+on|updated\s+on|give\s+me\s+an?\s+update|keep\s+me\s+updated|in\s+the\s+news|what'?s\s+(?:the\s+)?(?:latest|happening|new|going\s+on)|whats\s+(?:the\s+)?(?:latest|happening|new|going\s+on))/i;

/** Action/execution intents — commands that DO work, never research.
 *  Even when such a command contains a current-info-looking word
 *  ("use the CURRENT saved avatar…"), it must not enter retrieval.
 *  The AIRouter already gates by intent; this is the second line of
 *  defense for direct ResearchResolver callers (cognition, loops). */
const ACTION_INTENTS = new Set<string>([
  "project",
  "avatar",
  "engineering",
  "creative",
  "voice",
  "memory",
  "genesis",
  "time",
]);

/** Execution-command shape: an action verb aimed at a local/execution
 *  target (sandbox, workspace, avatar, UI, renderer, environment).
 *  These are NEVER knowledge questions, no matter which words they
 *  contain. */
const EXECUTION_COMMAND =
  /\b(?:start|build|create|make|execute|run|work\s+on|implement|develop|write|code|use|open|launch|render|simulat|animat|update|change|modify|upgrade|improve|fix|deploy)\b[^?!.]{0,160}\b(?:sandbox|workspace|avatar|full\s?screen|environment|ui|interface|cosmos|scene|3d|3-d|render|simulation|project)\b/i;

/** Domain → knowledge-provider capability tags. */
const DOMAIN_CAPS: Array<[RegExp, string[]]> = [
  [/news|current|latest|happening|today|breaking|headlines?|update\s+(me|us|on)|updates?\s+on/i, ["news", "current-events"]],
  [/who is|who was|what is|what was|wikipedia|fact|history|biograph|encyclopedia|define|meaning|capital of/i, ["encyclopedia", "fact", "reference", "knowledge"]],
  [/weather|forecast|temperature|climate|humidity|storm|rain|forecast/i, ["weather"]],
  [/where is|near me|location|address|map|directions|city of/i, ["geography", "location", "map", "place"]],
  [/space|nasa|astronom|planet|galaxy|orbit|cosmos|star/i, ["space", "astronomy"]],
  [/paper|research|study|academic|arxiv|journal|doi|scientif/i, ["academic", "research", "paper", "scientific"]],
  [/github|repository|repo|code|open source|library|api/i, ["code", "github"]],
  [/youtube|video|watch|trailer/i, ["video", "youtube"]],
  [/(?:instagram|\big\b|reels?|social media|posts?)/i, ["instagram", "social", "media"]],
  [/rss|google news|elpheru/i, ["rss", "news", "current-events"]],
  [/tech|startup|developer|hacker/i, ["technology", "developer", "startups"]],
  // Specific domains (see SPECIFIC_DOMAIN_CAPS). Found live: "today's
  // exchange rate" consulted news feeds and never the rates.
  [/\b(?:define|definition|meaning of|what does \S+ mean|synonyms?)\b/i, ["dictionary", "definition", "language"]],
  [/\b(?:books?|novels?|authors?|isbn|written by)\b/i, ["books", "literature", "authors"]],
  [/\b(?:exchange rates?|currenc(?:y|ies)|convert \d|forex|usd|eur|gbp|jpy)\b/i, ["currency", "exchange-rate", "finance"]],
  [/\b(?:earthquakes?|quakes?|seismic|tremors?)\b/i, ["earthquake", "geology", "hazards"]],
];

const MAX_PROVIDERS = 4;

/** Capabilities only a dedicated source has; asking for one ranks that source first. */
const SPECIFIC_DOMAIN_CAPS = new Set(["dictionary", "books", "currency", "exchange-rate", "earthquake"]);

/**
 * Total wall-clock budget for the WHOLE research phase of one turn,
 * including the simplified-query retries.
 *
 * Per-provider timeouts alone do not bound a turn: runProviders() is
 * re-entered once per fallback query, so the real worst case is
 * fallbacks x MAX_PROVIDERS x per-provider-timeout. With providers that
 * hang rather than refuse (a blocked host, a slow mirror) that reached
 * ~150s in practice and the turn never fell through to the model at all
 * — the user asked a question and simply never got an answer. Research
 * is an enrichment step; when it cannot finish promptly the right
 * behaviour is to answer without it, not to keep the user waiting.
 */
const RESEARCH_BUDGET_MS = 20000;
const MAX_RESULTS = 6;

export default class ResearchResolver {
  private readonly detector = new IntentDetector();

  public async execute(context: RouterContext): Promise<ResearchResult> {
    const prompt = context.request.prompt;
    const intent = context.intent ?? this.detector.detect(prompt);

    // ACTION COMMANDS ARE NEVER RESEARCH. An execution intent
    // (project, avatar, engineering, creative, …) is work to do, not
    // a knowledge question — even when the sentence contains
    // current-info-looking words. Provider failures for unrelated
    // knowledge sources must never block or hijack execution.
    if (ACTION_INTENTS.has(intent)) {
      context.logger.info("ResearchResolver", "Action intent — skipping live retrieval.", {
        intent,
        prompt,
      });
      return { handled: false, results: [] };
    }

    // Second line of defense: even a chat-classified sentence shaped
    // like an execution command ("use the current saved avatar…",
    // "start in the sandbox…") is not a knowledge request.
    if (EXECUTION_COMMAND.test(prompt)) {
      context.logger.info("ResearchResolver", "Execution command — skipping live retrieval.", { prompt });
      return { handled: false, results: [] };
    }

    // A person's chart is computed on this device, and birth data is private: it is never a search query.
    // Asking for books, news or research on astrology still searches.
    if (isChartQuestion(prompt)) {
      context.logger.info("ResearchResolver", "Chart question — answered from the ephemeris, not the web.");
      return { handled: false, results: [] };
    }

    const wantsCurrent = CURRENT_INFO.test(prompt);

    // News and search intents ALWAYS attempt live retrieval —
    // ordinary conversation can never bypass a required tool call.
    const forced = intent === "search" || intent === "news";
    if (!forced && !wantsCurrent) {
      return { handled: false, results: [] };
    }

    // Identity/profile questions are answered locally; do not
    // route them into external tools.
    if (isIdentityOrProfileQuestion(prompt)) {
      return { handled: false, results: [] };
    }

    // Personal-memory questions ("What is my name?") belong to the
    // cognition/memory path — never to web retrieval.
    if (
      /\b(?:my name|who am i|remember me|about me|my favorite|i told you|do you know me)\b/i.test(
        prompt,
      )
    ) {
      context.logger.info("ResearchResolver", "Personal-memory question — skipping live retrieval.", { prompt });
      return { handled: false, results: [] };
    }

    // A model's tool call is already distilled search terms: only a NEWS
    // search gets "news" appended ("capital city Australia news" made
    // encyclopedia sources come back empty).
    const toolFocus = context.researchFocus;
    const invokedAsTool = (context as { toolInvoked?: boolean }).toolInvoked === true;
    const selected = this.selectProviders(context, prompt);
    // "news" is appended to the query only when a NEWS source will read it.
    // For an encyclopedia question classified "search" ("what is the capital
    // of Australia?") it made Wikipedia, Wikidata and Wikimedia all return
    // nothing for "…capital of Australia news", which then ran two more
    // fallback rounds: measured 5.2 s of research before the model ran.
    const newsSourceSelected = selected.some((provider) =>
      (provider.capabilities ?? []).some((cap: string) => cap === "news" || cap === "current-events"),
    );
    const queryIntent: AIIntent | undefined =
      intent === "search" && !newsSourceSelected ? ("chat" as AIIntent) : intent;
    const query =
      invokedAsTool && !(toolFocus ?? []).includes("news")
        ? this.buildQuery(prompt, "chat")
        : this.buildQuery(prompt, queryIntent);

    // WHO ASKED FOR THIS SEARCH?
    //
    // The router prefetches for a research-shaped question before the
    // model ever runs; the model can also invoke research_web itself
    // through the native tool loop. Both execute the same real
    // retrieval, but they are different claims: only the second is the
    // model deciding to use a tool. ToolDispatcher marks its calls, and
    // the label travels on every event so the activity timeline can
    // show a prefetch as a prefetch instead of as a tool the model
    // called.
    const invokedByModel = (context as { toolInvoked?: boolean }).toolInvoked === true;
    const toolLabel = invokedByModel ? "research" : "research (prefetch)";

    if (selected.length === 0) {
      context.logger.info("ResearchResolver", "No knowledge provider matches this request.", {
        prompt,
        registered: context.knowledgeProviders.names(),
      });
      return { handled: false, results: [] };
    }

    const events = AgentEventBus.getInstance();
    const taskId = String(context.request.timestamp ?? Date.now());
    events.emit({
      type: "tool_selected",
      taskId,
      tool: toolLabel,
      label: selected.map((provider) => provider.name).join(" + "),
    });
    events.emit({
      type: "tool_started",
      taskId,
      tool: toolLabel,
      label: `Searching ${query}`,
    });

    const attempted: Array<{ provider: string; error?: string }> = [];
    // One deadline for the whole phase, shared with every retry below.
    const researchDeadline = Date.now() + RESEARCH_BUDGET_MS;
    let results = await this.runProviders(context, selected, query, attempted, researchDeadline);

    // Bounded retry: if no results, try simplified fallback queries —
    // but only while the shared budget still has room.
    if (results.length === 0 && (intent === "news" || intent === "search")) {
      const fallbacks = this.fallbackQueries(query);
      for (const fq of fallbacks) {
        if (Date.now() >= researchDeadline) {
          attempted.push({ provider: "(retries)", error: "research-budget-exhausted" });
          break;
        }
        results = await this.runProviders(context, selected, fq, attempted, researchDeadline);
        if (results.length > 0) break;
      }
    }

    // Relevance filtering: when query has distinctive content words,
    // drop results that match none of them (prevents "BBC world news"
    // being presented as "Tampa news").
    if (results.length > 0) {
      results = this.filterByRelevance(results, query);
    }

    if (results.length === 0) {
      context.logger.info("ResearchResolver", "Knowledge providers returned no usable results.", {
        query,
        attempted: selected.map((provider) => provider.name),
      });

      // EXCEPTION: LÉLU already recalled her own stored memory for this
      // turn. Claiming the turn here would answer "no knowledge source
      // returned results" to a question her long-term memory had already
      // answered — measured: asked her own axolotl's name, BrainResolver
      // logged memoryCount:1, and the user still got a retrieval-failure
      // message. A recalled memory is stored fact, not a guess, so the
      // anti-fabrication guarantee below is not weakened by standing
      // aside: research was only ever enrichment for this turn.
      if ((context.recalledMemories?.length ?? 0) > 0) {
        context.logger.info(
          "ResearchResolver",
          "No research results, but recalled memory answers this turn — standing aside.",
          { query, recalledMemories: context.recalledMemories?.length ?? 0 },
        );
        events.emit({
          type: "tool_result",
          taskId,
          tool: toolLabel,
          query,
          provider: selected.map((provider) => provider.name).join(" + "),
          result: "No research results; answering from recalled memory",
          results: [],
          status: "complete",
        });
        return { handled: false, results: [], attempted };
      }

      // The complete retrieval chain executed and produced nothing.
      // Return handled so this request NEVER falls through to generic
      // conversation that could disclaim or fabricate current info —
      // the router answers with an explicit, honest retrieval failure
      // that names every provider actually attempted and why it failed.
      events.emit({
        type: "tool_result",
        taskId,
        tool: toolLabel,
        query,
        provider: selected.map((provider) => provider.name).join(" + "),
        result: "No usable results returned",
        results: [],
        status: "error",
      });

      // An empty prefetch is not the end of the turn when a model can
      // still answer. Ending it here replied "I tried every applicable
      // knowledge source…" to "what is a nebula?" without asking the
      // model at all. The model is told plainly what came back empty, so
      // it neither pretends to have current sources nor gives up — and
      // with tools it can search again with better terms.
      if (!invokedAsTool) {
        let modelsAvailable = 0;
        try {
          modelsAvailable = (await context.aiProviders.available()).length;
        } catch {
          modelsAvailable = 0;
        }
        if (modelsAvailable > 0) {
          context.request.context = [
            context.request.context,
            `## LIVE RETRIEVAL — came back empty\nA live search for "${query}" returned no usable results ` +
              `(tried: ${selected.map((provider) => provider.name).join(", ")}). Answer from what you know, ` +
              `say clearly which current facts you could not verify live, and if you have tools, search again with better terms.`,
          ]
            .filter((value) => Boolean(value && value.trim().length > 0))
            .join("\n\n");
          return { handled: false, results: [], attempted };
        }
      }
      return { handled: true, results: [], attempted };
    }

    context.researchResults = results;

    events.emit({
      type: "tool_result",
      taskId,
      tool: toolLabel,
      result: `${results.length} result(s) from ${selected.map((provider) => provider.name).join(" + ")}`,
      query,
      provider: selected.map((provider) => provider.name).join(" + "),
      status: "complete",
      results: results.map((result) => ({
        title: result.title,
        url: result.url ?? undefined,
        type: result.source,
        content: result.content,
        source: result.source,
        timestamp: result.timestamp,
        metadata: result.metadata,
      })),
    });

    const digest = this.formatResults(results);
    const retrievedAt = new Date().toLocaleString();
    context.request.context = [
      context.request.context,
      `## LIVE RETRIEVAL RESULTS — fetched just now (${retrievedAt}) from connected knowledge APIs\n${digest}\n\nINSTRUCTIONS FOR THIS REPLY:\n- These are real, current results retrieved live for the user's question.\n- Base your answer on them and cite source names inline (e.g. "per Reuters").\n- Never say you lack access to real-time information — the data above was retrieved live right now.`,
    ]
      .filter((value) => Boolean(value && value.trim().length > 0))
      .join("\n\n");

    // Remember a compact durable knowledge memory so future
    // cognition can build on it (memoryType "knowledge").
    try {
      await context.brain.rememberKnowledge(
        `Research on "${query}": ${results
          .slice(0, 3)
          .map((result) => `${result.title}: ${result.content}`)
          .join(" | ")}`.slice(0, 600),
        query.split(/\s+/).filter((word) => word.length > 3),
        {
          // A retrieval that really ran, with the sources it came from.
          // Without this the memory said "research" and nothing else, so a
          // later reader could not tell it from an agent's guess.
          source: "research-live-retrieval",
          attribution: `live retrieval from ${selected.map((provider) => provider.name).join(" + ")}`,
          query,
          resultCount: results.length,
          sources: results.slice(0, 3).map((result) => result.url ?? result.source),
          retrievedAt,
          executionVerified: true,
        },
      );
    } catch (error) {
      context.logger.error("ResearchResolver", "Failed to persist knowledge memory.", {
        reason: error instanceof Error ? error.message : String(error),
      });
    }

    let providersAvailable = 0;
    try {
      providersAvailable = (await context.aiProviders.available()).length;
    } catch {
      providersAvailable = 0;
    }

    if (providersAvailable > 0) {
      context.logger.info("ResearchResolver", "Knowledge retrieved; provider will synthesize the answer from the data.", {
        query,
        resultCount: results.length,
      });
      return { handled: false, results };
    }

    // Offline: answer directly from the retrieved data.
    context.logger.info("ResearchResolver", "No AI provider; answering from retrieved knowledge.", {
      query,
      resultCount: results.length,
    });
    return { handled: true, results };
  }

  /**
   * Pick the most relevant registered providers for this prompt by
   * matching capabilities, then rank by relevance and priority.
   */
  private selectProviders(context: RouterContext, prompt: string) {
    // The model's stated focus decides; the wording is only a guess.
    const wanted = new Set<string>(context.researchFocus ?? []);
    for (const [pattern, caps] of wanted.size > 0 ? [] : DOMAIN_CAPS) {
      if (pattern.test(prompt)) {
        for (const cap of caps) {
          wanted.add(cap);
        }
      }
    }

    const scored = context.knowledgeProviders
      .all()
      .map((provider) => {
        const matches = provider.capabilities.filter((cap) => wanted.has(cap)).length;
        // A dedicated source for a domain the question names (rates,
        // definitions, books, earthquakes) ranks above general ones, which
        // otherwise win on tag count alone ("what is" → 4 encyclopedia tags).
        const specific = provider.capabilities.some((cap) => wanted.has(cap) && SPECIFIC_DOMAIN_CAPS.has(cap));
        return { provider, matches: matches + (specific ? 100 : 0) };
      })
      .filter((item) => item.matches > 0)
      .sort((a, b) => b.matches - a.matches || a.provider.priority - b.provider.priority);

    if (scored.length > 0) {
      return scored.slice(0, MAX_PROVIDERS).map((item) => item.provider);
    }

    // NO DOMAIN KEYWORD MATCHED — ask the providers themselves.
    //
    // DOMAIN_CAPS maps words in a SENTENCE ("what is…", "latest news…",
    // "paper on…") onto capabilities, which works for a user's phrasing
    // but not for a bare search term. "tardigrade cryptobiosis" is an
    // excellent query and matches nothing here, so zero providers were
    // selected and the request was declined in three milliseconds —
    // reported downstream as a search that found nothing.
    //
    // That shape is exactly what a model's research tool call looks
    // like: it has already distilled the question into search terms.
    // Rather than extend the keyword table (which would keep failing on
    // the next unlisted topic), fall back to each provider's OWN
    // canHandle() — the mechanism they already implement for deciding
    // whether a query is theirs (canSearch, which BaseProvider defines
    // in terms of each provider's own canHandle).
    return context.knowledgeProviders
      .all()
      .filter((provider) => {
        try {
          return provider.canSearch(prompt);
        } catch {
          return false;
        }
      })
      .sort((a, b) => a.priority - b.priority)
      .slice(0, MAX_PROVIDERS);
  }

  /**
   * Execute providers with per-provider timeouts; a failing
   * provider is skipped without killing the rest (fallback
   * behavior, same principle as the AI provider chain). Every
   * attempt is recorded (provider + error) so a total failure
   * can be reported honestly instead of silently swallowed.
   */
  private async runProviders(
    context: RouterContext,
    providers: any[],
    query: string,
    attempted: Array<{ provider: string; error?: string }> = [],
    deadline = Date.now() + RESEARCH_BUDGET_MS,
  ): Promise<KnowledgeResult[]> {
    const collected: KnowledgeResult[] = [];
    const started = Date.now();

    /*
     * The providers of one round run CONCURRENTLY.
     *
     * They are independent sources for the same query, and this used to
     * await them one after another: measured on a real turn, Wikipedia,
     * Wikidata and Wikimedia each took ~0.7 s in sequence, per round. Every
     * guarantee is kept per provider — canSearch, the usage budget checked
     * before the call, a timeout capped by the shared phase deadline, the
     * ledger record and the attempted list — and results are still taken in
     * the providers' priority order, up to MAX_RESULTS.
     */
    const run = async (provider: any): Promise<KnowledgeResult[]> => {
      // Never start once the phase is out of time.
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        attempted.push({ provider: provider.name, error: "research-budget-exhausted" });
        return [];
      }

      if (!provider.canSearch?.(query)) {
        attempted.push({ provider: provider.name, error: "provider-cannot-handle-query" });
        return [];
      }

      // A configured budget is a hard cap, checked before the call. A
      // refused source is recorded like any other failed attempt, so the
      // answer says why it was not consulted.
      const ledger = UsageLedger.getInstance();
      const budget = ledger.check("api", provider.name);
      if (!budget.allowed) {
        attempted.push({ provider: provider.name, error: budget.reason ?? "budget-reached" });
        return [];
      }
      if (budget.warning) context.logger.info("ResearchResolver", `Budget warning: ${budget.warning}`, { provider: provider.name });

      // Never wait longer than the phase has left.
      const timeoutMs = Math.min(provider.timeout ?? 10000, remaining);
      const providerStarted = Date.now();

      try {
        // withDeadline clears the losing timer; a bare Promise.race
        // leaves it pending for the whole timeout after the provider has
        // already answered.
        const results = await withDeadline(
          provider.search(query),
          timeoutMs,
          `${provider.name} timed out`,
        );

        // Validate the response shape before accepting it — an HTTP
        // 200 with a malformed/empty payload is a failure, not success.
        const usable = Array.isArray(results)
          ? results.filter((result: KnowledgeResult) => result && typeof result.title === "string" && result.title.trim().length > 0)
          : [];

        ledger.record({ kind: "api", source: provider.name, operation: "search", ok: true, latencyMs: Date.now() - providerStarted, results: usable.length });

        context.logger.info("ResearchResolver", `${provider.name} returned ${usable.length} usable result(s)`, {
          query,
          provider: provider.name,
          latencyMs: Date.now() - providerStarted,
          rawCount: Array.isArray(results) ? results.length : 0,
        });
        if (usable.length === 0) {
          attempted.push({ provider: provider.name, error: "0-usable-results" });
        }
        return usable;
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        attempted.push({ provider: provider.name, error: reason });
        ledger.record({
          kind: "api",
          source: provider.name,
          operation: "search",
          ok: false,
          latencyMs: Date.now() - providerStarted,
          rateLimited: /\b429\b|rate.?limit|too many requests/i.test(reason),
          error: reason,
        });
        context.logger.error("ResearchResolver", `${provider.name} failed; trying next knowledge provider.`, {
          provider: provider.name,
          reason,
          latencyMs: Date.now() - providerStarted,
        });
        return [];
      }
    };

    const perProvider = await Promise.all(providers.map((provider) => run(provider)));
    for (const usable of perProvider) {
      for (const result of usable.slice(0, MAX_RESULTS - collected.length)) {
        collected.push(result);
      }
      if (collected.length >= MAX_RESULTS) break;
    }

    context.logger.info("ResearchResolver", "Research complete", {
      elapsedMs: Date.now() - started,
      totalResults: collected.length,
    });

    return collected;
  }

  /**
   * Extract the search subject by removing conversational filler
   * and current-events scaffolding while preserving content words
   * in order ("What's happening in Florida?" → "Florida",
   * "What's the latest news about AI?" → "AI"). A subjectless
   * current-events ask becomes a general world-news query.
   */
  /**
   * The phrase this request should be searched with.
   *
   * This used to remove every word its filler list matched — "find", "could",
   * "LÉLU" — and then keep only the first 120 characters, mid-word. A request
   * for "a maintained open-source library … typo-tolerant search" therefore
   * reached research as "maintained … typo-tolerant search. Compare relevant
   * candidates, inspect their licenses, and rec", and the repository it should
   * have found was never named. querySubject keeps the subject, protects URLs
   * and owner/name identifiers, shortens only at a word boundary, and reports
   * anything it lifted so the omission is visible instead of silent.
   */
  private buildQuery(prompt: string, intent?: AIIntent): string {
    const news = intent === "news" || intent === "search";
    const subject = querySubject(prompt, { maxChars: news ? 120 : 160 });
    let query = subject.query;

    // Work to do, not a phrase to look up: the instruction is kept as written,
    // because cutting it is how an approval requirement or a constraint
    // disappears from a request that still looks complete.
    if (isInstruction(prompt) && subject.method === "verbatim") {
      return query.replace(/\s+/g, " ").trim();
    }

    if (news && !/news/i.test(query)) {
      query = query ? `${query} news` : "major world news";
    }
    if (query.length < 2) query = "major world news";
    return query.replace(/\s+/g, " ").trim();
  }

  private fallbackQueries(query: string): string[] {
    const words = query.replace(/\bnews\b/gi, "").trim();
    const fallbacks: string[] = [];
    if (words && words !== query) {
      fallbacks.push(`${words} news today`);
      fallbacks.push(words);
    }
    return fallbacks;
  }

  private filterByRelevance(results: KnowledgeResult[], query: string): KnowledgeResult[] {
    const words = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !/^(news|major|world)$/.test(w));
    if (words.length === 0) return results;
    const matches = (r: KnowledgeResult) => {
      const text = `${r.title ?? ""} ${r.content ?? ""}`.toLowerCase();
      return words.some((w) => text.includes(w));
    };
    const filtered = results.filter(matches);
    return filtered.length > 0 ? filtered : results;
  }

  /** Compact, source-attributed digest of the retrieved results. */
  private formatResults(results: KnowledgeResult[]): string {
    return results
      .slice(0, MAX_RESULTS)
      .map((result, index) => {
        const content = (result.content ?? "").replace(/\s+/g, " ").trim();
        const excerpt = content.length > 180 ? `${content.slice(0, 179)}…` : content;
        return `${index + 1}. ${result.title}${excerpt ? ` — ${excerpt}` : ""}${result.source ? ` (source: ${result.source})` : ""}${result.url ? ` ${result.url}` : ""}`;
      })
      .join("\n");
  }
}
