import { createElement, useMemo } from "react";
import { Text as NativeText, View } from "react-native";
import { EmptyState } from "@/components/layout/EmptyState";
import { useGrowingCount } from "@/components/layout/NearEnd";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Button } from "@/components/ui/Button";
import { LedgerList } from "@/components/ui/LedgerRow";
import { Spinner } from "@/components/ui/Spinner";
import { ActivityRow } from "@/features/home/ActivityRow";
import type { ActivityFilters } from "@/features/home/activity/useActivityFilters";
import { groupByDay, periodPhrase } from "@/features/ledger/activity";
import type { Person, TransactionItem } from "@/features/ledger/types";
import { plural, relativeDayLabel } from "@/lib/format";
import { takeRows } from "@/lib/growingList";
import { layout } from "@/theme/layout";
import { makeStyles } from "@/theme/ThemeProvider";

type ActivityHistoryProps = {
  filters: ActivityFilters;
  items: TransactionItem[];
  /** Changes with the filters, so the list starts from its first part again. */
  listKey: string;
  /** Matching entries from before this window. */
  olderCount: number;
  people: readonly Person[];
  loading: boolean;
  offline: boolean;
  noTransactions: boolean;
  settlingId: string | null;
  /** The `useShare` key in flight. */
  sharingId: string | null;
  onSettle: (item: TransactionItem) => void;
  onCustom: (item: TransactionItem) => void;
  onShare: (item: TransactionItem, personName?: string) => void | Promise<void>;
  onRetry: () => void;
  onAddEntry: () => void;
};

/** Every matching entry by day, drawn in parts, or the reason there is nothing to show. */
export function ActivityHistory(props: ActivityHistoryProps) {
  const { filters, items, loading, offline, noTransactions } = props;
  const styles = useStyles();
  const { period, listSides } = filters.query;
  const detail = loading
    ? "Loading your history"
    : offline
      ? "Unavailable while offline"
      : noTransactions
        ? "Nothing recorded yet"
        : `${plural(items.length, "entry", "entries")} · ${periodPhrase(period)}${listSides === "side" ? " · one side" : ""}${filters.currencies.length >= 2 ? " · all currencies" : ""}`;

  return (
    <View style={styles.section}>
      <SectionHeader title="History" detail={detail} style={styles.header} />
      {loading || offline || items.length === 0 ? <HistoryNotice {...props} /> : <HistoryDays {...props} />}
    </View>
  );
}

function HistoryNotice({ filters, olderCount, loading, offline, noTransactions, onRetry, onAddEntry }: ActivityHistoryProps) {
  const styles = useStyles();
  const { period, status } = filters.query;
  const showAllTime = () => filters.setPeriod("all");
  if (loading) {
    return (
      <LedgerList>
        <View style={styles.spinnerBlock}><Spinner /></View>
      </LedgerList>
    );
  }
  if (offline) {
    return (
      <EmptyState
        icon="alert-circle"
        title="History unavailable"
        detail="Your history will appear once Fairvault reconnects."
        action={{ label: "Try again", onPress: onRetry }}
      />
    );
  }
  if (noTransactions) {
    return (
      <EmptyState
        icon="pulse"
        illustration="activity"
        title="No balance history yet"
        detail="Add an individual or group entry and it shows up here, grouped by day."
        action={{ label: "Add entry", icon: "plus", onPress: onAddEntry }}
      />
    );
  }
  if (filters.filterCount > 0) {
    return (
      <EmptyState
        icon="filter"
        title="No matching activity"
        detail={filters.groupScope && status !== "all" ? "Group history has no open or settled status. Set Status to All." : "Try clearing one or more filters."}
        action={{ label: "Clear filters", onPress: filters.clearFilters }}
        {...(period !== "all" && olderCount > 0 ? { secondaryAction: { label: "Show all time", icon: "calendar" as const, onPress: showAllTime } } : {})}
      />
    );
  }
  return (
    <LedgerList>
      <EmptyState
        variant="inset"
        icon="calendar"
        title={`Nothing in the ${periodPhrase(period)}`}
        detail="Older entries are still in your history."
        action={{ label: "Show all time", icon: "calendar", onPress: showAllTime }}
      />
    </LedgerList>
  );
}

function HistoryDays({ filters, items, listKey, olderCount, people, settlingId, sharingId, onSettle, onCustom, onShare }: ActivityHistoryProps) {
  const styles = useStyles();
  const { period, today } = filters.query;
  const days = useMemo(() => groupByDay(items), [items]);
  const peopleById = useMemo(() => new Map(people.map((person) => [person.id, person])), [people]);
  const { count, hasMore, showMore } = useGrowingCount(items.length, listKey);
  const shownDays = useMemo(() => takeRows(days, count), [count, days]);
  return (
    <View style={styles.days}>
      {shownDays.map((day, dayIndex) => (
        <View key={day.date}>
          <View style={styles.dayHeader}>
            {createElement(NativeText, { accessibilityRole: "header", numberOfLines: 1, style: styles.dayLabel }, relativeDayLabel(day.date, today))}
            {createElement(NativeText, { numberOfLines: 1, style: styles.dayCount }, plural(days[dayIndex]?.items.length ?? day.items.length, "entry", "entries"))}
          </View>
          <LedgerList>
            {day.items.map((item, index) => (
              <ActivityRow
                key={`${item.source}-${item.id}`}
                item={item}
                today={today}
                divider={index > 0}
                people={peopleById}
                settling={settlingId === item.id}
                sharing={sharingId === `entry:${item.id}`}
                onSettle={onSettle}
                onCustom={onCustom}
                onShare={onShare}
              />
            ))}
          </LedgerList>
        </View>
      ))}
      {hasMore ? (
        <View style={styles.olderFooter}>
          <Button label="Show more" icon="chevron-down" iconSide="right" variant="ghost" size="sm" onPress={showMore} />
        </View>
      ) : null}
      {!hasMore && period !== "all" && olderCount > 0 ? (
        <View style={styles.olderFooter}>
          {createElement(NativeText, { style: styles.olderLabel }, plural(olderCount, "older entry", "older entries"))}
          <Button label="Show all time" icon="calendar" variant="ghost" size="sm" onPress={() => filters.setPeriod("all")} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  section: {
    marginTop: layout.sectionGap,
    paddingHorizontal: 20,
  },
  header: {
    marginBottom: 14,
  },
  spinnerBlock: {
    minHeight: 120,
    alignItems: "center",
    justifyContent: "center",
  },
  days: {
    gap: 18,
  },
  dayHeader: {
    marginBottom: 8,
    paddingHorizontal: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  dayLabel: {
    flexShrink: 1,
    fontFamily: "Manrope_700Bold",
    fontSize: 13,
    lineHeight: 18,
    color: c.ink,
  },
  dayCount: {
    fontFamily: "Manrope_600SemiBold",
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: c.slate,
  },
  olderFooter: {
    marginTop: 4,
    alignItems: "center",
    gap: 4,
  },
  olderLabel: {
    fontFamily: "Manrope_500Medium",
    fontSize: 12,
    lineHeight: 16,
    color: c.slate,
  },
}));
