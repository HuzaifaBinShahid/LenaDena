import { describe, expect, it } from "vitest";
import { chartMessage, isGroupScope, widerWindowHint, windowIn, type ChartSituation } from "./activityCopy";

const base: ChartSituation = {
  loading: false, offline: false, noTransactions: false, chartEmpty: true, chartFilters: 0, listedCount: 0,
  incoming: true, period: "month", currency: "PKR", otherCurrency: null,
};

describe("chartMessage", () => {
  it("draws the curve only when there is something to draw", () => {
    expect(chartMessage({ ...base, chartEmpty: false })).toEqual({ state: "ready", overlay: undefined });
    expect(chartMessage({ ...base, loading: true, chartEmpty: false }).state).toBe("loading");
  });

  it("explains being offline or new before anything else", () => {
    expect(chartMessage({ ...base, offline: true, noTransactions: true }).overlay?.title).toBe("Can't reach Fairvault");
    expect(chartMessage({ ...base, noTransactions: true, chartFilters: 1 }).overlay?.title).toBe("No activity yet");
  });

  it("says whether the filters or just this side are empty", () => {
    expect(chartMessage({ ...base, chartFilters: 1 }).overlay).toMatchObject({ title: "No matches", detail: "Nothing matches these filters in the last 30 days." });
    expect(chartMessage({ ...base, chartFilters: 1, listedCount: 2, incoming: false, period: "all" }).overlay)
      .toMatchObject({ title: "Nothing new that you owe", detail: "Nothing on this side matches these filters yet." });
  });

  it("suggests another currency, then a longer window", () => {
    expect(chartMessage({ ...base, otherCurrency: "USD" }).overlay?.detail).toBe("No PKR entries in the last 30 days. Switch to USD above.");
    expect(chartMessage({ ...base, otherCurrency: "USD", period: "all" }).overlay?.detail).toBe("No PKR entries on this side yet. Switch to USD above.");
    expect(chartMessage(base).overlay?.detail).toBe(widerWindowHint("month"));
  });
});

it("names windows and scopes", () => {
  expect(windowIn("all")).toBe("over all time");
  expect(windowIn("week")).toBe("in the last 7 days");
  expect([isGroupScope("all"), isGroupScope("personal"), isGroupScope("g1")]).toEqual([false, false, true]);
});
