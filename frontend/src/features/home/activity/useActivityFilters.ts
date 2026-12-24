import { useMemo, useState } from "react";
import type { BalanceChoice } from "@/features/home/ActivityFilterSheet";
import { isGroupScope } from "@/features/home/activity/activityCopy";
import { activeFilterCount, listCurrencies, resolveCurrency, type ActivityPeriod, type ActivityQuery } from "@/features/ledger/activity";
import type { Plan, TransactionDirection, TransactionKind, TransactionStatus } from "@/features/ledger/types";

/** What Activity is showing: side, window, source, type, status and currency, and how each one changes. */
export function useActivityFilters(plan: Plan, today: string) {
  const [side, setSide] = useState<TransactionDirection>("incoming");
  const [listSides, setListSides] = useState<"both" | "side">("both");
  const [period, setPeriod] = useState<ActivityPeriod>("month");
  const [scope, setScope] = useState<string>("all");
  const [kind, setKind] = useState<"all" | TransactionKind>("all");
  const [status, setStatus] = useState<"all" | TransactionStatus>("all");
  const [currencyChoice, setCurrencyChoice] = useState<string | null>(null);

  const currencies = useMemo(() => listCurrencies(plan), [plan]);
  const currency = resolveCurrency(plan, { scope, side, preferred: currencyChoice });
  const groupScope = isGroupScope(scope);

  const query = useMemo<ActivityQuery>(
    () => ({ side, listSides, period, scope, kind, status, currency, today }),
    [side, listSides, period, scope, kind, status, currency, today],
  );

  const changeSide = (next: TransactionDirection) => {
    if (next === side) return;
    // Keep the chart currency steady across the switch instead of re-resolving it for the other side.
    if (currencies.length >= 2 && !groupScope) setCurrencyChoice(currency);
    setSide(next);
  };

  const changeBalance = (value: BalanceChoice) => {
    if (value === "both") {
      setListSides("both");
      return;
    }
    changeSide(value);
    setListSides("side");
  };

  const clearFilters = () => {
    setScope("all");
    setKind("all");
    setStatus("all");
    setListSides("both");
  };

  const toggleScope = (key: string) => setScope((current) => (current === key ? "all" : key));

  return {
    query,
    currencies,
    groupScope,
    filterCount: activeFilterCount(query),
    changeSide,
    changeBalance,
    clearFilters,
    toggleScope,
    setPeriod,
    setScope,
    setKind,
    setStatus,
    setCurrency: setCurrencyChoice,
  };
}

export type ActivityFilters = ReturnType<typeof useActivityFilters>;
