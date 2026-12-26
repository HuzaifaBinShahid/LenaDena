import type { AreaChartProps } from "@/components/charts/AreaChart";
import { periodPhrase, type ActivityPeriod } from "@/features/ledger/activity";

/** "in the last 30 days" | "over all time". */
export function windowIn(period: ActivityPeriod) {
  return period === "all" ? "over all time" : `in the ${periodPhrase(period)}`;
}

/** Detail under "Nothing new owed to you": nudges toward a longer window. */
export function widerWindowHint(period: ActivityPeriod) {
  if (period === "week") return "In the last 7 days. Try Month or Year.";
  if (period === "month") return "In the last 30 days. Try Year or All.";
  if (period === "year") return "In the last 12 months. Try All.";
  return "Nothing recorded on this side yet.";
}

export function isGroupScope(scope: string) {
  return scope !== "all" && scope !== "personal";
}

export type ChartSituation = {
  loading: boolean;
  offline: boolean;
  /** No entries at all, in any window. */
  noTransactions: boolean;
  /** Nothing to draw for this side, window and filters. */
  chartEmpty: boolean;
  chartFilters: number;
  listedCount: number;
  incoming: boolean;
  period: ActivityPeriod;
  currency: string;
  /** Another currency that does have entries here, when the currency can be switched. */
  otherCurrency: string | null;
};

/** What the chart shows: the curve, a skeleton, or a flat line with a message that says why it is empty. */
export function chartMessage(situation: ChartSituation): Pick<AreaChartProps, "state" | "overlay"> {
  const { loading, offline, noTransactions, chartEmpty, chartFilters, listedCount, incoming, period, currency, otherCurrency } = situation;
  const phrase = periodPhrase(period);
  if (loading) return { state: "loading", overlay: undefined };
  if (offline) {
    return { state: "flat", overlay: { icon: "alert-circle", title: "Can't reach Fairvault", detail: "Pull your history again when you're back online." } };
  }
  if (noTransactions) {
    return { state: "flat", overlay: { icon: "pulse", title: "No activity yet", detail: "Entries you add will draw your balance history here." } };
  }
  if (!chartEmpty) return { state: "ready", overlay: undefined };
  const nothingNew = incoming ? "Nothing new owed to you" : "Nothing new that you owe";
  if (chartFilters > 0) {
    // Filters leave nothing to chart. When the list still shows the other side, say which side is empty.
    const where = period === "all" ? "yet" : `in the ${phrase}`;
    return {
      state: "flat",
      overlay: listedCount === 0
        ? { icon: "filter", title: "No matches", detail: `Nothing matches these filters ${where}.` }
        : { icon: "filter", title: nothingNew, detail: `Nothing on this side matches these filters ${where}.` },
    };
  }
  const detail = otherCurrency
    ? period === "all"
      ? `No ${currency} entries on this side yet. Switch to ${otherCurrency} above.`
      : `No ${currency} entries in the ${phrase}. Switch to ${otherCurrency} above.`
    : widerWindowHint(period);
  return { state: "flat", overlay: { icon: "calendar", title: nothingNew, detail } };
}
