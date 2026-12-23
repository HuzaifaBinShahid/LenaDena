import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { router, type Href } from "expo-router";
import { Button } from "@/components/ui/Button";
import { EntryTile } from "@/components/ui/EntryTile";
import { LedgerRow } from "@/components/ui/LedgerRow";
import { SettleActions } from "@/components/ui/SettleActions";
import { canChange } from "@/features/ledger/editRules";
import { describeTransaction, personLink } from "@/features/ledger/rowCopy";
import type { Person, TransactionItem } from "@/features/ledger/types";
import { useTheme } from "@/theme/ThemeProvider";

/** Saved people live at /person/[id]. The cast keeps typed routes happy until that route is generated. */
function openPerson(id: string) {
  router.push(`/person/${encodeURIComponent(id)}` as Href);
}

export type ActivityRowProps = {
  item: TransactionItem;
  today: string;
  divider: boolean;
  people: ReadonlyMap<string, Person>;
  settling: boolean;
  sharing: boolean;
  onSettle: (item: TransactionItem) => void;
  onCustom: (item: TransactionItem) => void;
  onShare: (item: TransactionItem, personName?: string) => void | Promise<void>;
};

/** One entry in Activity's history. Memoised, so settling or sharing one entry never draws the others again. */
export const ActivityRow = memo(function ActivityRow({ item, today, divider, people, settling, sharing, onSettle, onCustom, onShare }: ActivityRowProps) {
  const { colors: c } = useTheme();
  const copy = describeTransaction(item, { context: "activity", today });
  const person = personLink(item, people);
  const row = {
    // The ring cuts the corner badge into the list surface (LedgerList paints `raised`).
    leading: <EntryTile icon={copy.tile.icon} tone={copy.tile.tone} badge={copy.tile.badge} ringColor={c.raised} />,
    title: copy.title,
    subtitle: item.editedAt ? `${copy.subtitle} · Edited` : copy.subtitle,
    amount: copy.amount,
    status: copy.status,
    divider,
    accessibilityLabel: copy.accessibilityLabel,
  };
  if (!copy.canSettle) {
    // A row is either pressable or carries footer buttons, so only rows without "Mark settled" open the person.
    if (person) return <LedgerRow {...row} onPress={() => openPerson(person.id)} chevron accessibilityHint={person.hint} />;
    // A group expense the person may change opens its edit screen.
    if (item.source === "group" && item.kind === "expense" && canChange(item)) {
      return <LedgerRow {...row} onPress={() => router.push({ pathname: "/expense/new", params: { expenseId: item.id } })} chevron accessibilityHint="Change or delete this expense" />;
    }
    return <LedgerRow {...row} />;
  }
  return (
    <LedgerRow
      {...row}
      footerFlush
      footer={(
        <View style={styles.rowActions}>
          <SettleActions title={copy.title} loading={settling} onSettle={() => onSettle(item)} onCustom={() => onCustom(item)} />
          {person ? (
            <Button
              label={person.label}
              icon="person-circle"
              size="md"
              variant="ghost"
              onPress={() => openPerson(person.id)}
              accessibilityHint={person.hint}
            />
          ) : null}
          <View style={styles.pairRow}>
            {item.canEdit ? (
              <View style={styles.pairCell}>
                <Button
                  label="Edit"
                  icon="edit"
                  size="md"
                  variant="soft"
                  fullWidth
                  onPress={() => router.push({ pathname: "/transaction/new", params: { id: item.id } })}
                  accessibilityHint={`Change or delete ${copy.title}`}
                />
              </View>
            ) : null}
            <View style={styles.pairCell}>
              <Button
                label="Share"
                icon="share"
                size="md"
                variant="soft"
                fullWidth
                loading={sharing}
                onPress={() => onShare(item, item.counterparty)}
                accessibilityHint={`Opens the share sheet with a message about ${copy.title}`}
              />
            </View>
          </View>
        </View>
      )}
    />
  );
});

const styles = StyleSheet.create({
  rowActions: {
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
