import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { CategoryCard } from "@/components/ui/CategoryCard";
import { GroupAvatar } from "@/components/ui/GroupAvatar";
import { Icon } from "@/components/ui/Icon";
import { Touch } from "@/components/ui/Touch";
import { windowIn } from "@/features/home/activity/activityCopy";
import type { ActivityFilters } from "@/features/home/activity/useActivityFilters";
import { periodPhrase, type Category } from "@/features/ledger/activity";
import { formatMoney, formatSignedMoney, plural } from "@/lib/format";
import { layout } from "@/theme/layout";
import { makeStyles, useTheme } from "@/theme/ThemeProvider";

const CATEGORY_SNAP = 148;

type ActivityCategoriesProps = {
  filters: ActivityFilters;
  categories: readonly Category[];
  loading: boolean;
  offline: boolean;
  noTransactions: boolean;
  hasGroups: boolean;
  onOpenFilters: () => void;
};

/** Where the money comes from: a card for individual entries and one per group. A tap filters by it. */
export function ActivityCategories({ filters, categories, loading, offline, noTransactions, hasGroups, onOpenFilters }: ActivityCategoriesProps) {
  const { colors: c } = useTheme();
  const styles = useStyles();
  const { scope, period, currency, kind, side } = filters.query;
  const unavailable = loading || offline;
  const incoming = side === "incoming";
  const phrase = periodPhrase(period);

  const detail = loading
    ? "By source · loading"
    : offline
      ? "Sources show up once Fairvault reconnects."
      : noTransactions
        ? "By source · nothing recorded yet"
        : `By source · ${phrase} · ${currency}`;

  const trailing = unavailable
    ? undefined
    : scope === "all"
      ? (
        <Touch
          onPress={onOpenFilters}
          haptic
          pressedScale={0.92}
          accessibilityRole="button"
          accessibilityLabel="Filter by source"
          pressableStyle={styles.squareButton}
        >
          <Icon name="chevron-right" size={18} color={c.violet} />
        </Touch>
      )
      : (
        <Touch
          onPress={() => filters.setScope("all")}
          haptic
          pressedScale={0.92}
          accessibilityRole="button"
          accessibilityLabel="Clear source filter"
          pressableStyle={styles.squareButton}
        >
          <Icon name="close" size={18} color={c.violet} />
        </Touch>
      );

  const highlightKey = scope === "all" ? categories[0]?.key : scope;
  const valueVerb = kind === "payment" ? "paid" : "added";
  const cards = loading
    ? [0, 1].map((index) => (
      <CategoryCard key={`loading-${index}`} variant="outline" icon="grid" title="Loading…" value="–" accessibilityLabel="Loading categories" />
    ))
    : offline
      ? []
      : categories.map((category) => {
        const highlighted = category.key === highlightKey;
        const personal = category.key === "personal";
        const meta = category.count === 0 ? "No entries" : plural(category.count, "entry", "entries");
        const positive = category.valueMinor > 0;
        return (
          <CategoryCard
            key={category.key}
            variant={highlighted ? "highlighted" : "outline"}
            icon={personal ? "user" : "users"}
            leading={!highlighted && !personal ? <GroupAvatar name={category.name} accent={category.accent ?? ""} size="sm" /> : undefined}
            meta={meta}
            title={category.name}
            value={positive ? formatSignedMoney(category.valueMinor, currency, incoming ? "+" : "-") : formatMoney(0, currency)}
            valueTone={positive ? (incoming ? "positive" : "negative") : "ink"}
            onPress={() => filters.toggleScope(category.key)}
            selected={scope === category.key}
            accessibilityLabel={`${category.name}, ${formatMoney(category.valueMinor, currency)} ${valueVerb} ${windowIn(period)}, ${meta}`}
          />
        );
      });
  if (!unavailable && !hasGroups) {
    cards.push(
      <CategoryCard
        key="new-group"
        variant="dashed"
        title="New group"
        detail="Split shared costs"
        onPress={() => router.push("/group/new")}
        accessibilityLabel="New group. Split shared costs with friends."
      />,
    );
  }

  return (
    <View style={styles.section}>
      <SectionHeader title="Categories" detail={detail} trailing={trailing} style={styles.sectionHeader} />
      {cards.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={CATEGORY_SNAP}
          style={styles.cardScroller}
          contentContainerStyle={styles.cardRow}
        >
          {cards}
        </ScrollView>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  section: {
    marginTop: layout.sectionGap,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    marginBottom: 0,
  },
  squareButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.raised,
    alignItems: "center",
    justifyContent: "center",
  },
  cardScroller: {
    marginTop: 14,
  },
  cardRow: {
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 12,
  },
}));
