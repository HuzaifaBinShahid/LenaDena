import { createElement, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Text as NativeText, View } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { router } from "expo-router";
import { ExpenseViewChip } from "@/components/groups/ExpenseViewChip";
import { ExpenseViewSheet } from "@/components/groups/ExpenseViewSheet";
import { EmptyState } from "@/components/layout/EmptyState";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Button } from "@/components/ui/Button";
import { EntryTile } from "@/components/ui/EntryTile";
import { LedgerList, LedgerRow } from "@/components/ui/LedgerRow";
import { Spinner } from "@/components/ui/Spinner";
import { canChange } from "@/features/ledger/editRules";
import { defaultGroupExpenseView, getGroupTransactions, type GroupExpenseView } from "@/features/ledger/groupLedger";
import type { PlanState } from "@/features/ledger/planState";
import { describeTransaction } from "@/features/ledger/rowCopy";
import type { Group, TransactionItem } from "@/features/ledger/types";
import { useToday } from "@/lib/useToday";
import { makeStyles, useTheme } from "@/theme/ThemeProvider";

const PREVIEW_ROWS = 5;
const PAGE_ROWS = 20;

type GroupExpensesProps = {
  /** The selected group; undefined when there are no groups (or none loaded yet). */
  group: Group | undefined;
  planState: PlanState;
  rows: readonly TransactionItem[];
  currentUserId: string;
  /** preview: first 5 rows plus "See all" (Groups tab). full: 20 at a time with "Show more" (group detail). */
  mode: "preview" | "full";
  onInvite: () => void;
  style?: StyleProp<ViewStyle>;
};

/** "Recent expenses" section with the sort/filter chip and sheet, and every empty, loading and offline state (§3.4, §3.5). */
export function GroupExpenses({ group, planState, rows, currentUserId, mode, onInvite, style }: GroupExpensesProps) {
  const styles = useStyles();
  const { colors: c } = useTheme();
  const reduceMotion = useReducedMotion();
  const [view, setView] = useState<GroupExpenseView>(defaultGroupExpenseView);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [limit, setLimit] = useState(mode === "preview" ? PREVIEW_ROWS : PAGE_ROWS);
  const visibleRows = useMemo(() => getGroupTransactions([...rows], view), [rows, view]);
  const today = useToday();
  const hasRows = rows.length > 0;
  const groupId = group?.id;

  // A new view or group starts from the first page again.
  useEffect(() => {
    setLimit(mode === "preview" ? PREVIEW_ROWS : PAGE_ROWS);
  }, [groupId, mode, view]);

  const changeView = useCallback((next: GroupExpenseView) => setView(next), []);
  const addExpense = () => {
    if (groupId) router.push({ pathname: "/expense/new", params: { groupId } });
  };

  let content: ReactNode;
  if (planState === "loading" && !group) {
    content = (
      <LedgerList>
        <View style={styles.loadingBlock}>
          <Spinner />
          <NativeText maxFontSizeMultiplier={1.4} style={styles.loadingLabel}>Loading expenses</NativeText>
        </View>
      </LedgerList>
    );
  } else if (planState === "offline" && !group) {
    content = (
      <LedgerList>
        <EmptyState variant="inset" icon="alert-circle" title="Waiting for Fairvault" detail="Your expenses will appear once Fairvault reconnects." />
      </LedgerList>
    );
  } else if (!group) {
    content = (
      <LedgerList>
        <EmptyState
          variant="inset"
          icon="file-text"
          illustration="expenses"
          title="No expenses yet"
          detail="Once you're in a group, shared costs show up here with who owes whom."
        />
      </LedgerList>
    );
  } else if (!hasRows) {
    const solo = !group.members.some((member) => member.id !== currentUserId);
    const name = group.name.trim() || "this group";
    content = solo ? (
      <LedgerList>
        <EmptyState
          variant="inset"
          icon="user-plus"
          illustration="groups"
          title="Invite friends to start splitting"
          detail={`${name} only has you so far. Share an invite link, then add expenses to split.`}
          action={{ label: "Invite friends", icon: "user-plus", onPress: onInvite }}
          secondaryAction={{ label: "Add expense", icon: "plus", onPress: addExpense }}
        />
      </LedgerList>
    ) : (
      <LedgerList>
        <EmptyState
          variant="inset"
          icon="file-text"
          illustration="expenses"
          title={`No expenses in ${name} yet`}
          detail="Add the first shared cost. Fairvault splits it and keeps track of who owes whom."
          action={{ label: "Add expense", icon: "plus", onPress: addExpense }}
        />
      </LedgerList>
    );
  } else if (!visibleRows.length) {
    content = (
      <LedgerList>
        <EmptyState
          variant="inset"
          icon="filter"
          title="Nothing matches this view"
          detail="Try another sort or show all expenses."
          action={{ label: "Show all", onPress: () => setView({ ...defaultGroupExpenseView }) }}
        />
      </LedgerList>
    );
  } else {
    const shown = visibleRows.slice(0, limit);
    const remaining = visibleRows.length - shown.length;
    content = (
      <>
        <LedgerList>
          {shown.map((item, index) => {
            const copy = describeTransaction(item, { context: "group", today });
            // An expense the person may change opens its edit screen; payments and other people's expenses stay static.
            const open = item.kind === "expense" && canChange(item)
              ? () => router.push({ pathname: "/expense/new", params: { expenseId: item.id } })
              : undefined;
            const row = {
              leading: <EntryTile icon={copy.tile.icon} tone={copy.tile.tone} badge={copy.tile.badge} ringColor={c.raised} />,
              title: copy.title,
              subtitle: item.editedAt ? `${copy.subtitle} · Edited` : copy.subtitle,
              amount: copy.amount,
              status: copy.status,
              divider: index > 0,
              accessibilityLabel: copy.accessibilityLabel,
            };
            return open
              ? <LedgerRow key={item.id} {...row} onPress={open} chevron accessibilityHint="Change or delete this expense" />
              : <LedgerRow key={item.id} {...row} />;
          })}
        </LedgerList>
        {remaining > 0 ? (
          <View style={styles.more}>
            {mode === "preview" ? (
              <Button
                label={`See all ${visibleRows.length} in ${group.name}`}
                icon="arrow-right"
                iconSide="right"
                variant="ghost"
                onPress={() => router.push({ pathname: "/group/[id]", params: { id: group.id } })}
              />
            ) : (
              <Button label="Show more" icon="chevron-down" iconSide="right" variant="ghost" onPress={() => setLimit((current) => current + PAGE_ROWS)} />
            )}
          </View>
        ) : null}
      </>
    );
  }

  return (
    <View style={style}>
      <SectionHeader
        title="Recent expenses"
        trailing={group && hasRows ? <ExpenseViewChip view={view} onPress={() => setSheetVisible(true)} /> : undefined}
      />
      {createElement(
        Animated.View,
        { key: groupId ?? planState, entering: reduceMotion ? undefined : FadeIn.duration(180) },
        content,
      )}
      {group && hasRows ? (
        <ExpenseViewSheet visible={sheetVisible} view={view} onChange={changeView} onClose={() => setSheetVisible(false)} />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  loadingBlock: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  loadingLabel: {
    fontFamily: "Manrope_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: c.slate,
  },
  more: {
    marginTop: 8,
    alignItems: "center",
  },
}));
