import { createContext, useContext, useMemo, useRef } from "react";
import type { Context, ReactNode } from "react";
import type { LedgerActions } from "@/features/ledger/actions/types";
import type { Invitation, Plan } from "@/features/ledger/types";

export type ConnectionState = "loading" | "live" | "demo" | "error";
export type LedgerPlan = { plan: Plan; connection: ConnectionState };

export const LedgerPlanContext = createContext<LedgerPlan | null>(null);
export const InvitationsContext = createContext<Invitation[] | null>(null);
export const LedgerActionsContext = createContext<LedgerActions | null>(null);

function useRequired<T extends object>(context: Context<T | null>): T {
  const value = useContext(context);
  if (!value) throw new Error("The ledger can only be used inside LedgerProvider");
  return value;
}

/** Balances, groups, entries and people, with how fresh they are. Draws again when they change. */
export function useLedgerPlan(): LedgerPlan {
  return useRequired(LedgerPlanContext);
}

/** Everything that saves, sends or reloads. Never draws again on its own. */
export function useLedgerActions(): LedgerActions {
  return useRequired(LedgerActionsContext);
}

/** Group invitations waiting for an answer. */
export function useInvitations(): Invitation[] {
  return useRequired(InvitationsContext);
}

/** All of the ledger at once. Prefer the narrower hooks above: this one draws again on any change. */
export function useLedger() {
  const planValue = useLedgerPlan();
  const invitations = useInvitations();
  const actions = useLedgerActions();
  return useMemo(() => ({ ...planValue, invitations, ...actions }), [actions, invitations, planValue]);
}

/** While `hold` is on, everything inside keeps the plan it last drew and does no work; it catches up when shown. */
export function HoldLedgerPlan({ hold, children }: { hold: boolean; children: ReactNode }) {
  const current = useLedgerPlan();
  const held = useRef(current);
  if (!hold) held.current = current;
  return <LedgerPlanContext.Provider value={held.current}>{children}</LedgerPlanContext.Provider>;
}
