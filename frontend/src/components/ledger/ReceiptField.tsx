import { Image, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import type { Receipt } from "@/features/capture/useReceipt";

type ReceiptFieldProps = {
  receipt: Receipt;
  /** Offers Remove, for an entry that is already saved. */
  removable: boolean;
  /** A hairline ring, so the photo doesn't float on a dark card. */
  outlined?: boolean;
};

export function ReceiptField({ receipt, removable, outlined = false }: ReceiptFieldProps) {
  const { shown, local, scanning } = receipt;
  return (
    <Field label="Receipt" hint="Optional. We read it on your device and you review every suggestion.">
      {shown ? <Image source={{ uri: shown }} className={`h-40 w-full rounded-[18px] bg-surface${outlined ? " border border-line" : ""}`} resizeMode="cover" /> : null}
      <View className="mt-1 flex-row flex-wrap gap-2">
        <Button label={shown ? "Replace" : "Choose photo"} icon="image" variant="secondary" loading={scanning} onPress={receipt.choose} />
        {local ? <Button label="Scan again" icon="maximize" variant="ghost" loading={scanning} onPress={() => void receipt.scan(local)} /> : null}
        {removable && shown ? <Button label="Remove" icon="trash-2" variant="ghost" onPress={receipt.remove} /> : null}
      </View>
    </Field>
  );
}
