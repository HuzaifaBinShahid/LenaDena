import { DateField } from "@/components/ledger/DateField";
import { ReceiptField } from "@/components/ledger/ReceiptField";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Text } from "@/components/ui/Text";
import { TopTabs } from "@/components/ui/TopTabs";
import { FormSection } from "@/features/entries/FormSection";
import type { EntryForm } from "@/features/entries/useEntryForm";
import { formatMoney } from "@/lib/format";

const DIRECTION_TABS = [
  { key: "outgoing" as const, label: "I owe", icon: "arrow-up" as const, tone: "coral" as const },
  { key: "incoming" as const, label: "Owed to me", icon: "arrow-down" as const, tone: "mint" as const },
];

/** What the balance is: type, side, title, amount, date, receipt and note. Recorded payments lock some of it. */
export function EntryDetails({ form }: { form: EntryForm }) {
  const { editingId, locks, currency, values, errors, receipt } = form;
  const { kind, direction } = values;
  return (
    <FormSection title="What needs settling?" detail={editingId ? "Change anything that was wrong." : "This starts open. Mark it settled later from Activity."}>
      <Field label="Type" required>
        <TopTabs
          tabs={[
            { key: "expense", label: "Expense", icon: "file-text" },
            { key: "loan", label: "Loan", icon: "cash" },
          ]}
          value={kind}
          onChange={form.setKind}
        />
      </Field>
      {locks?.sideLocked ? (
        <Field label="Balance" hint="Locked because a payment is recorded on it.">
          <Text className="text-[15px] font-bold text-ink">{direction === "outgoing" ? "I owe" : "Owed to me"} · {currency}</Text>
        </Field>
      ) : (
        <Field label="Balance" required>
          <TopTabs tabs={DIRECTION_TABS} value={direction} onChange={form.setDirection} />
        </Field>
      )}
      <Field label="What is it for?" required error={errors.title}>
        <Input
          value={values.title}
          onChangeText={form.setTitle}
          placeholder={kind === "loan" ? "Emergency cash" : "Dinner or tickets"}
          leadingIcon={kind === "loan" ? "cash" : "file-text"}
          {...form.micFor("title")}
          invalid={Boolean(errors.title)}
        />
      </Field>
      <Field
        label={`Amount · ${currency}`}
        required
        error={errors.amount}
        {...(locks?.amountLocked ? { hint: "Fully paid, so the amount can't change." } : locks?.paidMinor ? { hint: `${formatMoney(locks.paidMinor, currency)} is already paid. The amount must be higher.` } : {})}
      >
        <Input value={values.amount} onChangeText={form.setAmount} placeholder="0" keyboardType="decimal-pad" leadingIcon="credit-card" editable={!locks?.amountLocked} invalid={Boolean(errors.amount)} />
      </Field>
      <DateField label="Due date" value={values.eventDate} onChange={form.setEventDate} error={errors.date} />
      <ReceiptField receipt={receipt} removable={Boolean(editingId)} />
      <Field label="Note" hint="Optional and only visible to you.">
        <Input
          value={values.note}
          onChangeText={form.setNote}
          placeholder="Add a final detail"
          multiline
          {...form.micFor("note")}
        />
      </Field>
    </FormSection>
  );
}
