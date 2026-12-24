import { View } from "react-native";
import { DeleteEntry } from "@/components/ledger/DeleteEntry";
import type { ConfirmedDelete } from "@/components/ledger/useConfirmedDelete";
import { Text } from "@/components/ui/Text";
import { deleteExpenseWarning, expenseBlockedText } from "@/features/ledger/editRules";
import type { ExpenseDetail } from "@/features/ledger/types";

/** Why this expense can't be changed, with Delete when that is still allowed. */
export function UneditableExpense({ detail, groupName, removal }: { detail: ExpenseDetail; groupName: string; removal: ConfirmedDelete }) {
  return (
    <View className="gap-4">
      <View className="gap-2 rounded-[24px] border border-line bg-raised p-4">
        <Text className="text-lg font-bold text-ink">You can't edit this expense</Text>
        <Text className="text-sm leading-5 text-slate">{expenseBlockedText(detail.editBlockedReason)}</Text>
      </View>
      {detail.canDelete ? <DeleteEntry removal={removal} label="Delete expense" question="Delete this expense?" warning={deleteExpenseWarning(detail.eventName, groupName)} /> : null}
    </View>
  );
}
