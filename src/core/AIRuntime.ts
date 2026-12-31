/**
 * ==========================================================
 * LÉLU
 * AI RUNTIME
 * ==========================================================
 */

import AICore
  from "./AICore";

import type AIRouter
  from "./AIRouter";

import IntentDetector
  from "./router/IntentDetector";

import ExecutionLogger
  from "./ExecutionLogger";

import ProviderRegistry
  from "./ProviderRegistry";

import registerAIProviders
  from "./RegisterAIProviders";

import Brain
  from "../brain/Brain";

import type ProviderResolver
  from "./router/ProviderResolver";

import type { ContextScope } from "./cognition/CognitiveContext";

import CognitiveTrace
  from "./cognition/CognitiveTrace";

import AIProviderRegistry
  from "./AIProviderRegistry";

import type AIProvider from "../providers/AIProvider";

import type ResponsePattern from "../brain/ResponsePattern";

import type {
  AIRequest,
  AIResponse,
} from "../providers/AIProvider";

import type RouterContext
  from "./router/RouterContext";

import ModelRouter
  from "./model/ModelRouter";

import ProviderHealth
  from "./model/ProviderHealth";

import LocalRuntime
  from "./runtime/local/LocalRuntime";






export default class AIRuntime {


  public readonly core:
    AICore;





  public readonly brain:
    Brain;



  private readonly logger =
    new ExecutionLogger();



  /** Registered after provider readiness: 44 knowledge providers are not
   *  needed to answer a chat turn or to report PROVIDER_READY. This is the
   *  same registry object, hydrated by the real RegisterProviders module. */
  private readonly knowledge =
    new ProviderRegistry();

  private knowledgePromise: Promise<void> | null = null;



  private readonly providers =
    registerAIProviders();



  /**
   * The ONE provider fallback implementation. Loaded with the router on
   * first use, not during boot: it imports the tool executor table (all
   * tool families and their visual/3D modules), which the first screen
   * and provider registration never touch.
   */
  private providerResolver: ProviderResolver | null = null;
  private providerResolverPromise: Promise<ProviderResolver> | null = null;
  private router: AIRouter | null = null;
  private routerPromise: Promise<AIRouter> | null = null;



  private initialized =
    false;

  private executiveRuntimeLoaded = false;

  /** In-flight initialize() promise — see AIProviderRegistry for why
   * this guard exists: without it, two concurrent callers would each
   * pass the synchronous `if (this.initialized)` check before either
   * finished, and each independently re-run core.initialize()/
   * brain.initialize() and re-start ExecutiveRuntime. */
  private initializingPromise: Promise<void> | null = null;





  constructor() {


    this.brain =

      new Brain();



    this.core =

      new AICore(

        this.knowledge,

        this.providers,

      );



    // Router + provider resolver load on first route/reason (see
    // ensureRouter/ensureProviderResolver). Their static import graph
    // carries the whole tool catalogue, so loading it during boot made
    // PROVIDER_READY wait for code no first screen or chat turn used yet.

    // ProjectScheduler loads after readiness: its executor pulls the
    // self-development / engineering workspace graph, which chat does not
    // need to answer a message. See doInitialize().

  }

  private ensureProviderResolver(): Promise<ProviderResolver> {
    if (this.providerResolver) return Promise.resolve(this.providerResolver);
    if (!this.providerResolverPromise) {
      this.providerResolverPromise = import("./router/ProviderResolver")
        .then((module) => {
          this.providerResolver = new module.default();
          return this.providerResolver;
        })
        .catch((error) => {
          this.providerResolverPromise = null;
          throw error;
        });
    }
    return this.providerResolverPromise;
  }

  private ensureRouter(): Promise<AIRouter> {
    if (this.router) return Promise.resolve(this.router);
    if (!this.routerPromise) {
      this.routerPromise = Promise.all([
        import("./AIRouter"),
        import("./router/BrainResolver"),
        import("./router/ResearchResolver"),
        this.ensureProviderResolver(),
      ])
        .then(([routerModule, brainResolverModule, researchResolverModule, providerResolver]) => {
          this.router = new routerModule.default(
            new brainResolverModule.default(),
            new researchResolverModule.default(),
            providerResolver,
          );
          return this.router;
        })
        .catch((error) => {
          this.routerPromise = null;
          throw error;
        });
    }
    return this.routerPromise;
  }




