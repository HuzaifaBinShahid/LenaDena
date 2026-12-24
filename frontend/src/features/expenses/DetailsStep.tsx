import { View } from "react-native";
import { DateField } from "@/components/ledger/DateField";
import { ReceiptField } from "@/components/ledger/ReceiptField";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { TopTabs } from "@/components/ui/TopTabs";
import type { ExpenseForm } from "@/features/expenses/useExpenseForm";
import type { Group } from "@/features/ledger/types";
import { useTheme } from "@/theme/ThemeProvider";

/** Step 1: the group, the receipt, how much, what for and when. */
export function DetailsStep({ form, groups }: { form: ExpenseForm; groups: readonly Group[] }) {
  const { isDark } = useTheme();
  const { editingId, group, groupId, values, errors, receipt } = form;
  return (
    <View className="gap-4">
      <View className="gap-5 rounded-[24px] border border-line bg-raised p-4 shadow-sm shadow-violet/5">
        <View>
          <Text className="text-lg font-bold text-ink">What was paid?</Text>
          <Text className="mt-1 text-xs leading-5 text-slate">Start with the essentials. Everything else comes next.</Text>
        </View>
        {editingId ? (
          <Field label="Group" hint="An expense stays in the group it was added to.">
            <Text className="text-[15px] font-bold text-ink">{group?.name}</Text>
          </Field>
        ) : (
          <Field label="Group" required>
            <TopTabs
              tabs={groups.map((item) => ({ key: item.id, label: item.name }))}
              value={groupId}
              onChange={form.chooseGroup}
            />
          </Field>
        )}
        <ReceiptField receipt={receipt} removable={Boolean(editingId)} outlined={isDark} />
        <Field label="Amount" required error={errors.amount}>
          <Input value={values.amount} onChangeText={form.setAmount} placeholder="6,000" keyboardType="decimal-pad" leadingIcon="credit-card" invalid={Boolean(errors.amount)} />
        </Field>
        <Field label="Event name" required error={errors.event}>
          <Input value={values.eventName} onChangeText={form.setEventName} placeholder="Dinner at Monal" {...form.micFor("event")} invalid={Boolean(errors.event)} />
        </Field>
        <DateField label="Event date" hint="Shown as day, month name, and year." value={values.eventDate} onChange={form.setEventDate} error={errors.date} />
      </View>
      <Button label="Continue to split" icon="arrow-right" iconSide="right" size="lg" fullWidth onPress={() => form.goToStep("split")} />
    </View>
  );
}
