import { memo, useMemo, useState } from "react";
import { Text as NativeText, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { CARD, heroCardSize } from "@/components/groups/LayeredGroupCard";
import { MemberRow, MemberRowCreate, MemberRowLoading } from "@/components/groups/MemberRow";
import { Button } from "@/components/ui/Button";
import { GroupExpenses } from "@/features/groups/GroupExpenses";
import { useGroupInvite } from "@/features/groups/useGroupInvite";
import { clampIndex, GroupCarousel } from "@/features/home/groups/GroupCarousel";
import { GroupStagePlaceholder } from "@/features/home/groups/GroupStagePlaceholder";
import type { HomeTabProps } from "@/features/home/tab-props";
import { indexGroupTransactions } from "@/features/ledger/groupLedger";
import { useLedgerActions, useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { getPlanState } from "@/features/ledger/planState";
import type { TransactionItem } from "@/features/ledger/types";
import { layout } from "@/theme/layout";
import { shadows } from "@/theme/shadows";
import { makeStyles } from "@/theme/ThemeProvider";

const STAGE_GAP = 12;
const NO_ROWS: readonly TransactionItem[] = [];

/** Groups tab (§3.4): lavender band with the layered card carousel, the member row and the group's recent expenses. */
export const GroupsView = memo(function GroupsView(_props: HomeTabProps) {
  const { plan, connection } = useLedgerPlan();
  const { refresh } = useLedgerActions();
  const styles = useStyles();
  const { width: windowWidth } = useWindowDimensions();
  const column = Math.min(windowWidth, layout.contentMax);
  const card = heroCardSize(column);
  const stageHeight = CARD.PAD_TOP + card.height + CARD.PAD_BOTTOM;
  const planState = getPlanState(plan, connection);
  const groups = plan.groups;
  const transactions = plan.transactions;
  const rowsByGroup = useMemo(() => indexGroupTransactions({ transactions }), [transactions]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>();
  const selected = groups[clampIndex(groups.findIndex((group) => group.id === selectedGroupId), groups.length)];
  const { invite, inviting } = useGroupInvite(selected);
  const waiting = planState === "loading" || planState === "offline";

  const detail = planState === "loading"
    ? "Loading your circles"
    : planState === "offline"
      ? "Your circles will show once Fairvault reconnects."
      : groups.length > 1
        ? "Swipe cards to switch groups"
        : groups.length === 1
          ? "Your circle"
          : "Split trips, flats and dinners with the people you share them with.";

  const openCreate = () => router.push("/group/new");

  return (
    <View>
      <View style={styles.band}>
        <View style={[styles.column, { width: column }]}>
          <View style={styles.topRow}>
            <NativeText maxFontSizeMultiplier={1.4} style={styles.topDetail}>{detail}</NativeText>
            <Button label="New group" icon="plus" size="sm" variant="secondary" onPress={openCreate} />
          </View>
          {waiting || !groups.length ? (
            <View style={styles.stageGap}>
              <GroupStagePlaceholder planState={planState} card={card} height={stageHeight} onRetry={() => void refresh()} />
            </View>
          ) : (
            <GroupCarousel
              groups={groups}
              selectedId={selectedGroupId}
              onSelect={setSelectedGroupId}
              rowsByGroup={rowsByGroup}
              currentUserId={plan.user.id}
              card={card}
              column={column}
              height={stageHeight}
              gap={STAGE_GAP}
            />
          )}
        </View>
      </View>

      <View style={[styles.column, { width: column }]}>
        {planState === "loading" ? (
          <MemberRowLoading style={styles.memberGap} />
        ) : planState === "offline" ? null : selected ? (
          <MemberRow group={selected} currentUserId={plan.user.id} mode="members" onInvite={() => void invite()} inviting={inviting} style={styles.memberGap} />
        ) : (
          <MemberRowCreate onPress={openCreate} style={styles.memberGap} />
        )}

        <GroupExpenses
          group={selected}
          planState={planState}
          rows={selected ? rowsByGroup.get(selected.id) ?? NO_ROWS : NO_ROWS}
          currentUserId={plan.user.id}
          mode="preview"
          onInvite={() => void invite()}
          style={styles.expensesGap}
        />
      </View>
    </View>
  );
});

const useStyles = makeStyles((c, { isDark }) => ({
  // The lavender band under the header; app/index.tsx paints the header above it in the same c.lavenderSoft.
  band: {
    backgroundColor: c.lavenderSoft,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingBottom: 16,
    // A shadow can't separate dark surfaces, so in dark the band's lower edge is a hairline instead.
    ...(isDark ? { borderBottomWidth: 1, borderBottomColor: c.line } : shadows.band),
  },
  column: {
    alignSelf: "center",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  topDetail: {
    flex: 1,
    minWidth: 0,
    fontFamily: "Manrope_500Medium",
    fontSize: 13,
    lineHeight: 18,
    color: c.slate,
  },
  stageGap: {
    marginTop: STAGE_GAP,
  },
  memberGap: {
    marginTop: 22,
  },
  expensesGap: {
    marginTop: 28,
    paddingHorizontal: 20,
  },
}));