  /**
   * ==========================================================
   * Ready status
   * ==========================================================
   */
  public isReady():

    boolean {


    return this.initialized;

  }





  /**
   * ==========================================================
   * Initialize runtime
   * ==========================================================
   */
  public async initialize():

    Promise<void> {

    if (this.initialized) {
      return;
    }
    if (this.initializingPromise) {
      return this.initializingPromise;
    }

    this.initializingPromise = this.doInitialize();
    try {
      await this.initializingPromise;
    } finally {
      this.initializingPromise = null;
    }
  }

  private ensureKnowledge(): Promise<void> {
    if (!this.knowledgePromise) {
      this.knowledgePromise = import("./RegisterProviders")
        .then(({ default: registerProviders }) => {
          registerProviders(this.knowledge);
        })
        .catch((error) => {
          this.knowledgePromise = null;
          throw error;
        });
    }
    return this.knowledgePromise;
  }

  private async doInitialize(): Promise<void> {



    this.logger.info(

      "AIRuntime",

      "Initializing",

    );





    await this.core.initialize();

    // Hydrate research/knowledge providers after the provider-ready tick; the
    // first process/reason call awaits the same promise.
    if (typeof setTimeout === "function") {
      setTimeout(() => { void this.ensureKnowledge().catch(() => undefined); }, 0);
    } else {
      void this.ensureKnowledge().catch(() => undefined);
    }



    // Memory hydration runs in the background. Brain methods await the same
    // promise on first use, so chat is usable without boot waiting on IndexedDB.
    void this.brain.initialize();
    this.initialized = true;

    // Start autonomous project scheduler in the background (core-level, not
    // React). It polls every 60 s and is not needed for the first reply.
    void import("./projects/ProjectScheduler")
      .then((module) => module.default.getInstance().start(this.knowledge))
      .catch(() => undefined);

    this.startExecutiveRuntime();





    this.logger.info(

      "AIRuntime",

      "Ready",

    );

  }





  /**
   * Start the Executive Runtime in the background — the observe → verify →
   * diagnose → recover loop. It consumes real AgentEvents + provider
   * snapshots and is not needed for the first reply, so its module (and the
   * neural-map/tool-registry graph it imports) is fetched after readiness.
   */
  private startExecutiveRuntime(): void {
    const providerSnapshot = () => {
      try {
        const status = this.aiProviderRuntimeStatus();
        // Derive honest per-provider status from REAL registry state:
        // cooldown/failure → failed · confirmed success → ready · else unknown.
        const now = Date.now();
        const providers = status.providers.map((p) => ({
          name: p.name,
          status:
            p.inCooldown || p.failure
              ? "failed"
              : p.lastSuccess !== undefined && now - p.lastSuccess < 10 * 60_000
                ? "ready"
                : "unknown",
        }));
        return {
          activeProvider: status.activeProvider,
          providers,
        };
      } catch {
        return null;
      }
    };
    void import("./executive/ExecutiveRuntime")
      .then((module) => {
        this.executiveRuntimeLoaded = true;
        module.default.getInstance().start({ providerSnapshot });
      })
      .catch(() => undefined);
  }

