import type { ReactNode } from "react";
import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { makeStyles } from "@/theme/ThemeProvider";

/** One card of the individual balance form, with its question and a line of help. */
export function FormSection({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <View>
        <Text className="text-[17px] font-bold text-ink">{title}</Text>
        <Text className="mt-1 text-xs leading-5 text-slate">{detail}</Text>
      </View>
      {children}
    </View>
  );
}

// A working surface: raised on the canvas, a line border in both themes, and a soft violet shadow that only light
// mode can show (dark relies on the border).
const useStyles = makeStyles((c, { isDark }) => ({
  section: {
    gap: 20,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.raised,
    padding: 16,
    shadowColor: c.violet,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: isDark ? 0 : 0.05,
    shadowRadius: 10,
    elevation: 0,
  },
}));
