import { createElement } from "react";
import { Text as NativeText, View } from "react-native";
import { CHART } from "@/components/charts/AreaChart";
import type { buildBuckets } from "@/features/ledger/activity";
import { chartX } from "@/lib/curve";
import { makeStyles } from "@/theme/ThemeProvider";

const AXIS = { height: 32, labelWidth: 44, selectedWidth: 96, clearance: 70 } as const;

type ActivityAxisProps = {
  width: number;
  buckets: ReturnType<typeof buildBuckets>;
  /** How many of them the chart draws. */
  count: number;
  /** The chosen one, written out in full, or null while the chart has nothing to choose. */
  selectedIndex: number | null;
};

/** The dates under the chart. It sits on the canvas, below the dark panel; labels that would touch are left out. */
export function ActivityAxis({ width: chartWidth, buckets, count, selectedIndex: selectedAxis }: ActivityAxisProps) {
  const styles = useStyles();
  if (chartWidth <= 0 || count <= 0) return <View style={{ height: AXIS.height }} />;
  return createElement(
    View,
    { style: [styles.axis, { width: chartWidth }], importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true },
    buckets.map((bucket, index) => {
      const selected = index === selectedAxis;
      const x = chartX(chartWidth, count, index, CHART.PAD_X);
      if (!selected) {
        const thinned = count <= 7 || bucket.label.length === 1 || (count - 1 - index) % Math.ceil(count / 6) === 0;
        if (!thinned) return null;
        if (selectedAxis !== null && Math.abs(x - chartX(chartWidth, count, selectedAxis, CHART.PAD_X)) < AXIS.clearance) return null;
      }
      const width = selected ? AXIS.selectedWidth : AXIS.labelWidth;
      const left = Math.min(Math.max(x - width / 2, 0), Math.max(0, chartWidth - width));
      return createElement(
        NativeText,
        {
          key: bucket.start,
          numberOfLines: 1,
          importantForAccessibility: "no",
          maxFontSizeMultiplier: 1.2,
          style: [styles.axisLabel, selected ? styles.axisLabelSelected : null, { left, width }],
        },
        selected ? bucket.selectedLabel : bucket.label,
      );
    }),
  );
}

const useStyles = makeStyles((c) => ({
  axis: {
    height: AXIS.height,
  },
  axisLabel: {
    position: "absolute",
    top: 8,
    textAlign: "center",
    fontFamily: "Manrope_500Medium",
    fontSize: 12,
    lineHeight: 16,
    color: c.slate,
  },
  axisLabelSelected: {
    fontFamily: "Manrope_800ExtraBold",
    fontSize: 13,
    lineHeight: 16,
    color: c.ink,
  },
}));
