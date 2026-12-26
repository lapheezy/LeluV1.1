/**
 * LÉLU — the current surface, from the shared Genesis state and the
 * measured workspace. See ./Surface for what the modes mean.
 */
import { useMemo } from "react";
import { useGenesis } from "../GenesisCore";
import { useVisual } from "../../../../core/visual/useVisual";
import { useWorkspace } from "../useWorkspace";
import { chatFillsScreen } from "../chat/chatLayout";
import { useChatExpanded } from "../chat/chatExpand";
import { resolveSurface, type Surface } from "./Surface";
import { useUniverseOpen } from "../chat/universe/universeOpen";
import { useHomeStore } from "../home/useHomeStore";

export function useSurface(): Surface {
  const { state } = useGenesis();
  const workspace = useWorkspace();
  // openPanel() records every panel in `modules`, chat included; the chat
  // is not a module window, and counting it made opening chat on a phone
  // read as "a workspace owns the screen" — which hid the chat.
  // Likewise the ACTIVE SCENE's own entry (her world, "genesisv2", is
  // recorded as a panel when chosen): it is the scene, not a window over it.
  // Counted, a phone read it as "a workspace owns the screen", unmounted
  // every scene, and showed a black screen where her world should be;
  // her walks there then timed out (M15.3 WP04, measured at 393×852).
  const modules = Object.entries(state.modules)
    .filter(([id]) => id !== "chat")
    .filter(([id]) => id !== state.activeScene)
    // Eagle Eye is the ONE 3D Earth with a control strip over it, not a window: it must not make a phone
    // read "a workspace owns the screen" and unmount the planet it is drawn on.
    .filter(([id]) => id !== "earth")
    .map(([, module]) => module);
  const openModuleCount = modules.filter((module) => module.presentation !== "closed").length;
  const visibleModuleCount = modules.filter((module) => module.presentation === "inline" || module.presentation === "expanded").length;
  const compact = chatFillsScreen(workspace);
  // A floating phone chat does not own the screen: the Cosmos and the
  // navigation stay, and only an expanded one takes everything.
  const chatExpanded = useChatExpanded();
  const universeOpen = useUniverseOpen();
  const cosmosMode = useHomeStore().cosmosMode;
  const universeOwnsScreen = universeOpen && cosmosMode !== "floating";
  // The System environment is where LÉLU paints workspaces, so on a phone
  // it outranks the expanded chat (the chat floats above it instead).
  const systemEnvironmentActive = useVisual().state.interfaceFocus === "visual";
  return useMemo(
    () => resolveSurface({ activePanel: state.activePanel === "earth" ? "none" : state.activePanel, minimized: state.minimized, openModuleCount, visibleModuleCount, compact, chatExpanded, universeOwnsScreen, systemEnvironmentActive }),
    [state.activePanel, state.minimized, openModuleCount, visibleModuleCount, compact, chatExpanded, universeOwnsScreen, systemEnvironmentActive],
  );
}
