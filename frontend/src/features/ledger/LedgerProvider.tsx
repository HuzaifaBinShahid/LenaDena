import { useMemo } from "react";
import type { ReactNode } from "react";
import { entryActions } from "@/features/ledger/actions/entryActions";
import { groupActions } from "@/features/ledger/actions/groupActions";
import { peopleActions } from "@/features/ledger/actions/peopleActions";
import { settlementActions } from "@/features/ledger/actions/settlementActions";
import type { LedgerActions } from "@/features/ledger/actions/types";
import { InvitationsContext, LedgerActionsContext, LedgerPlanContext } from "@/features/ledger/ledgerContext";
import { useLedgerStore } from "@/features/ledger/useLedgerStore";

export { HoldLedgerPlan, useInvitations, useLedger, useLedgerActions, useLedgerPlan } from "@/features/ledger/ledgerContext";

/** Puts the ledger together: the store holds the data, `actions/` holds everything that saves or sends. */
export function LedgerProvider({ children }: { children: ReactNode }) {
  const { plan, invitations, connection, refresh, save, personName, dropInvitation } = useLedgerStore();
  const planValue = useMemo(() => ({ plan, connection }), [plan, connection]);
  // Every input here is stable, so a screen that only saves never draws again because of a reload.
  const actions = useMemo<LedgerActions>(
    () => ({
      refresh,
      ...entryActions(save),
      ...groupActions(save, dropInvitation),
      ...peopleActions(save, personName),
      ...settlementActions(save),
    }),
    [dropInvitation, personName, refresh, save],
  );

  return (
    <LedgerActionsContext.Provider value={actions}>
      <InvitationsContext.Provider value={invitations}>
        <LedgerPlanContext.Provider value={planValue}>{children}</LedgerPlanContext.Provider>
      </InvitationsContext.Provider>
    </LedgerActionsContext.Provider>
  );
}
