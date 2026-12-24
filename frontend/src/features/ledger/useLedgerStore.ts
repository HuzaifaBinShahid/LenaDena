import { useCallback, useEffect, useRef, useState } from "react";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { useAuth } from "@/features/auth/AuthProvider";
import type { Save } from "@/features/ledger/actions/types";
import { demoPlan } from "@/features/ledger/demo-data";
import type { ConnectionState } from "@/features/ledger/ledgerContext";
import type { Invitation, Plan } from "@/features/ledger/types";
import { ApiError, apiRequest } from "@/lib/api";
import { shareUnchanged } from "@/lib/shareUnchanged";
import { supabase } from "@/lib/supabase";

const emptyPlan: Plan = {
  user: { id: "loading", name: "Friend", email: "" },
  totals: [],
  groups: [],
  reviews: [],
  claims: [],
  activity: [],
  transactions: [],
  people: [],
};

/** Holds the signed-in account's plan and invitations: loads them, reloads them, and keeps them right around a save. */
export function useLedgerStore() {
  const { configured, ready, session } = useAuth();
  const [plan, setPlan] = useState<Plan>(configured ? emptyPlan : demoPlan);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [connection, setConnection] = useState<ConnectionState>("loading");
  const userId = session?.user.id;
  const activeUserId = useRef(userId);
  const latestRefresh = useRef(0);
  const writesInProgress = useRef(0);

  // Never show one account's balances to the next account that signs in on this device.
  useEffect(() => {
    activeUserId.current = userId;
    if (!configured) return;
    setPlan(emptyPlan);
    setInvitations([]);
    setConnection("loading");
  }, [configured, userId]);

  const refresh = useCallback(async () => {
    const requestedFor = activeUserId.current;
    // Reloads can overlap. Only the newest counts: an older one may have been read before the last save. One that lands
    // during a save is dropped too: it may already hold that change, which would then be applied twice. `save` reloads after.
    latestRefresh.current += 1;
    const request = latestRefresh.current;
    const outdated = () => activeUserId.current !== requestedFor || latestRefresh.current !== request || writesInProgress.current > 0;
    try {
      const value = await apiRequest<Plan>("/v1/me/plan");
      if (outdated()) return;
      // An API without People (older deploy) still yields a complete plan.
      setPlan((current) => shareUnchanged(current, { ...value, people: value.people ?? [] }));
      setConnection("live");
      // Invitations are a convenience on top of the plan: a server without them (or a hiccup) must never break the home screen.
      apiRequest<Invitation[]>("/v1/me/invitations")
        .then((items) => { if (activeUserId.current === requestedFor) setInvitations((current) => shareUnchanged(current, Array.isArray(items) ? items : [])); })
        .catch(() => { if (activeUserId.current === requestedFor) setInvitations((current) => (current.length ? [] : current)); });
    } catch (error) {
      if (outdated()) return;
      // A deleted or revoked account keeps a signed-looking session until it expires. Confirm with Supabase
      // before leaving for sign-in, so an API or network hiccup never signs a valid account out.
      if (configured && supabase && error instanceof ApiError && error.status === 401) {
        const { error: userError } = await supabase.auth.getUser();
        if (userError && !isAuthRetryableFetchError(userError)) {
          await supabase.auth.signOut({ scope: "local" });
          return;
        }
      }
      if (!configured) setPlan(demoPlan);
      setConnection(configured ? "error" : "demo");
    }
  }, [configured]);

  useEffect(() => {
    if (!configured || (ready && session)) void refresh();
  }, [configured, ready, refresh, session]);

  /**
   * Runs a write, then shows what it changed and reloads the plan in the background, so the caller continues as soon
   * as the server has confirmed. A failed write rejects and changes nothing, but still reloads, because a reload may
   * have been dropped meanwhile. If another account signed in, the change is not applied to its plan.
   */
  const save = useCallback<Save>(async (write, patch) => {
    const requestedFor = activeUserId.current;
    writesInProgress.current += 1;
    try {
      const result = await write();
      if (patch && activeUserId.current === requestedFor) setPlan((current) => patch(current, result));
      return result;
    } finally {
      writesInProgress.current -= 1;
      if (!configured || activeUserId.current) void refresh();
    }
  }, [configured, refresh]);

  // Actions read a name through this, so they stay the same when the people list changes.
  const latestPeople = useRef(plan.people);
  latestPeople.current = plan.people;
  const personName = useCallback((id: string) => latestPeople.current.find((item) => item.id === id)?.name, []);

  const dropInvitation = useCallback((id: string) => {
    setInvitations((current) => current.filter((item) => item.id !== id));
  }, []);

  return { plan, invitations, connection, refresh, save, personName, dropInvitation };
}
