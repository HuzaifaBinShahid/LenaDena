import { StyleSheet, View } from "react-native";
import { Spinner } from "@/components/ui/Spinner";
import { Text } from "@/components/ui/Text";

/** A spinner with a word about what is on its way, in place of a form. */
export function FormLoading({ label }: { label: string }) {
  return (
    <View style={styles.centered}>
      <Spinner />
      <Text className="text-[13px] font-semibold text-slate">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 40,
  },
});