  /**
   * ==========================================================
   * Process request
   * ==========================================================
   */
  public async process(

    request:
      AIRequest,

    /** Memories already recalled for this turn by the canonical owner
     *  (MemoryBridge.enrich). Seeding RouterContext with them is what
     *  stops BrainResolver from re-querying the brain for the same
     *  prompt — one recall per turn, not one per interested stage.
     *  Absent for callers that legitimately did not enrich (e.g. a
     *  "none"-memoryAccess agent), which then recall on demand. */
    options?:
      { recalledMemories?: ResponsePattern[] },

  ):
    Promise<AIResponse> {


    if (

      !this.initialized

    ) {


      await this.initialize();

    }

    await this.ensureKnowledge().catch(() => undefined);


    const context:

      RouterContext =

    {

      request,

      started:
        Date.now(),

      brain:
        this.brain,

      knowledgeProviders:
        this.knowledge,

      aiProviders:
        this.providers,

      logger:
        this.logger,

      intent: request.forceIntent ?? new IntentDetector().detect(request.prompt ?? ""),

      // `cognitiveContext` is not read by any resolver; the chat path builds
      // its own prompt context in AIService. Keeping it out avoids loading
      // the whole context/tool graph just to fill an unread optional field.
      recalledMemories: options?.recalledMemories,

    };

    CognitiveTrace.getInstance().record(
      "MODEL_ROUTE",
      `intent "${context.intent}"${request.forceIntent ? " (forced by caller)" : " (detected)"} — entering the resolver chain`,
      {
        intent: context.intent,
        forced: Boolean(request.forceIntent),
        // Proof the enriched context survived into the routed request:
        // if this is 0 while memory was recalled, injection was lost
        // between MemoryBridge.enrich() and the router.
        contextLength: request.context?.length ?? 0,
        messageCount: request.messages?.length ?? 0,
      },
    );




    const router = await this.ensureRouter();

    return await router.route(

      context,

    );

  }





  /**
   * ==========================================================
   * Reason
   *
   * A cognition-only entry point into the SAME provider chain
   * `process()` uses. It skips the conversational resolvers
   * (research / creative / surfaces / …) — a self-study
   * objective is not a user utterance and must never be
   * re-routed as one — and goes straight to ProviderResolver,
   * which walks every enabled provider in priority order,
   * records failures in the shared registry, and falls through
   * to the next one. There is no second provider implementation
   * and no separate credential path.
   *
   * It never throws: when every provider fails the resolver's
   * offline response comes back with metadata.success === false,
   * so the caller can carry its cognitive state forward and
   * decide what to do rather than having the loop die.
   * ==========================================================
   */
  public async reason(

    request:
      AIRequest,

  ):
    Promise<AIResponse> {


    if (

      !this.initialized

    ) {

      await this.initialize();

    }

    await this.ensureKnowledge().catch(() => undefined);


    const context:

      RouterContext =

    {

      request,

      started:
        Date.now(),

      brain:
        this.brain,

      knowledgeProviders:
        this.knowledge,

      aiProviders:
        this.providers,

      logger:
        this.logger,

      intent: "chat",

    };


    const providerResolver = await this.ensureProviderResolver();

    const result =

      await providerResolver.execute(

        context,

      );


    return (

      result.response ??

      {
        text: "",
        provider: "offline",
        model: "offline",
        processingTime: Date.now() - context.started,
        metadata: { success: false, reason: "provider-resolver-returned-nothing" },
      }

    );

  }





  /**
   * ==========================================================
   * Cognition Runtime Access
   *
   * Exposes live learning state
   * to Genesis and UI layers
   * ==========================================================
   */
  public cognition():

    ReturnType<Brain["getCognitionRuntime"]> {


    return this.brain.getCognitionRuntime();

  }




  /**
   * ==========================================================
   * Provider Snapshot Access
   *
   * Read-only view of every registered AI provider and every
   * registered knowledge/research provider, for the Providers
   * panel in Genesis. Returns plain data, never the live
   * provider instances — the UI layer should never be able to
   * reach into a provider directly.
   * ==========================================================
   */
  public aiProviderList(): {
    name: string;
    priority: number;
    enabled: boolean;
    requiresApiKey: boolean;
    timeout: number;
  }[] {

    return this.providers.all().map((provider) => ({
      name: provider.name,
      priority: provider.priority,
      enabled: provider.enabled,
      requiresApiKey: provider.requiresApiKey,
      timeout: provider.timeout,
    }));
  }

  public async aiProviderHealthList(): Promise<{
    name: string;
    priority: number;
    enabled: boolean;
    requiresApiKey: boolean;
    timeout: number;
    health: Awaited<ReturnType<AIProvider["health"]>>;
  }[]> {
    return await Promise.all(
      this.providers.all().map(async (provider) => ({
        name: provider.name,
        priority: provider.priority,
        enabled: provider.enabled,
        requiresApiKey: provider.requiresApiKey,
        timeout: provider.timeout,
        health: await provider.health(),
      })),
    );
  }

