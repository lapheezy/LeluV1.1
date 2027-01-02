/**
 * WHAT LOADS AT EVERY START, IN A HANDFUL OF FILES (round 14).
 *
 * Measured on the production build: before the chat box stood there, the browser had fetched 909 separate files. The
 * boot graph (the first paint) was already grouped, but the parts that mount right after it are lazy, so every module
 * they share with some panel stayed a file of its own, fetched wave after wave over six connections.
 *
 * Each group is everything its roots import statically, read from the bundler's own module graph, so nobody keeps a
 * list of files. A module goes to the first group that needs it: home (the chat box) waits for nothing else, the world
 * may lean on home, the brain on both, and never the other way round. What a panel loads with import() is not followed
 * and stays lazy.
 */
const SCENE = "src/app/scene/genesis/";
/** Always mounted by GenesisScene, in the order they matter to the person. */
export const START_ROOTS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["home", [SCENE + "GenesisInterface.tsx", SCENE + "home/CosmosHome.tsx"]],
  ["world", [SCENE + "render/r3fCanvas.ts", SCENE + "GenesisController.tsx", SCENE + "SceneFrameGovernor.tsx", SCENE + "SceneResourceDisposer.tsx", SCENE + "AdaptiveQuality.tsx", SCENE + "render/RenderContextGuard.tsx", SCENE + "avatar/LeluCompanion.tsx", "src/app/scene/spatial/SpatialExperience.tsx", SCENE + "EngineTick.tsx", SCENE + "interfaces/InterfaceShell.tsx", SCENE + "GenesisSurfaceController.tsx", SCENE + "GenesisNotificationCenter.tsx"]],
  ["brain", ["src/core/AIService.ts", "src/core/orchestrator/Orchestrator.ts", "src/core/proactive/ProactiveCore.ts", SCENE + "GenesisBridge.ts", SCENE + "ProactiveBridge.tsx", SCENE + "VoiceBridge.tsx", SCENE + "WorkspaceBridge.tsx", SCENE + "VisualBridge.tsx", SCENE + "DeepLinkIntake.tsx"]],
];

interface Graph { getModuleInfo(id: string): { importedIds: readonly string[] } | null }

/** Names the group of a module, or null when it is not part of every start. */
export function startGroup(root: string, roots = START_ROOTS): (id: string, graph: Graph) => string | null {
  const base = root.replace(/\/?$/, "/");
  let of: Map<string, string> | null = null;
  return (id, graph) => {
    if (!of) {
      of = new Map();
      for (const [name, files] of roots) {
        const queue = files.map((f) => base + f);
        for (const f of queue) if (!graph.getModuleInfo(f)) throw new Error(`startGroups: ${f} is not in the build; update START_ROOTS`);
        while (queue.length) {
          const m = queue.pop()!;
          if (of.has(m)) continue;
          of.set(m, name);
          queue.push(...(graph.getModuleInfo(m)?.importedIds ?? []));
        }
      }
    }
    const name = of.get(id);
    return name ? `${name}-${/[\\/]node_modules[\\/]/.test(id) ? "vendor" : "app"}` : null;
  };
}
