import { StyleSheet, View } from "react-native";
import { DeleteEntry } from "@/components/ledger/DeleteEntry";
import { Button } from "@/components/ui/Button";
import { EntryTile } from "@/components/ui/EntryTile";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { LedgerList, LedgerRow } from "@/components/ui/LedgerRow";
import { Text } from "@/components/ui/Text";
import type { ExpenseForm } from "@/features/expenses/useExpenseForm";
import { deleteExpenseWarning } from "@/features/ledger/editRules";
import { formatLongDate, formatMoney } from "@/lib/format";
import { useTheme } from "@/theme/ThemeProvider";

/** Step 3: check it, add a note and save. An existing expense can also be deleted here. */
export function FinishStep({ form, currentUserId }: { form: ExpenseForm; currentUserId: string }) {
  const { colors: c } = useTheme();
  const { editingId, detail, group, shares, splitWith, values, saving, removal } = form;
  const { amountMinor, eventDate, method } = values;
  const name = values.eventName.trim() || "New expense";
  // Everyone else's shares come back to you, because you are the payer.
  const getBackMinor = Math.max(0, shares.reduce((sum, share) => (share.memberId === currentUserId ? sum : sum + share.amountMinor), 0));
  const splitSummary = `${splitWith} · ${method === "equal" ? "Equal" : method === "exact" ? "By value" : "By percentage"}`;
  return (
    <View className="gap-4">
      <View className="gap-5 rounded-[24px] border border-line bg-raised p-4 shadow-sm shadow-violet/5">
        <View style={styles.summary}>
          <LedgerList>
            <LedgerRow
              leading={<EntryTile icon="file-text" tone="violet" ringColor={c.raised} />}
              title={name}
              subtitle={`${formatLongDate(eventDate)} · ${group?.name ?? "Group"}`}
              note={splitSummary}
              amount={{ text: formatMoney(amountMinor, group?.currency), tone: "neutral" }}
              accessibilityLabel={`${name}. ${formatLongDate(eventDate)}, ${group?.name ?? "Group"}. ${formatMoney(amountMinor, group?.currency)}. ${splitSummary}.`}
            />
          </LedgerList>
          <View style={styles.getBack}>
            {getBackMinor > 0 ? (
              <>
                <Icon name="arrow-down" size={16} color={c.mint} />
                <Text className="flex-1 font-medium text-slate" style={styles.getBackLabel}>You get back {formatMoney(getBackMinor, group?.currency)}</Text>
              </>
            ) : (
              <>
                <Icon name="info" size={16} color={c.slate} />
                <Text className="flex-1 font-medium text-slate" style={styles.getBackLabel}>Only you are in this split, so nobody will owe you.</Text>
              </>
            )}
          </View>
        </View>
        <Field label="Note" hint="Optional and visible to the group.">
          <Input value={values.note} onChangeText={form.setNote} placeholder="Add a final detail" multiline {...form.micFor("note")} />
        </Field>
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1"><Button label="Back" variant="secondary" size="lg" fullWidth onPress={() => form.setStep("split")} /></View>
        <View className="flex-[1.5]"><Button label={editingId ? "Save changes" : "Save expense"} icon="check" fullWidth size="lg" loading={saving} disabled={!group || removal.deleting} onPress={form.save} /></View>
      </View>
      {editingId && detail?.canDelete ? (
        <DeleteEntry removal={removal} label="Delete expense" question="Delete this expense?" warning={deleteExpenseWarning(detail.eventName, group?.name ?? "the group")} disabled={saving} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: 10,
  },
  getBack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 4,
  },
  getBackLabel: {
    fontSize: 13,
    lineHeight: 18,
  },
});
