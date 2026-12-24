import { View } from "react-native";
import { MemberRow } from "@/components/groups/MemberRow";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { TopTabs } from "@/components/ui/TopTabs";
import type { ExpenseForm } from "@/features/expenses/useExpenseForm";

/** Step 2: who shares it, and how. */
export function SplitStep({ form, currentUserId }: { form: ExpenseForm; currentUserId: string }) {
  const { group, participants, splitWith, values, errors } = form;
  const { method } = values;
  return (
    <View className="gap-4">
      <View className="gap-5 rounded-[24px] border border-line bg-raised p-4 shadow-sm shadow-violet/5">
        <View>
          <Text className="text-lg font-bold text-ink">Who shares it?</Text>
          <Text className="mt-1 text-xs leading-5 text-slate">Choose the people first, then adjust only if the split is not equal.</Text>
        </View>
        <Field label="Split method" required>
          <TopTabs
            tabs={[{ key: "equal", label: "Equal" }, { key: "exact", label: "Value" }, { key: "percentage", label: "%" }]}
            value={method}
            onChange={form.setMethod}
          />
        </Field>
        <Field label="People" required error={errors.people}>
          {group ? (
            <MemberRow
              group={group}
              currentUserId={currentUserId}
              mode="checkbox"
              layout="wrap"
              surface="raised"
              selectedIds={values.selectedIds}
              onToggle={form.toggleMember}
            />
          ) : null}
        </Field>
        {method !== "equal" ? (
          <Field label={method === "exact" ? "Amounts" : "Percentages"} required error={errors.allocation}>
            <View className="gap-3">
              {participants.map((member) => (
                <View key={member.id} className="flex-row items-center gap-3">
                  <Avatar name={member.name} uri={member.avatarUrl} size="sm" shape="circle" />
                  <Text className="flex-1 font-bold text-ink" numberOfLines={1}>{member.name}</Text>
                  <View className="w-32">
                    <Input value={values.allocations[member.id] ?? ""} onChangeText={(value) => form.allocate(member.id, value)} keyboardType="decimal-pad" placeholder={method === "exact" ? "0" : "0%"} />
                  </View>
                </View>
              ))}
            </View>
          </Field>
        ) : null}
        <View className="rounded-2xl border border-line bg-canvas px-4 py-3">
          <Text className="text-sm font-semibold text-ink">{splitWith} · {method === "equal" ? "Equal split" : method === "exact" ? "Exact values" : "Percentage split"}</Text>
        </View>
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1"><Button label="Back" variant="secondary" size="lg" fullWidth onPress={() => form.setStep("details")} /></View>
        <View className="flex-[1.5]"><Button label="Review expense" icon="arrow-right" iconSide="right" size="lg" fullWidth onPress={() => form.goToStep("finish")} /></View>
      </View>
    </View>
  );
}
