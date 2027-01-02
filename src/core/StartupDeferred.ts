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
 * Every piece is loaded with dynamic imports inside the functions,
 * and every import / start / registrar call gets its own idle slice
 * (see runtime/idleWork.ts). Nothing here runs as one burst after
 * readiness.
 * ==========================================================
 */

import { whenIdle } from "./runtime/idleWork";

let wireRegistryWired = false;

/** One registrar module: loaded alone, then called in a later idle slice. */
export const REGISTRAR_KEYS = [
  "earth", "forge", "reference", "diagnostics", "neural", "performance",
  "theme", "workspaceFormat", "self", "asre", "foundry", "world", "body",
  "agentic", "interface", "environment", "studio", "atelier", "workshop",
  "flagship", "creativeKit", "world3d", "cosmosObject", "cosmos", "interfaceComposition",
  "neuralMap", "usage", "steward", "couture", "continuity", "connectMap",
] as const;

export type RegistrarKey = (typeof REGISTRAR_KEYS)[number];

const REGISTRAR_LOADERS: Record<RegistrarKey, () => Promise<() => unknown>> = {
  earth: () => import("./earth/EarthTools").then((m) => m.registerEarthTools),
  forge: () => import("./forge/ForgeTools").then((m) => m.registerForgeTools),
  reference: () => import("./references/ReferenceTools").then((m) => m.registerReferenceTools),
  diagnostics: () => import("./diagnostics/DiagnosticsTools").then((m) => m.registerDiagnosticsTools),
  neural: () => import("./neural/NeuralTools").then((m) => m.registerNeuralTools),
  performance: () => import("./performance/PerformanceTools").then((m) => m.registerPerformanceTools),
  theme: () => import("./worlds/ThemeTools").then((m) => m.registerThemeTools),
  workspaceFormat: () => import("./workspace/WorkspaceFormatTools").then((m) => m.registerWorkspaceFormatTools),
  self: () => import("./cognition/SelfTools").then((m) => m.registerSelfTools),
  asre: () => import("./asre/AsreTools").then((m) => m.registerAsreTools),
  foundry: () => import("./asre/foundry/FoundryTools").then((m) => m.registerFoundryTools),
  world: () => import("./world/WorldTools").then((m) => m.registerWorldTools),
  body: () => import("./world/BodyTools").then((m) => m.registerBodyTools),
  agentic: () => import("./agentic/AgenticTools").then((m) => m.registerAgenticTools),
  interface: () => import("./interface/InterfaceTools").then((m) => m.registerInterfaceTools),
  environment: () => import("./orchestrator/EnvironmentTools").then((m) => m.registerEnvironmentTools),
  studio: () => import("./studio/StudioTools").then((m) => m.registerStudioTools),
  atelier: () => import("./atelier/AtelierTools").then((m) => m.registerAtelierTools),
  workshop: () => import("./projects/workshop/WorkshopTools").then((m) => m.registerWorkshopTools),
  flagship: () => import("./projects/flagship/FlagshipTools").then((m) => m.registerFlagshipTools),
  creativeKit: () => import("./creative/kit/CreativeKitTools").then((m) => m.registerCreativeKitTools),
  world3d: () => import("./world3d/World3DTools").then((m) => m.registerWorld3DTools),
  cosmosObject: () => import("./cosmos/objects/CosmosObjectTools").then((m) => m.registerCosmosObjectTools),
  cosmos: () => import("./cosmos/CosmosTools").then((m) => m.registerCosmosTools),
  interfaceComposition: () => import("./interface/InterfaceCompositionTools").then((m) => m.registerInterfaceCompositionTools),
  neuralMap: () => import("./neural/NeuralMapTools").then((m) => m.registerNeuralMapTools),
  usage: () => import("./observability/UsageTools").then((m) => m.registerUsageTools),
  steward: () => import("./selfdev/NeuralMapSteward").then((m) => m.registerStewardTools),
  couture: () => import("./couture/CoutureTools").then((m) => m.registerCoutureTools),
  continuity: () => import("./cognition/ContinuityTools").then((m) => m.registerContinuityTools),
  connectMap: () => import("./neural/connectNeuralMap").then((m) => m.connectNeuralMap),
};

/** Load ONE registrar module and return its register function. */
export async function loadRegistrar(key: RegistrarKey): Promise<() => unknown> {
  return REGISTRAR_LOADERS[key]();
}

/** Load every tool registrar Bootstrap calls. Kept for callers that want the map. */
export async function loadRegistrars() {
  const out = {} as Record<RegistrarKey, () => unknown>;
  for (const key of REGISTRAR_KEYS) {
    await whenIdle(150);
    out[key] = await loadRegistrar(key);
  }
  return out;
}

