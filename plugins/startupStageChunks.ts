/**
 * LÉLU — ONE FILE PER STARTUP STAGE, NOT 800
 *
 * After the shell, the app loads in three stages (src/core/perf/startupStages.ts):
 * the composer, the brain, the 3D world. Automatic splitting cut every module that
 * a stage shares with some lazy panel into a file of its own: the composer was 334
 * files, all needed, several import levels deep. On a phone each level is a round
 * trip and each file a turn on one of a few connections.
 *
 * A group here is exactly what its root module imports statically, worked out from
 * the bundler's own module graph, so nothing is loaded earlier than before: every
 * module in it was already required to run that root. Anything behind a dynamic
 * `import()` stays out and stays lazy.
 *
 * Order matters: a module needed by two stages belongs to the earlier one. And a
 * stage is ONE file on purpose: her brain's modules import each other in circles,
 * and a size limit cut such a circle in two, so half of it ran before the other
 * half existed ("Cannot read properties of undefined"). In one file the modules
 * run in the order the source gives them.
 */

/**
 * The icon library's index names all ~1,900 icons, so by the graph alone every one
 * would belong to the composer (1.3 MB). They keep the automatic splitting, which
 * knows which are used.
 */
const ICON = /[\\/]lucide-react[\\/]/;

interface ModuleInfo { importedIds?: readonly string[] }
interface Context { getModuleInfo(id: string): ModuleInfo | null }

const STAGES: ReadonlyArray<{ name: string; root: string }> = [
  { name: "stage-conversation", root: "/src/app/scene/genesis/GenesisInterface.tsx" },
  { name: "stage-brain", root: "/src/core/AIService.ts" },
  { name: "stage-world", root: "/src/app/scene/genesis/GenesisController.tsx" },
];

/** Everything `root` needs before it can run: its static imports, all the way down. */
export function staticClosure(root: string, ctx: Context): Set<string> {
  const seen = new Set<string>();
  const queue = [root];
  while (queue.length) {
    const id = queue.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(ctx.getModuleInfo(id)?.importedIds ?? []));
  }
  return seen;
}

export function stageGroups(cwd: string = process.cwd()) {
  const base = cwd.replace(/\\/g, "/");
  return STAGES.map((stage, index) => {
    let members: Set<string> | null = null;
    return {
      name: (id: string, ctx: Context): string | null => {
        // The graph is complete by the time chunks are formed, and does not change while they are.
        members ??= staticClosure(base + stage.root, ctx);
        return members.has(id) && !ICON.test(id) ? stage.name : null;
      },
      priority: STAGES.length - index, // below the boot groups (10, 20); earlier stages win
    };
  });
}
