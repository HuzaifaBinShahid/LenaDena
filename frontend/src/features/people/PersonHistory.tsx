import { createElement, useMemo } from "react";
import { StyleSheet, Text as NativeText, View } from "react-native";
import { router } from "expo-router";
import { useGrowingCount } from "@/components/layout/NearEnd";
import { Button } from "@/components/ui/Button";
import { EntryTile } from "@/components/ui/EntryTile";
import { LedgerList, LedgerRow } from "@/components/ui/LedgerRow";
import { SettleActions } from "@/components/ui/SettleActions";
import type { TransactionItem } from "@/features/ledger/types";
import { describePersonEntry, groupEntriesByMonth } from "@/features/people/people";
import { formatMonth, plural } from "@/lib/format";
import { takeRows } from "@/lib/growingList";
import { makeStyles } from "@/theme/ThemeProvider";

/** Their history by month, drawn in parts: it sits inside the screen's scroll view, which says when more is needed. */
export function PersonHistory({ personId, entries, ...rows }: { personId: string; entries: readonly TransactionItem[] } & Omit<EntryListProps, "items">) {
  const styles = useStyles();
  const months = useMemo(() => groupEntriesByMonth(entries), [entries]);
  const { count, hasMore, showMore } = useGrowingCount(entries.length, personId);
  const shown = useMemo(() => takeRows(months, count), [count, months]);
  return (
    <View style={shape.months}>
      {shown.map((month, index) => (
        <View key={month.month || "undated"}>
          <View style={shape.monthHeader}>
            {createElement(NativeText, { accessibilityRole: "header", numberOfLines: 1, style: styles.monthLabel }, month.month ? formatMonth(month.month, "long", true) : "Undated")}
            {createElement(NativeText, { numberOfLines: 1, style: styles.monthCount }, plural(months[index]?.items.length ?? month.items.length, "entry", "entries"))}
          </View>
          <EntryList items={month.items} {...rows} />
        </View>
      ))}
      {hasMore ? <Button label="Show more" icon="chevron-down" iconSide="right" variant="ghost" size="sm" onPress={showMore} /> : null}
    </View>
  );
}

type EntryListProps = {
  items: TransactionItem[];
  today: string;
  settlingId: string | null;
  /** The `useShare` key in flight, so the entry being shared shows a spinner. */
  sharingId: string | null;
  onSettle: (item: TransactionItem) => void;
  onCustom: (item: TransactionItem) => void;
  onShare: (item: TransactionItem) => void;
};

function EntryList({ items, today, settlingId, sharingId, onSettle, onCustom, onShare }: EntryListProps) {
  return (
    <LedgerList>
      {items.map((item, index) => {
        const copy = describePersonEntry(item, today);
        return (
          <LedgerRow
            key={item.id}
            leading={<EntryTile icon={copy.tile.icon} tone={copy.tile.tone} {...(copy.tile.badge ? { badge: copy.tile.badge } : {})} />}
            title={copy.title}
            subtitle={copy.subtitle}
            {...(item.note?.trim() ? { note: item.note.trim() } : {})}
            amount={copy.amount}
            status={copy.status}
            divider={index > 0}
            accessibilityLabel={copy.accessibilityLabel}
            footerFlush
            footer={(
              <View style={shape.entryFooter}>
                {copy.canSettle ? (
                  <SettleActions
                    title={copy.title}
                    loading={settlingId === item.id}
                    onSettle={() => onSettle(item)}
                    onCustom={() => onCustom(item)}
                  />
                ) : null}
                <View style={shape.pairRow}>
                  {item.canEdit ? (
                    <View style={shape.pairCell}>
                      <Button
                        label="Edit"
                        icon="edit"
                        size="sm"
                        variant="soft"
                        fullWidth
                        onPress={() => router.push({ pathname: "/transaction/new", params: { id: item.id } })}
                        accessibilityHint={`Change or delete ${copy.title}`}
                      />
                    </View>
                  ) : null}
                  <View style={shape.pairCell}>
                    <Button
                      label="Share"
                      icon="share"
                      size="sm"
                      variant="soft"
                      fullWidth
                      loading={sharingId === `entry:${item.id}`}
                      onPress={() => onShare(item)}
                      accessibilityHint={`Opens the share sheet with a message about ${copy.title}`}
                    />
                  </View>
                </View>
              </View>
            )}
          />
        );
      })}
    </LedgerList>
  );
}

const useStyles = makeStyles((c) => ({
  monthLabel: {
    flexShrink: 1,
    fontFamily: "Manrope_700Bold",
    fontSize: 13,
    lineHeight: 18,
    color: c.ink,
  },
  monthCount: {
    fontFamily: "Manrope_600SemiBold",
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: c.slate,
  },
}));

const shape = StyleSheet.create({
  months: {
    gap: 18,
  },
  monthHeader: {
    marginBottom: 8,
    paddingHorizontal: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  entryFooter: {
    gap: 8,
  },
  // Edit and Share share one line, half the width each.
  pairRow: {
    flexDirection: "row",
    gap: 8,
  },
  pairCell: {
    flex: 1,
  },
});