/**
 * Start the non-registrar background services, one import and one start()
 * per idle slice. Returns the number of tasks on the TaskEngine so
 * Bootstrap's report keeps its old meaning.
 */
export async function startDeferredServiceCore(): Promise<{ tasks: number }> {
  const load = async <T>(loader: () => Promise<T>): Promise<T> => {
    await whenIdle(150);
    return loader();
  };
  const start = async (fn: () => void): Promise<void> => {
    await whenIdle(150);
    fn();
  };

  const backgroundEngine = await load(() => import("./tasks/BackgroundEngine"));
  await start(() => backgroundEngine.default.getInstance().start());

  const proactiveEngine = await load(() => import("./cognition/ProactiveEngine"));
  await start(() => proactiveEngine.default.getInstance().start());

  const persistentRuntime = await load(() => import("./proactive/PersistentRuntime"));
  await start(() => persistentRuntime.default.getInstance().start());

  const uiOrchestrator = await load(() => import("./ui/UIOrchestrator"));
  await start(() => uiOrchestrator.default.getInstance().initialize());

  const taskEngine = await load(() => import("./tasks/TaskEngine"));
  const taskExecutor = await load(() => import("./agentic/TaskExecutor"));
  const continuityEngine = await load(() => import("./sync/ContinuityEngine"));
  const continuityTransport = await load(() => import("./sync/SupabaseContinuityTransport"));

  // She corrects stale self-development proposals at every start.
  const selfDev = await load(() => import("./selfdev/SelfDevelopmentEngine"));
  await start(() => { try { selfDev.default.getInstance().reconcile(); } catch { /* non-fatal */ } });

  // Her wardrobe autopilot.
  const outfit = await load(() => import("./avatar/OutfitAutopilot"));
  await start(() => outfit.startOutfitAutopilot());

  // Capability ledger: cached snapshot first, then hydrate.
  const capability = await load(() => import("./acquisition/CapabilityLedgerClient"));
  await start(() => { try { void capability.default.getInstance().init(); } catch { /* non-fatal */ } });

  const cognitivePulse = await load(() => import("./cognition/CognitivePulse"));
  const providerHealth = await load(() => import("./model/ProviderHealth"));
  const dailyReflection = await load(() => import("./agentic/DailyReflection"));
  const toolRegistry = await load(() => import("./tools/ToolRegistry"));
  const agentEvents = await load(() => import("./agent/AgentEvents"));
  const conversationRegistry = await load(() => import("./observability/ConversationRegistry"));
  const supabasePersistence = await load(() => import("./persistence/SupabasePersistence"));

  // Local-first continuity: observe the existing authorities, keep a durable
  // outbox and only upload when an authenticated cloud session exists.
  await start(() => {
    const syncEngine = continuityEngine.default.getInstance();
    syncEngine.start({ transport: new continuityTransport.default(), autoProcess: false });
    if (supabasePersistence.default.getInstance().isConnected()) {
      void syncEngine.synchronize();
    }
  });

  // Event-driven awareness; idempotent across re-bootstrap.
  await start(() => cognitivePulse.default.getInstance().start());

  // Tool and browser work reaches the conversation registry from the same bus.
  let wireRegistry = false;
  if (!wireRegistryWired) {
    wireRegistryWired = true;
    wireRegistry = true;
  }
  if (wireRegistry) {
    await start(() => {
      agentEvents.default.getInstance().subscribe((e) =>
        conversationRegistry.default.getInstance().recordBusEvent(e as { type: string; taskId?: string; tool?: string }),
      );
    });
  }

  // Observed provider health: non-blocking broker probe.
  await start(() => {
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
  });

  await start(() => {
    const interrupted = taskExecutor.default.getInstance().recoverInterrupted();
    if (interrupted.length) {
      console.info(`[Bootstrap] ${interrupted.length} interrupted task(s) are paused and resumable.`);
    }
  });

  await start(() => dailyReflection.default.getInstance().start());
  // Recompute ToolRegistry availability from real runtime state.
  await start(() => { void toolRegistry.default.getInstance().refreshAvailability(); });

  // The remote engineering capability advertises itself ONLY when it can run.
  const engineering = await load(() => import("./engineering/AnthropicEngineeringAgent"));
  await start(() => {
    try {
      const availability = engineering.default.getInstance().availability();
      toolRegistry.default.getInstance().updateAvailability("engineering.remote", availability.available);
      if (!availability.available) {
        console.info("[Bootstrap] Remote engineering agent unavailable —", availability.reason);
      }
    } catch (error) {
      toolRegistry.default.getInstance().updateAvailability("engineering.remote", false);
      console.warn("[Bootstrap] Remote engineering availability check failed (contained)", error);
    }
  });

  const tasks = taskEngine.default.getInstance().list().length;
  return { tasks };
}

