import { createElement } from "react";
import { Text as NativeText, View } from "react-native";
import { CARD } from "@/components/groups/LayeredGroupCard";
import { Icon } from "@/components/ui/Icon";
import { Touch } from "@/components/ui/Touch";
import type { Group } from "@/features/ledger/types";
import { makeStyles, useTheme } from "@/theme/ThemeProvider";
import { colors } from "@/theme/tokens";

const MAX_DOTS = 8;

/** Which card is showing: a dot per group, or arrows with a count when there are too many for dots. */
export function CarouselPager({ groups, index, cardWidth, onSelect }: { groups: readonly Group[]; index: number; cardWidth: number; onSelect: (index: number) => void }) {
  const styles = useStyles();
  if (groups.length <= MAX_DOTS) {
    return createElement(
      View,
      { accessibilityRole: "tablist", style: [styles.pager, { width: cardWidth }] },
      groups.map((group, dotIndex) => {
        const active = dotIndex === index;
        return (
          <Touch
            key={group.id}
            onPress={() => onSelect(dotIndex)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Show ${group.name}`}
            pressedScale={0.9}
            containerStyle={styles.dotSlot}
            pressableStyle={styles.dotSlot}
          >
            <View style={[styles.dotInner, active ? styles.dotActive : styles.dotInactive]} />
          </Touch>
        );
      }),
    );
  }
  const atStart = index <= 0;
  const atEnd = index >= groups.length - 1;
  return (
    <View style={[styles.pager, { width: cardWidth }]}>
      <PagerArrow direction="left" disabled={atStart} onPress={() => onSelect(index - 1)} label={`Show ${groups[index - 1]?.name ?? "previous group"}`} />
      <NativeText maxFontSizeMultiplier={1.3} style={styles.pagerCount} accessibilityLabel={`Group ${index + 1} of ${groups.length}`}>
        {`${index + 1} of ${groups.length}`}
      </NativeText>
      <PagerArrow direction="right" disabled={atEnd} onPress={() => onSelect(index + 1)} label={`Show ${groups[index + 1]?.name ?? "next group"}`} />
    </View>
  );
}

function PagerArrow({ direction, disabled, onPress, label }: { direction: "left" | "right"; disabled: boolean; onPress: () => void; label: string }) {
  const styles = useStyles();
  const { isDark } = useTheme();
  return (
    <Touch
      onPress={onPress}
      disabled={disabled}
      haptic
      pressedScale={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      containerStyle={styles.arrowSlot}
      pressableStyle={[styles.arrowSlot, disabled ? styles.arrowDisabled : null]}
    >
      <View style={styles.arrowCircle}>
        <Icon name={direction === "left" ? "arrow-left" : "arrow-right"} size={18} color={isDark ? colors.lavender : colors.violetStrong} />
      </View>
    </Touch>
  );
}

const useStyles = makeStyles((c, { isDark }) => ({
  pager: {
    marginTop: -14,
    marginLeft: CARD.STAGE_LEFT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  dotSlot: {
    width: 28,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  dotInner: {
    height: 6,
    borderRadius: 3,
  },
  // The active dot is the strongest mark on the band: violetStrong on the light band, lavender on the dark one.
  dotActive: {
    width: 18,
    backgroundColor: isDark ? colors.lavender : colors.violetStrong,
  },
  dotInactive: {
    width: 6,
    backgroundColor: isDark ? "rgba(181,165,255,0.3)" : colors.lavender,
  },
  pagerCount: {
    minWidth: 64,
    textAlign: "center",
    fontFamily: "Manrope_600SemiBold",
    fontSize: 12,
    lineHeight: 16,
    color: c.slate,
  },
  arrowSlot: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  arrowDisabled: {
    opacity: 0.4,
  },
  arrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.raised,
    alignItems: "center",
    justifyContent: "center",
  },
}));
