import { createElement } from "react";
import type { LayoutChangeEvent } from "react-native";
import { Text as NativeText, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { AreaChart, CHART, type AreaChartProps } from "@/components/charts/AreaChart";
import { Icon } from "@/components/ui/Icon";
import { TopTabs } from "@/components/ui/TopTabs";
import { Touch } from "@/components/ui/Touch";
import type { ActivityFilters } from "@/features/home/activity/useActivityFilters";
import { periodPhrase, type ActivityPeriod } from "@/features/ledger/activity";
import type { TransactionDirection } from "@/features/ledger/types";
import { formatMoney } from "@/lib/format";
import { makeStyles, useTheme } from "@/theme/ThemeProvider";
// Static tokens are for this panel only: it is the brand's dark shell in both themes.
import { colors } from "@/theme/tokens";

/** Where a dark shell meets the dark canvas (dark mode only). */
const SHELL_EDGE = "rgba(181,165,255,0.16)";

const PERIOD_TABS: { key: ActivityPeriod; label: string }[] = [
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
  { key: "all", label: "All" },
];

const SIDE_TABS: { key: TransactionDirection; label: string; icon: "arrow-down" | "arrow-up"; accent: string }[] = [
  { key: "incoming", label: "Owed to me", icon: "arrow-down", accent: colors.mintBright },
  { key: "outgoing", label: "I owe", icon: "arrow-up", accent: colors.coralBright },
];

type ActivityPanelProps = {
  filters: ActivityFilters;
  /** The column's width; the chart below measures its own. */
  width: number;
  loading: boolean;
  offline: boolean;
  /** Nothing recorded yet, in any window. */
  noTransactions: boolean;
  balanceMinor: number;
  /** The chosen source ("Personal" or a group's name), or null for everything. */
  scopeName: string | null;
  /** Added in this window, on this side. */
  totalMinor: number;
  showCurrencyPills: boolean;
  chart: Omit<AreaChartProps, "side" | "accessibilityLabel">;
  onColumnLayout: (event: LayoutChangeEvent) => void;
  onOpenFilters: () => void;
};

/** Activity's dark header: which side, the balance now, the window, and the chart. */
export function ActivityPanel({ filters, width, loading, offline, noTransactions, balanceMinor, scopeName, totalMinor, showCurrencyPills, chart, onColumnLayout, onOpenFilters }: ActivityPanelProps) {
  const { colors: c } = useTheme();
  const styles = useStyles();
  const { query, changeSide, setPeriod } = filters;
  const { side, period, currency, kind } = query;
  const unavailable = loading || offline;
  const incoming = side === "incoming";
  const phrase = periodPhrase(period);
  const verb = kind === "payment" ? (incoming ? "Paid to you" : "You paid") : "Added";
  const balanceLabel = noTransactions && balanceMinor === 0
    ? incoming ? "Nothing owed to you yet" : "You don't owe anyone yet"
    : incoming ? "Owed to you now" : "You owe now";

  const balanceText = `${balanceLabel}${scopeName ? ` · ${scopeName}` : ""}`;
  const balanceA11y = loading
    ? `${balanceText}, loading`
    : offline
      ? `${balanceText}, unavailable offline`
      : `${balanceText}, ${formatMoney(balanceMinor, currency)}`;

  return (
    <LinearGradient
      colors={[c.shell, c.shell, colors.night]}
      locations={[0, 0.35, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.panel}
    >
      <View pointerEvents="none" style={styles.glow} />
      <View style={[styles.column, { width }]} onLayout={onColumnLayout}>
        <View style={styles.switchRow}>
          <TopTabs tabs={SIDE_TABS} value={side} onChange={changeSide} appearance="panel" />
        </View>
        <View accessible accessibilityLabel={balanceA11y}>
          {createElement(NativeText, { numberOfLines: 1, style: styles.balanceLabel }, balanceText)}
          <View style={styles.headlineWrap}>
            <Headline filters={filters} balanceMinor={balanceMinor} unavailable={unavailable} />
          </View>
        </View>
        <View style={styles.currencyWrap}>
          {showCurrencyPills ? <CurrencyPills filters={filters} /> : <CurrencyLine filters={filters} scopeName={scopeName} loading={loading} offline={offline} />}
        </View>
        <View style={styles.divider} />
        <View style={styles.periodRow}>
          <TopTabs tabs={PERIOD_TABS} value={period} onChange={setPeriod} appearance="underline" style={styles.periodTabs} />
          <FilterButton count={filters.filterCount} onPress={onOpenFilters} />
        </View>
        <View style={styles.caption}>
          {createElement(NativeText, { numberOfLines: 1, style: styles.captionLeft }, `${verb} · ${phrase}`)}
          {createElement(
            NativeText,
            { numberOfLines: 1, style: styles.captionRight },
            unavailable ? "–" : formatMoney(totalMinor, currency),
          )}
        </View>
        <View style={styles.chart}>
          <AreaChart {...chart} side={side} accessibilityLabel={`${incoming ? "Owed to you" : "You owe"}, ${phrase}`} />
        </View>
      </View>
    </LinearGradient>
  );
}

function Headline({ filters, balanceMinor, unavailable }: { filters: ActivityFilters; balanceMinor: number; unavailable: boolean }) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const { side, currency, scope } = filters.query;
  if (unavailable) return <View key="bar" style={styles.headlineBar} />;
  // A new key fades the new amount in.
  return createElement(
    Animated.View,
    { key: `${side}|${currency}|${scope}`, entering: reduceMotion ? undefined : FadeIn.duration(160) },
    createElement(NativeText, {
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
      minimumFontScale: 0.7,
      style: styles.headline,
    }, formatMoney(balanceMinor, currency)),
  );
}

function CurrencyLine({ filters, scopeName, loading, offline }: { filters: ActivityFilters; scopeName: string | null; loading: boolean; offline: boolean }) {
  const styles = useStyles();
  const { scope, currency } = filters.query;
  const line = loading
    ? "Loading your balances"
    : offline
      ? "Balances unavailable offline"
      : scope === "all"
        ? `${currency} · groups and individual entries`
        : scope === "personal"
          ? `${currency} · individual entries`
          : `${scopeName ?? "Group"} · ${currency}`;
  return createElement(NativeText, { numberOfLines: 1, style: styles.currencyLine }, line);
}

function CurrencyPills({ filters }: { filters: ActivityFilters }) {
  const styles = useStyles();
  return createElement(
    View,
    { style: styles.pills },
    filters.currencies.map((code) => {
      const selected = code === filters.query.currency;
      return (
        <Touch
          key={code}
          onPress={() => filters.setCurrency(code)}
          hitSlop={6}
          haptic
          pressedScale={0.94}
          accessibilityRole="button"
          accessibilityLabel={`Show ${code} balances`}
          accessibilityState={{ selected }}
          pressableStyle={[styles.pill, selected ? styles.pillSelected : styles.pillIdle]}
        >
          {createElement(NativeText, { style: [styles.pillLabel, selected ? styles.pillLabelSelected : styles.pillLabelIdle] }, code)}
        </Touch>
      );
    }),
  );
}

function FilterButton({ count, onPress }: { count: number; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Touch
      onPress={onPress}
      haptic
      pressedScale={0.92}
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `Filters, ${count} active` : "Filters"}
      accessibilityHint="Refine by date, source, type, balance and status"
      pressableStyle={styles.filterButton}
    >
      <Icon name="filter" size={19} color={colors.violetStrong} />
      {count > 0
        ? createElement(
          View,
          { style: styles.filterBadge, pointerEvents: "none" },
          createElement(NativeText, { style: styles.filterBadgeLabel, maxFontSizeMultiplier: 1.2 }, count > 9 ? "9+" : String(count)),
        )
        : null}
    </Touch>
  );
}

