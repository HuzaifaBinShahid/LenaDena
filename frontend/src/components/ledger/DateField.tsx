import { Platform } from "react-native";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { dateFromIso, dateToIso, formatLongDate } from "@/lib/format";

/** "2026-09-13", and a day that exists. */
export function isValidDate(iso: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(dateFromIso(iso).getTime());
}

type DateFieldProps = {
  label: string;
  hint?: string;
  value: string;
  onChange: (iso: string) => void;
  error?: string | undefined;
};

/** A required date: the app's own picker on a phone, a typed date on the web. */
export function DateField({ label, hint, value, onChange, error }: DateFieldProps) {
  return (
    <Field label={label} required error={error} {...(hint ? { hint } : {})}>
      <Input
        value={Platform.OS === "web" ? value : formatLongDate(value)}
        onChangeText={Platform.OS === "web" ? onChange : undefined}
        placeholder="13 September 2026"
        leadingIcon="calendar"
        invalid={Boolean(error)}
        datePicker={Platform.OS === "web" ? undefined : {
          value: isValidDate(value) ? dateFromIso(value) : new Date(),
          onChange: (next) => onChange(dateToIso(next)),
          title: label,
        }}
      />
    </Field>
  );
}
