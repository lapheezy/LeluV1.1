/**
 * ==========================================================
 * LÉLU — DEFERRED STARTUP WORK
 *
 * Everything Bootstrap runs AFTER the first screen and after
 * PROVIDER_READY/BOOTSTRAP_DONE: background engines, continuity,
 * tool registrars, cognition loops, world lifecycle. These pull
 * the tool families, engineering/self-development graph and
 * neural map; importing them during the boot-critical path made
 * runtime readiness wait for code the first screen never uses.
 *
 * Every piece here is loaded with dynamic imports inside the
 * functions, so this module itself stays tiny.
 * ==========================================================
 */

let registryWired = false;

/** Load every tool registrar Bootstrap calls, and the neural-map connector. */
export async function loadRegistrars() {
  const [
    earth,
    forge,
    reference,
    diagnostics,
    neural,
    performance,
    theme,
    workspaceFormat,
    self,
    asre,
    foundry,
    world,
    body,
    agentic,
    iface,
    environment,
    studio,
    atelier,
    workshop,
    flagship,
    creativeKit,
    cosmosObject,
    cosmos,
    interfaceComposition,
    neuralMap,
    usage,
    steward,
    couture,
    continuity,
    connectMap,
  ] = await Promise.all([
    import("./earth/EarthTools"),
    import("./forge/ForgeTools"),
    import("./references/ReferenceTools"),
    import("./diagnostics/DiagnosticsTools"),
    import("./neural/NeuralTools"),
    import("./performance/PerformanceTools"),
    import("./worlds/ThemeTools"),
    import("./workspace/WorkspaceFormatTools"),
    import("./cognition/SelfTools"),
    import("./asre/AsreTools"),
    import("./asre/foundry/FoundryTools"),
    import("./world/WorldTools"),
    import("./world/BodyTools"),
    import("./agentic/AgenticTools"),
    import("./interface/InterfaceTools"),
    import("./orchestrator/EnvironmentTools"),
    import("./studio/StudioTools"),
    import("./atelier/AtelierTools"),
    import("./projects/workshop/WorkshopTools"),
    import("./projects/flagship/FlagshipTools"),
    import("./creative/kit/CreativeKitTools"),
    import("./cosmos/objects/CosmosObjectTools"),
    import("./cosmos/CosmosTools"),
    import("./interface/InterfaceCompositionTools"),
    import("./neural/NeuralMapTools"),
    import("./observability/UsageTools"),
    import("./selfdev/NeuralMapSteward"),
    import("./couture/CoutureTools"),
    import("./cognition/ContinuityTools"),
    import("./neural/connectNeuralMap"),
  ]);

  return {
    registerEarthTools: earth.registerEarthTools,
    registerForgeTools: forge.registerForgeTools,
    registerReferenceTools: reference.registerReferenceTools,
    registerDiagnosticsTools: diagnostics.registerDiagnosticsTools,
    registerNeuralTools: neural.registerNeuralTools,
    registerPerformanceTools: performance.registerPerformanceTools,
    registerThemeTools: theme.registerThemeTools,
    registerWorkspaceFormatTools: workspaceFormat.registerWorkspaceFormatTools,
    registerSelfTools: self.registerSelfTools,
    registerAsreTools: asre.registerAsreTools,
    registerFoundryTools: foundry.registerFoundryTools,
    registerWorldTools: world.registerWorldTools,
    registerBodyTools: body.registerBodyTools,
    registerAgenticTools: agentic.registerAgenticTools,
    registerInterfaceTools: iface.registerInterfaceTools,
    registerEnvironmentTools: environment.registerEnvironmentTools,
    registerStudioTools: studio.registerStudioTools,
    registerAtelierTools: atelier.registerAtelierTools,
    registerWorkshopTools: workshop.registerWorkshopTools,
    registerFlagshipTools: flagship.registerFlagshipTools,
    registerCreativeKitTools: creativeKit.registerCreativeKitTools,
    registerCosmosObjectTools: cosmosObject.registerCosmosObjectTools,
    registerCosmosTools: cosmos.registerCosmosTools,
    registerInterfaceCompositionTools: interfaceComposition.registerInterfaceCompositionTools,
    registerNeuralMapTools: neuralMap.registerNeuralMapTools,
    registerUsageTools: usage.registerUsageTools,
    registerStewardTools: steward.registerStewardTools,
    registerCoutureTools: couture.registerCoutureTools,
    registerContinuityTools: continuity.registerContinuityTools,
    connectNeuralMap: connectMap.connectNeuralMap,
  };
}

/**
 * Start the non-registrar background services. Returns the number of tasks
 * on the TaskEngine so Bootstrap's report keeps its old meaning.
 */
