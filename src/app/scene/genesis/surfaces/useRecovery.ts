import { useEffect, useMemo, useState } from "react";
import ContinuityLedger from "../../../../core/conversation/ContinuityLedger";
import { recoveryOf, type Recovery } from "../../../../core/presence/recovery";
import { conversationIdOf, useGenesis } from "../GenesisCore";
import { usePresence } from "../presence/usePresence";

/** The five lists of the recovery sheet, from the one presence context. */
export function useRecovery(): Recovery & { refresh: () => void } {
  const { state } = useGenesis();
  const context = usePresence((c) => c);
  const [version, setVersion] = useState(0);
  // The ledger has no events of its own; an answer given here redraws, and so does any change in the moment.
  useEffect(() => { setVersion((v) => v + 1); }, [context]);
  const recovery = useMemo(() => {
    const ledger = ContinuityLedger.getInstance();
    return recoveryOf({
      context, conversations: state.conversations, activeId: state.activeConversationId,
      onScreen: context.ui.openIds.map((id) => conversationIdOf(id)).filter((id): id is string => Boolean(id)),
      openItems: (id) => ledger.open(id).map((item) => item.text),
      dismissedAt: (id) => ledger.dismissedAt(id),
    });
    // `version` stands for the ledger, which is read, not subscribed to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [context, state.conversations, state.activeConversationId, version]);
  return { ...recovery, refresh: () => setVersion((v) => v + 1) };
}