  /**
   * Live runtime state of the provider registry — which provider
   * actually generated the last response, each provider's last
   * success/failure, cooldown status and usage. This is the single
   * source of truth the API Status tab renders; it reflects what
   * the fallback chain really did, not a frontend guess.
   */
  public aiProviderRuntimeStatus(): {
    activeProvider: string | null;
    providers: ReturnType<AIProviderRegistry["statusSnapshot"]>;
  } {
    return {
      activeProvider: this.providers.getActiveProvider(),
      providers: this.providers.statusSnapshot(),
    };
  }

  /**
   * The local-first model/hardware routing snapshot — hardware tier,
   * offline mode, model catalog and degraded state. Read by the
   * Settings panel; it never reaches into the provider instances.
   */
  public modelSystemStatus() {
    return ModelRouter.getInstance().status();
  }

  public setOfflineMode(enabled: boolean): void {
    ModelRouter.getInstance().setOfflineMode(enabled);
  }

  public isOfflineMode(): boolean {
    return ModelRouter.getInstance().isOfflineMode();
  }

  /**
   * Full local runtime status — hardware, backends, capabilities,
   * jobs, and offline mode — all probed live. The settings panel
   * renders this to show exactly what is available right now.
   */
  public async localRuntimeStatus() {
    return await LocalRuntime.getInstance().status();
  }

  /**
   * The SAME router context a chat turn gets — the real brain, knowledge
   * providers, AI providers and logger — for a tool call made outside a
   * turn (background curiosity). Not a synthetic context: every field is
   * the runtime's own object, so a tool behaves exactly as it does in a
   * conversation.
   */
  public toolContext(prompt: string, scope?: ContextScope): RouterContext {
    const request = {
      prompt,
      messages: [{ role: "user" as const, content: prompt }],
      timestamp: Date.now(),
      ...(scope?.conversationId ? { conversationId: scope.conversationId } : {}),
    };
    return {
      request,
      started: Date.now(),
      brain: this.brain,
      knowledgeProviders: this.knowledge,
      aiProviders: this.providers,
      logger: this.logger,
      intent: "search",
    } as RouterContext;
  }

  public knowledgeProviderList(): {
    name: string;
    category: string;
    priority: number;
    enabled: boolean;
    requiresApiKey: boolean;
    capabilities: readonly string[];
  }[] {

    return this.knowledge.all().map((provider) => ({
      name: provider.name,
      category: provider.category,
      priority: provider.priority,
      enabled: provider.enabled,
      requiresApiKey: provider.requiresApiKey,
      capabilities: provider.capabilities,
    }));
  }




  /**
   * ==========================================================
   * Execution Log Access
   *
   * Read-only view of the pipeline's execution trace, for the
   * Logs panel — what stage ran, whether it succeeded, and how
   * long it took.
   * ==========================================================
   */
  public executionLogs() {
    return this.logger.all();
  }

  /**
   * Deterministic health view over THE one provider registry this
   * runtime already owns — no second registry, no duplicated chain.
   * `inspect()` is offline-safe; `verifyLive()` performs real requests
   * and is the production verification path.
   */
  public providerHealth(): ProviderHealth {
    return new ProviderHealth(this.providers);
  }





  /**
   * ==========================================================
   * Shutdown
   * ==========================================================
   */
  public async shutdown():

    Promise<void> {


    if (

      !this.initialized

    ) {


      return;

    }





    await this.core.shutdown();

    if (this.executiveRuntimeLoaded) {
      this.executiveRuntimeLoaded = false;
      try {
        const { default: ExecutiveRuntime } = await import("./executive/ExecutiveRuntime");
        ExecutiveRuntime.getInstance().stop();
      } catch { /* contained */ }
    }





    this.initialized =

      false;





    this.logger.info(

      "AIRuntime",

      "Shutdown",

    );

  }

}