export async function startDeferredServiceCore(): Promise<{ tasks: number }> {
  const [
    backgroundEngine,
    proactiveEngine,
    persistentRuntime,
    uiOrchestrator,
    taskEngine,
    taskExecutor,
    continuityEngine,
    continuityTransport,
    cognitivePulse,
    providerHealth,
    dailyReflection,
    toolRegistry,
    agentEvents,
    conversationRegistry,
    supabasePersistence,
  ] = await Promise.all([
    import("./tasks/BackgroundEngine"),
    import("./cognition/ProactiveEngine"),
    import("./proactive/PersistentRuntime"),
    import("./ui/UIOrchestrator"),
    import("./tasks/TaskEngine"),
    import("./agentic/TaskExecutor"),
    import("./sync/ContinuityEngine"),
    import("./sync/SupabaseContinuityTransport"),
    import("./cognition/CognitivePulse"),
    import("./model/ProviderHealth"),
    import("./agentic/DailyReflection"),
    import("./tools/ToolRegistry"),
    import("./agent/AgentEvents"),
    import("./observability/ConversationRegistry"),
    import("./persistence/SupabasePersistence"),
  ]);

  // Background event loop (proactive notifications)
  backgroundEngine.default.getInstance().start();
  // Proactive engine
  proactiveEngine.default.getInstance().start();
  // Persistent runtime (autonomous evaluation loop)
  persistentRuntime.default.getInstance().start();
  // UI orchestrator
  uiOrchestrator.default.getInstance().initialize();
  // Task engine
  const tasks = taskEngine.default.getInstance();

  // She corrects stale self-development proposals at every start.
  void import("./selfdev/SelfDevelopmentEngine")
    .then((m) => { try { m.default.getInstance().reconcile(); } catch { /* non-fatal */ } })
    .catch(() => undefined);
  // Her wardrobe autopilot.
  void import("./avatar/OutfitAutopilot")
    .then((m) => m.startOutfitAutopilot())
    .catch(() => undefined);
  // Capability ledger: cached snapshot first, then hydrate.
  void import("./acquisition/CapabilityLedgerClient")
    .then((m) => m.default.getInstance().init())
    .catch(() => undefined);

  // Local-first continuity: observe the existing authorities, keep a durable
  // outbox and only upload when an authenticated cloud session exists.
  const syncEngine = continuityEngine.default.getInstance();
  syncEngine.start({ transport: new continuityTransport.default(), autoProcess: false });
  if (supabasePersistence.default.getInstance().isConnected()) {
    void syncEngine.synchronize();
  }

  // Event-driven awareness; idempotent across re-bootstrap.
  cognitivePulse.default.getInstance().start();

  // Tool and browser work reaches the conversation registry from the same bus.
  if (!registryWired) {
    registryWired = true;
    agentEvents.default.getInstance().subscribe((e) =>
      conversationRegistry.default.getInstance().recordBusEvent(e as { type: string; taskId?: string; tool?: string }),
    );
  }

  // Observed provider health: non-blocking broker probe.
  void providerHealth.BrokerHealthStore.getInstance()
    .refresh()
    .then((health) => {
      const verified = health.providers.filter((provider) => provider.availability === "verified").length;
      console.info(
        `[Bootstrap] Provider health: ${verified}/${health.providers.length} verified` +
          `${health.probeError ? ` (probe error: ${health.probeError})` : ""}`,
      );
    })
    .catch((error) => console.warn("[Bootstrap] Provider health probe failed (contained)", error));

  const interrupted = taskExecutor.default.getInstance().recoverInterrupted();
  if (interrupted.length) {
    console.info(`[Bootstrap] ${interrupted.length} interrupted task(s) are paused and resumable.`);
  }
  dailyReflection.default.getInstance().start();
  // Recompute ToolRegistry availability from real runtime state.
  void toolRegistry.default.getInstance().refreshAvailability();

  // The remote engineering capability advertises itself ONLY when it can run.
  void import("./engineering/AnthropicEngineeringAgent")
    .then(({ default: AnthropicEngineeringAgent }) => {
      try {
        const engineering = AnthropicEngineeringAgent.getInstance().availability();
        toolRegistry.default.getInstance().updateAvailability("engineering.remote", engineering.available);
        if (!engineering.available) {
          console.info("[Bootstrap] Remote engineering agent unavailable —", engineering.reason);
        }
      } catch (error) {
        toolRegistry.default.getInstance().updateAvailability("engineering.remote", false);
        console.warn("[Bootstrap] Remote engineering availability check failed (contained)", error);
      }
    })
    .catch(() => toolRegistry.default.getInstance().updateAvailability("engineering.remote", false));

  return { tasks: tasks.list().length };
}