const useStyles = makeStyles((_c, { isDark }) => ({
  panel: {
    overflow: "hidden",
    // The gradient ends in night, a shade below the dark canvas, so dark mode draws the seam.
    borderBottomWidth: isDark ? 1 : 0,
    borderBottomColor: SHELL_EDGE,
  },
  glow: {
    position: "absolute",
    right: -60,
    top: 40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(181,165,255,0.14)",
  },
  column: {
    alignSelf: "center",
  },
  switchRow: {
    paddingTop: 8,
    marginHorizontal: 20,
  },
  balanceLabel: {
    marginTop: 18,
    paddingHorizontal: 20,
    textAlign: "center",
    fontFamily: "Manrope_600SemiBold",
    fontSize: 14,
    lineHeight: 20,
    color: "rgba(244,240,255,0.66)",
  },
  headlineWrap: {
    minHeight: 46,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headline: {
    textAlign: "center",
    fontFamily: "Manrope_800ExtraBold",
    fontSize: 38,
    lineHeight: 46,
    letterSpacing: -1,
    color: colors.white,
  },
  headlineBar: {
    width: 140,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  currencyWrap: {
    marginTop: 4,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  currencyLine: {
    textAlign: "center",
    fontFamily: "Manrope_600SemiBold",
    fontSize: 12,
    lineHeight: 16,
    color: "rgba(255,255,255,0.55)",
  },
  pills: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 2,
  },
  pill: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pillSelected: {
    // A solid lavender fill, not a white tint: the chart's currency has to read at a glance.
    backgroundColor: colors.lavender,
    borderColor: colors.lavender,
  },
  pillIdle: {
    borderColor: "rgba(255,255,255,0.12)",
  },
  pillLabel: {
    fontFamily: "Manrope_700Bold",
    fontSize: 12,
    lineHeight: 16,
  },
  pillLabelSelected: {
    color: colors.night,
  },
  pillLabelIdle: {
    color: "rgba(255,255,255,0.6)",
  },
  divider: {
    marginTop: 16,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  periodRow: {
    marginTop: 8,
    paddingHorizontal: 12,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  periodTabs: {
    flex: 1,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    // The bright control on the always-dark header, so it stays light in both themes.
    backgroundColor: colors.raised,
  },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.coral,
  },
  filterBadgeLabel: {
    fontFamily: "Manrope_700Bold",
    fontSize: 10,
    lineHeight: 12,
    color: colors.white,
  },
  caption: {
    marginTop: 4,
    paddingHorizontal: 20,
    height: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  captionLeft: {
    flexShrink: 1,
    fontFamily: "Manrope_600SemiBold",
    fontSize: 12,
    lineHeight: 16,
    color: "rgba(255,255,255,0.6)",
  },
  captionRight: {
    fontFamily: "Manrope_700Bold",
    fontSize: 13,
    lineHeight: 18,
    color: colors.white,
  },
  chart: {
    marginTop: 4,
    height: CHART.H,
  },
}));
