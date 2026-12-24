import { memo, useCallback, useMemo, useRef, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import * as Haptics from "expo-haptics";
import { SettleEntryModal } from "@/components/ui/SettleEntryModal";
import { ActivityAxis } from "@/features/home/activity/ActivityAxis";
import { ActivityCategories } from "@/features/home/activity/ActivityCategories";
import { chartMessage } from "@/features/home/activity/activityCopy";
import { ActivityHistory } from "@/features/home/activity/ActivityHistory";
import { ActivityPanel } from "@/features/home/activity/ActivityPanel";
import { useActivityFilters } from "@/features/home/activity/useActivityFilters";
import { ActivityFilterSheet } from "@/features/home/ActivityFilterSheet";
import type { HomeTabProps } from "@/features/home/tab-props";
import {
  bucketSeries,
  buildBuckets,
  buildCategories,
  chartFilterCount,
  chartItems,
  fallbackCategories,
  filterList,
  getSideBalance,
  olderEntryCount,
  otherCurrencyWithData,
  type Category,
} from "@/features/ledger/activity";
import { useLedgerActions, useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { getPlanState } from "@/features/ledger/planState";
import type { TransactionItem } from "@/features/ledger/types";
import { useSettleEntry } from "@/features/ledger/useSettleEntry";
import { useShare } from "@/features/share/useShare";
import { formatMoney } from "@/lib/format";
import { useToday } from "@/lib/useToday";
import { layout } from "@/theme/layout";

const settleCopy = {
  nameOf: (item: TransactionItem) => item.counterparty?.trim() || "them",
  settledText: (item: TransactionItem) => `${item.title} left your open balance and stays in Activity.`,
};

/** Activity tab: the chart of what was added, where it comes from, and the history. Its parts live in `activity/`. */
export const ActivityView = memo(function ActivityView({ onAddEntry }: HomeTabProps) {
  const { plan, connection } = useLedgerPlan();
  const { refresh } = useLedgerActions();
  const { shareEntry, sharing } = useShare();
  const { width: windowWidth } = useWindowDimensions();
  const col = Math.min(windowWidth, layout.contentMax);
  const today = useToday();
  const filters = useActivityFilters(plan, today);
  const { query, currencies, groupScope, filterCount } = filters;
  const { side, listSides, period, scope, kind, status, currency } = query;
  const { settle, choose, settlingId, modal } = useSettleEntry(settleCopy);
  const [selection, setSelection] = useState<{ key: string; index: number } | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [chartWidth, setChartWidth] = useState(0);
  const openFilters = () => setSheetVisible(true);

  const planState = getPlanState(plan, connection);
  const loading = planState === "loading";
  const offline = planState === "offline";
  const unavailable = loading || offline;
  const noTransactions = !unavailable && plan.transactions.length === 0;
  const planStatus = { loading, offline, noTransactions };

  const scopeName = scope === "personal" ? "Personal" : groupScope ? plan.groups.find((group) => group.id === scope)?.name ?? "Group" : null;
  const buckets = useMemo(() => buildBuckets(plan, period, today), [plan, period, today]);
  const series = useMemo(() => bucketSeries(chartItems(plan, query), buckets, today), [plan, query, buckets, today]);
  const listItems = useMemo(() => filterList(plan, query), [plan, query]);
  const categories = useMemo<Category[]>(() => {
    const built = buildCategories(plan, query);
    return built.length ? built : fallbackCategories(plan, query);
  }, [plan, query]);
  const olderCount = useMemo(() => olderEntryCount(plan, query), [plan, query]);
  const showCurrencyPills = !unavailable && currencies.length >= 2 && !groupScope;

  // Selection belongs to one query; any change of side, window, currency or filter snaps back to the peak.
  const queryKey = [side, period, currency, scope, kind, status].join("|");
  const count = series.values.length;
  const rawIndex = selection?.key === queryKey ? selection.index : series.peakIndex;
  const activeIndex = rawIndex === null || count === 0 ? null : Math.min(count - 1, Math.max(0, rawIndex));

  const latest = useRef({ queryKey, activeIndex });
  latest.current = { queryKey, activeIndex };
  const onSelectBucket = useCallback((index: number) => {
    const current = latest.current;
    if (index === current.activeIndex) return;
    setSelection({ key: current.queryKey, index });
    void Haptics.selectionAsync().catch(() => undefined);
  }, []);

  const onColumnLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width * 10) / 10;
    setChartWidth((current) => (current === width ? current : width));
  };

  const chartEmpty = series.totalMinor <= 0;
  const { state: chartState, overlay } = chartMessage({
    ...planStatus,
    chartEmpty,
    chartFilters: chartFilterCount(query),
    listedCount: listItems.length,
    incoming: side === "incoming",
    period,
    currency,
    otherCurrency: showCurrencyPills && chartEmpty ? otherCurrencyWithData(plan, query) : null,
  });
  const selectedIndex = chartState === "ready" ? activeIndex : null;
  const activeBucket = activeIndex === null ? undefined : buckets[activeIndex];
  const activeText = formatMoney(activeIndex === null ? 0 : series.values[activeIndex] ?? 0, currency);

  return (
    <View>
      <ActivityPanel
        {...planStatus}
        filters={filters}
        width={col}
        balanceMinor={getSideBalance(plan, side, currency, scope)}
        scopeName={scopeName}
        totalMinor={series.totalMinor}
        showCurrencyPills={showCurrencyPills}
        onColumnLayout={onColumnLayout}
        onOpenFilters={openFilters}
        chart={{
          width: chartWidth,
          values: series.values,
          activeIndex: selectedIndex,
          tooltip: selectedIndex === null ? null : activeText,
          state: chartState,
          overlay,
          animationKey: `${queryKey}|${planState}`,
          onSelect: onSelectBucket,
          accessibilityValue: activeBucket ? `${activeBucket.a11yLabel}, ${activeText}` : formatMoney(series.totalMinor, currency),
        }}
      />
      <View style={[styles.column, { width: col }]}>
        <ActivityAxis width={chartWidth} buckets={buckets} count={count} selectedIndex={selectedIndex} />
        <ActivityCategories {...planStatus} filters={filters} categories={categories} hasGroups={plan.groups.length > 0} onOpenFilters={openFilters} />
        <ActivityHistory
          {...planStatus}
          filters={filters}
          items={listItems}
          listKey={`${queryKey}|${listSides}`}
          olderCount={olderCount}
          people={plan.people}
          settlingId={settlingId}
          sharingId={sharing}
          onSettle={settle}
          onCustom={choose}
          onShare={shareEntry}
          onRetry={() => void refresh()}
          onAddEntry={onAddEntry}
        />
      </View>

      <ActivityFilterSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        period={period}
        onPeriodChange={filters.setPeriod}
        scope={scope}
        onScopeChange={filters.setScope}
        kind={kind}
        onKindChange={filters.setKind}
        status={status}
        onStatusChange={filters.setStatus}
        balance={listSides === "both" ? "both" : side}
        onBalanceChange={filters.changeBalance}
        groups={plan.groups}
        activeCount={filterCount}
        resultCount={listItems.length}
        onClear={filters.clearFilters}
      />
      <SettleEntryModal {...modal} />
    </View>
  );
});

const styles = StyleSheet.create({
  column: {
    alignSelf: "center",
  },
});
