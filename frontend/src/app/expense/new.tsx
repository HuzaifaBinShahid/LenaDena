import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { CHIP_MUTED, COMPACT_CARD, FormNoGroup, LayeredGroupCard } from "@/components/groups/LayeredGroupCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { PageHeader } from "@/components/layout/PageHeader";
import { FormLoading } from "@/components/ledger/FormLoading";
import { Screen } from "@/components/ui/Screen";
import { Text } from "@/components/ui/Text";
import { TopTabs } from "@/components/ui/TopTabs";
import { DetailsStep } from "@/features/expenses/DetailsStep";
import { FinishStep } from "@/features/expenses/FinishStep";
import { SplitStep } from "@/features/expenses/SplitStep";
import { formSteps, stepRank } from "@/features/expenses/steps";
import { UneditableExpense } from "@/features/expenses/UneditableExpense";
import { useExpenseForm } from "@/features/expenses/useExpenseForm";
import { groupSkin } from "@/features/groups/groupSkin";
import { useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { getPlanState } from "@/features/ledger/planState";
import { leaveForm } from "@/features/navigation/leaveForm";
import { formatMoney } from "@/lib/format";
import { layout } from "@/theme/layout";

/** Screen padding (px-[18px] on each side). */
const SCREEN_GUTTERS = 36;

/**
 * Add a group expense in three steps. `?expenseId=` edits an existing one instead: the same steps, filled in from the
 * saved expense, with Delete at the end. Only whoever added or paid it may edit, and not once someone in it has left
 * the group (the server decides; `canEdit` says); the group and the payer never change.
 */
export default function NewExpenseScreen() {
  const params = useLocalSearchParams<{ groupId?: string; receiptUri?: string; expenseId?: string }>();
  const editingId = typeof params.expenseId === "string" && params.expenseId ? params.expenseId : undefined;
  const { plan, connection } = useLedgerPlan();
  const { width: windowWidth } = useWindowDimensions();
  const form = useExpenseForm({ groupId: params.groupId, receiptUri: params.receiptUri, editingId });
  const { detail, group, loadState, step } = form;
  const planState = getPlanState(plan, connection);
  const cardWidth = Math.min(windowWidth, layout.contentMax) - SCREEN_GUTTERS - COMPACT_CARD.MARGIN_LEFT;

  if (editingId) {
    const title = "Edit expense";
    const subtitle = "Change the details or the split";
    if (loadState === "error") {
      return (
        <Screen>
          <PageHeader title={title} subtitle={subtitle} />
          <EmptyState icon="alert-circle" title="This expense isn't available" detail={form.loadError || "It may have been deleted, or it belongs to a group you're not in."} action={{ label: "Go back", onPress: leaveForm }} />
        </Screen>
      );
    }
    if (loadState === "loading" || !detail || (!group && planState === "loading")) {
      return (
        <Screen>
          <PageHeader title={title} subtitle={subtitle} />
          <FormLoading label="Loading this expense" />
        </Screen>
      );
    }
    if (!group) {
      return (
        <Screen>
          <PageHeader title={title} subtitle={subtitle} />
          <EmptyState icon="alert-circle" title="This group isn't available" detail="You may have left it." action={{ label: "Go back", onPress: leaveForm }} />
        </Screen>
      );
    }
    if (!detail.canEdit) {
      return (
        <Screen>
          <PageHeader title={title} subtitle={`${detail.eventName} · ${group.name}`} />
          <UneditableExpense detail={detail} groupName={group.name} removal={form.removal} />
        </Screen>
      );
    }
  }

  if (!plan.groups.length) {
    return (
      <Screen>
        <PageHeader title="Add expense" subtitle="Three short steps, one clear split" />
        {planState === "loading" ? (
          <FormLoading label="Loading your groups" />
        ) : (
          <FormNoGroup
            cardWidth={cardWidth}
            title="Group expenses need a group"
            detail="Create a group to split this cost, or track it as an individual entry with one person."
          />
        )}
      </Screen>
    );
  }

  const name = form.values.eventName.trim() || "New expense";
  const total = formatMoney(form.values.amountMinor, group?.currency);

  return (
    <Screen>
      <PageHeader title={editingId ? "Edit expense" : "Add expense"} subtitle={editingId ? "Change the details or the split" : "Three short steps, one clear split"} />
      <View className="mb-5 gap-3">
        <View className="flex-row items-center justify-between px-1">
          <Text className="text-[11px] font-bold uppercase tracking-[1.2px] text-violet dark:text-lavender">Step {stepRank[step] + 1} of 3</Text>
          <Text className="text-xs text-slate">You can go back anytime</Text>
        </View>
        <TopTabs tabs={formSteps} value={step} onChange={form.goToStep} />
      </View>

      <View style={styles.card}>
        <LayeredGroupCard
          variant="compact"
          width={cardWidth}
          height={COMPACT_CARD.HEIGHT}
          skin={groupSkin(group?.accent)}
          art="full"
          glyph="users"
          name={group?.name ?? "Group"}
          currency={group?.currency}
          label="Total"
          amount={total}
          chip={{ icon: "file-text", label: name, color: CHIP_MUTED }}
          accessibilityLabel={`${group?.name ?? "Group"}. Total ${total}. ${name}.`}
        />
      </View>

      {step === "details" ? <DetailsStep form={form} groups={plan.groups} /> : null}
      {step === "split" ? <SplitStep form={form} currentUserId={plan.user.id} /> : null}
      {step === "finish" ? <FinishStep form={form} currentUserId={plan.user.id} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    marginLeft: COMPACT_CARD.MARGIN_LEFT,
    marginTop: 2,
    marginBottom: 26,
  },
});
